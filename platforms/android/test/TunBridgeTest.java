package org.bytenet.app;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

/**
 * JVM test of the whole-device tunnel without a phone: packet parser/builder and checksums, then TunBridge against a
 * fake SOCKS5 server on localhost (TCP handshake, data both ways, FIN, refused connect -> RST, unknown flow -> RST,
 * window-limited large download, DNS over TCP, dropped UDP/IPv6). Run: platforms/android/test/run.sh
 */
public class TunBridgeTest {
    static int failures = 0, passed = 0;
    static final int APP = Packets.parseIp("10.0.0.33"), WEB = Packets.parseIp("93.184.216.34"), DNS = Packets.parseIp("10.0.0.1");
    static final List<String> targets = Collections.synchronizedList(new ArrayList<>());

    static void check(boolean ok, String what) {
        if (ok) { passed++; System.out.println("  ok   " + what); }
        else { failures++; System.out.println("  FAIL " + what); }
    }

    /** The TUN as the bridge sees it: every write is one packet. */
    static final class Tun extends OutputStream {
        final LinkedBlockingQueue<byte[]> q = new LinkedBlockingQueue<>();
        @Override public void write(int b) { throw new UnsupportedOperationException("one packet per write"); }
        @Override public void write(byte[] b, int off, int len) { byte[] c = new byte[len]; System.arraycopy(b, off, c, 0, len); q.add(c); }
        Packets.Ip next(long ms) throws InterruptedException {
            byte[] b = q.poll(ms, TimeUnit.MILLISECONDS);
            if (b == null) return null;
            Packets.Ip p = Packets.parse(b, b.length);   // parse() checks IP and TCP/UDP checksums
            if (p == null) throw new AssertionError("bridge wrote a packet that does not parse / bad checksum");
            last = b;
            return p;
        }
        byte[] last;
    }

    // ------------------------------------------------------------- fake SOCKS5 server (the node's entry)

    static int startSocks() throws IOException {
        ServerSocket ss = new ServerSocket(0, 50, java.net.InetAddress.getByName("127.0.0.1"));
        Thread t = new Thread(() -> {
            while (true) {
                try {
                    Socket c = ss.accept();
                    new Thread(() -> serve(c)).start();
                } catch (IOException e) { return; }
            }
        });
        t.setDaemon(true);
        t.start();
        return ss.getLocalPort();
    }

    static void serve(Socket c) {
        try {
            InputStream in = c.getInputStream();
            OutputStream o = c.getOutputStream();
            byte[] g = TunBridge.readFully(in, 2);
            TunBridge.readFully(in, g[1]);
            o.write(new byte[]{5, 0});
            byte[] h = TunBridge.readFully(in, 4);
            if (h[1] != 1 || h[3] != 1) { o.write(new byte[]{5, 7, 0, 1, 0, 0, 0, 0, 0, 0}); c.close(); return; }
            byte[] a = TunBridge.readFully(in, 6);
            int ip = Packets.ip(a, 0), port = Packets.u16(a, 4);
            targets.add(Packets.ipText(ip) + ":" + port);
            if (port == 81) { o.write(new byte[]{5, 5, 0, 1, 0, 0, 0, 0, 0, 0}); c.close(); return; }   // connection refused
            o.write(new byte[]{5, 0, 0, 1, 0, 0, 0, 0, 0, 0});
            if (port == 53) {
                int n = Packets.u16(TunBridge.readFully(in, 2), 0);
                byte[] q = TunBridge.readFully(in, n);
                byte[] r = new byte[n + 6];
                System.arraycopy(q, 0, r, 0, n);
                r[2] |= (byte) 0x80;
                System.arraycopy("ANSWER".getBytes(StandardCharsets.US_ASCII), 0, r, n, 6);
                byte[] m = new byte[r.length + 2];
                Packets.put16(m, 0, r.length);
                System.arraycopy(r, 0, m, 2, r.length);
                o.write(m);
                c.close();
                return;
            }
            if (port == 82) {   // big download: 200 000 bytes after the request, then close
                in.read(new byte[100]);
                byte[] big = new byte[200_000];
                for (int i = 0; i < big.length; i++) big[i] = (byte) (i * 7 + i / 1000);
                o.write(big);
                c.close();
                return;
            }
            byte[] b = new byte[4096];   // port 80: echo in upper case until the app closes, then close too
            for (int n; (n = in.read(b)) > 0; ) o.write(new String(b, 0, n, StandardCharsets.US_ASCII).toUpperCase().getBytes(StandardCharsets.US_ASCII));
            c.close();
        } catch (IOException e) {
            try { c.close(); } catch (IOException x) { /* closed */ }
        }
    }

