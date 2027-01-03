package org.bytenet.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.FeatureInfo;
import android.content.pm.PackageManager;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import java.nio.charset.StandardCharsets;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.security.spec.ECGenParameterSpec;
import org.json.JSONObject;

/**
 * Chip check (logic from byte/android/measureapp, MeasureActivity): create a one-shot key (maxUsageCount=1) in the Android Keystore,
 * read the attestation, check USAGE_COUNT_LIMIT=1 in hardwareEnforced; the second signature must fail.
 * Only then does a send count offline (single rule). The result is measured once per device and stored.
 */
final class Chip {
    static final String ATTEST_OID = "1.3.6.1.4.1.11129.2.1.17";
    static final int TAG_USAGE_COUNT_LIMIT = 405;

    static synchronized JSONObject check(Context ctx) throws Exception {
        SharedPreferences sp = ctx.getSharedPreferences("chip", Context.MODE_PRIVATE);
        String old = sp.getString("result", null);
        if (old != null) return new JSONObject(old);
        JSONObject r = new JSONObject();
        boolean strongbox = has(ctx.getPackageManager(), "android.hardware.strongbox_keystore");
        JSONObject v = strongbox ? attempt(true) : null;
        if (v == null || !v.optBoolean("one_shot_hw")) v = attempt(false);
        boolean oneShot = v.optBoolean("one_shot_hw") && v.optBoolean("second_fails");
        boolean attested = v.optBoolean("chain_ok") && v.optInt("chain", 0) >= 2;
        r.put("kind", v.optString("location", "none"));
        r.put("one_shot", oneShot);
        r.put("attested", attested);
        r.put("strongbox", strongbox);
        r.put("text", oneShot && attested
                ? v.optString("location") + " with an attested one-shot key. Sent coins count immediately, even offline."
                : v.optBoolean("second_fails")
                    ? v.optString("location") + ": one-shot key limited in software only, not certified by the chip. Sent coins arrive as a cheque."
                    : "No one-shot key in the chip. Sent coins arrive as a cheque.");
        r.put("measurement", v);
        sp.edit().putString("result", r.toString()).apply();
        return r;
    }

    static boolean has(PackageManager pm, String name) {
        for (FeatureInfo fi : pm.getSystemAvailableFeatures()) if (name.equals(fi.name)) return true;
        return false;
    }

    static JSONObject attempt(boolean strongbox) throws Exception {
        JSONObject v = new JSONObject();
        v.put("location", strongbox ? "StrongBox" : "TEE");
        if (Build.VERSION.SDK_INT < 31) {
            v.put("error", "Android below 12 has no one-shot keys");
            return v;
        }
        String alias = "byte-chip-" + System.currentTimeMillis();
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        try {
            KeyGenParameterSpec.Builder sb = new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
                    .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                    .setDigests(KeyProperties.DIGEST_SHA256)
                    .setMaxUsageCount(1)
                    .setAttestationChallenge("BYTE-coin".getBytes(StandardCharsets.UTF_8));
            if (strongbox) sb.setIsStrongBoxBacked(true);
            KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
            g.initialize(sb.build());
            g.generateKeyPair();
        } catch (Throwable t) {
            v.put("error", t.toString());
            return v;
        }
        Certificate[] chain = ks.getCertificateChain(alias);
        v.put("chain", chain == null ? 0 : chain.length);
        boolean ok = chain != null && chain.length > 1;
        for (int i = 0; ok && i + 1 < chain.length; i++) {
            try { chain[i].verify(chain[i + 1].getPublicKey()); } catch (Throwable t) { ok = false; }
        }
        v.put("chain_ok", ok);
        if (chain != null && chain.length > 0) {
            byte[] ext = ((X509Certificate) chain[0]).getExtensionValue(ATTEST_OID);
            if (ext != null) {
                Asn1 kd = Asn1.read(Asn1.read(ext, 0).content(), 0);
                java.util.List<Asn1> f = kd.children();
                Asn1 hw = f.get(7);
                Long lim = null;
                for (Asn1 d : hw.children()) if (d.cls == 2 && d.number == TAG_USAGE_COUNT_LIMIT) lim = d.children().get(0).number();
                v.put("one_shot_hw", lim != null && lim == 1);
                v.put("level", f.get(1).number());
            }
        }
        PrivateKey pk = (PrivateKey) ks.getKey(alias, null);
        byte[] d = "BYTE".getBytes(StandardCharsets.UTF_8);
        boolean first = sign(pk, d), second = sign(pk, d);
        v.put("first_ok", first);
        v.put("second_fails", first && !second);
        try { ks.deleteEntry(alias); } catch (Throwable ignored) { }
        return v;
    }

    static boolean sign(PrivateKey pk, byte[] d) {
        try {
            Signature s = Signature.getInstance("SHA256withECDSA");
            s.initSign(pk);
            s.update(d);
            s.sign();
            return true;
        } catch (Throwable t) {
            return false;
        }
    }

    /** Minimal ASN.1 reader (as in the measurement app). */
    static final class Asn1 {
        int cls, number;
        byte[] buf;
        int start, length, end;

        static Asn1 read(byte[] p, int pos) {
            Asn1 d = new Asn1();
            d.buf = p;
            int b = p[pos++] & 0xff;
            d.cls = b >> 6;
            int n = b & 0x1f;
            if (n == 0x1f) {
                n = 0;
                int x;
                do { x = p[pos++] & 0xff; n = (n << 7) | (x & 0x7f); } while ((x & 0x80) != 0);
            }
            d.number = n;
            int len = p[pos++] & 0xff;
            if ((len & 0x80) != 0) {
                int k = len & 0x7f;
                len = 0;
                for (int i = 0; i < k; i++) len = (len << 8) | (p[pos++] & 0xff);
            }
            d.start = pos;
            d.length = len;
            d.end = pos + len;
            return d;
        }

        byte[] content() {
            byte[] r = new byte[length];
            System.arraycopy(buf, start, r, 0, length);
            return r;
        }

        java.util.List<Asn1> children() {
            java.util.List<Asn1> l = new java.util.ArrayList<>();
            int pos = start;
            while (pos < end) {
                Asn1 k = read(buf, pos);
                l.add(k);
                pos = k.end;
            }
            return l;
        }

        long number() {
            long v = 0;
            for (int i = 0; i < length; i++) v = (v << 8) | (buf[start + i] & 0xff);
            if (length > 0 && (buf[start] & 0x80) != 0) v -= 1L << (8 * length);
            return v;
        }
    }
}
