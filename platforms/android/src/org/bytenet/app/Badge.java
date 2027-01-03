package org.bytenet.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.util.Log;

/**
 * Unread badge on the app icon (owner 14.12.2026 18:15: «if possible also on the app icon»). Android has no direct
 * launcher-badge API: the number comes from a notification on a channel that may show a badge, with the count set
 * (setNumber); Pixel/AOSP launchers show a dot (the number on long press), Phone G and MIUI show the number itself.
 * MIUI reads the count from the notification's extraNotification (setMessageCount), set by reflection, no library.
 * The notification is visible but silent (default importance, no sound/vibration: MIUI counts only notifications it
 * shows), one per app, replaced on every change, removed when nothing is unread.
 */
final class Badge {
    private static final String TAG = "BYTE-Badge";
    static final String CHANNEL = "unread2";   // v2 (0.29): visible but silent; MIUI counts only notifications it shows
    static final int NOTE_ID = 7;
    private static int last = -1;

    private Badge() {}

    static void set(Context c, int n) {
        if (n == last) return;
        last = n;
        try {
            NotificationManager nm = c.getSystemService(NotificationManager.class);
            if (nm == null) return;
            if (n <= 0) { nm.cancel(NOTE_ID); return; }
            if (nm.getNotificationChannel("unread") != null) nm.deleteNotificationChannel("unread");   // 0.28: silent (LOW), MIUI showed no badge
            if (nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "Unread messages", NotificationManager.IMPORTANCE_DEFAULT);
                ch.setSound(null, null);          // no sound, no vibration, no light: just the entry and the count on the icon
                ch.enableVibration(false);
                ch.enableLights(false);
                ch.setShowBadge(true);
                ch.setDescription("The number of unread messages on the app icon");
                nm.createNotificationChannel(ch);
            }
            PendingIntent open = PendingIntent.getActivity(c, 2, new Intent(c, MainActivity.class), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
            Notification note = new Notification.Builder(c, CHANNEL)
                    .setSmallIcon(c.getApplicationInfo().icon)
                    .setContentTitle(n == 1 ? "1 unread message" : n + " unread messages")
                    .setContentText("Open BYTE to read")
                    .setNumber(n)
                    .setBadgeIconType(Notification.BADGE_ICON_SMALL)
                    .setOnlyAlertOnce(true)
                    .setContentIntent(open)
                    .setAutoCancel(true)
                    .build();
            try {   // MIUI: the launcher takes the count from extraNotification.setMessageCount
                Object extra = note.getClass().getField("extraNotification").get(note);
                if (extra != null) extra.getClass().getMethod("setMessageCount", int.class).invoke(extra, n);
            } catch (Throwable ignored) { /* not MIUI */ }
            nm.notify(NOTE_ID, note);
        } catch (Exception e) {
            Log.w(TAG, "badge: " + e);
        }
    }
}
