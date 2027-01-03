package org.bytenet.app;

import android.app.Activity;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;

/**
 * Brings the node back when the phone killed it (release watch run 24, 1.1.2027). Found on phone E (Motorola, Android 16):
 * at 04:00:13 the system ended the app with «Foreground kill» (logcat ActivityManager, a vendor kill of a foreground
 * service while the phone slept in Doze), the START_STICKY service was never restarted, the process came back at 04:00:30
 * only as a «cached» prewarm without the service and the node stayed dead for more than two hours. The phone held a chip
 * place and 4 % of the stake; with it away four of the six places never agreed on one state, so no checkpoint was
 * certified after the network start. Nothing in the app started the node again: only opening the app, an update or the
 * node's own watchdog (which died with it) called NodeService.ensure.
 *
 * Two parts, both only in BYTE Core (the node lives there):
 * 1. A periodic job (JobScheduler, every PERIOD_MS, kept across reboots) that starts the node and its foreground service
 *    when they are not running. JobScheduler runs it also after a vendor kill; a job may start a foreground service when
 *    the app is exempt from battery optimisation (Android 12+ rule for background starts).
 * 2. The exemption itself: once per install the system dialog «Let BYTE always run in the background?»
 *    (ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS), because a node that relays, votes and signs its round beacon must keep
 *    running with the screen off. Asked when the node starts (the place of use), never again after the owner answered;
 *    the answer stands in diag/node.json (`battery_exempt`) for the owner's tools.
 */
public class NodeKeeper extends JobService {
    static final int JOB_ID = 7303;
    static final long PERIOD_MS = 15 * 60 * 1000L;   // the shortest period Android allows for a periodic job
    static volatile int runs;                         // for Diag (node.json)

    /** Plans the job once (kept across reboots: RECEIVE_BOOT_COMPLETED). Calling it again changes nothing. */
    static void schedule(Context c) {
        try {
            JobScheduler js = c.getSystemService(JobScheduler.class);
            if (js == null) return;
            if (js.getPendingJob(JOB_ID) != null) return;
            JobInfo j = new JobInfo.Builder(JOB_ID, new ComponentName(c, NodeKeeper.class))
                    .setPeriodic(PERIOD_MS)
                    .setPersisted(true)
                    .build();
            int r = js.schedule(j);
            Log.i("BYTE", "node keeper planned: " + (r == JobScheduler.RESULT_SUCCESS ? "ok" : "refused"));
        } catch (Exception e) {
            Log.w("BYTE", "node keeper: " + e);
        }
    }

    /** True when Android exempts this app from battery optimisation (Doze and the vendors' background kills). */
    static boolean exempt(Context c) {
        try {
            PowerManager pm = c.getSystemService(PowerManager.class);
            return pm != null && pm.isIgnoringBatteryOptimizations(c.getPackageName());
        } catch (Exception e) {
            return false;
        }
    }

    /** The system dialog for the exemption, once per install (the owner's answer counts, asked again never). */
    static void askExemptOnce(Activity a) {
        try {
            if (exempt(a)) return;
            android.content.SharedPreferences p = a.getSharedPreferences("permissions", Activity.MODE_PRIVATE);
            if (p.getBoolean("battery_asked", false)) return;
            p.edit().putBoolean("battery_asked", true).apply();
            Intent i = new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + a.getPackageName()));
            a.startActivity(i);
        } catch (Exception e) {
            Log.w("BYTE", "battery exemption dialog: " + e);
        }
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        runs++;
        try {
            if (Flavor.isCore(this)) {
                NodeRunner.start(this);       // no-op while the watchdog thread of this process runs
                NodeService.ensure(this);     // no-op while the service of this process runs
            }
        } catch (Exception e) {
            Log.w("BYTE", "node keeper run: " + e);
        }
        return false;   // nothing left running for the job itself: the node's watchdog thread carries on
    }

    @Override
    public boolean onStopJob(JobParameters params) { return true; }
}
