package org.bytenet.app;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import java.security.KeyPairGenerator;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.X509Certificate;
import java.security.spec.ECGenParameterSpec;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * One place per phone in the round reward (owner 15.12.2026 23:39 / 16.12.2026 12:16, byte-mesh mesh/attest.py).
 * The app makes ONE key in the phone's security chip (StrongBox when the phone has one, else the TEE) with the attestation
 * CHALLENGE the node gives it (sha256 of «BYTE-place», network, account: the key belongs to this account, nowhere else).
 * The keystore answers with a certificate chain (the key's certificate with the attestation extension, the maker's
 * intermediates, Google's root); the node checks it itself and spreads it. The key is kept under an alias that carries
 * the challenge: another account or network gets its own key, the same account always the same chain.
 * The key signs the node's beacon messages of every round (PlaceSigner.java): the place lives only while this app runs
 * with this key (audit 16.12.2026 K3). The node takes the chip's attestation certificate (the one that signed this key)
 * as the place, so every key of this chip, from any app or profile, is the same place.
 */
final class PlaceKey {
    static final String ALIAS = "byte-place-";

    static synchronized JSONObject attest(Context ctx, String challengeHex) {
        JSONObject out = new JSONObject();
        try {
            byte[] challenge = hex(challengeHex);
            if (challenge.length < 16) throw new IllegalArgumentException("challenge too short");
            String alias = ALIAS + challengeHex.substring(0, 24);
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            boolean strongbox = Chip.has(ctx.getPackageManager(), "android.hardware.strongbox_keystore");
            String where = null;
            if (!ks.containsAlias(alias)) {
                if (Build.VERSION.SDK_INT < 24) {
                    out.put("error", "Android below 7 has no key attestation");
                    return out;
                }
                Throwable last = null;
                for (boolean sb : strongbox ? new boolean[]{true, false} : new boolean[]{false}) {
                    try {
                        KeyGenParameterSpec.Builder b = new KeyGenParameterSpec.Builder(alias, KeyProperties.PURPOSE_SIGN)
                                .setAlgorithmParameterSpec(new ECGenParameterSpec("secp256r1"))
                                .setDigests(KeyProperties.DIGEST_SHA256)
                                .setAttestationChallenge(challenge);
                        if (sb && Build.VERSION.SDK_INT >= 28) b.setIsStrongBoxBacked(true);
                        KeyPairGenerator g = KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC, "AndroidKeyStore");
                        g.initialize(b.build());
                        g.generateKeyPair();
                        where = sb ? "StrongBox" : "TEE";
                        last = null;
                        break;
                    } catch (Throwable t) {
                        last = t;
                        try { ks.deleteEntry(alias); } catch (Throwable ignored) { }
                    }
                }
                if (last != null) {
                    out.put("error", "the keystore made no attested key: " + last);
                    return out;
                }
            }
            Certificate[] chain = ks.getCertificateChain(alias);
            if (chain == null || chain.length == 0) {
                out.put("error", "the keystore gave no certificate chain");
                return out;
            }
            JSONArray arr = new JSONArray();
            for (Certificate c : chain) arr.put(Base64.encodeToString(c.getEncoded(), Base64.NO_WRAP));
            out.put("chain", arr);
            out.put("where", where == null ? "kept" : where);
            out.put("strongbox", strongbox);
            boolean hasExt = ((X509Certificate) chain[0]).getExtensionValue(Chip.ATTEST_OID) != null;
            out.put("attestation_extension", hasExt);
            out.put("chain_length", chain.length);
        } catch (Throwable t) {
            try { out.put("error", t.toString()); } catch (Throwable ignored) { }
        }
        return out;
    }

    static byte[] hex(String h) {
        if (h == null) return new byte[0];
        int n = h.length() / 2;
        byte[] b = new byte[n];
        for (int i = 0; i < n; i++) b[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
        return b;
    }
}
