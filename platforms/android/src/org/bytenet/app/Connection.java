package org.bytenet.app;

import android.Manifest;
import android.app.Activity;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.bluetooth.BluetoothAdapter;
import android.content.Context;
import android.hardware.usb.UsbManager;
import android.os.Build;
import android.telephony.TelephonyManager;
import android.provider.Settings;
import java.util.ArrayList;
import java.util.List;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Permissions and self-test: on first start the UI asks for all permissions in ONE designed step
 * (microphone, Bluetooth, location for the Wi-Fi scan, notifications); "Repair" asks again or, when Android
 * no longer asks, opens the app settings directly. The self-test says in plain words what is missing
 * (same format as desktop/src/setup.rs).
 */
class Connection {
    static final int CODE = 4711;
    static final int CODE_BT = 4712;   // Bluetooth is asked separately, the first time it is used
    private final Activity a;
    private final ChatService chat;
    private BleLink link;

    Connection(Activity a, ChatService chat) { this.a = a; this.chat = chat; applyPaths(); }

    /** Groups: id, title, explanation (for the dialog), permissions (depending on the Android version). */
    private static Object[][] groups() {
        int v = Build.VERSION.SDK_INT;
        return new Object[][]{
            // Microphone: only asked when the route "Sound" or "Ultrasound" is switched on (paths/setPath)
            // Bluetooth is NOT asked on first start: only where it is needed (bluetoothStart), no entry here
            // The Wi-Fi scan permission is NOT asked on first start and never warned about on the start page (owner 30.12.2026,
            // Phone C Android 11: «Permission nearby devices – Repair» stayed up and pointed to a setting Android 11 does not have).
            // It is asked just in time where it is used (askScan: BYTE hotspot on, Search tapped; pathPermissions: Wi-Fi way
            // switched on); without it BYTE runs quietly over the other ways.
            {"notification", "Notifications", "So you see when a message or coins arrive.",
                v >= 33 ? new String[]{"android.permission.POST_NOTIFICATIONS"} : new String[0]},
        };
    }

    /** Bluetooth permissions: nearby devices from Android 12, location before (Android only scans with it). */
    static String[] bluetoothPermissions() {
        return Build.VERSION.SDK_INT >= 31
                ? new String[]{"android.permission.BLUETOOTH_SCAN", "android.permission.BLUETOOTH_CONNECT", "android.permission.BLUETOOTH_ADVERTISE"}
                : new String[]{Manifest.permission.ACCESS_FINE_LOCATION};
    }

    private boolean bluetoothGranted() {
        for (String r : bluetoothPermissions()) if (!has(r)) return false;
        return true;
    }

    /** First use of Bluetooth (the user chose it): ask for the permissions now, then start. The reply comes via bluetoothReply. */
    void bluetoothStart() {
        a.getSharedPreferences("permissions", Activity.MODE_PRIVATE).edit().putBoolean("bluetooth_on", true).apply();
        if (bluetoothGranted()) startBle();
        else a.requestPermissions(bluetoothPermissions(), CODE_BT);
    }

    /** At app start: only continue if Bluetooth was switched on before and nothing has to be asked again. */
    void bluetoothResume() {
        if (a.getSharedPreferences("permissions", Activity.MODE_PRIVATE).getBoolean("bluetooth_on", false) && bluetoothGranted()) startBle();
    }

    /** Called from MainActivity.onRequestPermissionsResult. */
    boolean bluetoothReply(int code) {
        if (code != CODE_BT) return false;
        if (bluetoothGranted()) startBle();
        return true;
    }

    private synchronized void startBle() {
        if (link == null) link = BleLink.shared(a, chat::handleBluetooth);
        link.start();
        chat.useBluetooth(link);
    }

    /** {"state":"on|off|unsupported|permission|...", "granted":bool, "enabled":bool} for the UI. */
    String bluetoothState() {
        try {
            boolean on = a.getSharedPreferences("permissions", Activity.MODE_PRIVATE).getBoolean("bluetooth_on", false);
            return new JSONObject().put("state", link == null ? "off" : link.state()).put("granted", bluetoothGranted()).put("enabled", on).toString();
        } catch (Exception e) { return "{\"state\":\"off\"}"; }
    }

