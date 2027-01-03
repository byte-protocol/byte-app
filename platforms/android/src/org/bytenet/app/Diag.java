package org.bytenet.app;

import android.app.Activity;
import android.content.Context;
import android.content.pm.PackageInfo;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;
import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.Locale;
import org.json.JSONObject;
import org.json.JSONTokener;

/**
 * Diagnosis folder of the app, for the owner's own tools (Assistant over the phone's Termux SSH; no USB debugging, no
 * screenshot by hand needed): the app writes what it knows into its own folder on the shared storage,
 * Android/data/org.bytenet.app/files/diag/ (docs/DIAGNOSE.md):
 *   app.json      when the app was opened, version
 *   node.json     state of the node inside the app (NodeRunner: unpacking, starting, running, failed …) and the last
 *                 lines of its log; written only when something changed
 *   search.json   the last ByteSearch (query, number of hits, first titles, way), page.json the last page the Browser
 *                 showed; written by the UI through BYTEHost.diag
 *   shot.png      on request only: a file shot.request in that folder makes the app draw its own screen (the WebView)
 *   text.txt      into shot.png and the visible text into text.txt (checked every 3 s while the app is open), but only
 *                 while USB debugging is on in the phone's developer settings (audit 6373 G5, task 3812): on Android 9/10
 *                 any app with storage permission could drop the request file and read the picture; with debugging off
 *                 the request is deleted and shot.json / text.txt say «debugging off»
 * Only the app's own folder and only the app's own screen; no other app's data. On Android 11 and newer no other app
 * can read that folder (the owner's shell over USB still can), on Android 10 and older apps with storage permission can.
 * The folder stays on the shared storage on purpose: the owner's tools read it over Termux without root.
 */
final class Diag {
    static volatile boolean resumed = false;
    private static File dir;
    private static String lastNode = "";
    private static Handler ui;

    static synchronized File dir(Context a) {
        if (dir == null) {
            File d = null;
            try { d = a.getExternalFilesDir("diag"); } catch (Exception ignored) { }
            if (d == null) d = new File(a.getFilesDir(), "diag");
            d.mkdirs();
            dir = d;
        }
        return dir;
    }

    /** node.json: the node inside the app (NodeRunner); only written when the state or the log changed. */
    static void node(Context a, String state, File log) {
        try {
            stallCopy(a, new File(log.getParentFile(), "data/stall.txt"));
            long len = log.exists() ? log.length() : 0;
            String key = state + "/" + len;
            if (key.equals(lastNode)) return;
            lastNode = key;
            JSONObject o = base(a);
            o.put("state", state);
            o.put("log_bytes", len);
            o.put("log", NodeRunner.tail(log, 4000));
            o.put("hung_restarts", NodeRunner.hungRestarts);   // task 7f64: how often the app restarted a hung node
            o.put("self_restarts", NodeRunner.selfRestarts);   // ... and how often the node ended itself (exit 4, mesh/stall.py)
            o.put("battery_exempt", NodeKeeper.exempt(a));     // release watch run 24: Doze and vendor kills spare the node
            o.put("keeper_runs", NodeKeeper.runs);             // ... and how often the keeper job ran in this process
            o.put("service_age_s", NodeService.ageSeconds());  // release watch run 25: never an hour old (vendor kill)
            o.put("service_renewals", NodeService.renewals);   // ... handovers to the twin service in this process
            write(new File(dir(a), "node.json"), o.toString(1));
        } catch (Exception ignored) { }
    }

    private static long stallSeen;

    /** The node's thread dump (mesh/stall.py writes data/stall.txt when a reader is stuck) copied to the diag folder, so the
     *  owner's tools read it over adb without the node's token; only when the file changed. */
    private static void stallCopy(Context a, File src) {
        try {
            if (!src.exists()) return;
            long m = src.lastModified();
            if (m == stallSeen) return;
            stallSeen = m;
            byte[] b = readAll(new java.io.FileInputStream(src));
            File dst = new File(dir(a), "stall.txt");
            File tmp = new File(dst.getPath() + ".tmp");
            try (java.io.FileOutputStream o = new java.io.FileOutputStream(tmp)) { o.write(b); }
            tmp.renameTo(dst);
        } catch (Exception ignored) { }
    }

