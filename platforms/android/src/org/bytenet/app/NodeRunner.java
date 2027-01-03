package org.bytenet.app;

import android.content.Context;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.os.Build;
import android.provider.Settings;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.security.SecureRandom;
import java.util.Map;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The BYTE node inside the app: opening the app starts the node of this phone (byte-mesh mesh.node with the Python that
 * node_runtime.py puts into the APK). No Termux, no PC, no commands (owner 11.12. 23:26), so the phone is a node like
 * the computers and every way carries everything.
 * One device = one node: a node that already answers with our token (still running from before, or a Termux node that
 * got this token with "mesh_token") is used as it is. The node is a child process; the watchdog here restarts it while
 * the app lives. Log: files/node/node.log.
 */
final class NodeRunner {
    static final int APP_PORT = 8480, LINK_PORT = 8481;
    /** A node process that lives but has not answered /api/status for this long is hung and gets restarted (task 7f64:
     *  the phone B's node stood still for 17 minutes on 31.12.2026 while this loop only said «starting»). The node itself
     *  ends with exit 4 after three minutes of a stuck reader (mesh/stall.py); this is the second net under it. */
    static final long HUNG_MS = 90_000, START_MAX_MS = 240_000;
    static final int EXIT_STALL = 4;   // mesh/stall.py EXIT_CODE: the node restarted itself, no backoff
    static volatile String state = "off";
    private static volatile Process proc;
    private static Thread watch;
    private static long launchedAt, lastOk;
    static volatile int selfRestarts, hungRestarts;   // for Diag (node.json) and the owner's tools

    static synchronized void start(Context ctx) {
        if (watch != null) return;
        final Context a = ctx.getApplicationContext();
        watch = new Thread(() -> loop(a), "byte-node");
        watch.setDaemon(true);
        watch.start();
    }

    /** For the interface (BYTEHost.nodeRun): state of the own node and the last log lines when it failed. */
    static String info(Context a) {
        try {
            JSONObject o = new JSONObject();
            o.put("state", state);
            if (state.startsWith("failed")) o.put("log", tail(new File(a.getFilesDir(), "node/node.log"), 1500));
            return o.toString();
        } catch (Exception e) {
            return "{\"state\":\"?\"}";
        }
    }

    private static void loop(Context a) {
        long pause = 2000;
        while (true) {
            try {
                String tok = token(a);
                Diag.node(a, state, new File(a.getFilesDir(), "node/node.log"));   // diag/node.json for the owner's tools (Diag.java)
                BtLinkBridge.start(tok);   // classic Bluetooth as a full link way of this node (mesh/bt_rfcomm.py AppBackend)
                if (ours(tok)) { state = "running"; pause = 2000; lastOk = System.currentTimeMillis(); NodeService.ensure(a); sleep(5000); continue; }   // the core must not be «cached» (NodeService)
                if (proc != null && proc.isAlive()) {   // still starting (Python needs a few seconds on a slow phone) ... or hung
                    long now = System.currentTimeMillis();
                    long silent = lastOk > 0 ? now - lastOk : now - launchedAt;
                    long limit = lastOk > 0 ? HUNG_MS : START_MAX_MS;
                    if (silent > limit) {
                        hungRestarts++;
                        File log = new File(a.getFilesDir(), "node/node.log");
                        note(log, "[app] node hung: alive but no answer on /api/status for " + (silent / 1000) + " s, restarting it (hung restart " + hungRestarts + ")");
                        state = "restarting (hung " + (silent / 1000) + " s)";
                        Diag.node(a, state, log);
                        killNode();
                        lastOk = 0;
                        sleep(1000);
                        continue;
                    }
                    state = lastOk > 0 && silent > 15_000 ? "running (no answer for " + (silent / 1000) + " s)" : "starting";
                    sleep(1000);
                    continue;
                }
                if (proc != null) {
                    int code = proc.exitValue();
                    proc = null;
                    if (code == EXIT_STALL) {   // the node found itself stuck and ended on purpose (mesh/stall.py): straight back
                        selfRestarts++;
                        note(new File(a.getFilesDir(), "node/node.log"), "[app] the node restarted itself (exit 4, stall watch), starting it again (self-restart " + selfRestarts + ")");
                        state = "restarting (stall)";
                        pause = 2000;
                    } else {
                        state = "failed (exit " + code + ")"; sleep(pause); pause = Math.min(pause * 2, 60000);
                    }
                }
                state = "starting";
                lastOk = 0;
                launchedAt = System.currentTimeMillis();
                proc = launch(a, prepare(a, tok));
            } catch (Exception e) {
                state = "failed: " + e.getMessage();
                Log.w("BYTE", "node: " + e);
                Diag.node(a, state, new File(a.getFilesDir(), "node/node.log"));
                sleep(pause);
                pause = Math.min(pause * 2, 60000);
            }
        }
    }