    private boolean has(String r) { return a.checkSelfPermission(r) == PackageManager.PERMISSION_GRANTED; }

    private List<String> missingPermissions() {
        List<String> l = new ArrayList<>();
        for (Object[] g : groups()) for (String r : (String[]) g[3]) if (!has(r)) l.add(r);
        return l;
    }

    private boolean asked() { return a.getSharedPreferences("permissions", Activity.MODE_PRIVATE).getBoolean("asked", false); }

    /** Android no longer asks (denied twice or "never ask again"): only the app settings are left. */
    private boolean permanent() {
        if (!asked()) return false;
        for (String r : missingPermissions()) if (!a.shouldShowRequestPermissionRationale(r)) return true;
        return false;
    }

    /** {"missing":[{id,title,text}], "permanent":bool, "asked":bool} */
    String permissions() {
        try {
            JSONArray f = new JSONArray();
            for (Object[] g : groups()) {
                boolean missing = false;
                for (String r : (String[]) g[3]) if (!has(r)) missing = true;
                if (missing) f.put(new JSONObject().put("id", g[0]).put("title", g[1]).put("text", g[2]));
            }
            return new JSONObject().put("missing", f).put("permanent", permanent()).put("asked", asked()).toString();
        } catch (Exception e) { return "{\"missing\":[]}"; }
    }

    /** Name of the Wi-Fi scan permission as the phone's own app settings show it: «Nearby devices» from Android 13
     *  (NEARBY_WIFI_DEVICES), «Location» before (Android 12 has «Nearby devices» only for Bluetooth). */
    static String scanTitle() { return Build.VERSION.SDK_INT >= 33 ? "Nearby devices" : "Location"; }

    boolean scanGranted() { return has(HotspotManager.scanPermission()); }

    /** Just in time, only from a user action that needs the Wi-Fi scan (BYTE hotspot on, Search tapped): ask; when Android
     *  no longer asks, open the app settings (the user tapped for exactly this). Never from an automatic path. */
    void askScan() {
        String r = HotspotManager.scanPermission();
        if (has(r)) return;
        android.content.SharedPreferences p = a.getSharedPreferences("permissions", Activity.MODE_PRIVATE);
        boolean before = p.getBoolean("asked_scan", false) || p.getBoolean("asked", false);   // «asked»: the first-start dialog of 0.144 and older asked it
        if (before && !a.shouldShowRequestPermissionRationale(r)) { openSettings(); return; }
        p.edit().putBoolean("asked_scan", true).apply();
        a.requestPermissions(new String[]{r}, CODE);
    }

    /** A single call for all missing permissions; the reply arrives via MainActivity.onRequestPermissionsResult. */
    void ask() {
        List<String> l = missingPermissions();
        a.getSharedPreferences("permissions", Activity.MODE_PRIVATE).edit().putBoolean("asked", true).apply();
        if (!l.isEmpty()) a.requestPermissions(l.toArray(new String[0]), CODE);
    }


    // --- Ways to connect: one switch per route, rights are only asked when it is switched on --------------------------
    static final int CODE_PATH = 4713;
    private static final String[][] ROUTES = {
        {"wifi", "Wi-Fi", "wifi", "Devices on the same Wi-Fi find each other. On by default."},
        {"lan", "LAN / Ethernet", "network", "Cable network, separate from Wi-Fi."},
        {"bluetooth", "Bluetooth", "bluetooth", "Short range, no network needed."},
        {"sound", "Sound", "mic", "Audible data transfer between nearby devices."},
        {"ultrasound", "Ultrasound", "mic", "Inaudible sound for very short distances."},
        {"radio", "Radio module", "signal", "Long range radio module on a serial port."},
        {"esp32", "ESP32 / USB", "usb", "ESP32 board over USB."},
        {"mobile", "Mobile data", "signal", "4G/5G. On from the start: over mobile data this phone reaches BYTE devices on the internet (they meet at a BYTE node that is reachable from the internet). The monthly limit below guards your plan."},
        {"hotspot", "BYTE hotspot", "wifi", "Without a router: phones join a nearby BYTE hotspot or open one themselves."},
        {"sms", "SMS / Phone", "signal", "Invite contacts by SMS. Messages themselves do not go over SMS."},
        {"call", "Phone call", "signal", "Connect to one BYTE device over a normal voice call: data as tones, slow, carries everything."},
    };

