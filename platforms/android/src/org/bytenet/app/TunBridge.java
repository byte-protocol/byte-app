package org.bytenet.app;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.security.SecureRandom;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.Map;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ThreadPoolExecutor;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;

/**
 * User-space TCP/IP bridge for «Whole device over BYTE» on Android (no NDK, no tun2socks): reads IPv4 packets from the
 * TUN, terminates every TCP connection here and carries its bytes through a SOCKS5 CONNECT to the node's entry on
 * 127.0.0.1:port; answers UDP/53 (DNS) by asking 1.1.1.1:53 over TCP through the same entry. Everything else (other
 * UDP, ICMP, IPv6, fragments) is dropped, so nothing leaks past BYTE; apps fall back to TCP.
 *
 * TCP per flow: SYN -> SOCKS CONNECT -> SYN-ACK (or RST when the node refuses); in-order data only (out-of-order is
 * answered with a duplicate ACK, the sender retransmits); our receive window = free space of a 64 KB buffer per flow;
 * we never send more than the app's window (no window scaling: neither side announces it); FIN/RST both ways. The TUN
 * is lossless, so we do not retransmit. Bounded: at most MAX_FLOWS flows, idle flows are reset.
 * Plain Java (no Android classes), tested on the JVM (platforms/android/test/TunBridgeTest.java).
 */
final class TunBridge {
    static final int MAX_FLOWS = 512;
    static final int WIN = 65535;               // our receive window per flow (bytes buffered towards the SOCKS side)
    static final int MTU = 1500, MSS = MTU - 40;
    static final long IDLE_MS = 10 * 60_000L;   // established flow without any packet
    static final long HALF_MS = 60_000L;        // flow that is connecting or closing
    static final int DNS_IP = Packets.parseIp("1.1.1.1");

    final String socksHost;
    volatile int socksPort;
    private final OutputStream tun;
    private final Consumer<String> log;
    private final Map<String, Flow> flows = new ConcurrentHashMap<>();
    private final SecureRandom rnd = new SecureRandom();
    private final ThreadPoolExecutor dns = new ThreadPoolExecutor(2, 16, 30, TimeUnit.SECONDS, new ArrayBlockingQueue<>(64),
            r -> { Thread t = new Thread(null, r, "byte-dns", 128 * 1024); t.setDaemon(true); return t; },
            new ThreadPoolExecutor.DiscardPolicy());
    private volatile boolean closed;
    volatile long bytesUp, bytesDown, dnsQueries, dropped;

    TunBridge(OutputStream tun, String socksHost, int socksPort, Consumer<String> log) {
        this.tun = tun;
        this.socksHost = socksHost;
        this.socksPort = socksPort;
        this.log = log == null ? s -> {} : log;
        Thread h = new Thread(this::housekeeping, "byte-tun-idle");
        h.setDaemon(true);
        h.start();
    }

    int flows() { return flows.size(); }

    /** Reads packets from the TUN until it closes (or close() is called). */
    void run(InputStream in) throws IOException {
        byte[] b = new byte[MTU + 100];
        while (!closed) {
            int n = in.read(b);
            if (n < 0) break;
            if (n == 0) { try { Thread.sleep(5); } catch (InterruptedException e) { break; } continue; }
            handle(b, n);
        }
    }

    void close() {
        closed = true;
        for (Flow f : flows.values()) f.shut();
        flows.clear();
        dns.shutdownNow();
    }

    /** One packet from the TUN. The buffer may be reused by the caller afterwards (anything kept is copied). */
    void handle(byte[] b, int len) {
        Packets.Ip p = Packets.parse(b, len);
        if (p == null) { dropped++; return; }   // IPv6, ICMP, fragments, broken packets
        if (p.proto == Packets.PROTO_UDP) {
            if (p.dport == 53 && p.dataLen > 0 && p.dataLen <= 4096) dnsQuery(p, b);
            else dropped++;                      // other UDP is not carried (no leak; QUIC falls back to TCP)
            return;
        }
        tcp(p, b);
    }

    // ------------------------------------------------------------------ output

    void write(byte[] pkt) {
        if (closed) return;
        synchronized (tun) {
            try { tun.write(pkt, 0, pkt.length); } catch (IOException e) { log.accept("tun write: " + e.getMessage()); }
        }
    }

    // ------------------------------------------------------------------ DNS (UDP/53 -> TCP via SOCKS to 1.1.1.1:53)