    /** Ends the node process (the hung one): destroyForcibly, then up to 10 s for it to go. */
    private static void killNode() {
        Process p = proc;
        if (p == null) return;
        try {
            p.destroyForcibly();
            for (int i = 0; i < 100 && p.isAlive(); i++) sleep(100);
        } catch (Exception e) {
            Log.w("BYTE", "node: kill " + e);
        }
        proc = null;
    }

    static String token(Context a) {
        SharedPreferences p = a.getSharedPreferences("mesh", Context.MODE_PRIVATE);
        String t = p.getString("token", "");
        if (t.isEmpty()) {
            byte[] r = new byte[32];
            new SecureRandom().nextBytes(r);
            t = NodeAuth.hex(r);
            p.edit().putString("token", t).commit();
        }
        return t;
    }

    /** Our node answers (signed with our token) on 127.0.0.1:8480. */
    private static boolean ours(String tok) {
        NodeAuth.Reply r = NodeAuth.call(tok, "GET", "/api/status", null, 1500, 4000, 1 << 20);
        return r != null && r.code < 400;
    }

    private static String abi(Context a) {
        String d = a.getApplicationInfo().nativeLibraryDir;
        if (d.endsWith("arm64")) return "arm64-v8a";
        if (d.endsWith("arm")) return "armeabi-v7a";
        return Build.SUPPORTED_ABIS[0];
    }

    /** Unpacks Python and the node code once per installed app version, writes the node settings, returns their file. */
    private static File prepare(Context a, String tok) throws Exception {
        File py = new File(a.getFilesDir(), "node-py");
        PackageInfo pi = a.getPackageManager().getPackageInfo(a.getPackageName(), 0);
        String stamp = pi.versionCode + "/" + pi.lastUpdateTime + "/" + abi(a);
        File st = new File(py, "stamp");
        if (!st.exists() || !stamp.equals(new String(readAll(new FileInputStream(st)), "UTF-8"))) {
            state = "unpacking";
            delete(py);
            py.mkdirs();
            copy(a.getAssets().open("node/stdlib.zip"), new File(py, "stdlib.zip"));
            unzip(a.getAssets().open("node/py-" + abi(a) + ".zip"), py);
            unzip(a.getAssets().open("node/mesh.zip"), new File(py, "code"));
            write(st, stamp);
        }
        File dir = new File(a.getFilesDir(), "node");
        File cfg = new File(dir, "config.json");
        dir.mkdirs();
        JSONObject c = cfg.exists() ? new JSONObject(new String(readAll(new FileInputStream(cfg)), "UTF-8")) : first(a);
        c.put("token", tok);   // the app's key is the node's key
        c.put("join_key", new JSONObject(new String(readAll(a.getAssets().open("node/net.json")), "UTF-8")).getString("join_key"));
        c.put("data_dir", new File(dir, "data").getPath());
        c.put("app_port", APP_PORT);
        c.put("platform", "android");   // whole device over BYTE: the app's VpnService is the node's helper (AppHelper)
        write(cfg, c.toString(1));
        return cfg;
    }

    /** Anonymous name of this phone for the chat beacon until the node runs: «BYTE-» + 4 random hex, made once (never the model). */
    static String anonName(Context a) {
        android.content.SharedPreferences p = a.getSharedPreferences("byte", Context.MODE_PRIVATE);
        String n = p.getString("anon_name", null);
        if (n == null) {
            n = String.format("BYTE-%04X", new java.security.SecureRandom().nextInt(0x10000));
            p.edit().putString("anon_name", n).apply();
        }
        return n;
    }

    /** Settings of a new phone node, like a new computer (platforms/desktop/src/node_run.rs new_config): relays 1:1 plus
     *  0 % (owner 11.12. 21:41), cheapest route, listens for neighbours on every network of the phone, Connect on. */
    private static JSONObject first(Context a) throws Exception {
        JSONObject c = new JSONObject();
        c.put("name", "");   // never the phone's name or model (owner 12.12. 07:53): the node takes BYTE-<word><hex> from its key (mesh/anonname.py)
        c.put("listen", new JSONArray().put(new JSONObject().put("kind", "wifi").put("host", "0.0.0.0").put("port", LINK_PORT)));
        c.put("markup", 0);
        c.put("relay_free", false);
        c.put("settings", new JSONObject().put("profile", "cheapest"));
        c.put("max_unpaid", 50000000);
        // Connect is on from the first start: the phone finds the BYTE devices around it by itself (the switches under
        // Connect still decide which ways; Wi-Fi and cable need no permission and are on; mobile data too: the internet
        // is a full way, owner 21.12.2026 18:35, the monthly limit guards the plan, Connection.pathAllowed)
        c.put("nearby", new JSONObject().put("on", true).put("allowed", new JSONArray().put("wifi").put("lan").put("bluetooth").put("mobile")));
        return c;
    }

