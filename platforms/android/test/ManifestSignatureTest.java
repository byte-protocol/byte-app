package org.bytenet.app;

/**
 * JVM test of the app's own look at a version's signature (ManifestSignature) with the REAL manifest of 0.180 (serial
 * 202612312148, signed by the first publisher on 31.12.2026): valid on a Java with Ed25519 (JDK 17 SunEC), INVALID for a
 * tampered body, a foreign key, a cut or malformed signature, and «not checkable» (null) on a Java without the
 * algorithm, the state of every Android of the lab (task 0d72). Run: platforms/android/test/run.sh
 */
public class ManifestSignatureTest {
    static int failures = 0, passed = 0;

    static final String BODY = "{\"apk_sha256\":\"808a3175757519d694c593b5701b3da1367dea554e98ae17699871f59045d43b\",\"apk_size\":22578356,"
            + "\"apk_url\":\"byte-android-0.180.apk\",\"channel\":\"test\",\"files\":{\"linux\":{\"sha256\":"
            + "\"4771aa52a9a3985d1b0becac820d9cc742ff302f1996495b4a53e0aaeec5f785\",\"size\":6197572,\"url\":\"byte-linux-0.180.zip\"},"
            + "\"linux-armv7\":{\"sha256\":\"37ffd921d44e4259df6d18cf2e7543db39452c6f1afcfc1d60fc72443cfe46d3\",\"size\":5990265,"
            + "\"url\":\"byte-linux-armv7-0.180.zip\"},\"windows\":{\"sha256\":\"7691ca1e0e3266a1d84102473e86eb2c27d23b94690f7fee4c0557e57ae20ab6\","
            + "\"size\":6212940,\"url\":\"byte-windows-0.180.zip\"}},\"issued\":1798750134,\"latest_app\":180,\"min_app\":1,\"min_proto\":1,"
            + "\"serial\":202612312148,\"unsigned\":{\"android\":\"ddb68791fde7c5387483a00982cf78eedd05f8d0b7b46613fa679366fdd93fa7\"}}";
    static final String SIG = "206f49ebe72a797fa5238b9e511db80f29149d4b30650f09017547e1952ba1717420ea2056d20c9a8715ba7c5c3825f1227c39e93fefedd7dfd7fda86378ec0d";
    static final String PUB = "f6c6ab12a8b3080f2518f91f22cfcfd6e810aafbf0c0b8dc937ef63e32e1992a";   // the first publisher (README)

    static void check(boolean ok, String what) {
        if (ok) { passed++; System.out.println("  ok   " + what); }
        else { failures++; System.out.println("  FAIL " + what); }
    }

    static void is(ManifestSignature.Check c, Boolean want, String what) {
        boolean ok = want == null ? c.valid == null : want.equals(c.valid);
        check(ok, what + " -> " + c);
    }

    public static void main(String[] a) {
        boolean jvmHasEd25519;
        try { java.security.Signature.getInstance("Ed25519"); jvmHasEd25519 = true; } catch (Exception e) { jvmHasEd25519 = false; }
        System.out.println("this Java has Ed25519: " + jvmHasEd25519);
        if (jvmHasEd25519) {
            is(ManifestSignature.check(BODY, SIG, PUB), true, "the real 0.180 manifest");
            is(ManifestSignature.check(BODY.replace("\"min_app\":1", "\"min_app\":2"), SIG, PUB), false, "tampered body");
            is(ManifestSignature.check(BODY, SIG, "00" + PUB.substring(2)), false, "another key of the right length");
            is(ManifestSignature.check(BODY, SIG.substring(0, 126) + "00", PUB), false, "last byte of the signature changed");
            is(ManifestSignature.check(BODY, "zz" + SIG.substring(2), PUB), false, "signature not hex");
            check(ManifestSignature.check(BODY, SIG, PUB).why.contains("verified by"), "the reason names the verifier");
        }
        // the form checks need no verifier
        is(ManifestSignature.check(BODY, SIG, PUB.substring(0, 62)), false, "publisher key too short");
        is(ManifestSignature.check(BODY, SIG.substring(0, 100), PUB), false, "signature too short");
        is(ManifestSignature.check(BODY, SIG, null), false, "no publisher key");
        is(ManifestSignature.check(null, SIG, PUB), false, "no body");
        // the Android of today: no Ed25519 in any provider -> not checkable, never «invalid» (measured on four phones, 31.12.2026)
        ManifestSignature.Check none = ManifestSignature.check(BODY, SIG, PUB, "Ed25519-that-no-java-has");
        is(none, null, "a Java without the algorithm");
        check(none.why.contains("NoSuchAlgorithmException") && none.why.contains("the node's check counts"), "the reason says why: " + none.why);
        check(ManifestSignature.check(BODY, SIG, PUB.substring(0, 62), "Ed25519-that-no-java-has").valid == Boolean.FALSE,
                "a malformed key is refused even without a verifier");
        System.out.println(passed + " passed, " + failures + " failed");
        System.exit(failures == 0 ? 0 : 1);
    }
}
