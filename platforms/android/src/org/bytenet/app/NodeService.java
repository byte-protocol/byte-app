package org.bytenet.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.SystemClock;
import android.util.Log;

/**
 * Keeps BYTE Core alive while another app is in front (0.94, task 45cd). Since the split into BYTE Core and the BYTE App
 * the owner uses the app while the core sits in the background; phone A (MIUI) killed the core as a cached process seven
 * seconds after the app came to the front (logcat: am_kill … PeriodicCleaner(pressure)) and the node died with it, so the
 * app had no core. A foreground service with one quiet notification («BYTE Core is running») is the way Android gives an
 * app that must keep working in the background; the node is the same child process as before (NodeRunner), only the app
 * process holding it is no longer «cached». Only the core flavor starts it (the manifest of the app flavor has no service).
 *
 * The service hands over to a fresh one every RENEW_MS (release watch run 25, 1.1.2027). Found on phone C (Android 16):
 * its vendor battery app (com.motorola.batterycare, «SmartBackground») checks every full hour with the screen off and
 * ends every foreground service of a type it has no rule for that has been running longer than one hour
 * («config_fore_internal_other», 3 600 000 ms) unless the owner opened the app in that time; logcat 04:00:13, 08:00:39
 * and 10:00:16 «OtherImpl Timeout package name : org.bytenet.app … Kill and add restrictions», and right after it the
 * keeper job was refused («restricted process start because of alarm or job»), so the node stayed away up to 48 minutes.
 * The age it measures is the one of the running service, so before it reaches an hour the node's service starts its twin
 * (NodeServiceRelay, same notification channel, own id) and the twin stops the old one once it is in the foreground:
 * there is never a moment without a foreground service. Only with the battery exemption (a background start of a
 * foreground service needs it since Android 12); without it the old service stays as before.
 */
public class NodeService extends Service {
    static final String CHANNEL = "core";
    static final int NOTE_ID = 7301;
    static final long RENEW_MS = 40 * 60 * 1000L;   // well below the one hour of the vendor rule (checked at the full hour)
    private static volatile boolean started;
    private static volatile NodeService live;       // the instance in the foreground now
    private static volatile long liveSince;         // SystemClock.elapsedRealtime() when it went into the foreground
    private static volatile long renewAsked;        // ... when the last handover was started
    static volatile int renewals;                   // for Diag (node.json): handovers in this process

    /** The id of this service's notification (the twin has its own, so the handover never removes the live one). */
    int noteId() { return NOTE_ID; }

    /** Starts the service once per app life (the node's watchdog calls it every few seconds while the node runs). */
    static void ensure(Context c) {
        if (started) { renewIfOld(c); return; }
        try {
            Intent i = new Intent(c, NodeService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
            else c.startService(i);
            started = true;
        } catch (Exception e) {
            Log.w("BYTE", "core service: " + e);   // e.g. background start forbidden: the next watchdog round tries again
        }
    }

    /** Seconds the live service has been in the foreground (-1: none), for Diag. */
    static long ageSeconds() {
        NodeService s = live;
        return s == null ? -1 : (SystemClock.elapsedRealtime() - liveSince) / 1000;
    }

    /** When the live service is RENEW_MS old: start its twin, which stops the old one once it is in the foreground. */
    static void renewIfOld(Context c) {
        NodeService s = live;
        if (s == null) return;
        long now = SystemClock.elapsedRealtime();
        if (now - liveSince < RENEW_MS) return;
        if (now - renewAsked < 60_000L) return;        // one handover at a time
        if (!NodeKeeper.exempt(c)) return;             // no exemption: a background start would fail, keep the old one
        renewAsked = now;
        Class<? extends NodeService> next = (s instanceof NodeServiceRelay) ? NodeService.class : NodeServiceRelay.class;
        try {
            Intent i = new Intent(c, next);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
            else c.startService(i);
        } catch (Exception e) {
            Log.w("BYTE", "core service handover: " + e);   // the old one keeps running; the next watchdog round tries again
        }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        try {
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "BYTE node", NotificationManager.IMPORTANCE_MIN);
                ch.setDescription("Shown while the node of this phone runs");
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
            Intent open = getPackageManager().getLaunchIntentForPackage(getPackageName());
            PendingIntent pi = open == null ? null : PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification.Builder b = new Notification.Builder(this, CHANNEL)
                    .setSmallIcon(getApplicationInfo().icon)
                    .setContentTitle("BYTE is running")
                    .setContentText("Your keys, balance and the node on this phone")
                    .setOngoing(true)
                    .setShowWhen(false)
                    .setVisibility(Notification.VISIBILITY_SECRET);
            if (pi != null) b.setContentIntent(pi);
            Notification n = b.build();
            if (Build.VERSION.SDK_INT >= 34) startForeground(noteId(), n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else if (Build.VERSION.SDK_INT >= 29) startForeground(noteId(), n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(noteId(), n);
            NodeService old = live;
            live = this;
            liveSince = SystemClock.elapsedRealtime();
            started = true;
            if (old != null && old != this) {           // the handover: the twin is in the foreground, the old one may go
                renewals++;
                stopService(new Intent(this, old.getClass()));
                Log.i("BYTE", "core service renewed (" + getClass().getSimpleName() + ")");
            }
            NodeKeeper.schedule(this);   // whoever started the service: the keeper job brings it back after a kill
        } catch (Exception e) {
            Log.w("BYTE", "core service foreground: " + e);
            if (live == null) started = false;          // a failed twin leaves the live service as it is
            stopSelf();
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) { return START_STICKY; }

    @Override
    public void onDestroy() {
        if (live == this) { live = null; started = false; }   // the old one of a handover leaves the twin as it is
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
