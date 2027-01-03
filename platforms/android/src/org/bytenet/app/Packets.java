package org.bytenet.app;

/**
 * IPv4 / TCP / UDP packets for the whole-device tunnel (TunBridge): read the fields of a packet from the TUN and build
 * the packets that go back into it, with correct checksums. Plain Java (no Android classes) so the JVM test can use it.
 */
final class Packets {
    static final int FIN = 1, SYN = 2, RST = 4, PSH = 8, ACK = 16;
    static final int PROTO_TCP = 6, PROTO_UDP = 17;
    private static int ipId = 1;

    private Packets() {}

    static int u8(byte[] b, int i) { return b[i] & 0xff; }
    static int u16(byte[] b, int i) { return ((b[i] & 0xff) << 8) | (b[i + 1] & 0xff); }
    static long u32(byte[] b, int i) { return ((long) u16(b, i) << 16) | u16(b, i + 2); }
    static int ip(byte[] b, int i) { return (int) u32(b, i); }

    static void put16(byte[] b, int i, int v) { b[i] = (byte) (v >>> 8); b[i + 1] = (byte) v; }
    static void put32(byte[] b, int i, long v) { put16(b, i, (int) (v >>> 16) & 0xffff); put16(b, i + 2, (int) v & 0xffff); }

    /** Ones' complement sum of 16-bit words (RFC 1071), not yet folded/inverted. */
    static long sum(byte[] b, int off, int len, long acc) {
        int i = off, end = off + len;
        for (; i + 1 < end; i += 2) acc += u16(b, i);
        if (i < end) acc += (b[i] & 0xff) << 8;
        return acc;
    }

    static int fold(long acc) {
        while ((acc >>> 16) != 0) acc = (acc & 0xffff) + (acc >>> 16);
        return (int) (~acc & 0xffff);
    }

    static int checksum(byte[] b, int off, int len) { return fold(sum(b, off, len, 0)); }

    /** Pseudo-header sum for TCP/UDP over IPv4. */
    static long pseudo(int src, int dst, int proto, int len) {
        return ((src >>> 16) & 0xffff) + (src & 0xffff) + ((dst >>> 16) & 0xffff) + (dst & 0xffff) + proto + len;
    }

    static String ipText(int a) { return ((a >>> 24) & 0xff) + "." + ((a >>> 16) & 0xff) + "." + ((a >>> 8) & 0xff) + "." + (a & 0xff); }

    static int parseIp(String s) {
        String[] p = s.split("\\.");
        return (Integer.parseInt(p[0]) << 24) | (Integer.parseInt(p[1]) << 16) | (Integer.parseInt(p[2]) << 8) | Integer.parseInt(p[3]);
    }

    /** A parsed IPv4 packet with a TCP or UDP payload (offsets into the original buffer, nothing copied). */
    static final class Ip {
        int proto, src, dst, ihl, total;
        int sport, dport;
        // TCP
        long seq, ack;
        int flags, window, tcpHeader, mss = -1;
        // payload (TCP or UDP data)
        int dataOff, dataLen;
    }