    static byte[] seg(int sport, int dport, long seq, long ack, int flags, int wnd, int mss, byte[] d) {
        return Packets.tcp(APP, WEB, sport, dport, seq, ack, flags, wnd, mss, d, 0, d == null ? 0 : d.length);
    }

    static void feed(TunBridge br, byte[] pkt) { br.handle(pkt, pkt.length); }

    // ------------------------------------------------------------- tests

    static void packets() {
        System.out.println("packets");
        // RFC 1071 / Wikipedia example IPv4 header, checksum b861
        byte[] h = {0x45, 0x00, 0x00, 0x73, 0x00, 0x00, 0x40, 0x00, 0x40, 0x11, 0x00, 0x00, (byte) 0xc0, (byte) 0xa8, 0x00, 0x01, (byte) 0xc0, (byte) 0xa8, 0x00, (byte) 0xc7};
        check(Packets.checksum(h, 0, 20) == 0xb861, "IPv4 header checksum of the known example = b861");
        byte[] odd = {0x01, 0x02, 0x03};
        check(Packets.checksum(odd, 0, 3) == (~(0x0102 + 0x0300) & 0xffff), "odd length is padded with zero");
        byte[] data = "hello".getBytes(StandardCharsets.US_ASCII);
        byte[] t = Packets.tcp(APP, WEB, 40000, 80, 0xfffffff0L, 12345, Packets.ACK | Packets.PSH, 1000, 0, data, 0, data.length);
        Packets.Ip p = Packets.parse(t, t.length);
        check(p != null && p.proto == 6 && p.src == APP && p.dst == WEB && p.sport == 40000 && p.dport == 80, "TCP packet parses back (addresses, ports)");
        check(p != null && p.seq == 0xfffffff0L && p.ack == 12345 && p.flags == (Packets.ACK | Packets.PSH) && p.window == 1000, "TCP seq/ack/flags/window");
        check(p != null && p.dataLen == 5 && new String(t, p.dataOff, p.dataLen, StandardCharsets.US_ASCII).equals("hello"), "TCP payload");
        byte[] s = Packets.tcp(APP, WEB, 1, 2, 7, 0, Packets.SYN, 65535, 1400, null, 0, 0);
        Packets.Ip ps = Packets.parse(s, s.length);
        check(ps != null && ps.mss == 1400 && ps.tcpHeader == 24, "MSS option written and read");
        t[44] ^= 1;
        check(Packets.parse(t, t.length) == null, "corrupted TCP payload is rejected (checksum)");
        byte[] u = Packets.udp(DNS, APP, 53, 5000, data, 0, data.length);
        Packets.Ip pu = Packets.parse(u, u.length);
        check(pu != null && pu.proto == 17 && pu.sport == 53 && pu.dport == 5000 && pu.dataLen == 5, "UDP packet parses back");
        byte[] v6 = new byte[60];
        v6[0] = 0x60;
        check(Packets.parse(v6, v6.length) == null, "IPv6 is not parsed (dropped)");
        byte[] frag = Packets.udp(APP, DNS, 5000, 53, data, 0, data.length);
        frag[6] |= 0x20; Packets.put16(frag, 10, 0); Packets.put16(frag, 10, Packets.checksum(frag, 0, 20));
        check(Packets.parse(frag, frag.length) == null, "IPv4 fragment is dropped");
        check(TunBridge.seqDiff(5, 0xfffffffbL) == 10 && TunBridge.seqAdd(0xffffffffL, 2) == 1, "sequence numbers wrap");
    }

