package org.bytenet.app;

import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.Signature;
import java.security.SignatureException;
import java.security.spec.X509EncodedKeySpec;

/**
 * The app's own look at a version's signature (byte-mesh mesh/update.py: Ed25519 over "BYTE-update|" + body, the key in
 * "pub"), pure Java so it runs in the JVM test (platforms/android/test/ManifestSignatureTest.java) and on the phone alike.
 *
 * Three answers, never mixed up (task 0d72, 31.12.2026): the owner's phone said «Update rejected: signature invalid» for
 * a version the node had checked and the publisher had signed correctly; the check of that build turned every exception
 * but NoSuchAlgorithmException into «invalid». Measured the same evening with the real 0.180 manifest on the four phones
 * of the lab (Android 10, 10, 11 and 16, moto g77 included): NONE has Ed25519 in its Java providers (AndroidOpenSSL, BC,
 * HarmonyJSSE: «Ed25519 Signature not available»), so this check can only ever say «cannot check here» on today's
 * Android; the node's check (its own cryptography library, reply proven by NodeAuth) is the one that counts there.
 *   valid == TRUE   a verifier ran and the signature fits the body and the key
 *   valid == FALSE  the key or the signature have the wrong form, a verifier refuses the key, or it ran and said no: nothing is installed
 *   valid == null   this Java has no Ed25519 at all (no provider): the node's check counts alone
 * `why` names the reason in one line for the log and for the owner's screen.
 */
final class ManifestSignature {
    static final String PREFIX = "BYTE-update|";
    static final String ALGORITHM = "Ed25519";
    /** DER head of an Ed25519 SubjectPublicKeyInfo (RFC 8410): SEQUENCE { SEQUENCE { OID 1.3.101.112 }, BIT STRING 0x00 + 32 bytes }. */
    private static final String SPKI_HEAD = "302a300506032b6570032100";

    static final class Check {
        final Boolean valid;
        final String why;
        Check(Boolean valid, String why) { this.valid = valid; this.why = why; }
        public String toString() { return (valid == null ? "not checkable" : valid ? "valid" : "INVALID") + ": " + why; }
    }

    static byte[] hex(String s) {
        if (s == null || s.length() % 2 != 0) throw new IllegalArgumentException("odd hex length");
        byte[] r = new byte[s.length() / 2];
        for (int i = 0; i < r.length; i++) r[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16);
        return r;
    }

    static Check check(String body, String sigHex, String pub) { return check(body, sigHex, pub, ALGORITHM); }

    /** `algorithm` is a parameter only for the test (an algorithm no JVM has = the Android without Ed25519). */
    static Check check(String body, String sigHex, String pub, String algorithm) {
        if (body == null) return new Check(false, "no body");
        if (pub == null || pub.length() != 64) return new Check(false, "publisher key is not 32 bytes of hex");
        if (sigHex == null || sigHex.length() != 128) return new Check(false, "signature is not 64 bytes of hex");
        byte[] spki = new byte[12 + 32], sig, msg;
        try {
            System.arraycopy(hex(SPKI_HEAD), 0, spki, 0, 12);
            System.arraycopy(hex(pub), 0, spki, 12, 32);
            sig = hex(sigHex);
            msg = (PREFIX + body).getBytes("UTF-8");
        } catch (Exception e) {
            return new Check(false, "key or signature is not hex: " + e.getMessage());
        }
        Signature s;
        KeyFactory kf;
        try {
            s = Signature.getInstance(algorithm);
            kf = KeyFactory.getInstance(algorithm);
        } catch (Exception e) {   // NoSuchAlgorithmException: every Android of the lab up to 16 (31.12.2026)
            return new Check(null, "no " + algorithm + " check in this Java (" + e.getClass().getSimpleName() + ": " + e.getMessage()
                    + "); the node's check counts");
        }
        try {
            PublicKey k = kf.generatePublic(new X509EncodedKeySpec(spki));
            s.initVerify(k);
            s.update(msg);
        } catch (Exception e) {   // a verifier exists and refuses the key: the key is no Ed25519 key, nothing is installed
            return new Check(false, "publisher key is not a valid " + algorithm + " key (" + e.getClass().getSimpleName() + ": " + e.getMessage() + ")");
        }
        try {
            boolean ok = s.verify(sig);
            return new Check(ok, ok ? algorithm + " signature verified by " + s.getProvider().getName()
                    : algorithm + " signature does not fit the body and the publisher key (" + s.getProvider().getName() + ")");
        } catch (SignatureException e) {   // a verifier ran and could not even read the signature: that is a bad signature
            return new Check(false, "signature unreadable for " + s.getProvider().getName() + ": " + e.getMessage());
        }
    }
}