    /**
     * Parses an IPv4 TCP/UDP packet. Returns null for anything else (IPv6, ICMP, fragments, broken lengths, wrong
     * checksums): those are dropped.
     */
    static Ip parse(byte[] b, int len) {
        if (len < 20 || (b[0] >> 4 & 0xf) != 4) return null;
        Ip p = new Ip();
        p.ihl = (b[0] & 0xf) * 4;
        p.total = u16(b, 2);
        if (p.ihl < 20 || p.total < p.ihl || p.total > len) return null;
        int frag = u16(b, 6);
        if ((frag & 0x2000) != 0 || (frag & 0x1fff) != 0) return null;   // fragment: not carried
        if (checksum(b, 0, p.ihl) != 0) return null;
        p.proto = u8(b, 9);
        p.src = ip(b, 12);
        p.dst = ip(b, 16);
        int t = p.ihl, seg = p.total - p.ihl;
        if (p.proto == PROTO_TCP) {
            if (seg < 20) return null;
            p.sport = u16(b, t);
            p.dport = u16(b, t + 2);
            p.seq = u32(b, t + 4);
            p.ack = u32(b, t + 8);
            p.tcpHeader = (u8(b, t + 12) >> 4) * 4;
            p.flags = u8(b, t + 13);
            p.window = u16(b, t + 14);
            if (p.tcpHeader < 20 || p.tcpHeader > seg) return null;
            if (fold(sum(b, t, seg, pseudo(p.src, p.dst, PROTO_TCP, seg))) != 0) return null;
            for (int i = t + 20; i < t + p.tcpHeader; ) {   // options: only MSS is used
                int k = u8(b, i);
                if (k == 0) break;
                if (k == 1) { i++; continue; }
                if (i + 1 >= t + p.tcpHeader) break;
                int l = u8(b, i + 1);
                if (l < 2) break;
                if (k == 2 && l == 4 && i + 3 < t + p.tcpHeader) p.mss = u16(b, i + 2);
                i += l;
            }
            p.dataOff = t + p.tcpHeader;
            p.dataLen = seg - p.tcpHeader;
            return p;
        }
        if (p.proto == PROTO_UDP) {
            if (seg < 8) return null;
            p.sport = u16(b, t);
            p.dport = u16(b, t + 2);
            int ul = u16(b, t + 4);
            if (ul < 8 || ul > seg) return null;
            if (u16(b, t + 6) != 0 && fold(sum(b, t, ul, pseudo(p.src, p.dst, PROTO_UDP, ul))) != 0) return null;
            p.dataOff = t + 8;
            p.dataLen = ul - 8;
            return p;
        }
        return null;
    }

    private static synchronized int nextId() { ipId = (ipId + 1) & 0xffff; return ipId; }

    private static void ipHeader(byte[] b, int total, int proto, int src, int dst) {
        b[0] = 0x45;
        b[1] = 0;
        put16(b, 2, total);
        put16(b, 4, nextId());
        put16(b, 6, 0x4000);   // don't fragment
        b[8] = 64;
        b[9] = (byte) proto;
        put16(b, 10, 0);
        put32(b, 12, src & 0xffffffffL);
        put32(b, 16, dst & 0xffffffffL);
        put16(b, 10, checksum(b, 0, 20));
    }

    /** IPv4/TCP packet; mss > 0 adds the MSS option (for SYN-ACK). */
    static byte[] tcp(int src, int dst, int sport, int dport, long seq, long ack, int flags, int window, int mss,
                      byte[] data, int off, int len) {
        int th = mss > 0 ? 24 : 20;
        int total = 20 + th + len;
        byte[] b = new byte[total];
        ipHeader(b, total, PROTO_TCP, src, dst);
        put16(b, 20, sport);
        put16(b, 22, dport);
        put32(b, 24, seq & 0xffffffffL);
        put32(b, 28, ack & 0xffffffffL);
        b[32] = (byte) ((th / 4) << 4);
        b[33] = (byte) flags;
        put16(b, 34, Math.max(0, Math.min(window, 0xffff)));
        if (mss > 0) { b[40] = 2; b[41] = 4; put16(b, 42, mss); }
        if (len > 0) System.arraycopy(data, off, b, 20 + th, len);
        put16(b, 36, fold(sum(b, 20, th + len, pseudo(src, dst, PROTO_TCP, th + len))));
        return b;
    }

    static byte[] udp(int src, int dst, int sport, int dport, byte[] data, int off, int len) {
        int total = 28 + len;
        byte[] b = new byte[total];
        ipHeader(b, total, PROTO_UDP, src, dst);
        put16(b, 20, sport);
        put16(b, 22, dport);
        put16(b, 24, 8 + len);
        System.arraycopy(data, off, b, 28, len);
        int c = fold(sum(b, 20, 8 + len, pseudo(src, dst, PROTO_UDP, 8 + len)));
        put16(b, 26, c == 0 ? 0xffff : c);
        return b;
    }
}
