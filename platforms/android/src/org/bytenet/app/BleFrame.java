package org.bytenet.app;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;

/**
 * Framing for the Bluetooth link: one message (a JSON line) = 4 bytes length + UTF-8 text, cut into pieces that fit
 * one GATT write or notification (MTU minus 3). Pure Java so it can be tested on the PC (tools/ble/BleTest.java).
 */
final class BleFrame {
    static final int MAX = 256 * 1024;

    private BleFrame() { }

    static List<byte[]> chunks(String message, int piece) {
        byte[] t = message.getBytes(StandardCharsets.UTF_8);
        if (t.length > MAX) throw new IllegalArgumentException("message too large");
        byte[] all = new byte[4 + t.length];
        all[0] = (byte) (t.length >>> 24); all[1] = (byte) (t.length >>> 16); all[2] = (byte) (t.length >>> 8); all[3] = (byte) t.length;
        System.arraycopy(t, 0, all, 4, t.length);
        List<byte[]> l = new ArrayList<>();
        int p = Math.max(1, piece);
        for (int i = 0; i < all.length; i += p) {
            byte[] c = new byte[Math.min(p, all.length - i)];
            System.arraycopy(all, i, c, 0, c.length);
            l.add(c);
        }
        return l;
    }

    /** Collects pieces until one message is complete. */
    static final class Assembler {
        private final ByteArrayOutputStream buf = new ByteArrayOutputStream();

        /** Returns the message when the last piece arrived, otherwise null. Throws on an impossible length. */
        synchronized String feed(byte[] piece) {
            buf.write(piece, 0, piece.length);
            byte[] b = buf.toByteArray();
            if (b.length < 4) return null;
            long n = ((b[0] & 0xffL) << 24) | ((b[1] & 0xff) << 16) | ((b[2] & 0xff) << 8) | (b[3] & 0xff);
            if (n > MAX) { buf.reset(); throw new IllegalArgumentException("message too large"); }
            if (b.length < 4 + n) return null;
            buf.reset();
            return new String(b, 4, (int) n, StandardCharsets.UTF_8);
        }

        synchronized void reset() { buf.reset(); }
    }
}