    private static Process launch(Context a, File cfg) throws Exception {
        File py = new File(a.getFilesDir(), "node-py");
        String lib = a.getApplicationInfo().nativeLibraryDir;
        File log = new File(cfg.getParentFile(), "node.log");
        if (log.length() > 2_000_000) log.delete();
        ProcessBuilder b = new ProcessBuilder(new File(lib, "libbytepy.so").getPath(), "-u", "-m", "mesh.node", "--config", cfg.getPath());
        b.directory(new File(py, "code"));
        Map<String, String> e = b.environment();
        e.put("PYTHONHOME", py.getPath());
        e.put("PYTHONPATH", py + "/stdlib.zip:" + py + "/lib-dynload:" + py + "/site-packages:" + py + "/code");
        e.put("LD_LIBRARY_PATH", lib);
        e.put("HOME", a.getFilesDir().getPath());
        e.put("TMPDIR", a.getCacheDir().getPath());
        e.put("PYTHONUTF8", "1");
        e.put("BYTE_HOST", "android-app");   // mesh/hotspot.py: the app does the hotspot
        e.put("BYTE_BT_APP", String.valueOf(BtLinkBridge.CONTROL_PORT));   // mesh/bt_rfcomm.py: Bluetooth sockets come from the app
        b.redirectErrorStream(true);
        b.redirectOutput(ProcessBuilder.Redirect.appendTo(log));
        Log.i("BYTE", "node: starting " + cfg);
        note(log, "[app] starting the node: " + b.command().get(0) + " (" + abi(a) + ")");
        try {
            return b.start();
        } catch (java.io.IOException ex) {
            // Some phones refuse to run a program out of the app's library folder (the maker's SELinux rules). Second
            // way: the system's dynamic linker loads it like a library and runs it; that is allowed wherever the app may
            // load its own libraries. Both attempts stand in node.log (diag/node.json shows them).
            note(log, "[app] cannot run it (" + ex.getMessage() + "), trying the system linker");
            String linker = abi(a).equals("arm64-v8a") || abi(a).equals("x86_64") ? "/system/bin/linker64" : "/system/bin/linker";
            java.util.List<String> c = new java.util.ArrayList<>(b.command());
            c.add(0, linker);
            b.command(c);
            return b.start();
        }
    }

    /** One line into the node's log (the app's own notes stand next to the node's output). */
    private static void note(File log, String line) {
        try (OutputStream o = new FileOutputStream(log, true)) {
            o.write((new java.text.SimpleDateFormat("HH:mm:ss", java.util.Locale.ROOT).format(new java.util.Date()) + " " + line + "\n").getBytes("UTF-8"));
        } catch (Exception ignored) { }
    }

    // ---------- files ----------
    private static void unzip(InputStream in, File to) throws Exception {
        String root = to.getCanonicalPath() + File.separator;
        try (ZipInputStream z = new ZipInputStream(in)) {
            for (ZipEntry e; (e = z.getNextEntry()) != null; ) {
                File f = new File(to, e.getName());
                if (!f.getCanonicalPath().startsWith(root)) continue;   // no paths out of the folder
                if (e.isDirectory()) { f.mkdirs(); continue; }
                f.getParentFile().mkdirs();
                try (OutputStream o = new FileOutputStream(f)) { pipe(z, o); }
            }
        }
    }

    private static void copy(InputStream in, File to) throws Exception {
        try (InputStream i = in; OutputStream o = new FileOutputStream(to)) { pipe(i, o); }
    }

    private static void pipe(InputStream i, OutputStream o) throws Exception {
        byte[] p = new byte[65536];
        for (int n; (n = i.read(p)) > 0; ) o.write(p, 0, n);
    }

    private static byte[] readAll(InputStream in) throws Exception {
        try (InputStream i = in) {
            ByteArrayOutputStream a = new ByteArrayOutputStream();
            pipe(i, a);
            return a.toByteArray();
        }
    }

    private static void write(File f, String s) throws Exception {
        try (OutputStream o = new FileOutputStream(f)) { o.write(s.getBytes("UTF-8")); }
    }

    private static void delete(File f) {
        File[] k = f.listFiles();
        if (k != null) for (File x : k) delete(x);
        f.delete();
    }

    static String tail(File f, int max) {
        try {
            byte[] b = readAll(new FileInputStream(f));
            return new String(b, Math.max(0, b.length - max), Math.min(max, b.length), "UTF-8");
        } catch (Exception e) {
            return "";
        }
    }

    private static void sleep(long ms) {
        try { Thread.sleep(ms); } catch (InterruptedException ignored) { }
    }
}
