package org.bytenet.app;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.SecureRandom;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The reference app's link to the core on this phone (Flavor.isApp): the core API v1 of byte-mesh (mesh/apps.py,
 * docs/CORE-API.md). The app never holds the owner's token. It asks once to be paired (POST /api/apps/pair with a name,
 * the rights it needs and a secret it made up), the owner allows it in BYTE Core › Settings › Apps, then the app fetches
 * its own token with the secret and signs every request with it, naming itself with X-Byte-App (NodeAuth.appId).
 *
 * Rights asked: everything the full interface uses today (read, pay without a limit, send, settings, the service API);
 * the owner sees exactly that list and may lower it. The app has no special right: any other app asks the same way.
 *
 * State for the interface (BYTEHost.coreLink, ui/flavor.js coreLinkCard): owner (this build is the core itself),
 * no_core (nothing answers on 127.0.0.1:8480), pending (asked, the owner has not answered), linked, declined, revoked.
 */
final class CoreLink {
    static final String NODE = "http://127.0.0.1:8480";
    static volatile String state = "starting";
    static volatile String note = "";
    private static Thread worker;

    static synchronized void start(Context ctx) {
        if (worker != null) return;
        final Context a = ctx.getApplicationContext();
        SharedPreferences p = prefs(a);
        NodeAuth.appId = p.getString("app_id", "");
        if (NodeAuth.appId.isEmpty()) NodeAuth.appId = null;
        worker = new Thread(() -> loop(a), "byte-corelink");
        worker.setDaemon(true);
        worker.start();
    }

    static SharedPreferences prefs(Context a) { return a.getSharedPreferences("mesh", Context.MODE_PRIVATE); }

    static String info() {
        try { return new JSONObject().put("state", state).put("note", note).put("id", NodeAuth.appId == null ? "" : NodeAuth.appId).toString(); }
        catch (Exception e) { return "{\"state\":\"starting\"}"; }
    }

    /** The owner said no, or withdrew: forget the old request and ask again. */
    static void askAgain(Context a) {
        prefs(a).edit().remove("token").remove("app_id").remove("pair_id").remove("pair_secret").apply();
        NodeAuth.appId = null;
        state = "starting";
        synchronized (CoreLink.class) { CoreLink.class.notifyAll(); }
    }

