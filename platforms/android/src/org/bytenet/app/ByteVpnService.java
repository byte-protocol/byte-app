package org.bytenet.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.net.VpnService;
import android.os.Build;
import android.os.ParcelFileDescriptor;
import android.util.Log;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import org.json.JSONObject;

/**
 * «Whole device over BYTE» on Android: the app is the helper of the node (mesh/whole_device.py AppHelper). While the
 * node's wish is on, this VpnService holds a TUN (10.0.0.33/24, routes 0.0.0.0/0 and ::/0, DNS 10.0.0.1) and TunBridge
 * carries all TCP through the node's SOCKS5 entry on 127.0.0.1:port and DNS as TCP to 1.1.1.1:53; other UDP and all
 * IPv6 are dropped, so nothing leaves over the phone's own internet. The BYTE app and the node (Termux) are excluded
 * from the VPN so the node's own links keep their way.
 * Lease both ways: the service reports its phase to the node every second (POST /api/whole_device {"helper"}), and
 * closes itself when the node stops answering for 15 s, when the wish goes off, or when the switch is not confirmed
 * in time. See platforms/android/WHOLE-DEVICE-ANDROID.md.
 */
public class ByteVpnService extends VpnService {
    static final String TAG = "BYTE-VPN";
    static final String START = "org.bytenet.app.WHOLE_DEVICE_START", STOP = "org.bytenet.app.WHOLE_DEVICE_STOP",
            SWITCH_OFF = "org.bytenet.app.WHOLE_DEVICE_SWITCH_OFF";
    static final String CHANNEL = "whole_device";
    static final int NOTE_ID = 4720;
    static final long NODE_LEASE_MS = 15_000;
    /** Apps that keep their own way (the node's links): this app, the node in Termux, the stand-alone node app. */
    static final String[] OUTSIDE = {"com.termux", "org.bytenet.mesh",
            "com.android.captiveportallogin"};   // Android's «Sign in to network» window: it must reach the portal of the Wi-Fi it is on, not the TUN (a hotel Wi-Fi, a BYTE hotspot with its page; 1.1.2027, task d43c)

    static volatile ByteVpnService running;

    private volatile String phase = "off", reason = "", error = null;
    private volatile boolean stopping;
    private ParcelFileDescriptor pfd;
    private TunBridge bridge;
    private Thread control;
    private int port;
    private double wishT;
    private long confirmFrom;
    private String gateway = "";

    static boolean active() { ByteVpnService s = running; return s != null && !s.stopping; }

    static String token(Context c) { return c.getSharedPreferences("mesh", MODE_PRIVATE).getString("token", ""); }

    /** POST {"helper": {...}} to the node (any thread except the main thread). */
    static void report(Context c, String phase, String reason, String error) {
        try {
            JSONObject h = new JSONObject().put("phase", phase).put("reason", reason == null ? "" : reason).put("adapter", "tun")
                    .put("error", error == null ? JSONObject.NULL : error);
            NodeAuth.json(token(c), "/api/whole_device", new JSONObject().put("helper", h).toString(), 2000, 3000, 1_000_000);
        } catch (Exception e) {
            Log.w(TAG, "report: " + e);
        }
    }

    @Override
    public int onStartCommand(Intent in, int flags, int id) {
        String a = in == null ? null : in.getAction();
        if (START.equals(a)) {
            int p = in.getIntExtra("port", 0);
            double t = in.getDoubleExtra("t", 0);
            int confirm = in.getIntExtra("confirm_s", 0);
            long seen = in.getLongExtra("seen", System.currentTimeMillis());
            synchronized (this) {
                if (running == this && !stopping) return START_NOT_STICKY;   // already on
                running = this;
                stopping = false;
                port = p;
                wishT = t;
                confirmFrom = seen;
                phase = "starting";
                reason = confirm > 0 ? "confirm within " + confirm + " s" : "";
                error = null;
            }
            new Thread(this::bringUp, "byte-vpn-up").start();
        } else if (SWITCH_OFF.equals(a)) {
            // «Switch off» in the notification: the node goes back to «Internet only in BYTE», the VPN closes at once
            new Thread(() -> {
                try { NodeAuth.json(token(this), "/api/whole_device", "{\"mode\":\"app\"}", 2000, 3000, 1_000_000); } catch (Exception e) { /* node gone */ }
            }, "byte-vpn-switch-off").start();
            stopVpn("switched off in the notification", null);
        } else if (STOP.equals(a)) {
            stopVpn("switched off", null);
        } else if (running != this) {
            stopSelf();   // restarted by the system without a wish: nothing to do (the app's watch starts it again)
        }
        return START_NOT_STICKY;
    }