    static void handshakeAndEcho(int socks) throws Exception {
        System.out.println("tcp handshake + echo + close");
        Tun tun = new Tun();
        TunBridge br = new TunBridge(tun, "127.0.0.1", socks, null);
        long cseq = 1000;
        feed(br, seg(40000, 80, cseq, 0, Packets.SYN, 64240, 1460, null));
        Packets.Ip sa = tun.next(3000);
        check(sa != null && sa.flags == (Packets.SYN | Packets.ACK) && sa.ack == cseq + 1, "SYN -> SYN-ACK acks the SYN");
        check(sa != null && sa.src == WEB && sa.dst == APP && sa.sport == 80 && sa.dport == 40000 && sa.mss == TunBridge.MSS, "SYN-ACK from the destination, with our MSS");
        check(targets.contains("93.184.216.34:80"), "SOCKS CONNECT went to the destination 93.184.216.34:80");
        long sseq = TunBridge.seqAdd(sa.seq, 1);
        cseq++;
        feed(br, seg(40000, 80, cseq, sseq, Packets.ACK, 64240, 0, null));
        byte[] hello = "hello byte".getBytes(StandardCharsets.US_ASCII);
        feed(br, seg(40000, 80, cseq, sseq, Packets.ACK | Packets.PSH, 64240, 0, hello));
        cseq += hello.length;
        Packets.Ip a = tun.next(3000);
        check(a != null && a.flags == Packets.ACK && a.ack == cseq && a.dataLen == 0, "data is acknowledged");
        Packets.Ip d = tun.next(3000);
        String got = d == null ? null : new String(tun.last, d.dataOff, d.dataLen, StandardCharsets.US_ASCII);
        check("HELLO BYTE".equals(got) && d.seq == sseq, "reply of the destination arrives in the TUN in order: " + got);
        sseq = TunBridge.seqAdd(sseq, d == null ? 0 : d.dataLen);
        feed(br, seg(40000, 80, cseq, sseq, Packets.ACK, 64240, 0, null));
        // duplicate of the data: must only be acknowledged again, not sent twice
        feed(br, seg(40000, 80, cseq - hello.length, sseq, Packets.ACK | Packets.PSH, 64240, 0, hello));
        Packets.Ip dup = tun.next(3000);
        check(dup != null && dup.ack == cseq && dup.dataLen == 0, "retransmitted data -> duplicate ACK only");
        check(tun.next(300) == null, "no second echo for the retransmission");
        // segment after a gap: dropped with a duplicate ACK
        feed(br, seg(40000, 80, cseq + 100, sseq, Packets.ACK | Packets.PSH, 64240, 0, hello));
        Packets.Ip gap = tun.next(3000);
        check(gap != null && gap.ack == cseq && gap.dataLen == 0, "out-of-order segment -> duplicate ACK with the expected seq");
        // close: app FIN -> ACK, echo server closes -> FIN from the bridge -> app ACKs -> flow gone
        feed(br, seg(40000, 80, cseq, sseq, Packets.ACK | Packets.FIN, 64240, 0, null));
        cseq++;
        Packets.Ip fa = tun.next(3000);
        check(fa != null && fa.ack == cseq && (fa.flags & Packets.ACK) != 0, "app FIN is acknowledged");
        Packets.Ip fin = tun.next(3000);
        check(fin != null && (fin.flags & Packets.FIN) != 0 && fin.seq == sseq, "destination closed -> FIN into the TUN");
        feed(br, seg(40000, 80, cseq, TunBridge.seqAdd(sseq, 1), Packets.ACK, 64240, 0, null));
        Thread.sleep(200);
        check(br.flows() == 0, "flow removed after both FINs");
        br.close();
    }

    static void refusedAndUnknown(int socks) throws Exception {
        System.out.println("refused connect, unknown flow, limits");
        Tun tun = new Tun();
        TunBridge br = new TunBridge(tun, "127.0.0.1", socks, null);
        feed(br, seg(40001, 81, 5000, 0, Packets.SYN, 64240, 1460, null));
        Packets.Ip r = tun.next(3000);
        check(r != null && (r.flags & Packets.RST) != 0 && r.ack == 5001, "node refuses the CONNECT -> RST that acks the SYN");
        Thread.sleep(100);
        check(br.flows() == 0, "refused flow is removed");
        feed(br, seg(40002, 80, 7000, 4242, Packets.ACK, 64240, 0, "x".getBytes(StandardCharsets.US_ASCII)));
        Packets.Ip u = tun.next(3000);
        check(u != null && u.flags == Packets.RST && u.seq == 4242, "segment of an unknown connection -> RST with seq = its ACK");
        byte[] other = Packets.udp(APP, WEB, 5000, 443, new byte[20], 0, 20);
        feed(br, other);
        check(tun.next(300) == null, "UDP to another port (QUIC) is dropped, nothing sent");
        byte[] v6 = new byte[60]; v6[0] = 0x60;
        feed(br, v6);
        check(tun.next(200) == null, "IPv6 packet is dropped");
        br.close();
    }