    /** Opens BYTE Core (the owner allows the app there). */
    static void openCore(Context a) {
        try {
            Intent i = a.getPackageManager().getLaunchIntentForPackage(Flavor.CORE_PACKAGE);
            if (i != null) { i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); a.startActivity(i); }
        } catch (Exception e) { Log.w("BYTE", "open core: " + e); }
    }

    static boolean coreInstalled(Context a) {
        try { return a.getPackageManager().getLaunchIntentForPackage(Flavor.CORE_PACKAGE) != null; } catch (Exception e) { return false; }
    }

    private static void loop(Context a) {
        while (true) {
            long wait = 5000;
            try {
                SharedPreferences p = prefs(a);
                String tok = p.getString("token", ""), id = p.getString("app_id", "");
                if (!tok.isEmpty() && !id.isEmpty()) {   // linked: check that the core still knows us
                    NodeAuth.appId = id;
                    NodeAuth.Reply r = NodeAuth.call(tok, "GET", "/api/apps/me", null, 1500, 4000, 1 << 16);
                    if (r == null) { state = reachable() ? "linked" : "no_core"; note = ""; wait = 8000; }
                    else if (r.code == 403) { state = "revoked"; note = ""; p.edit().remove("token").remove("app_id").apply(); NodeAuth.appId = null; wait = 15000; }
                    else { state = "linked"; note = ""; wait = 20000; }
                } else if (!reachable()) {
                    state = coreInstalled(a) ? "no_core" : "no_core";
                    note = coreInstalled(a) ? "BYTE Core is installed but not running: open it once." : "";
                    wait = 4000;
                } else {
                    String pid = p.getString("pair_id", ""), sec = p.getString("pair_secret", "");
                    if (pid.isEmpty()) {   // step 1: ask
                        sec = secret();
                        JSONObject r = post("/api/apps/pair", request(a, sec));
                        if (r != null && r.optString("id", "").length() > 0) {
                            p.edit().putString("pair_id", r.getString("id")).putString("pair_secret", sec).apply();
                            state = "pending"; note = "";
                        } else { state = "error"; note = r == null ? "The core did not answer" : r.optString("error", "pairing failed"); wait = 10000; }
                    } else {   // step 3: collect, or learn the owner's answer
                        JSONObject r = post("/api/apps/pair", new JSONObject().put("id", pid).put("secret", sec));
                        String st = r == null ? "" : r.optString("state", "");
                        if (r != null && r.has("token")) {
                            p.edit().putString("token", r.getString("token")).putString("app_id", pid).remove("pair_id").remove("pair_secret").apply();
                            NodeAuth.appId = pid;
                            state = "linked"; note = "";
                        } else if ("declined".equals(st)) { state = "declined"; note = ""; p.edit().remove("pair_id").remove("pair_secret").apply(); wait = 30000; }
                        else if ("pending".equals(st)) { state = "pending"; note = ""; wait = 3000; }
                        else if ("collected".equals(st) || (r != null && r.has("error"))) {   // token gone (reinstall) or request expired: ask anew
                            p.edit().remove("pair_id").remove("pair_secret").apply(); state = "starting"; wait = 1000;
                        } else { state = "error"; note = "The core did not answer"; wait = 8000; }
                    }
                }
            } catch (Exception e) {
                state = "error"; note = String.valueOf(e.getMessage());
                Log.w("BYTE", "core link: " + e);
                wait = 10000;
            }
            synchronized (CoreLink.class) { try { CoreLink.class.wait(wait); } catch (InterruptedException e) { return; } }
        }
    }

    /** What the reference app asks for: the whole interface of today. The owner sees this list and may lower it. */
    static JSONObject request(Context a, String secret) throws Exception {
        JSONObject rights = new JSONObject()
                .put("read", true)
                .put("pay", new JSONObject().put("on", true).put("per_day", 0).put("per_call", 0))
                .put("send", true)
                .put("kinds", new JSONArray().put("byteapp"))
                .put("settings", true)
                .put("services", true);
        return new JSONObject().put("name", Flavor.appName(a)).put("rights", rights).put("secret", secret);
    }

    static String secret() {
        byte[] r = new byte[24];
        new SecureRandom().nextBytes(r);
        return NodeAuth.hex(r);
    }

    /** Does a node answer on the port at all (no token needed: GET / is the node's own page)? */
    static boolean reachable() {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(NODE + "/api/apps/pair").openConnection();
            c.setConnectTimeout(1200);
            c.setReadTimeout(2500);
            c.setRequestMethod("GET");
            int code = c.getResponseCode();   // 404/405 = a node answers; a closed port throws
            c.disconnect();
            return code > 0;
        } catch (Exception e) {
            return false;
        }
    }

    /** POST without a token (the pairing calls are the one place the core answers without one). */
    static JSONObject post(String path, JSONObject body) {
        try {
            HttpURLConnection c = (HttpURLConnection) new URL(NODE + path).openConnection();
            c.setConnectTimeout(2000);
            c.setReadTimeout(6000);
            c.setRequestMethod("POST");
            c.setDoOutput(true);
            c.setRequestProperty("Content-Type", "application/json");
            try (OutputStream o = c.getOutputStream()) { o.write(body.toString().getBytes(StandardCharsets.UTF_8)); }
            int code = c.getResponseCode();
            InputStream in = code >= 400 ? c.getErrorStream() : c.getInputStream();
            ByteArrayOutputStream a = new ByteArrayOutputStream();
            if (in != null) { byte[] b = new byte[8192]; for (int n; (n = in.read(b)) > 0; ) a.write(b, 0, n); in.close(); }
            String t = a.toString("UTF-8");
            return t.startsWith("{") ? new JSONObject(t) : new JSONObject().put("error", "HTTP " + code);
        } catch (Exception e) {
            return null;
        }
    }
}
