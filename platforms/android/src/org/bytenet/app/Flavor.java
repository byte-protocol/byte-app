package org.bytenet.app;

import android.content.Context;

/**
 * ONE APK since 0.98 (owner 22.12.2026 15:21, variant A): the standard BYTE app carries everything, node and interface,
 * under the package org.bytenet.app (build.sh BYTE_FLAVOR=full, the default). The core API and the pairing stay inside
 * and open, so a foreign app can dock on later; a store comes later. The two flavors of 0.93-0.97 remain as build options
 * for other publishers (byte docs/CORE-SPLIT-PLAN.md C4, 16.12.2026 17:29):
 *
 *   BYTE Core   package org.bytenet.app      the node (NodeRunner), the ways (hotspot, Bluetooth, VPN), the chip place
 *                                            (PlaceKey/PlaceSigner) and the small Core Wallet interface (ui with
 *                                            window.BYTE_FLAVOR = "core", build.sh BYTE_FLAVOR=core). It keeps the
 *                                            package name every build had, because on phones with remote key provisioning
 *                                            the place counts for this name only (byte-mesh mesh/attest.py APP_PACKAGE).
 *   BYTE App    package org.bytenet.byteapp  the reference app: the full interface, chat, calls, contacts, browser … and
 *                                            NO node of its own. It talks to the core APK next to it over 127.0.0.1:8480
 *                                            with a token of its own (CoreLink.java, core API v1) that the owner allows
 *                                            once under BYTE Core › Settings › Apps. Any other app may do the same.
 *
 * The flavor is the package name: build.sh renames the manifest package for the app flavor (aapt2
 * --rename-manifest-package), so one Java source decides at run time. A build with another id (a fork,
 * BYTE_APP_ID=…) that still wants the node sets BYTE_FLAVOR=core and gets flavor.js = "core" too; the Java side
 * then reads the marker file the build writes (assets/ui/build-flavor.js) instead of the name.
 */
final class Flavor {
    static final String CORE_PACKAGE = "org.bytenet.app";
    private static Boolean core;

    /** Does this APK carry the node and the ways (core), or is it an app on top of the core? */
    static synchronized boolean isCore(Context c) {
        if (core != null) return core;
        if (CORE_PACKAGE.equals(c.getPackageName())) return core = true;
        try {   // a renamed build: the marker build.sh writes decides
            java.io.InputStream in = c.getAssets().open("ui/build-flavor.js");
            byte[] b = new byte[256];
            int n = in.read(b);
            in.close();
            String m = n > 0 ? new String(b, 0, n, "UTF-8") : "";
            return core = m.contains("\"core\"") || m.contains("\"full\"");   // full = node inside too (0.98)
        } catch (Exception e) {
            return core = false;
        }
    }

    static boolean isApp(Context c) { return !isCore(c); }

    /** The name the owner sees in the core's Apps list for this build. */
    static String appName(Context c) {
        CharSequence l = c.getApplicationInfo().loadLabel(c.getPackageManager());
        return l == null || l.length() == 0 ? "BYTE App" : l.toString();
    }
}