    private void dnsQuery(Packets.Ip p, byte[] b) {
        final byte[] q = new byte[p.dataLen];
        System.arraycopy(b, p.dataOff, q, 0, q.length);
        final int cli = p.src, srv = p.dst, cport = p.sport;
        dnsQueries++;
        dns.execute(() -> {
            try (Socket s = socks(DNS_IP, 53, 10_000)) {
                byte[] m = new byte[q.length + 2];
                Packets.put16(m, 0, q.length);
                System.arraycopy(q, 0, m, 2, q.length);
                s.getOutputStream().write(m);
                InputStream in = s.getInputStream();
                byte[] h = readFully(in, 2);
                int n = Packets.u16(h, 0);
                byte[] r = readFully(in, n);
                if (n > MTU - 28) return;   // would not fit one UDP packet in the TUN: the resolver retries over TCP
                write(Packets.udp(srv, cli, 53, cport, r, 0, n));
            } catch (Exception e) {
                log.accept("dns: " + e.getMessage());
            }
        });
    }

    // ------------------------------------------------------------------ SOCKS5 client (CONNECT, no auth)

    Socket socks(int ip, int port, int timeoutMs) throws IOException {
        Socket s = new Socket();
        try {
            s.setTcpNoDelay(true);
            s.connect(new InetSocketAddress(socksHost, socksPort), 5000);
            s.setSoTimeout(timeoutMs);
            OutputStream o = s.getOutputStream();
            InputStream in = s.getInputStream();
            o.write(new byte[]{5, 1, 0});
            byte[] g = readFully(in, 2);
            if (g[0] != 5 || g[1] != 0) throw new IOException("socks: no method");
            byte[] rq = new byte[10];
            rq[0] = 5; rq[1] = 1; rq[2] = 0; rq[3] = 1;
            Packets.put32(rq, 4, ip & 0xffffffffL);
            Packets.put16(rq, 8, port);
            o.write(rq);
            byte[] r = readFully(in, 4);
            if (r[1] != 0) throw new IOException("socks: refused (" + r[1] + ")");
            int skip = r[3] == 1 ? 6 : r[3] == 4 ? 18 : r[3] == 3 ? (readFully(in, 1)[0] & 0xff) + 2 : -1;
            if (skip < 0) throw new IOException("socks: bad reply");
            readFully(in, skip);
            return s;
        } catch (IOException e) {
            try { s.close(); } catch (IOException x) { /* already broken */ }
            throw e;
        }
    }

    static byte[] readFully(InputStream in, int n) throws IOException {
        byte[] b = new byte[n];
        for (int k = 0; k < n; ) {
            int r = in.read(b, k, n - k);
            if (r < 0) throw new IOException("closed");
            k += r;
        }
        return b;
    }

    // ------------------------------------------------------------------ TCP

    static long seqAdd(long a, long n) { return (a + n) & 0xffffffffL; }
    static long seqDiff(long a, long b) { return (int) (a - b); }   // signed distance a - b in sequence space

    private void tcp(Packets.Ip p, byte[] b) {
        String key = Packets.ipText(p.src) + ":" + p.sport + ">" + Packets.ipText(p.dst) + ":" + p.dport;
        Flow f = flows.get(key);
        boolean syn = (p.flags & Packets.SYN) != 0, ack = (p.flags & Packets.ACK) != 0, rst = (p.flags & Packets.RST) != 0;
        if (f == null) {
            if (rst) return;
            if (syn && !ack) {
                if (flows.size() >= MAX_FLOWS || closed) { resetFor(p); return; }
                f = new Flow(key, p);
                flows.put(key, f);
                f.start();
                return;
            }
            resetFor(p);   // unknown connection (e.g. from before the tunnel came up)
            return;
        }
        f.packet(p, b);
    }

    /** RST for a segment that belongs to no flow (RFC 793 reset generation). */
    private void resetFor(Packets.Ip p) {
        long segLen = p.dataLen + ((p.flags & Packets.SYN) != 0 ? 1 : 0) + ((p.flags & Packets.FIN) != 0 ? 1 : 0);
        if ((p.flags & Packets.ACK) != 0)
            write(Packets.tcp(p.dst, p.src, p.dport, p.sport, p.ack, 0, Packets.RST, 0, 0, null, 0, 0));
        else
            write(Packets.tcp(p.dst, p.src, p.dport, p.sport, 0, seqAdd(p.seq, segLen), Packets.RST | Packets.ACK, 0, 0, null, 0, 0));
    }

