package org.bytenet.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Build;
import android.util.Log;

/** After Android replaced this package with a newer version (the in-app update, or any install of a newer APK), the app
 *  comes back by itself (owner 31.12.2026, task a256: «the app closes, installs, and I have to open it again myself»).
 *  MY_PACKAGE_REPLACED is delivered to the NEW version. It starts the app's main activity (phones that let an app start
 *  itself from the background: EMUI with autostart, Android 9 and below) and, in every case, shows a notification
 *  «BYTE updated to 0.162 · tap to open» on its own channel, so the owner sees the finished update and the node runs
 *  again with one tap where the system forbids a silent start (Android 10+ background activity starts). */
public class UpdateRestart extends BroadcastReceiver {
    static final String CHANNEL = "updates";
    static final int NOTE_ID = 7302;

    @Override
    public void onReceive(Context c, Intent intent) {
        if (intent == null || !Intent.ACTION_MY_PACKAGE_REPLACED.equals(intent.getAction())) return;
        String v = "";
        try { v = c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionName; } catch (Exception ignored) { /* no name */ }
        Log.i("BYTE-Update", "package replaced, now " + v + ": starting the app again");
        boolean started = false;
        try {
            Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            if (open != null) {
                open.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                c.startActivity(open);
                // Android 10+ suppresses a background activity start WITHOUT an exception: only below 10 does a
                // returned call mean the app is really open (task b5a3: the tethering phone, Android 10, got 0.168 at
                // 17:47 on 31.12.2026 and its node stayed dead for 47 minutes, «started» was true, nothing ran)
                started = Build.VERSION.SDK_INT < 29;
            }
        } catch (Exception e) {
            Log.i("BYTE-Update", "start from the background refused: " + e);
        }
        // the node in every case: the core service (foreground, allowed from this broadcast) keeps the process alive and
        // the node's watchdog (NodeRunner) brings the node up, whether or not the activity is on the screen
        try { NodeService.ensure(c); } catch (Exception e) { Log.i("BYTE-Update", "core service after the update: " + e); }
        try { NodeRunner.start(c); } catch (Exception e) { Log.i("BYTE-Update", "node start after the update failed: " + e); }
        NodeKeeper.schedule(c);   // a phone updated in place gets the keeper job without the app being opened
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm == null) return;
            if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "BYTE updates", NotificationManager.IMPORTANCE_DEFAULT);
                ch.setDescription("Tells you when an update finished");
                nm.createNotificationChannel(ch);
            }
            Intent open = c.getPackageManager().getLaunchIntentForPackage(c.getPackageName());
            PendingIntent pi = open == null ? null : PendingIntent.getActivity(c, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
            b.setSmallIcon(android.R.drawable.stat_sys_download_done)
             .setContentTitle("BYTE updated to " + v)
             .setContentText(started ? "The app is open again" : "Tap to open the app again")
             .setAutoCancel(true);
            if (pi != null) b.setContentIntent(pi);
            nm.notify(NOTE_ID, b.build());
        } catch (Exception e) {
            Log.i("BYTE-Update", "notification failed: " + e);
        }
    }
}