    private static byte[] readAll(java.io.InputStream in) throws Exception {
        java.io.ByteArrayOutputStream o = new java.io.ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) o.write(buf, 0, n);
        in.close();
        return o.toByteArray();
    }

    /** From the UI (BYTEHost.diag) or the shell: one small JSON file per key (search, page, app …). */
    static void note(Context a, String key, String json) {
        if (key == null || !key.matches("[a-z][a-z0-9_-]{0,30}")) return;
        try {
            JSONObject o = new JSONObject(json == null || json.isEmpty() ? "{}" : json);
            JSONObject b = base(a);
            for (java.util.Iterator<String> it = b.keys(); it.hasNext(); ) { String k = it.next(); if (!o.has(k)) o.put(k, b.get(k)); }
            write(new File(dir(a), key + ".json"), o.toString(1));
        } catch (Exception ignored) { }
    }

    /** shot.request in the folder -> shot.png (the app's own screen) and text.txt (its visible text). */
    static void watch(final Activity act, final WebView web) {
        if (ui != null) return;
        ui = new Handler(Looper.getMainLooper());
        final Runnable tick = new Runnable() {
            public void run() {
                try {
                    File rq = new File(dir(act), "shot.request");
                    if (rq.exists() && web != null) {
                        rq.delete();
                        if (adbOn(act)) shot(act, web);
                        else refused(act);
                    }
                } catch (Exception ignored) { }
                if (!act.isDestroyed()) ui.postDelayed(this, 3000);
            }
        };
        ui.postDelayed(tick, 3000);
    }

    /** USB debugging on in the developer settings: the owner has opened the phone to a computer, so the screen dump may run. */
    static boolean adbOn(Context a) {
        try { return android.provider.Settings.Global.getInt(a.getContentResolver(), android.provider.Settings.Global.ADB_ENABLED, 0) == 1; }
        catch (Exception e) { return false; }
    }

    /** The request came while USB debugging is off: no picture, the files say why (the owner's tool shows this line). */
    private static void refused(Context a) {
        JSONObject o;
        try { o = base(a); } catch (Exception e) { o = new JSONObject(); }
        try { o.put("error", "debugging off"); } catch (Exception ignored) { }
        try { write(new File(dir(a), "shot.json"), o.toString(1)); } catch (Exception ignored) { }
        try { write(new File(dir(a), "text.txt"), "debugging off"); } catch (Exception ignored) { }
    }

    private static void shot(Activity act, WebView web) {
        final File d = dir(act);
        int w = web.getWidth(), h = web.getHeight();
        JSONObject o;
        try { o = base(act); } catch (Exception e) { o = new JSONObject(); }
        try {
            if (w > 0 && h > 0) {
                Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
                web.draw(new Canvas(b));
                File tmp = new File(d, "shot.png.tmp");
                try (OutputStream s = new FileOutputStream(tmp)) { b.compress(Bitmap.CompressFormat.PNG, 90, s); }
                tmp.renameTo(new File(d, "shot.png"));
                b.recycle();
                o.put("file", "shot.png");
            } else o.put("error", "the app's view has no size yet (not drawn)");
            o.put("width", w).put("height", h).put("resumed", resumed);
        } catch (Exception e) {
            try { o.put("error", String.valueOf(e)); } catch (Exception ignored) { }
        }
        try { write(new File(d, "shot.json"), o.toString(1)); } catch (Exception ignored) { }
        try {
            web.evaluateJavascript("(function(){try{return document.body.innerText}catch(e){return ''}})()", v -> {
                try {
                    Object t = v == null ? "" : new JSONTokener(v).nextValue();
                    write(new File(d, "text.txt"), t == null ? "" : String.valueOf(t));
                } catch (Exception ignored) { }
            });
        } catch (Exception ignored) { }
    }

    private static JSONObject base(Context a) throws Exception {
        JSONObject o = new JSONObject();
        o.put("time", new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.ROOT).format(new Date()));
        try {
            PackageInfo pi = a.getPackageManager().getPackageInfo(a.getPackageName(), 0);
            o.put("version", pi.versionName + " (" + pi.versionCode + ")");
            o.put("installed", new SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.ROOT).format(new Date(pi.lastUpdateTime)));
        } catch (Exception ignored) { }
        return o;
    }

    /** Whole file at once (write next to it, then rename), so a reader never sees a half file. */
    private static synchronized void write(File f, String s) throws Exception {
        File tmp = new File(f.getPath() + ".tmp");
        try (OutputStream o = new FileOutputStream(tmp)) { o.write(s.getBytes("UTF-8")); }
        if (!tmp.renameTo(f)) { f.delete(); tmp.renameTo(f); }
    }
}
