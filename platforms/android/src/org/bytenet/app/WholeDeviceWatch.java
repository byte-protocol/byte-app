package org.bytenet.app;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.VpnService;
import android.util.Log;
import org.json.JSONObject;

/**
 * Watches the node's wish for «Whole device over BYTE» (GET /api/whole_device, field helper_wish) while the app runs,
 * and starts ByteVpnService when it turns on. Android's VPN consent (VpnService.prepare) is asked from the activity the
 * first time; after that the service starts without a dialog. Each wish (its "t") is acted on once, so a switch-off by
 * the service itself (not confirmed, node gone) is not undone by the next poll. Once on, the service keeps its own lease.
 */
final class WholeDeviceWatch {
    static final int CODE_VPN = 4730;
    private static WholeDeviceWatch instance;

    private final Context app;
    private volatile Activity activity;
    private double handledT = -1;
    private JSONObject pending;
    private long pendingSeen;

    private WholeDeviceWatch(Context app) { this.app = app; }

    /** From MainActivity.onCreate: one watch per process, the newest activity is used for the consent dialog. */
    static synchronized void attach(Activity a) {
        if (instance == null) {
            instance = new WholeDeviceWatch(a.getApplicationContext());
            Thread t = new Thread(instance::loop, "byte-whole-watch");
            t.setDaemon(true);
            t.start();
        }
        instance.activity = a;
    }

    static synchronized void detach(Activity a) { if (instance != null && instance.activity == a) instance.activity = null; }

    /** From MainActivity.onActivityResult. Returns true when it was the VPN consent. */
    static boolean consentReply(int code, int result) {
        if (code != CODE_VPN || instance == null) return false;
        final WholeDeviceWatch w = instance;
        new Thread(() -> {
            JSONObject wish;
            long seen;
            synchronized (w) { wish = w.pending; seen = w.pendingSeen; w.pending = null; }
            if (wish == null) return;
            if (result == Activity.RESULT_OK) w.startService(wish, seen);
            else offLater(w.app, seen, "the VPN permission was not given", "VPN permission denied");
        }, "byte-whole-consent").start();
        return true;
    }

    private void loop() {
        while (true) {
            try {
                Thread.sleep(ByteVpnService.running != null ? 3000 : 1500);
                if (ByteVpnService.running != null || ByteVpnService.token(app).isEmpty()) continue;
                String s = NodeAuth.json(ByteVpnService.token(app), "/api/whole_device", null, 1500, 3000, 1_000_000);
                if (s == null) continue;
                JSONObject w = new JSONObject(s).optJSONObject("helper_wish");
                if (w == null || !w.optBoolean("on")) continue;
                double t = w.optDouble("t", 0);
                if (t == handledT) continue;
                handledT = t;
                long seen = System.currentTimeMillis();
                Intent consent = VpnService.prepare(app);
                if (consent == null) { startService(w, seen); continue; }
                Activity a = activity;
                if (a == null) {
                    offLater(app, seen, "open the BYTE app once to allow the VPN", "VPN permission missing");
                    continue;
                }
                synchronized (this) { pending = w; pendingSeen = seen; }
                ByteVpnService.report(app, "starting", "waiting for the Android VPN permission", null);
                a.runOnUiThread(() -> {
                    try { a.startActivityForResult(consent, CODE_VPN); }
                    catch (Exception e) { consentReply(CODE_VPN, Activity.RESULT_CANCELED); }
                });
            } catch (InterruptedException e) {
                return;
            } catch (Exception e) {
                Log.w(ByteVpnService.TAG, "watch: " + e);
            }
        }
    }

    /** The node only counts an "off" that comes a few seconds after its switch-on (whole_device.py _lease_loop): wait for that. */
    static void offLater(Context c, long seen, String reason, String error) {
        long wait = seen + 4000 - System.currentTimeMillis();
        if (wait > 0) try { Thread.sleep(wait); } catch (InterruptedException e) { /* report now */ }
        ByteVpnService.report(c, "off", reason, error);
    }

    private void startService(JSONObject w, long seen) {
        try {
            Intent i = new Intent(app, ByteVpnService.class).setAction(ByteVpnService.START)
                    .putExtra("port", w.optInt("port", 0)).putExtra("t", w.optDouble("t", 0))
                    .putExtra("confirm_s", w.optInt("confirm_s", 0)).putExtra("seen", seen);
            app.startService(i);
        } catch (Exception e) {   // Android refuses background starts: the app has to be open
            offLater(app, seen, "open the BYTE app to switch the whole device on", String.valueOf(e.getMessage()));
        }
    }
}