    private void housekeeping() {
        while (!closed) {
            try { Thread.sleep(5000); } catch (InterruptedException e) { return; }
            long now = System.currentTimeMillis();
            for (Iterator<Flow> it = flows.values().iterator(); it.hasNext(); ) {
                Flow f = it.next();
                long limit = f.state == Flow.ESTABLISHED && !f.finSent && !f.finRcvd ? IDLE_MS : HALF_MS;
                if (now - f.last > limit) { f.reset(); }
            }
        }
    }

    private static final byte[] EOF = new byte[0];

    final class Flow {
        static final int CONNECTING = 0, SYN_RCVD = 1, ESTABLISHED = 2, CLOSED = 3;
        final String key;
        final int cli, srv, cport, sport;   // cli = the app on the TUN, srv = the destination it wants
        final int mss;
        volatile int state = CONNECTING;
        long iss, sndNxt, sndUna, rcvNxt;   // guarded by this
        int peerWnd;
        boolean finRcvd, finSent, finAcked, upDone;
        int queued;
        int advertised = WIN;
        final ArrayDeque<byte[]> up = new ArrayDeque<>();
        volatile Socket sock;
        volatile long last = System.currentTimeMillis();

        Flow(String key, Packets.Ip p) {
            this.key = key;
            cli = p.src; srv = p.dst; cport = p.sport; sport = p.dport;
            mss = Math.max(64, Math.min(p.mss > 0 ? p.mss : 536, MSS));
            rcvNxt = seqAdd(p.seq, 1);
            iss = rnd.nextInt() & 0xffffffffL;
            sndNxt = seqAdd(iss, 1);
            sndUna = iss;
            peerWnd = p.window;
        }

        void start() {
            Thread t = new Thread(null, this::down, "byte-tcp", 128 * 1024);
            t.setDaemon(true);
            t.start();
        }

        private void send(int flags, long seq, byte[] d, int off, int len, int mssOpt) {
            int wnd;
            synchronized (this) { wnd = WIN - queued; advertised = wnd; }
            write(Packets.tcp(srv, cli, sport, cport, seq, rcvNxt, flags, wnd, mssOpt, d, off, len));
        }

        /** Socket side: SOCKS CONNECT, then everything the destination sends goes into the TUN, within the app's window. */
        private void down() {
            try {
                sock = socks(srv, sport, 30_000);
                sock.setSoTimeout(0);
            } catch (IOException e) {
                log.accept("connect " + Packets.ipText(srv) + ":" + sport + ": " + e.getMessage());
                reset();
                return;
            }
            synchronized (this) {
                if (state == CLOSED) { closeSock(); return; }
                state = SYN_RCVD;
                send(Packets.SYN | Packets.ACK, iss, null, 0, 0, MSS);
            }
            Thread w = new Thread(null, this::upLoop, "byte-tcp-up", 128 * 1024);
            w.setDaemon(true);
            w.start();
            byte[] buf = new byte[16384];
            try {
                InputStream in = sock.getInputStream();
                while (true) {
                    int n = in.read(buf);
                    if (n < 0) break;
                    last = System.currentTimeMillis();
                    bytesDown += n;
                    for (int off = 0; off < n; ) {
                        synchronized (this) {
                            while (state != CLOSED && (state != ESTABLISHED || seqDiff(sndNxt, sndUna) >= peerWnd)) wait(1000);
                            if (state == CLOSED) return;
                            int can = (int) Math.min(Math.min(n - off, mss), peerWnd - seqDiff(sndNxt, sndUna));
                            send(Packets.ACK | Packets.PSH, sndNxt, buf, off, can, 0);
                            sndNxt = seqAdd(sndNxt, can);
                            off += can;
                        }
                    }
                }
                synchronized (this) {   // the destination closed its side: FIN to the app
                    while (state == SYN_RCVD) wait(1000);
                    if (state == CLOSED) return;
                    send(Packets.FIN | Packets.ACK, sndNxt, null, 0, 0, 0);
                    sndNxt = seqAdd(sndNxt, 1);
                    finSent = true;
                }
            } catch (IOException e) {
                if (state != CLOSED) reset();
            } catch (InterruptedException e) {
                reset();
            }
        }

        /** App side towards the destination: drains the buffer into the socket, re-opens the window when it drained. */
        private void upLoop() {
            try {
                OutputStream o = sock.getOutputStream();
                while (true) {
                    byte[] d;
                    synchronized (this) {
                        while (up.isEmpty() && state != CLOSED) wait(1000);
                        if (state == CLOSED) return;
                        d = up.poll();
                    }
                    if (d == EOF) {
                        try { sock.shutdownOutput(); } catch (IOException e) { /* already closed */ }
                        synchronized (this) { upDone = true; maybeDone(); }
                        return;
                    }
                    o.write(d);
                    bytesUp += d.length;
                    synchronized (this) {
                        queued -= d.length;
                        // window update once there is room again for at least a few segments
                        if (advertised < 4 * mss && WIN - queued >= WIN / 2 && state == ESTABLISHED) send(Packets.ACK, sndNxt, null, 0, 0, 0);
                    }
                }
            } catch (IOException e) {
                if (state != CLOSED) reset();
            } catch (InterruptedException e) {
                reset();
            }
        }