    private android.content.SharedPreferences pp() { return a.getSharedPreferences("paths", Activity.MODE_PRIVATE); }

    boolean pathAllowed(String id) {
        if (id.equals("hotspot")) return a.getSharedPreferences("hotspot", Activity.MODE_PRIVATE).getBoolean("enabled", true);
        return pp().getBoolean("allow_" + id, id.equals("wifi") || id.equals("lan") || id.equals("mobile"));   // no permission needed: on like on a computer (USB tethering counts as cable); mobile data on from the start: the internet is a full way, the monthly limit guards the plan (owner 21.12.2026 18:35)
    }

    /** Applies the switches to the running parts: the chat only talks over the local network when Wi-Fi or LAN is allowed. */
    void applyPaths() { chat.netAllowed = pathAllowed("wifi") || pathAllowed("lan"); }

    private String[] pathPermissions(String id) {
        int v = Build.VERSION.SDK_INT;
        switch (id) {
            case "wifi": case "hotspot": return v >= 33 ? new String[]{"android.permission.NEARBY_WIFI_DEVICES"} : new String[]{Manifest.permission.ACCESS_FINE_LOCATION};
            case "sms": return new String[]{Manifest.permission.SEND_SMS};
            case "call": return new String[]{Manifest.permission.CALL_PHONE, Manifest.permission.RECORD_AUDIO, Manifest.permission.READ_PHONE_STATE};
            case "sound": case "ultrasound": return new String[]{Manifest.permission.RECORD_AUDIO};
            case "bluetooth": return bluetoothPermissions();
            default: return new String[0];
        }
    }

