package org.bytenet.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.net.Uri;
import android.provider.ContactsContract;
import android.telephony.SmsManager;
import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.HashSet;

/**
 * Read the phone book, send an SMS invitation, open the dialer (contacts by phone number, docs/CONTACTS-PHONE.md).
 * Numbers stay on the device: they only go to the UI (WebView) and from there as an SMS to the number itself.
 * The UI asks first, explicitly (once), and checks the cost guard (phone.js).
 */
class PhoneBook {
    static final int CODE_CONTACTS = 78, CODE_SMS = 79, CODE_CALL = 80;
    private final Activity a;

    PhoneBook(Activity a) { this.a = a; }

    private boolean has(String permission) { return a.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED; }

    /** {"ok":true,"list":[{name,number}]} or {"missing":true} (the permission is being requested right now) */
    String read() {
        try {
            if (!has(Manifest.permission.READ_CONTACTS)) {
                a.requestPermissions(new String[]{Manifest.permission.READ_CONTACTS}, CODE_CONTACTS);
                return new JSONObject().put("missing", true).toString();
            }
            JSONArray l = new JSONArray();
            HashSet<String> already = new HashSet<>();
            try (Cursor c = a.getContentResolver().query(ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                    new String[]{ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME, ContactsContract.CommonDataKinds.Phone.NUMBER}, null, null,
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC")) {
                while (c != null && c.moveToNext() && l.length() < 2000) {
                    String nr = c.getString(1) == null ? "" : c.getString(1).replaceAll("[^0-9+]", "");
                    if (nr.isEmpty() || !already.add(nr)) continue;
                    l.put(new JSONObject().put("name", c.getString(0)).put("number", c.getString(1)));
                }
            }
            return new JSONObject().put("ok", true).put("list", l).toString();
        } catch (Exception e) { return "{\"ok\":false}"; }
    }

    /** dryRun=true sends nothing. The caller has already checked the cost guard. */
    String sms(String number, String text, boolean dryRun) {
        try {
            if (!number.matches("[+][1-9][0-9]{7,14}")) return "{\"ok\":false,\"text\":\"Invalid number\"}";
            if (dryRun) return new JSONObject().put("ok", true).put("dry_run", true).put("permission", has(Manifest.permission.SEND_SMS)).toString();
            if (!has(Manifest.permission.SEND_SMS)) {
                a.requestPermissions(new String[]{Manifest.permission.SEND_SMS}, CODE_SMS);
                return new JSONObject().put("ok", false).put("missing", true).put("text", "Please allow SMS and tap again").toString();
            }
            SmsManager m = SmsManager.getDefault();
            ArrayList<String> parts = m.divideMessage(text);
            m.sendMultipartTextMessage(number, null, parts, null, null);
            return "{\"ok\":true}";
        } catch (Exception e) { return "{\"ok\":false,\"text\":\"SMS failed\"}"; }
    }

    /** Way «Phone call» (ui/phone-call.js): places the call itself (needs CALL_PHONE, asked when the way is switched on)
     *  and puts it on the loudspeaker, because the app's own tones go the acoustic way through speaker and microphone
     *  (a third-party app cannot touch the call audio directly). The number is checked by the UI's cost guard before. */
    String phoneCall(String number) {
        try {
            if (!number.matches("[+][1-9][0-9]{7,14}")) return "{\"ok\":false,\"text\":\"Number must be +country …\"}";
            if (!has(Manifest.permission.CALL_PHONE)) {
                a.requestPermissions(new String[]{Manifest.permission.CALL_PHONE, Manifest.permission.RECORD_AUDIO, Manifest.permission.READ_PHONE_STATE}, CODE_CALL);
                return "{\"ok\":false,\"text\":\"Allow phone calls, then tap again\"}";
            }
            Intent i = new Intent(Intent.ACTION_CALL, Uri.parse("tel:" + number));
            i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            a.startActivity(i);
            new android.os.Handler(android.os.Looper.getMainLooper()).postDelayed(this::speaker, 2500);
            return "{\"ok\":true}";
        } catch (Exception e) { return "{\"ok\":false,\"text\":\"Could not place the call\"}"; }
    }

    private void speaker() {
        try {
            android.media.AudioManager am = (android.media.AudioManager) a.getSystemService(android.content.Context.AUDIO_SERVICE);
            if (am != null) am.setSpeakerphoneOn(true);
        } catch (Exception ignored) { }
    }

    /** idle | ringing | active (offhook) from the telephony state: the UI starts the tones when the call is up. */
    String phoneState() {
        try {
            android.telephony.TelephonyManager tm = (android.telephony.TelephonyManager) a.getSystemService(android.content.Context.TELEPHONY_SERVICE);
            int st = tm == null ? 0 : tm.getCallState();
            String s = st == android.telephony.TelephonyManager.CALL_STATE_OFFHOOK ? "active" : st == android.telephony.TelephonyManager.CALL_STATE_RINGING ? "ringing" : "idle";
            if (st == android.telephony.TelephonyManager.CALL_STATE_OFFHOOK) speaker();
            return "{\"state\":\"" + s + "\"}";
        } catch (Exception e) { return "{\"state\":\"unknown\"}"; }
    }

    /** Ends the running call (Android 9+, ANSWER_PHONE_CALLS); older phones: the user hangs up at the dialer. */
    String phoneHangup() {
        try {
            if (android.os.Build.VERSION.SDK_INT >= 28) {
                android.telecom.TelecomManager tc = (android.telecom.TelecomManager) a.getSystemService(android.content.Context.TELECOM_SERVICE);
                if (tc != null && has(Manifest.permission.ANSWER_PHONE_CALLS)) { boolean ok = tc.endCall(); return "{\"ok\":" + ok + "}"; }
            }
            return "{\"ok\":false,\"text\":\"Hang up at the phone\"}";
        } catch (Exception e) { return "{\"ok\":false}"; }
    }

    /** only opens the dialer (the user presses call themselves) */
    String dial(String number) {
        try {
            if (!number.matches("[+][1-9][0-9]{7,14}")) return "{\"ok\":false}";
            a.startActivity(new Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + number)));
            return "{\"ok\":true}";
        } catch (Exception e) { return "{\"ok\":false}"; }
    }
}
