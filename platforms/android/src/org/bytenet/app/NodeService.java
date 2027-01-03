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
import android.util.Log;

/**
 * Keeps BYTE Core alive while another app is in front (0.94, task 45cd). Since the split into BYTE Core and the BYTE App
 * the owner uses the app while the core sits in the background; phone A (MIUI) killed the core as a cached process seven
 * seconds after the app came to the front (logcat: am_kill … PeriodicCleaner(pressure)) and the node died with it, so the
 * app had no core. A foreground service with one quiet notification («BYTE Core is running») is the way Android gives an
 * app that must keep working in the background; the node is the same child process as before (NodeRunner), only the app
 * process holding it is no longer «cached». Only the core flavor starts it (the manifest of the app flavor has no service).
 */
public class NodeService extends Service {
    static final String CHANNEL = "core";
    static final int NOTE_ID = 7301;
    private static volatile boolean started;

    /** Starts the service once per app life (the node's watchdog calls it while the node runs). */
    static void ensure(Context c) {
        if (started) return;
        try {
            Intent i = new Intent(c, NodeService.class);
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i);
            else c.startService(i);
            started = true;
        } catch (Exception e) {
            Log.w("BYTE", "core service: " + e);   // e.g. background start forbidden: the next watchdog round tries again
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
            if (Build.VERSION.SDK_INT >= 34) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else if (Build.VERSION.SDK_INT >= 29) startForeground(NOTE_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(NOTE_ID, n);
            NodeKeeper.schedule(this);   // whoever started the service: the keeper job brings it back after a kill
        } catch (Exception e) {
            Log.w("BYTE", "core service foreground: " + e);
            started = false;
            stopSelf();
        }
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) { return START_STICKY; }

    @Override
    public void onDestroy() { started = false; super.onDestroy(); }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