    private void bringUp() {
        report(this, "starting", reason, null);
        try {
            Builder b = new Builder();
            b.setSession("BYTE · whole device");
            b.setMtu(TunBridge.MTU);
            b.addAddress("10.0.0.33", 24);
            b.addRoute("0.0.0.0", 0);
            try {   // IPv6 goes into the TUN too and is dropped there: it cannot leak past BYTE
                b.addAddress("fd00:b7e::33", 128);
                b.addRoute("::", 0);
            } catch (Exception e) {
                Log.w(TAG, "ipv6 route: " + e);
            }
            b.addDnsServer("10.0.0.1");
            b.setBlocking(true);
            b.addDisallowedApplication(getPackageName());
            for (String pkg : OUTSIDE) {
                try { b.addDisallowedApplication(pkg); } catch (PackageManager.NameNotFoundException e) { /* not installed */ }
            }
            Intent open = new Intent(this, MainActivity.class);
            b.setConfigureIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE));
            if (Build.VERSION.SDK_INT >= 29) b.setMetered(false);
            ParcelFileDescriptor fd = b.establish();
            if (fd == null) { stopVpn("Android has not allowed the VPN for BYTE", "VPN permission missing"); return; }
            synchronized (this) {
                if (stopping) { try { fd.close(); } catch (Exception e) { /* closed */ } return; }
                pfd = fd;
                bridge = new TunBridge(new FileOutputStream(fd.getFileDescriptor()), "127.0.0.1", port, s -> Log.d(TAG, s));
            }
            final TunBridge br = bridge;
            Thread reader = new Thread(() -> {
                try {
                    br.run(new FileInputStream(fd.getFileDescriptor()));
                } catch (Exception e) {
                    Log.w(TAG, "tun: " + e);
                }
                if (!stopping) stopVpn("the tunnel ended", null);
            }, "byte-vpn-tun");
            reader.start();
            phase = "on";
            notification();
            control = new Thread(this::controlLoop, "byte-vpn-lease");
            control.start();
        } catch (Exception e) {
            Log.w(TAG, "up: " + e);
            stopVpn("could not open the network adapter", String.valueOf(e.getMessage()));
        }
    }

    /** Every second: read the node's wish, check lease and confirm window, report our phase. */
    private void controlLoop() {
        long lastOk = System.currentTimeMillis();
        while (!stopping) {
            String s = NodeAuth.json(token(this), "/api/whole_device", null, 2000, 3000, 1_000_000);
            long now = System.currentTimeMillis();
            if (s == null) {
                if (now - lastOk > NODE_LEASE_MS) { stopVpn("the node stopped answering for 15 s", null); return; }
            } else {
                lastOk = now;
                try {
                    JSONObject st = new JSONObject(s);
                    JSONObject w = st.optJSONObject("helper_wish");
                    if (w == null || !w.optBoolean("on")) { stopVpn("switched off", null); return; }
                    double t = w.optDouble("t", 0);
                    int p = w.optInt("port", port);
                    int confirm = w.optInt("confirm_s", 0);
                    if (t != wishT) { wishT = t; confirmFrom = now; }   // a new switch-on while we were on: new window
                    if (p != port && p > 0) { port = p; TunBridge br = bridge; if (br != null) br.socksPort = p; }
                    if (confirm > 0 && now - confirmFrom > confirm * 1000L) { stopVpn("not confirmed within " + confirm + " s", null); return; }
                    reason = confirm > 0 ? "confirm within " + Math.max(0, confirm - (now - confirmFrom) / 1000) + " s" : "";
                    String g = st.optString("gateway", "");
                    if (st.isNull("gateway")) g = "";
                    if (!g.equals(gateway)) { gateway = g; notification(); }
                } catch (Exception e) {
                    Log.w(TAG, "wish: " + e);
                }
            }
            if (!stopping) report(this, phase, reason, error);
            try { Thread.sleep(1000); } catch (InterruptedException e) { return; }
        }
    }

    /** Closes the TUN at once (normal network comes back by itself) and tells the node. Safe from any thread, twice. */
    void stopVpn(final String why, final String err) {
        synchronized (this) {
            if (stopping) return;
            stopping = true;
            phase = "stopping";
            reason = why;
            error = err;
            TunBridge br = bridge;
            bridge = null;
            if (br != null) br.close();
            if (pfd != null) try { pfd.close(); } catch (Exception e) { /* closed */ }
            pfd = null;
        }
        if (control != null) control.interrupt();
        Log.i(TAG, "off: " + why);
        try { stopForeground(true); } catch (Exception e) { /* not in the foreground */ }
        NotificationManager nm = getSystemService(NotificationManager.class);
        if (nm != null) nm.cancel(NOTE_ID);
        new Thread(() -> {
            report(this, "stopping", why, err);
            phase = "off";
            WholeDeviceWatch.offLater(this, confirmFrom, why, err);
            if (running == this) running = null;
            stopSelf();
        }, "byte-vpn-down").start();
    }

    @Override
    public void onRevoke() {   // the user switched the VPN off in Android, or another VPN took over
        stopVpn("Android ended the VPN (switched off in the system or another VPN)", null);
    }

    @Override
    public void onDestroy() {
        if (!stopping) stopVpn("the service ended", null);
        super.onDestroy();
    }

    /** «Whole device over BYTE · gateway X» with «Switch off»; foreground where Android allows it, else a plain notification. */
    private void notification() {
        try {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm == null) return;
            if (nm.getNotificationChannel(CHANNEL) == null)
                nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Whole device over BYTE", NotificationManager.IMPORTANCE_LOW));
            PendingIntent off = PendingIntent.getService(this, 1, new Intent(this, ByteVpnService.class).setAction(SWITCH_OFF),
                    PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), PendingIntent.FLAG_IMMUTABLE);
            String title = "Whole device over BYTE" + (gateway.isEmpty() ? "" : " · gateway " + gateway);
            Notification n = new Notification.Builder(this, CHANNEL)
                    .setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle(title)
                    .setContentText("All internet of this phone goes over BYTE")
                    .setOngoing(true)
                    .setContentIntent(open)
                    .addAction(new Notification.Action.Builder(null, "Switch off", off).build())
                    .build();
            try {
                if (Build.VERSION.SDK_INT >= 34) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SYSTEM_EXEMPTED);
                else startForeground(NOTE_ID, n);
            } catch (Exception e) {
                Log.w(TAG, "foreground: " + e);
                nm.notify(NOTE_ID, n);
            }
        } catch (Exception e) {
            Log.w(TAG, "notification: " + e);
        }
    }
}