    /** {"paths":[{id,title,icon,text,present,device_on,allowed,granted,needs,cost,limit_mb}]}: state of the device plus our own switch. */
    String paths() {
        try {
            JSONArray l = new JSONArray();
            ConnectivityManager cm = (ConnectivityManager) a.getSystemService(Context.CONNECTIVITY_SERVICE);
            boolean wifi = false, eth = false, cell = false;
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities c = cm.getNetworkCapabilities(n);
                if (c == null) continue;
                wifi |= c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
                eth |= c.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET);
                cell |= c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR);
            }
            PackageManager pm = a.getPackageManager();
            BluetoothAdapter bt = BluetoothAdapter.getDefaultAdapter();
            // Sound needs both ends: a speaker to send and a microphone to listen
            boolean mic = pm.hasSystemFeature(PackageManager.FEATURE_MICROPHONE) && pm.hasSystemFeature(PackageManager.FEATURE_AUDIO_OUTPUT);
            boolean usb = pm.hasSystemFeature(PackageManager.FEATURE_USB_HOST);
            boolean tel = pm.hasSystemFeature(PackageManager.FEATURE_TELEPHONY);
            boolean sim = false;
            if (tel) {
                TelephonyManager tm = (TelephonyManager) a.getSystemService(Context.TELEPHONY_SERVICE);
                // Any slot with a ready SIM (dual-SIM phones: the default slot may be empty)
                for (int i = 0; tm != null && i < Math.max(1, tm.getPhoneCount()); i++) sim |= tm.getSimState(i) == TelephonyManager.SIM_STATE_READY;
            }
            HotspotManager hm = HotspotManager.instance;
            String hr = hm == null ? "off" : hm.role;
            boolean usbDev = false;
            if (usb) { UsbManager um = (UsbManager) a.getSystemService(Context.USB_SERVICE); usbDev = um != null && !um.getDeviceList().isEmpty(); }
            for (String[] r : ROUTES) {
                String id = r[0];
                boolean present, on;
                switch (id) {
                    // on = the radio is on (a station link, or the Wi-Fi switch of the phone while it hosts a BYTE group and has no
                    // station link: before 0.167 the sheet said «Wi-Fi is off on this device» on the hosting phone B)
                    case "wifi": present = pm.hasSystemFeature(PackageManager.FEATURE_WIFI); on = wifi || wifiRadioOn(a); break;
                    case "lan": present = eth || cableUp(); on = present; break;
                    case "bluetooth": present = bt != null; on = bt != null && bt.isEnabled(); break;
                    case "sound": case "ultrasound": present = mic; on = mic; break;
                    case "mobile": present = tel && sim; on = present && cell; break;
                    case "sms": present = tel && sim; on = present; break;
                    case "call": present = tel && sim && mic; on = present; break;   // the node decides the rest (/api/phone)
                    // Local-only hotspot exists from Android 8 (API 26); "on" = this phone hosts or is connected to a BYTE hotspot
                    case "hotspot": present = Build.VERSION.SDK_INT >= 26 && pm.hasSystemFeature(PackageManager.FEATURE_WIFI); on = hr.equals("hosting") || hr.equals("joined"); break;
                    default: present = usb; on = usbDev;
                }
                if (!present && !id.equals("wifi")) continue;
                boolean granted = true;
                for (String p : pathPermissions(id)) if (!has(p)) granted = false;
                JSONObject po = new JSONObject().put("id", id).put("title", r[1]).put("icon", r[2]).put("text", r[3]).put("present", present).put("device_on", on)
                        .put("allowed", pathAllowed(id)).put("granted", granted).put("needs", pathPermissions(id).length > 0 ? "Permission (Android asks once)" : "")
                        .put("cost", id.equals("mobile")).put("limit_mb", id.equals("mobile") ? pp().getLong("limit_mb", 0) : 0);
                // Bluetooth: what the radio really does right now (looking / connected with whom / why not), for the connect page
                if (id.equals("bluetooth") && on && pathAllowed(id)) {
                    JSONObject bl = chat.bluetoothLine();
                    if (bl.has("line")) po.put("line", bl.getString("line")).put("line_state", bl.optString("state"));
                }
                l.put(po);
            }
            return new JSONObject().put("paths", l).toString();
        } catch (Exception e) { return "{\"paths\":[]}"; }
    }

    /** The Wi-Fi radio is switched on at the device (connected or not, hosting a group or not). */
    static boolean wifiRadioOn(Context c) {
        try {
            android.net.wifi.WifiManager wm = (android.net.wifi.WifiManager) c.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            return wm != null && wm.isWifiEnabled();
        } catch (Exception e) { return false; }
    }

    /** A cable network Android does not list as Ethernet: USB tethering (rndis/ncm) with an address. The node inside the
     *  app counts it as cable (LAN), so a phone on a USB cable reaches the computer over BYTE like over Wi-Fi. */
    static boolean cableUp() {
        try {
            for (java.net.NetworkInterface n : java.util.Collections.list(java.net.NetworkInterface.getNetworkInterfaces())) {
                String m = n.getName();
                if (!n.isUp() || !(m.startsWith("rndis") || m.startsWith("ncm") || m.startsWith("usb") || m.startsWith("eth"))) continue;
                for (java.net.InetAddress x : java.util.Collections.list(n.getInetAddresses())) if (x instanceof java.net.Inet4Address) return true;
            }
        } catch (Exception ignored) { }
        return false;
    }

    /** Switch a route for BYTE; Android asks for the rights of this route only now. */
    String setPath(String id, boolean on, long limitMb) {
        boolean known = false;
        for (String[] r : ROUTES) known |= r[0].equals(id);
        if (!known) return "{\"ok\":false}";
        if (id.equals("hotspot") && HotspotManager.instance != null) HotspotManager.instance.setEnabled(on);
        pp().edit().putBoolean("allow_" + id, on).putLong("limit_mb", limitMb >= 0 ? limitMb : pp().getLong("limit_mb", 0)).apply();
        applyPaths();
        if (id.equals("bluetooth")) {
            if (on) bluetoothStart();
            else {
                a.getSharedPreferences("permissions", Activity.MODE_PRIVATE).edit().putBoolean("bluetooth_on", false).apply();
                chat.useBluetooth(null);
                synchronized (this) { if (link != null) link.stop(); }   // really off: no advertising, no answering any more
            }
        } else if (on && !id.equals("wifi") && !id.equals("hotspot")) {
            // Wi-Fi and hotspot need the Wi-Fi scan permission, which is asked only where the scan is used (askScan: BYTE
            // hotspot switched on, Search tapped). The Wi-Fi way is also switched on by itself at app start (connect.js
            // wifiAuto) and by «Connect automatically»: asking here put a Location prompt on the screen with nothing tapped
            // (owner 30.12.2026 19:23: «the app keeps asking for permissions»).
            List<String> miss = new ArrayList<>();
            for (String p : pathPermissions(id)) if (!has(p)) miss.add(p);
            if (!miss.isEmpty()) a.requestPermissions(miss.toArray(new String[0]), CODE_PATH);
        }
        return "{\"ok\":true}";
    }

    /** Opens the system setting where the route can be switched on at the device (or the app settings). */
    void openPathSettings(String id) {
        String act;
        switch (id) {
            case "bluetooth": act = Settings.ACTION_BLUETOOTH_SETTINGS; break;
            case "wifi": case "hotspot": act = Settings.ACTION_WIFI_SETTINGS; break;
            case "mobile": case "lan": act = Settings.ACTION_WIRELESS_SETTINGS; break;
            default: act = null;
        }
        if (act == null) { openSettings(); return; }
        Intent i = new Intent(act);
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        a.startActivity(i);
    }

    void openSettings() {
        Intent i = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + a.getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        a.startActivity(i);
    }

    String repair() {
        try {
            if (missingPermissions().isEmpty()) return new JSONObject().put("ok", true).put("text", "All permissions are granted").toString();
            if (permanent()) {
                openSettings();
                return new JSONObject().put("ok", false).put("text", "Android no longer asks. In the app settings under \"Permissions\", allow everything.").toString();
            }
            ask();
            return new JSONObject().put("ok", false).put("text", "Please confirm the Android prompt").toString();
        } catch (Exception e) { return "{\"ok\":false}"; }
    }

    private boolean onWifi() {
        try {
            ConnectivityManager cm = a.getSystemService(ConnectivityManager.class);
            Network n = cm == null ? null : cm.getActiveNetwork();
            NetworkCapabilities c = n == null ? null : cm.getNetworkCapabilities(n);
            return c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
        } catch (Exception e) { return false; }
    }

    /** Mobile data is the active network: BYTE's internet way (own devices and a reachable BYTE node) runs over it. */
    private boolean onCellular() {
        try {
            ConnectivityManager cm = a.getSystemService(ConnectivityManager.class);
            Network n = cm == null ? null : cm.getActiveNetwork();
            NetworkCapabilities c = n == null ? null : cm.getNetworkCapabilities(n);
            return c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR);
        } catch (Exception e) { return false; }
    }

    /** Self-test in plain words. */
    String connection() {
        try {
            JSONObject m = chat.measurements();
            int nb = m.optInt("neighbors"), inboundOk = m.optInt("inbound_ok"), blocked = m.optInt("probably_blocked");
            boolean outOk = m.optBoolean("outbound_ok");
            JSONArray points = new JSONArray(), missing = new JSONArray();
            JSONArray rf = new JSONObject(permissions()).getJSONArray("missing");
            // Permissions are information here, never a problem, a «missing» line or a Repair reason: each one is asked where
            // it is used (owner 30.12.2026). The expert list shows them so one sees why the Wi-Fi scan is idle.
            if (rf.length() > 0) {
                StringBuilder s = new StringBuilder();
                for (int i = 0; i < rf.length(); i++) s.append(i > 0 ? ", " : "").append(rf.getJSONObject(i).getString("title"));
                points.put(new JSONObject().put("ok", true).put("text", "Not allowed: " + s + ". BYTE asks when a feature needs it."));
            }
            if (!scanGranted()) points.put(new JSONObject().put("ok", true).put("text", "\"" + scanTitle() + "\" is not allowed: no Wi-Fi scan for BYTE hotspots, BYTE connects over the other ways. It is asked when you switch the BYTE hotspot on or tap Search."));
            else if (rf.length() == 0) points.put(new JSONObject().put("ok", true).put("text", "All permissions are granted."));
            boolean wifi = onWifi();
            // Mobile data is a full way (owner 21.12.2026 18:35, «Connection restricted – Connect to Wi-Fi» on a phone with
            // mobile data): without Wi-Fi nothing is restricted as long as mobile data is on and allowed. Over it the
            // devices meet at a BYTE node that is reachable from the internet (mesh/p2p.py, docs/INTERNET-P2P.md).
            boolean mobile = !wifi && onCellular() && pathAllowed("mobile");
            if (mobile) points.put(new JSONObject().put("ok", true).put("text", "No Wi-Fi, mobile data is on: BYTE reaches other devices over the internet through a BYTE node that is reachable from the internet."));
            else if (!wifi) {
                points.put(new JSONObject().put("ok", false).put("text", "No Wi-Fi connected and mobile data is off for BYTE. Nearby devices are found on the same Wi-Fi, all others over mobile data (Settings › Ways to connect)."));
                missing.put("Connect to Wi-Fi or allow mobile data");
            }
            // Bluetooth only shows up once it has been switched on (permissions are asked at first use, not here)
            String bt = m.optString("bluetooth", "off");
            boolean btOn = a.getSharedPreferences("permissions", Activity.MODE_PRIVATE).getBoolean("bluetooth_on", false);
            if (btOn) {
                int bn = m.optInt("bluetooth_neighbors");
                if (!bluetoothGranted()) points.put(new JSONObject().put("ok", false).put("text", "Bluetooth: permission missing. Tap Bluetooth in the chat settings to allow it."));
                else if (!"on".equals(bt)) points.put(new JSONObject().put("ok", false).put("text", "Bluetooth is not running (" + bt + "). Is Bluetooth switched on in Android?"));
                else if (bn > 0) points.put(new JSONObject().put("ok", true).put("text", "Bluetooth: " + chat.bluetoothLine().optString("line", bn + " device(s) nearby") + (m.optBoolean("bluetooth_ok") ? ", exchange works." : ".")));
                else points.put(new JSONObject().put("ok", true).put("text", "Bluetooth: looking for BYTE devices, none found yet. A PC or Laptop with BYTE finds this phone by itself, nothing to pair."));
            }
            if (m.optBoolean("tcp_default") && m.optBoolean("udp_default")) points.put(new JSONObject().put("ok", true).put("text", "Ports 47471 and 47472 are free and used by BYTE."));
            else points.put(new JSONObject().put("ok", false).put("text", "A BYTE port is taken. BYTE works around it and actively looks for devices."));
            String status;
            int btNow = m.optJSONArray("bluetooth_names") == null ? 0 : m.optJSONArray("bluetooth_names").length();
            if (nb == 0 && btNow > 0) {
                points.put(new JSONObject().put("ok", true).put("text", btNow + " device(s) connected over Bluetooth, no Wi-Fi needed."));
                status = "good";
            } else if (nb == 0) {
                points.put(new JSONObject().put("ok", true).put("text", mobile
                        ? "No other device found yet. Over mobile data the devices meet at a BYTE node that is reachable from the internet; nearby ones on the same Wi-Fi."
                        : "No other device found yet. BYTE must also be running on the other device, on the same Wi-Fi."));
                status = !wifi && !mobile ? "problem" : "searching";
            } else if (inboundOk > 0) {
                points.put(new JSONObject().put("ok", true).put("text", nb + " device(s) nearby, reachable inbound and outbound."));
                status = "good";
            } else if (blocked > 0 && outOk) {
                points.put(new JSONObject().put("ok", false).put("text", "Other devices cannot reach this device directly. It still works: BYTE fetches the messages itself."));
                status = "restricted";
            } else if (blocked > 0) {
                points.put(new JSONObject().put("ok", false).put("text", "Devices nearby, but no connection in both directions. The Wi-Fi probably isolates devices from each other."));
                missing.put("Connection to the nearby devices");
                status = "problem";
            } else {
                points.put(new JSONObject().put("ok", true).put("text", nb + " device(s) found, checking the connection."));
                status = "searching";
            }
            return new JSONObject().put("platform", "Android").put("status", status).put("points", points).put("missing", missing)
                    .put("measurement", m).put("repair", blocked > 0).toString();
        } catch (Exception e) { return "{\"status\":\"problem\",\"points\":[],\"missing\":[\"Self-test failed\"],\"repair\":true}"; }
    }
}
