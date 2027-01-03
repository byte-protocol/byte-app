package org.bytenet.app;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.hardware.biometrics.BiometricManager;
import android.hardware.biometrics.BiometricPrompt;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.telephony.TelephonyManager;
import android.os.BatteryManager;
import android.os.Build;
import android.os.PowerManager;
import android.util.Log;
import android.os.Bundle;
import android.os.CancellationSignal;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

/**
 * BYTE app for Android: the shared UI (ui/, as an asset) inside the WebView.
 * The UI talks to this shell through window.BYTEHost: node on the device (started by NodeRunner, 127.0.0.1:8480), chip check,
 * fingerprint and chat (same protocol as the desktop app). No page fetch over the phone's own internet any more: the browser
 * only loads through a BYTE gateway (docs/HOSTING.md), the unused BYTEHost.fetch went with audit 6373 G9 (task 3812).
 */
public class MainActivity extends Activity {
    static final String NODE = "http://127.0.0.1:8470";
    WebView web;
    boolean core = true;      // Flavor.isCore: this APK is BYTE Core (node inside) or the BYTE App on top of it
    ChatService chat;         // the nearby beacon; the Core Wallet never shows a chat (ui/flavor.js), the driver still needs it
    PhoneBook pb = new PhoneBook(this);
    Connection vb;
    HotspotManager hm;

