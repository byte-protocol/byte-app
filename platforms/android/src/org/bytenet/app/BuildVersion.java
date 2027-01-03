package org.bytenet.app;

import android.content.Context;

final class BuildVersion {
    /** versionCode of the installed app (= mesh/update.py APP_VERSION, "0.5" -> 5). */
    static int code(Context c) {
        try {
            return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return Integer.MAX_VALUE;   // unknown: never install
        }
    }
}