    static void bigDownload(int socks) throws Exception {
        System.out.println("window-limited download of 200 000 bytes");
        Tun tun = new Tun();
        TunBridge br = new TunBridge(tun, "127.0.0.1", socks, null);
        long cseq = 90000;
        feed(br, seg(40003, 82, cseq, 0, Packets.SYN, 64240, 1460, null));
        Packets.Ip sa = tun.next(3000);
        long expect = TunBridge.seqAdd(sa.seq, 1), sseq0 = expect;
        cseq++;
        final int wnd = 8000;   // small app window: the bridge must stop and wait for ACKs
        feed(br, seg(40003, 82, cseq, expect, Packets.ACK, wnd, 0, null));
        feed(br, seg(40003, 82, cseq, expect, Packets.ACK | Packets.PSH, wnd, 0, "GET".getBytes(StandardCharsets.US_ASCII)));
        cseq += 3;
        ByteArrayOutputStream got = new ByteArrayOutputStream();
        long acked = expect;
        boolean inWindow = true, inOrder = true, fin = false;
        int maxSeg = 0;
        while (!fin) {
            Packets.Ip p = tun.next(3000);
            if (p == null) break;
            if (p.dataLen > 0) {
                if (p.seq != expect) inOrder = false;
                if (TunBridge.seqDiff(TunBridge.seqAdd(p.seq, p.dataLen), acked) > wnd) inWindow = false;
                maxSeg = Math.max(maxSeg, p.dataLen);
                got.write(tun.last, p.dataOff, p.dataLen);
                expect = TunBridge.seqAdd(expect, p.dataLen);
            }
            if ((p.flags & Packets.FIN) != 0) { fin = true; expect = TunBridge.seqAdd(expect, 1); }
            // ACK only every few packets, like a lazy receiver
            if (TunBridge.seqDiff(expect, acked) >= wnd / 2 || fin) {
                acked = expect;
                feed(br, seg(40003, 82, cseq, acked, Packets.ACK, wnd, 0, null));
            }
        }
        byte[] g = got.toByteArray();
        boolean same = g.length == 200_000;
        for (int i = 0; same && i < g.length; i++) if (g[i] != (byte) (i * 7 + i / 1000)) same = false;
        check(same, "all 200 000 bytes arrived, identical (" + g.length + ")");
        check(inOrder, "segments in order");
        check(inWindow, "never more in flight than the app's window (" + wnd + ")");
        check(maxSeg <= 1460, "segments not larger than the app's MSS (" + maxSeg + ")");
        check(fin && TunBridge.seqDiff(expect, sseq0) == 200_001, "FIN after the last byte");
        feed(br, seg(40003, 82, cseq, expect, Packets.ACK | Packets.FIN, wnd, 0, null));
        Thread.sleep(300);
        check(br.flows() == 0, "flow removed");
        br.close();
    }

    static void dns(int socks) throws Exception {
        System.out.println("dns over the SOCKS entry");
        Tun tun = new Tun();
        TunBridge br = new TunBridge(tun, "127.0.0.1", socks, null);
        byte[] q = {0x12, 0x34, 0x01, 0x00, 0, 1, 0, 0, 0, 0, 0, 0, 3, 'b', 'y', 't', 0, 0, 1, 0, 1};
        feed(br, Packets.udp(APP, DNS, 5353, 53, q, 0, q.length));
        Packets.Ip r = tun.next(3000);
        check(r != null && r.proto == 17 && r.src == DNS && r.dst == APP && r.sport == 53 && r.dport == 5353, "UDP reply from 10.0.0.1:53 to the asking port");
        check(r != null && r.dataLen == q.length + 6 && tun.last[r.dataOff] == 0x12 && tun.last[r.dataOff + 1] == 0x34
                && (tun.last[r.dataOff + 2] & 0x80) != 0, "reply is the resolver's answer (same id, QR bit)");
        check(targets.contains("1.1.1.1:53"), "query went as TCP through SOCKS to 1.1.1.1:53");
        br.close();
    }

    public static void main(String[] a) throws Exception {
        int socks = startSocks();
        packets();
        handshakeAndEcho(socks);
        refusedAndUnknown(socks);
        bigDownload(socks);
        dns(socks);
        System.out.println(passed + " passed, " + failures + " failed");
        System.exit(failures == 0 ? 0 : 1);
    }
}