    static final int PHONE_MAX_DP = 600;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        UpdateInstaller.cleanup(this);   // install sessions left over from earlier update attempts (task a256)
        // Phones (smallest width under 600 dp) stay upright: the sideways layout never read well on them (owner 30.12.2026);
        // tablets and large screens keep rotating, so the manifest names no orientation
        if (getResources().getConfiguration().smallestScreenWidthDp < PHONE_MAX_DP)
            setRequestedOrientation(android.content.pm.ActivityInfo.SCREEN_ORIENTATION_PORTRAIT);
        // Two APKs from one source (Flavor.java, byte docs/CORE-SPLIT-PLAN.md C4): BYTE Core = node, ways, chip place and the
        // Core Wallet; BYTE App = the full interface on top of the core next to it, with a token of its own (CoreLink.java)
        core = Flavor.isCore(this);
        // the nearby beacon (ChatService) runs in both: the core's hotspot driver needs its name and LAN network, the app its chat
        chat = ChatService.start(this, NodeRunner.anonName(this));   // never the phone model to others (12.12. 07:53)
        if (core) {
            // The phone's own node token exists BEFORE anything looks at the start intent (task eedf): NodeRunner.start made
            // it on its background thread while takeToken ran here, so on the very first start another app could hand us
            // its own "mesh_token" through this exported activity and become the owner token without a question.
            NodeRunner.token(this);   // synchronous: creates and commits the token if the phone has none yet
            NodeRunner.start(this);   // the node of this phone runs inside the core: opening it starts the node (NodeRunner.java)
            NodeKeeper.schedule(this);       // the node comes back after the phone killed it (NodeKeeper.java, release watch run 24)
            NodeKeeper.askExemptOnce(this);  // the battery exemption, once per install (the node runs with the screen off)
            // Link to the mesh node on this device (test: pass the token once as start parameter "mesh_token")
            takeToken(getIntent() == null ? null : getIntent().getStringExtra("mesh_token"));
            hm = HotspotManager.start(this, chat);   // BYTE hotspot: find devices without a router (HotspotManager.java)
            WholeDeviceWatch.attach(this);   // «Whole device over BYTE»: starts ByteVpnService when the node wishes it (asks the VPN consent once)
            PlaceSigner.attach(this);        // the chip signs the node's beacon of every round (place in the round reward, PlaceSigner.java)
        } else {
            CoreLink.start(this);     // pair with the core APK next to us, then sign with the app's own token (X-Byte-App)
        }
        vb = new Connection(this, chat);
        vb.bluetoothResume();   // only if switched on before and already allowed: never asks at start
        takeInvite(getIntent());
        // Remote control of the WebView (Chrome DevTools): a debuggable build always, a release build only with the owner's
        // switch Settings > Advanced > «Developer: WebView debugging» (ui/settings-hub.js -> BYTEHost.setWebDebug). Until
        // audit 6373 G6 (task 3812) it was on whenever USB debugging was on, also for a release build.
        applyWebDebug();
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16, 22, 51));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);   // the UI comes from the assets over app.byte.invalid (below); file:// is never needed (audit 6373)
        // Sound search (ui/sound-search.js) plays its short call without a tap; it only runs while the owner has the Sound way on
        s.setMediaPlaybackRequiresUserGesture(false);
        // Fit the screen: no zoom, no sideways panning, page uses the device width
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setLoadWithOverviewMode(false);
        s.setUseWideViewPort(false);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setHorizontalScrollBarEnabled(false);
        web.setVerticalScrollBarEnabled(false);
        web.setWebViewClient(new WebViewClient() {
            // Security audit 6373 (26.12.2026): the window stays on the app's own origin. Every other top-level
            // navigation (a link of a fetched page, a redirect) is refused: a foreign page in this WebView would get
            // the BYTEHost bridge and with it the owner's token, SMS and calls. Links of pages open through BYTE anyway.
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest rq) {
                Uri u = rq.getUrl();
                if (u != null && "app.byte.invalid".equals(u.getHost())) return false;
                Log.w("BYTE", "navigation refused: " + (u == null ? "?" : u.toString()));
                return true;
            }

            // Serve the UI from the assets under an internal address (like WebViewAssetLoader)
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest rq) {
                Uri u = rq.getUrl();
                if (!"app.byte.invalid".equals(u.getHost())) return null;
                String path = u.getPath() == null || u.getPath().equals("/") ? "/index.html" : u.getPath();
                try {
                    return new WebResourceResponse(mime(path), "UTF-8", getAssets().open("ui" + path));
                } catch (Exception e) {
                    Log.w("BYTE", "missing: ui" + path + " " + e);
                    WebResourceResponse r = new WebResourceResponse("text/plain", "UTF-8", null);
                    r.setStatusCodeAndReasonPhrase(404, "missing");
                    return r;
                }
            }
        });
        web.setWebChromeClient(new LocationChrome(this));
        web.addJavascriptInterface(new Host(), "BYTEHost");
        Diag.note(this, "app", "{\"event\":\"opened\"}");   // diagnosis folder for the owner's tools (Diag.java, docs/DIAGNOSE.md)
        Diag.watch(this, web);
        web.loadUrl("https://app.byte.invalid/index.html");
        // Full screen: use the notch area too; status and navigation bar blend into the app color
        if (Build.VERSION.SDK_INT >= 28) getWindow().getAttributes().layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.rgb(16, 22, 51));
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
        // The insets go on a FrameLayout AROUND the WebView, never on the WebView itself: a WebView does not lay its page
        // out by its padding, so the status bar covered the sidebar logo in landscape and the keyboard covered the chat's
        // message field (phone B 23.12.2026, task 4c8f: innerHeight stayed 752 with the keyboard open, adjustResize had
        // nothing to resize under LAYOUT_FULLSCREEN). The frame shrinks by status bar, navigation bar and keyboard, the page
        // sees the new innerHeight and its fixed bars move up. The frame covers the cutout area, so the page's
        // env(safe-area-inset-*) becomes 0 (WebView reports it only when it fills the whole window): no double spacing.
        android.widget.FrameLayout frame = new android.widget.FrameLayout(this);
        frame.setBackgroundColor(Color.rgb(16, 22, 51));
        frame.addView(web, new android.widget.FrameLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.MATCH_PARENT));
        frame.setOnApplyWindowInsetsListener((v, in) -> {
            int top = in.getSystemWindowInsetTop(), bottom = in.getSystemWindowInsetBottom();
            if (Build.VERSION.SDK_INT >= 30) bottom = Math.max(bottom, in.getInsets(android.view.WindowInsets.Type.ime()).bottom);   // the keyboard, reported apart since Android 11
            v.setPadding(0, top, 0, bottom);
            return in;
        });
        setContentView(frame);
    }

    boolean debuggable() { return (getApplicationInfo().flags & android.content.pm.ApplicationInfo.FLAG_DEBUGGABLE) != 0; }

    /** The owner's switch for Chrome DevTools on the WebView (audit 6373 G6, task 3812): kept in the shell's own
     *  preferences too, so it already holds when the app starts, before the page has loaded its settings. */
    void applyWebDebug() {
        boolean on = getSharedPreferences("diag", MODE_PRIVATE).getBoolean("webdebug", false);
        WebView.setWebContentsDebuggingEnabled(debuggable() || on);
    }

    /** Who started this activity: the package of the calling app, or «the shell (adb)» for `am start` from USB debugging
     *  (the shell comes as com.android.shell, or without a referrer). */
    String callerName() {
        String pkg = null;
        try { Uri r = getReferrer(); if (r != null && "android-app".equals(r.getScheme())) pkg = r.getHost(); } catch (Exception ignored) { }
        if (pkg == null || pkg.isEmpty()) pkg = getCallingPackage();
        if (pkg == null || pkg.isEmpty() || "com.android.shell".equals(pkg)) return "the shell (adb)";
        try {
            CharSequence label = getPackageManager().getApplicationLabel(getPackageManager().getApplicationInfo(pkg, 0));
            return label == null || label.length() == 0 ? pkg : label + " (" + pkg + ")";
        } catch (Exception e) { return pkg; }
    }

    /** Any app can start us with a "mesh_token" (device tests over adb). The phone always has its own token first
     *  (NodeRunner.token in onCreate), so a foreign one is never taken silently: it replaces ours only after the owner
     *  says yes in the dialog (otherwise another app could point the app at its own fake node, or own our node).
     *  Audit 6373 G4 (task 3812): the dialog names who asks (the calling app's label and package, or «the shell (adb)»),
     *  so the owner can tell a device test over adb from an app on the phone; a dismissed dialog refuses. */
    void takeToken(final String tok) {
        if (tok == null || tok.isEmpty()) return;
        final android.content.SharedPreferences p = getSharedPreferences("mesh", MODE_PRIVATE);
        String had = NodeRunner.token(this);   // never empty: made right now if the phone had none
        if (tok.equals(had)) return;
        final String who = callerName();
        Log.w("BYTE", "mesh_token offered by " + who);
        boolean shell = who.startsWith("the shell");
        new android.app.AlertDialog.Builder(this).setTitle("BYTE")
                .setMessage(who + " wants to set a new node key on this phone." + (shell ? "" : " That app would then own the node of this phone.")
                        + "\n\nAccept only if you set up the node yourself just now. Otherwise refuse.")
                .setPositiveButton("Accept", (d, x) -> p.edit().putString("token", tok).apply())
                .setNegativeButton("Refuse", null).show();
    }

    @Override
    protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); takeInvite(i); }

    /** An invitation link byte://add/... that opened the app: the page picks it up (window.BYTEInvite) and fills «Add contact». */
    String invite = "";
    void takeInvite(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"byte".equals(u.getScheme())) return;
        invite = u.toString();
        if (web != null) web.evaluateJavascript("window.BYTEInvite && BYTEInvite.open(" + JSONObject.quote(invite) + ")", null);
    }

    @Override
    protected void onResume() { super.onResume(); Diag.resumed = true; if (web != null) web.onResume(); if (hm != null) { hm.foreground = true; hm.tickAsync(); } }

    @Override
    // WebView.onPause stops layout, painting and the CSS animations while another app is in front (the page sees
    // visibilityState hidden); timers keep running so chats and the node state stay fresh (16.12.2026, task b17c).
    protected void onPause() { super.onPause(); Diag.resumed = false; if (web != null) web.onPause(); if (hm != null) hm.foreground = false; }

    @Override
    protected void onDestroy() { if (core) WholeDeviceWatch.detach(this); super.onDestroy(); }

    /** Android's VPN consent for «Whole device over BYTE» (WholeDeviceWatch); the «Install unknown apps» switch (installUpdate); the file picker (LocationChrome). */
    @Override
    protected void onActivityResult(int code, int result, android.content.Intent data) {
        if (LocationChrome.fileReply(code, result, data)) return;   // a file field of the page (Publish, Files, a picture)
        if (code == CODE_INSTALL_SOURCES) {
            if (UpdateInstaller.allowed(this)) installUpdate();   // allowed now: the update continues, Android asks once more
            else updateResult("Updates stay off until BYTE may install apps (Settings › Apps › BYTE › Install unknown apps).");
            return;
        }
        if (!WholeDeviceWatch.consentReply(code, result)) super.onActivityResult(code, result, data);
    }

    static final int CODE_INSTALL_SOURCES = 4731;

    /** Hands the checked APK to the installer, or first opens the one setting Android needs for that (see Host.installUpdate). */
    void installUpdate() {
        String tok = getSharedPreferences("mesh", MODE_PRIVATE).getString("token", "");
        if (tok.isEmpty()) { updateResult(core ? "Update failed: no node on this phone yet" : "Update failed: this app is not linked to BYTE Core yet"); return; }
        if (!UpdateInstaller.allowed(this)) {
            try {
                startActivityForResult(new Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:" + getPackageName())), CODE_INSTALL_SOURCES);
                updateResult("Allow BYTE to install updates (switch on, once), then come back: the update continues by itself.");
            } catch (Exception e) {
                updateResult("Allow BYTE under Settings › Apps › BYTE › Install unknown apps, then tap Install again.");
            }
            return;
        }
        UpdateInstaller.install(this, tok, BuildVersion.code(this), this::updateResult);
    }

    /** The installer's answer for the page (ui/update.js window.updateResult: toast + the line under the version). */
    void updateResult(String msg) {
        runOnUiThread(() -> { if (web != null) web.evaluateJavascript("window.updateResult&&updateResult(" + JSONObject.quote(msg) + ")", null); });
    }

    /** Reply to the bundled permission request (Connection.java): tell the UI again. */
    @Override
    public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (vb.bluetoothReply(code) && web != null) web.evaluateJavascript("window.__bluetoothReply && window.__bluetoothReply(" + vb.bluetoothState() + ")", null);
        if (hm != null) hm.tickAsync();   // location may just have been allowed: the hotspot search can start
        if (code == Connection.CODE && web != null) web.evaluateJavascript("window.__permissionsReply && window.__permissionsReply(" + vb.permissions() + ")", null);
    }

    /** Back key: the page decides (ui/app.js androidBack): an open sheet closes first, then the page goes back; 0 = nothing
     *  left, Android takes the key. Before, Back always went a page back and a sheet (New chat, Devices) stayed open over the
     *  next page and caught its first tap (phone B 23.12.2026, task 4c8f). */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.androidBack?androidBack():((S.page!=='start')?(goBack(),1):0)", v -> { if ("0".equals(v)) MainActivity.super.onBackPressed(); });
    }

    static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "text/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".svg")) return "image/svg+xml";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".ttf")) return "font/ttf";
        return "application/octet-stream";
    }

    static String http(String method, String url, String body, int timeoutMs) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
            c.setConnectTimeout(timeoutMs);
            c.setReadTimeout(timeoutMs * 2);
            c.setRequestMethod(method);
            c.setRequestProperty("User-Agent", "Mozilla/5.0 BYTE-App Android");
            if (body != null && !body.isEmpty()) {
                c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/json");
                try (OutputStream o = c.getOutputStream()) { o.write(body.getBytes(StandardCharsets.UTF_8)); }
            }
            if (c.getResponseCode() >= 400) return null;
            try (InputStream i = c.getInputStream()) { return read(i, 3_000_000); }
        } catch (Exception e) {
            return null;
        }
    }

    static String read(InputStream i, int max) throws Exception {
        ByteArrayOutputStream a = new ByteArrayOutputStream();
        byte[] p = new byte[16384];
        int n;
        while ((n = i.read(p)) > 0 && a.size() < max) a.write(p, 0, n);
        return a.toString("UTF-8");
    }

    class Host {
        /** State of the node inside the app: off, unpacking, starting, running, failed (+ last log lines). */
        @JavascriptInterface
        public String nodeRun() { return core ? NodeRunner.info(MainActivity.this) : "{\"state\":\"core\"}"; }

        /** Unread messages on the app icon (Badge.java, owner 14.12. 18:15): 0 removes the badge. */
        @JavascriptInterface
        public void badge(int n) { Badge.set(MainActivity.this, n); }
        /** One place per phone (byte-mesh mesh/attest.py): the certificate chain of this phone's place key for the node's challenge. */
        @JavascriptInterface
        public String placeAttest(String challengeHex) { return PlaceKey.attest(MainActivity.this, challengeHex).toString(); }
        /** SHA-256 of the certificate this APK is signed with (hex, lower case). Settings › Updates › Advanced shows it so the
         *  owner can compare it with the publisher's release notes after Google's «App scan recommended» question (0.177). */
        @JavascriptInterface
        public String signingSha256() {
            try {
                android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), android.content.pm.PackageManager.GET_SIGNING_CERTIFICATES);
                android.content.pm.Signature[] sigs = pi.signingInfo.hasMultipleSigners() ? pi.signingInfo.getApkContentsSigners() : pi.signingInfo.getSigningCertificateHistory();
                if (sigs == null || sigs.length == 0) return "";
                return NodeAuth.sha256(sigs[sigs.length - 1].toByteArray());   // the current certificate (the last of the history)
            } catch (Exception e) {
                return "";
            }
        }

        /** The page's ground colour ("rgb(11, 30, 45)") for the system navigation bar: it was fixed to the blue design
         *  #101633, so with another design (Phone C «Current», ground #0B1E2D) a different block stood under the tab bar
         *  (owner 15.12. 17:05). A light ground gets dark navigation buttons. */
        @JavascriptInterface
        public void bars(String css) {
            String[] p = (css == null ? "" : css).replaceAll("[^0-9,]", "").split(",");
            if (p.length < 3) return;
            final int r, g, b;
            try {
                r = Math.min(255, Integer.parseInt(p[0])); g = Math.min(255, Integer.parseInt(p[1])); b = Math.min(255, Integer.parseInt(p[2]));
            } catch (NumberFormatException e) { return; }
            runOnUiThread(() -> {
                getWindow().setNavigationBarColor(Color.rgb(r, g, b));
                if (Build.VERSION.SDK_INT >= 26) {
                    View d = getWindow().getDecorView();
                    int f = d.getSystemUiVisibility();
                    boolean light = 0.299 * r + 0.587 * g + 0.114 * b > 160;
                    d.setSystemUiVisibility(light ? f | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR : f & ~View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
                }
            });
        }

        /** The UI's notes for the diagnosis folder (last search, last page): Diag.java, docs/DIAGNOSE.md. */
        @JavascriptInterface
        public void diag(String key, String json) { Diag.note(MainActivity.this, key, json); }

        @JavascriptInterface
        public String call(String path, String body) {
            return http(body == null || body.isEmpty() ? "GET" : "POST", NODE + path, body, 2500);
        }

        @JavascriptInterface
        public String device() {
            try {
                JSONObject g = new JSONObject();
                g.put("platform", "Android " + Build.VERSION.RELEASE);   // no model (anonymous, 12.12. 07:53)
                g.put("chip", Chip.check(MainActivity.this));
                boolean fingerprint = false;
                if (Build.VERSION.SDK_INT >= 30) {
                    BiometricManager bm = getSystemService(BiometricManager.class);
                    fingerprint = bm != null && bm.canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_STRONG) == BiometricManager.BIOMETRIC_SUCCESS;
                }
                g.put("fingerprint", fingerprint);
                return g.toString();
            } catch (Exception e) {
                return "{\"platform\":\"Android\",\"chip\":{\"kind\":\"?\",\"one_shot\":false,\"attested\":false,\"text\":\"Check failed\"},\"fingerprint\":false}";
            }
        }

        /** Battery for the app's saver (ui/power.js, task 5194): percent, on the charger, Android's own battery saver. */
        @JavascriptInterface
        public String power() {
            try {
                JSONObject m = new JSONObject();
                BatteryManager bm = getSystemService(BatteryManager.class);
                PowerManager pm = getSystemService(PowerManager.class);
                int level = bm == null ? -1 : bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY);
                if (level >= 0) m.put("level", level);
                if (bm != null) m.put("charging", bm.isCharging());
                m.put("system", pm != null && pm.isPowerSaveMode());
                m.put("saver", Saver.on);
                return m.toString();
            } catch (Exception e) {
                return "{\"system\":false}";
            }
        }

        /** The app decided (ui/power.js): the radios of this shell follow (Saver.java). */
        @JavascriptInterface
        public void setSaver(boolean on) { Saver.on = on; }

        /** Settings > Advanced > «Developer: WebView debugging» (ui/settings-hub.js, audit 6373 G6, task 3812): Chrome
         *  DevTools over adb on this release build only while the owner has it on; a debuggable build is always open. */
        @JavascriptInterface
        public void setWebDebug(boolean on) {
            getSharedPreferences("diag", MODE_PRIVATE).edit().putBoolean("webdebug", on).apply();
            runOnUiThread(() -> applyWebDebug());
        }

        /** Cellular situation for the cost guard: home country (SIM), current country, roaming, whether on cellular right now, data saver. */
        @JavascriptInterface
        public String cellular() {
            try {
                JSONObject m = new JSONObject();
                TelephonyManager tm = (TelephonyManager) getSystemService(TELEPHONY_SERVICE);
                m.put("sim", tm == null ? "" : tm.getSimCountryIso().toUpperCase());
                m.put("network", tm == null ? "" : tm.getNetworkCountryIso().toUpperCase());
                m.put("roaming", tm != null && tm.isNetworkRoaming());
                ConnectivityManager cm = getSystemService(ConnectivityManager.class);
                Network n = cm == null ? null : cm.getActiveNetwork();
                NetworkCapabilities c = n == null ? null : cm.getNetworkCapabilities(n);
                m.put("cellular", c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) && !c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI));
                m.put("metered", cm != null && cm.isActiveNetworkMetered());
                m.put("data_saver", cm != null && cm.getRestrictBackgroundStatus() == ConnectivityManager.RESTRICT_BACKGROUND_STATUS_ENABLED);
                return m.toString();
            } catch (Exception e) {
                return "{\"cellular\":false}";
            }
        }

        @JavascriptInterface
        public void fingerprint(final String reason) {
            runOnUiThread(() -> {
                BiometricPrompt.Builder pb = new BiometricPrompt.Builder(MainActivity.this).setTitle("BYTE").setSubtitle(reason);
                if (Build.VERSION.SDK_INT >= 30) {
                    pb.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_STRONG | BiometricManager.Authenticators.DEVICE_CREDENTIAL);
                } else {
                    pb.setDeviceCredentialAllowed(true);
                }
                pb.build().authenticate(new CancellationSignal(), getMainExecutor(), new BiometricPrompt.AuthenticationCallback() {
                    @Override public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult r) { reply(true); }
                    @Override public void onAuthenticationError(int code, CharSequence t) { reply(false); }
                });
            });
        }

        void reply(boolean ok) {
            web.evaluateJavascript("window.__fingerprintReply && window.__fingerprintReply(" + ok + ")", null);
        }

        /** Node on this device (127.0.0.1:8480): signed request, reply only with the node's proof (NodeAuth), else null. */
        @JavascriptInterface
        public String mesh(String path, String body) {
            String tok = getSharedPreferences("mesh", MODE_PRIVATE).getString("token", "");
            try {
                NodeAuth.Reply r = NodeAuth.call(tok, body != null && !body.isEmpty() ? "POST" : "GET", "/api" + path,
                        body != null && !body.isEmpty() ? body.getBytes(StandardCharsets.UTF_8) : null, 3000, 90000, 20_000_000);
                String t = r == null ? null : r.text();
                return remote(path, body, t);
            } catch (Exception e) {
                return remote(path, body, null);
            }
        }

        /** No node on this phone, or it found nothing: a BYTE computer in Bluetooth reach answers the Browser
         *  (read-only: search, names, public sites; NearLookup.java). Its answer carries "via" for the way line. */
        private String remote(String path, String body, String local) {
            if (!NearLookup.seen() || !NearLookup.allowed(path)) return local;
            try {
                if (local != null) {
                    JSONObject l = new JSONObject(local);
                    boolean empty = l.has("error") || (l.has("hits") && l.optJSONArray("hits") != null && l.optJSONArray("hits").length() == 0)
                            || (l.has("suggestions") && l.optJSONArray("suggestions") != null && l.optJSONArray("suggestions").length() == 0)
                            || ("/names/aliases".equals(path) && l.length() == 0);
                    if (!empty) return local;
                }
                String t = NearLookup.ask(path, body, 30000);
                if (t == null) return local;
                if (t.startsWith("{") && !"/shares/read".equals(path)) {
                    JSONObject o = new JSONObject(t);
                    if (!"/names/aliases".equals(path)) o.put("via_bluetooth", NearLookup.via().isEmpty() ? "a BYTE computer" : NearLookup.via());
                    return o.toString();
                }
                return t;
            } catch (Exception e) {
                return local;
            }
        }

        /** {"active","via"}: a BYTE computer nearby answers the Browser over Bluetooth (no node needed on this phone). */
        @JavascriptInterface
        public String bluetoothLookup() {
            try { return new JSONObject().put("active", NearLookup.active()).put("via", NearLookup.via()).toString(); } catch (Exception e) { return "{}"; }
        }

        @JavascriptInterface
        public void meshAsync(final String id, final String path, final String body) {
            new Thread(() -> {
                String r = mesh(path, body);
                String js = "window.__mesh && window.__mesh['" + id.replaceAll("[^a-z0-9]", "") + "'] && window.__mesh['"
                        + id.replaceAll("[^a-z0-9]", "") + "'](" + (r == null ? "null" : JSONObject.quote(r)) + ")";
                runOnUiThread(() -> web.evaluateJavascript(js, null));
            }).start();
        }

        /** Own update channel: the node has checked the signed APK; UpdateInstaller checks again and installs it (see docs/UPDATE.md).
         *  Android lets an app hand over an APK only once the owner allowed it under «Install unknown apps» (one switch, once):
         *  without it the system only said «not allowed to install unknown apps from this source» and the app's Install button
         *  stayed grey (phone A 21.12.2026, task cb9a). So: not allowed yet -> open exactly that setting; back in the app the
         *  update goes on by itself (onActivityResult). */
        @JavascriptInterface
        public void installUpdate() { runOnUiThread(() -> MainActivity.this.installUpdate()); }

        /** The invitation link that opened the app (once). */
        @JavascriptInterface public String pendingInvite() { String t = invite; invite = ""; return t; }
        /** The system share menu (WhatsApp, SMS, mail, ...) with this text: the invitation travels over the friend's own apps. */
        @JavascriptInterface public void share(String text) {
            runOnUiThread(() -> {
                Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                startActivity(Intent.createChooser(i, "Share invitation"));
            });
        }
        /** A BYTE file (the way «USB stick», ui/offline.js) saved as a real file in Downloads, so it can be copied to a stick or a
         *  memory card. Android 10+ (MediaStore, no storage permission); "" = saved, otherwise the reason (the page then shares
         *  the file as text instead). */
        @JavascriptInterface public String saveFile(String name, String b64) {
            if (Build.VERSION.SDK_INT < 29) return "Android 10 or newer needed";
            try {
                byte[] data = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                String safe = name == null ? "message.byte" : name.replaceAll("[^A-Za-z0-9._@-]", "_");
                android.content.ContentValues v = new android.content.ContentValues();
                v.put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, safe);
                v.put(android.provider.MediaStore.MediaColumns.MIME_TYPE, "application/octet-stream");
                v.put(android.provider.MediaStore.MediaColumns.RELATIVE_PATH, android.os.Environment.DIRECTORY_DOWNLOADS);
                Uri u = getContentResolver().insert(android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI, v);
                if (u == null) return "no place in Downloads";
                try (OutputStream o = getContentResolver().openOutputStream(u)) { o.write(data); }
                return "";
            } catch (Exception e) { return String.valueOf(e.getMessage()); }
        }
        @JavascriptInterface public String chatNearby() { return chat.nearby(); }
        @JavascriptInterface public String chatSend(String to, String m) { return chat.send(to, m); }
        @JavascriptInterface public String chatInbox() { return chat.inbox(); }
        @JavascriptInterface public String chatState() { return chat.state(); }
        // The link of this app to the core (CoreLink.java; the core itself answers owner): ui/apps.js, ui/flavor.js
        @JavascriptInterface public String coreLink() { return core ? "{\"state\":\"owner\"}" : CoreLink.info(); }
        @JavascriptInterface public void openCore() { if (!core) CoreLink.openCore(MainActivity.this); }
        @JavascriptInterface public void coreAskAgain() { if (!core) CoreLink.askAgain(MainActivity.this); }
        // Permissions (one designed dialog) and self-test (Connection.java)
        @JavascriptInterface public String permissions() { return vb.permissions(); }
        @JavascriptInterface public void askPermissions() { runOnUiThread(() -> vb.ask()); }
        @JavascriptInterface public String connection() { return vb.connection(); }
    // Bluetooth route: started (and the permissions asked) only when the user first uses it
    @JavascriptInterface public void bluetoothStart() { runOnUiThread(() -> vb.bluetoothStart()); }
    @JavascriptInterface public String bluetoothState() { return vb.bluetoothState(); }
        @JavascriptInterface public String repair() { return vb.repair(); }
        // Ways to connect (Connection.java): device state, own switch per route, system setting
        @JavascriptInterface public String paths() { return vb.paths(); }
        @JavascriptInterface public String setPath(String id, boolean on, long limitMb) { return vb.setPath(id, on, limitMb); }
        @JavascriptInterface public void openPathSettings(String id) { runOnUiThread(() -> vb.openPathSettings(id)); }
        // Contacts by phone number (PhoneBook.java): read, SMS invitation (only after confirmation in the UI), dialer
        @JavascriptInterface public String phoneBook() { return pb.read(); }
        @JavascriptInterface public String smsSend(String number, String text, boolean dryRun) { return pb.sms(number, text, dryRun); }
        @JavascriptInterface public String dial(String number) { return pb.dial(number); }
        // Way «Phone call» (ui/phone-call.js, node /api/phone): place the call on speaker, its state, end it
        @JavascriptInterface public String phoneCall(String number) { return pb.phoneCall(number); }
        @JavascriptInterface public String phoneState() { return pb.phoneState(); }
        @JavascriptInterface public String phoneHangup() { return pb.phoneHangup(); }
        // BYTE hotspot (HotspotManager.java): state, own switch, search now
        // (the app flavor has no hotspot driver: the core next to it drives the ways, the interface asks the node)
        @JavascriptInterface public String hotspot() { return hm == null ? "{\"present\":false}" : hm.json(); }
        @JavascriptInterface public String setHotspot(boolean on) { return hm == null ? "{}" : hm.setEnabled(on); }
        @JavascriptInterface public String setHotspotShare(boolean on) { return hm == null ? "{}" : hm.setShare(on); }   // the own hotspot (Sharing)
        @JavascriptInterface public String hotspotSearch() { return hm == null ? "{}" : hm.search(true); }
        @JavascriptInterface public String hotspotScan() { return hm == null ? "{}" : hm.search(false); }   // automatic: never a permission prompt
    }
}