        /** A segment from the app (TUN reader thread). */
        void packet(Packets.Ip p, byte[] b) {
            last = System.currentTimeMillis();
            int fl = p.flags;
            synchronized (this) {
                if (state == CLOSED) return;
                if ((fl & Packets.RST) != 0) { closeQuiet(); return; }
                if ((fl & Packets.SYN) != 0) {
                    // retransmitted SYN: answer again once connected, ignore while connecting
                    if (state == SYN_RCVD && seqAdd(p.seq, 1) == rcvNxt) send(Packets.SYN | Packets.ACK, iss, null, 0, 0, MSS);
                    return;
                }
                if ((fl & Packets.ACK) == 0) return;
                if (state == CONNECTING) return;
                if (state == SYN_RCVD) {
                    if (p.ack != seqAdd(iss, 1)) { write(Packets.tcp(srv, cli, sport, cport, p.ack, 0, Packets.RST, 0, 0, null, 0, 0)); return; }
                    state = ESTABLISHED;
                    sndUna = p.ack;
                    notifyAll();
                }
                // ACK for what we sent
                long acked = seqDiff(p.ack, sndUna);
                if (acked > 0 && seqDiff(p.ack, sndNxt) <= 0) sndUna = p.ack;
                peerWnd = p.window;
                if (finSent && p.ack == sndNxt) finAcked = true;
                notifyAll();
                // data
                boolean ackNeeded = false;
                int off = p.dataOff, len = p.dataLen;
                boolean fin = (fl & Packets.FIN) != 0;
                if (len > 0 || fin) {
                    long d = seqDiff(rcvNxt, p.seq);   // bytes of this segment we already have
                    if (d < 0) { send(Packets.ACK, sndNxt, null, 0, 0, 0); return; }   // a gap: duplicate ACK, sender retransmits
                    if (d > 0) {
                        if (d >= len + (fin ? 1 : 0)) { send(Packets.ACK, sndNxt, null, 0, 0, 0); return; }   // old retransmission
                        off += (int) Math.min(d, len); len -= (int) Math.min(d, len);
                    }
                    if (len > 0) {
                        if (finRcvd) { closeQuiet(); return; }   // data after FIN: broken peer
                        int take = Math.min(len, WIN - queued);
                        if (take > 0) {
                            byte[] c = new byte[take];
                            System.arraycopy(b, off, c, 0, take);
                            up.add(c);
                            queued += take;
                            rcvNxt = seqAdd(rcvNxt, take);
                            notifyAll();
                        }
                        if (take < len) fin = false;   // the rest comes again (window full); its FIN too
                        ackNeeded = true;
                    }
                    if (fin && !finRcvd) {
                        finRcvd = true;
                        rcvNxt = seqAdd(rcvNxt, 1);
                        up.add(EOF);
                        notifyAll();
                        ackNeeded = true;
                    }
                }
                if (ackNeeded) send(Packets.ACK, sndNxt, null, 0, 0, 0);
                maybeDone();
            }
        }

        /** Both directions closed and our FIN acknowledged: the flow is over. */
        private void maybeDone() {
            if (finRcvd && finSent && finAcked && upDone) closeQuiet();
        }

        /** Ends the flow with a RST to the app (connect refused, socket broken, idle). */
        void reset() {
            synchronized (this) {
                if (state == CLOSED) return;
                write(Packets.tcp(srv, cli, sport, cport, sndNxt, rcvNxt, Packets.RST | Packets.ACK, 0, 0, null, 0, 0));
                closeQuiet();
            }
        }

        private void closeQuiet() {
            state = CLOSED;
            flows.remove(key, this);
            notifyAll();
            closeSock();
        }

        void shut() { synchronized (this) { state = CLOSED; notifyAll(); } closeSock(); }

        private void closeSock() {
            Socket s = sock;
            if (s != null) try { s.close(); } catch (IOException e) { /* closed */ }
        }
    }

    /** For tests: the flows that are open now. */
    ArrayList<String> flowKeys() { return new ArrayList<>(flows.keySet()); }
}
