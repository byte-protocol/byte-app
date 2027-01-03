package org.bytenet.app;

import android.Manifest;
import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.location.LocationManager;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.NetworkRequest;
import android.net.wifi.ScanResult;
import android.net.wifi.WifiConfiguration;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.net.wifi.WifiNetworkSpecifier;
import android.net.wifi.WifiNetworkSuggestion;
import android.net.wifi.p2p.WifiP2pConfig;
import android.net.wifi.p2p.WifiP2pManager;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.URL;
import java.util.Enumeration;
import java.util.concurrent.TimeUnit;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * BYTE hotspot: devices find each other without a router (same rule as the node, byte-mesh).
 * Connected to a Wi-Fi: stay. A BYTE hotspot nearby: join it (Wi-Fi suggestion, as a fallback while the app is open
 * a WifiNetworkSpecifier request with one system dialog). Nothing nearby: wait rank*15 + (id % 10) s, then open our own
 * local-only hotspot (Android picks a random name and password; we hand them on as an "offer" and as a QR code).
 * owner 21.12.2026 (18:26-18:39): on a rooted phone (phone A, Magisk) the own hotspot is OPEN (no password), named
 * BYTE-Mesh-XXXX, with a captive portal (the node's welcome page: what BYTE is, the app, how the internet comes through BYTE)
 * and a guest firewall: nothing is forwarded from the hotspot interface, UDP 53 and TCP 80 of the guests go to the node
 * (iptables). Without root Android gives a LocalOnlyHotspot a random name and password that no app may set (the
 * SoftApConfiguration overload of startLocalOnlyHotspot is a system API on every Android, also 11/13); it has no upstream
 * by itself (tetherctrl_FORWARD DROP, empty tetherctrl_nat_POSTROUTING, phone A 21.12.2026), so guests never get the
 * phone's internet. The app then hands the name and password on as a QR code and the node serves the welcome page on the
 * hotspot's own address (POST /api/hotspot/offer {own, addr}); there is no captive portal without root.
 * owner 25.12.2026 13:21 (task 5b74, phone E showed «AndroidShare_8846»): the password shall be in the name. The one way
 * a phone without root can choose a name and password is a Wi-Fi Direct group (WifiP2pManager.createGroup with a
 * WifiP2pConfig, Android 10+): the group owner is an ordinary WPA2 access point for every phone and laptop, Android gives
 * it 192.168.49.1 and DHCP, no NAT (guests never get the phone's internet). Its name must start with «DIRECT-xy» (two
 * characters, no hyphen after them), so it is «DIRECT-BYTE @glen482913 12345678» (owner 1.1.2027 15:38: first BYTE, then the
 * device's @name = the wallet's free or bought handle, then the password; 15:39: the password is the same for every BYTE
 * hotspot, PASSWORD, because guests only reach the BYTE page anyway; the @name is shortened to the 32 bytes of an SSID, BYTE
 * and the password never; hotspotNameFor, node hotspot.hotspot_name_for). Every reader of names finds the password anywhere in
 * a name (pwInName, node hotspot.pw_in_name), also in the older «Password:…», «PW:…», «Passwort …», «BYTE pw …» names of
 * devices not yet updated. The group also opens next to a Wi-Fi the phone is on, on that Wi-Fi's channel (no random-name
 * hotspot any more, owner 1.1.2027 15:37); when no group can be made (no Wi-Fi Direct, busy, refused) the LocalOnlyHotspot
 * with its random name is the last fallback. Still no captive portal without root: the page says the address to open.
 * Pref hotspot.host = auto | root | p2p | lohs picks the way (tests).
 *
 * Network binding: a BYTE hotspot has no internet, so Android keeps mobile data as the default network and every
 * unbound socket would leave over mobile data. We do NOT bind the process (bindProcessToNetwork would cut fetch()
 * and the node off the internet). Instead ChatService.lanNetwork is set to the non-default Wi-Fi: only the chat's
 * UDP announces and its TCP exchanges are bound to it (Network.bindSocket); everything else keeps using mobile data.
 * The hosting side needs no binding: Android routes its hotspot subnet through the "local_network" table.
 */
final class HotspotManager {
    static final String PREFIX = "BYTE-Mesh-";
    static final int RANK = 2;   // host class "random": Android can only open a hotspot with a random name
    static HotspotManager instance;
    final Activity a;
    final ChatService chat;
    final WifiManager wm;
    final ConnectivityManager cm;
    final Handler main = new Handler(Looper.getMainLooper());
    volatile boolean foreground = true;

    // State (guarded by this)
    String role = "off", reason = "", wifiSsid, joinTarget;
    int waitS;
    long searchingSince, joinSince, lastScan, lastOffers, hostFailedAt, specAskedAt;
    final List<Seen> seen = new ArrayList<>();
    final Map<String, String> offered = new HashMap<>();   // ssid -> passphrase, offers of other devices (from the node)
    final Set<String> suggested = new HashSet<>();
    final List<WifiNetworkSuggestion> suggestions = new ArrayList<>();
    boolean suggestionsBlocked;
    WifiManager.LocalOnlyHotspotReservation reservation;
    boolean hostStarting;
    String hostFailReason = "";
    String hostSsid, hostPass;
    // Root (phone A): the own hotspot is an open soft AP started with root, plus captive portal and guest firewall
    Boolean rootCached;
    boolean rootHost;            // our hotspot runs as an open soft AP started with root
    String rootIf;               // its interface (ap0)
    String hostAddr;             // the hotspot's own address: the node's welcome page listens there
    String[] fwRules;            // the iptables rules in place (null = none); removed on stop
    long lastOwnPost;            // the node is told about the own hotspot every OWN_POST_MS while it runs
    final Set<String> openSeen = new HashSet<>();   // BYTE networks the scan reports open (no password): joined without one
    String hostWifi;            // the Wi-Fi the phone was on when it opened its hotspot (null = none): watched by the uplink guard
    long hostedAt;
    int apMissing;              // root/p2p: ticks in a row without the hotspot interface (Android closes an empty soft AP by itself)
    // No root: Wi-Fi Direct group with the password in its name (DIRECT-By-Password:dddddddd)
    WifiP2pManager p2p;
    WifiP2pManager.Channel p2pCh;
    boolean p2pHost;             // our hotspot is a Wi-Fi Direct group we own
    int p2pAttempt;              // createGroup tries so far: 0 «DIRECT-BYTE …» on the Wi-Fi's channel, 1 the same after removeGroup (a stale group), 2 «DIRECT-By-BYTE …» on 2.4 GHz, then the LocalOnlyHotspot
    String nudgedSsid; long nudgeSince; int nudges;   // a joined BYTE hotspot: Android asked to look at it again (the portal popup goes once our link stands)
    ConnectivityManager.NetworkCallback specCb;

    static synchronized HotspotManager start(Activity a, ChatService chat) {
        if (instance == null) instance = new HotspotManager(a, chat);
        return instance;
    }

    private HotspotManager(Activity a, ChatService chat) {
        this.a = a;
        this.chat = chat;
        wm = (WifiManager) a.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        cm = a.getSystemService(ConnectivityManager.class);
        new Thread(() -> { while (true) { try { tick(); } catch (Exception ignored) { } ChatService.sleep(5000); } }).start();
    }

    // --- Shared naming with the node (must match byte-mesh exactly) -------------------------------------------
    static String ssidFor(String id) { return PREFIX + id.substring(0, 4).toUpperCase(); }

    static String passphraseFor(String ssid) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(("BYTE-Mesh-v1|" + ssid).getBytes(StandardCharsets.UTF_8));
            return "bytemesh-" + ChatService.hex(h).substring(0, 16);
        } catch (Exception e) { throw new RuntimeException(e); }
    }

    static final Pattern PW_NAME = Pattern.compile("(?:BYTE(?: @\\S+)? |Password: ?|PW: ?|Passwort: ?|Passwort |BYTE pw )(\\d{8})(?!\\d)");   // a name that carries its password, anywhere in it (node hotspot.PW_NAME): «BYTE @name 12345678» / «BYTE 12345678» (0.191) and the older «Password:…» (0.150-0.190), «PW:…», «Passwort:…» / «Passwort …», «BYTE pw …»
    static final int OWN_POST_MS = 30000;
    static final String WORD = "BYTE";                  // the hotspot name says BYTE, the device's @name and the password (node hotspot.HOTSPOT_WORD)
    static final String PASSWORD = "12345678";          // the one password of every BYTE hotspot (node hotspot.HOTSPOT_PASSWORD; owner 1.1.2027 15:39)
    static final int SSID_MAX = 32;                     // bytes an SSID may have
    static final String P2P_PREFIX = "DIRECT-";         // Android demands DIRECT-xy at the start of a Wi-Fi Direct group name: two characters, no hyphen
    // after them (WifiP2pConfig.Builder.setNetworkName checks ^DIRECT-[a-zA-Z0-9]{2}.*, AOSP android10-release and main), so the BY of BYTE are the xy
    static final String P2P_PREFIX_OLD = "DIRECT-By-";  // the classic form with its own two characters: the third try when a chip refuses the short one

    /** The password a name carries, else null: "BYTE @glen482913 12345678", "DIRECT-BYTE @glen482913 12345678", "BYTE 12345678" -> "12345678";
     *  the older "Password:48213977" / "DIRECT-By-PW:48213977" / "Passwort 48213977" / "BYTE pw 48213977" -> their digits. */
    static String pwInName(String ssid) {
        if (ssid == null) return null;
        Matcher m = PW_NAME.matcher(ssid);
        return m.find() ? m.group(1) : null;
    }

    /** The name of a BYTE hotspot where a password is a must: «BYTE @glen482913 12345678» (owner 1.1.2027 15:38), `prefix` = what the
     *  platform puts in front («DIRECT-» for the Wi-Fi Direct group). Within the 32 bytes of an SSID: the @name is shortened first
     *  (by whole characters), BYTE and the password are always complete; no room for one character of the @name -> «BYTE 12345678».
     *  The same as the node's hotspot.hotspot_name_for. */
    static String hotspotNameFor(String nick, String prefix) {
        String label = nick == null ? "" : nick.trim();
        if (label.startsWith("@")) label = label.substring(1).trim();
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < label.length(); ) {
            int c = label.codePointAt(i);
            if (!Character.isWhitespace(c) && !Character.isISOControl(c)) sb.appendCodePoint(c);
            i += Character.charCount(c);
        }
        label = sb.toString();
        String tail = " " + PASSWORD;
        int room = SSID_MAX - utf8(prefix + WORD + " @" + tail);
        while (!label.isEmpty() && utf8(label) > room) label = label.substring(0, label.offsetByCodePoints(label.length(), -1));
        return prefix + WORD + (label.isEmpty() ? "" : " @" + label) + tail;
    }

    static int utf8(String s) { return s.getBytes(StandardCharsets.UTF_8).length; }

    /** The Wi-Fi Direct group name of this phone: «DIRECT-BYTE @glen482913 12345678» (32 bytes for a free name). */
    static String p2pNameFor(String nick) { return hotspotNameFor(nick, P2P_PREFIX); }

    /** The 8 digits the node used as a password until 0.190 (same as hotspot.digits_for); kept for the older names of devices not
     *  yet updated (a joiner reads the digits from the name itself, pwInName). */
    static String digitsFor(String id) {
        try {
            byte[] h = MessageDigest.getInstance("SHA-256").digest(("BYTE-pw-v1|" + id).getBytes(StandardCharsets.UTF_8));
            java.math.BigInteger n = new java.math.BigInteger(1, h).mod(java.math.BigInteger.valueOf(100_000_000L));
            return String.format(java.util.Locale.ROOT, "%08d", n.longValue());
        } catch (Exception e) { throw new RuntimeException(e); }
    }

    /** The iptables rules of the guest firewall (HART, owner 21.12.2026 18:39: guests never reach the phone's internet
     *  directly, only BYTE): no forwarding from the hotspot interface, the guests' DNS and HTTP go to the node (captive
     *  portal). Each rule without "iptables -I"/"-D" in front, so the same text adds and removes it. */
    static String[] firewallRules(String ifc, String addr, int dnsPort, int webPort) {
        return new String[] {
            "FORWARD -i " + ifc + " -j DROP",
            "-t nat PREROUTING -i " + ifc + " -p udp --dport 53 -j DNAT --to-destination " + addr + ":" + dnsPort,
            "-t nat PREROUTING -i " + ifc + " -p tcp --dport 80 -j DNAT --to-destination " + addr + ":" + webPort,
        };
    }

    /** One rule text -> the add / check / delete command ("-t nat" must come first). */
    static String iptables(String action, String rule) {
        if (rule.startsWith("-t nat ")) return "iptables -t nat " + action + " " + rule.substring(7);
        return "iptables " + action + " " + rule;
    }

    /** Root soft AP: Android closes an empty soft AP by itself after 10 idle minutes (SoftApManager auto shutdown; phone A
     *  25.12.2026: the address went 9-10 min after every start while the app kept saying «open», task 5b74). The app
     *  notices the lost interface after GONE_TICKS ticks (5 s each), cleans up and, with the own switch on, opens it again. */
    static final int GONE_TICKS = 2;
    static final String GONE = "Android closed the empty hotspot by itself (it does after 10 minutes without a guest). BYTE opens it again.";

    /** The root soft AP is gone: it ran, its interface has no address for `missing` ticks in a row. */
    static boolean apGone(boolean rootHost, boolean apPresent, int missing) { return rootHost && !apPresent && missing >= GONE_TICKS; }

    /** Wait before opening our own hotspot, in seconds: rank*15 + (first 4 hex digits of the id) % 10. */
    static int delayFor(String id, int rank) { return rank * 15 + Integer.parseInt(id.substring(0, 4), 16) % 10; }

    // --- Client and hotspot at the same time (owner 15.12.2026: never sacrifice the Wi-Fi the phone is on) ---------
    static final String NO_PARALLEL = "This phone's Wi-Fi chip cannot stay on your Wi-Fi and open a hotspot at the same time, so BYTE keeps your Wi-Fi.";
    static final int GUARD_MS = 15000;   // a hotspot next to the Wi-Fi counts as fine once the Wi-Fi is still there after this

    /**
     * Why the own hotspot must not open now (null = it may). onWifi: the phone is on a Wi-Fi; staAp: Android's own answer
     * (Android 11+: WifiManager.isStaApConcurrencySupported), null below; learned: 1 = a hotspot once opened next to the
     * Wi-Fi and the Wi-Fi stayed, 0 = the Wi-Fi went off (the guard closed the hotspot again), -1 = never tried.
     */
    static String keepWifi(boolean onWifi, Boolean staAp, int learned) {
        if (!onWifi) return null;
        if (Boolean.FALSE.equals(staAp) || learned == 0) return NO_PARALLEL;
        return null;
    }

    /** Uplink guard: the hotspot was opened next to the Wi-Fi `before`; is it still on a Wi-Fi now? "close" = no (close the
     *  hotspot, Android brings the Wi-Fi back), "kept" = yes for GUARD_MS (remember: this phone can do both), "watch" = wait. */
    static String guard(String before, boolean onWifiNow, long sinceMs) {
        if (before == null) return "none";
        if (!onWifiNow) return "close";
        return sinceMs >= GUARD_MS ? "kept" : "watch";
    }

    Boolean staAp() {
        if (Build.VERSION.SDK_INT < 30) return null;
        try { return wm.isStaApConcurrencySupported(); } catch (Exception e) { return null; }
    }

    int learnedStaAp() { return prefs().getInt("sta_ap", -1); }

    // --- The rule (pure, unit-tested in tools/hotspot/HotspotTest.java) ----------------------------------------
    static final class Seen {
        final String ssid; final int signal;
        Seen(String ssid, int signal) { this.ssid = ssid; this.signal = signal; }
    }

    static final class Decision {
        final String role, action, target, reason; final int waitS;
        Decision(String role, String action, String target, int waitS, String reason) { this.role = role; this.action = action; this.target = target; this.waitS = waitS; this.reason = reason; }
    }

    /**
     * enabled: own switch; wifi: SSID of the connected Wi-Fi ("" if connected but unknown, null if none); wifiIsByte: that Wi-Fi is a
     * BYTE hotspot; neighbours: BYTE devices heard on it; hosting: our hotspot is up; seen: BYTE hotspots in the scan;
     * searchingMs: how long we have been searching without Wi-Fi; id: own hex id. Actions: stop, stay, join, wait, host.
     */
    static Decision decide(boolean enabled, String wifi, boolean wifiIsByte, int neighbours, boolean hosting, List<Seen> seen, long searchingMs, String id) {
        if (!enabled) return new Decision("off", "stop", null, 0, "The BYTE hotspot is switched off.");
        if (hosting) return new Decision("hosting", "host", null, 0, "This phone is a BYTE hotspot. Other devices can join it.");
        if (wifi != null) {
            if (wifiIsByte) return new Decision("joined", "stay", wifi, 0, "Connected to the BYTE hotspot " + wifi + ".");
            // Never leave an existing Wi-Fi to join a BYTE hotspot
            return new Decision("staying", "stay", null, 0, neighbours > 0 ? "You are on a Wi-Fi with BYTE devices. BYTE stays on it."
                    : "You are on a Wi-Fi. BYTE stays on it and looks for devices there.");
        }
        Seen best = null;
        for (Seen s : seen) if (best == null || s.signal > best.signal || (s.signal == best.signal && s.ssid.compareTo(best.ssid) < 0)) best = s;
        if (best != null) return new Decision("searching", "join", best.ssid, 0, "Found the BYTE hotspot " + best.ssid + ". Connecting.");
        int left = (int) Math.max(0, (delayFor(id, RANK) * 1000L - searchingMs + 999) / 1000);
        if (left > 0) return new Decision("waiting", "wait", null, left, "Looking for BYTE hotspots nearby. If none shows up, this phone opens one in " + left + " s.");
        return new Decision("hosting", "host", null, 0, "No BYTE hotspot nearby. This phone opens one now.");
    }

    // --- Settings -------------------------------------------------------------------------------------------
    SharedPreferences prefs() { return a.getSharedPreferences("hotspot", Activity.MODE_PRIVATE); }

    boolean enabled() { return prefs().getBoolean("enabled", true); }

    /** The own hotspot switch (Sharing > Hotspot, owner 15.12.2026): on = open this phone's hotspot now so others can join,
     *  also while the phone is on a Wi-Fi (the automatic rule never leaves or doubles a Wi-Fi, so before 0.44 the switch
     *  only set «enabled», which was on already, and stayed off without a word). Off from the factory. */
    boolean share() { return prefs().getBoolean("share", false); }

    String setShare(boolean on) {
        prefs().edit().putBoolean("share", on).apply();
        synchronized (this) { hostFailedAt = 0; if (!on) stopHosting(); }
        if (on && !granted()) a.runOnUiThread(() -> { if (a instanceof MainActivity && ((MainActivity) a).vb != null) ((MainActivity) a).vb.askScan(); });   // just in time
        step();
        return json();
    }

    String setEnabled(boolean on) {
        prefs().edit().putBoolean("enabled", on).apply();
        step();   // without asking the node first: the switch answers at once
        if (on) tickAsync();
        return json();
    }

    // --- Device state ---------------------------------------------------------------------------------------
    static String scanPermission() { return Build.VERSION.SDK_INT >= 33 ? "android.permission.NEARBY_WIFI_DEVICES" : Manifest.permission.ACCESS_FINE_LOCATION; }

    boolean granted() { return a.checkSelfPermission(scanPermission()) == PackageManager.PERMISSION_GRANTED; }

    /** Up to Android 12 the Wi-Fi scan (and the hotspot) also need the location switch of the device. */
    boolean locationOn() {
        if (Build.VERSION.SDK_INT >= 33) return true;
        try { LocationManager lm = a.getSystemService(LocationManager.class); return lm != null && lm.isLocationEnabled(); } catch (Exception e) { return false; }
    }

    /** The connected Wi-Fi network (null if none) and whether it is the default network. */
    Network wifiNetwork() {
        try {
            for (Network n : cm.getAllNetworks()) {
                NetworkCapabilities c = cm.getNetworkCapabilities(n);
                if (c != null && c.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)) return n;
            }
        } catch (Exception ignored) { }
        return null;
    }

    String currentSsid() {
        try {
            WifiInfo i = wm.getConnectionInfo();
            String s = i == null ? null : i.getSSID();
            if (s == null || s.equals(WifiManager.UNKNOWN_SSID) || s.isEmpty()) return "";
            return s.startsWith("\"") && s.endsWith("\"") && s.length() > 1 ? s.substring(1, s.length() - 1) : s;
        } catch (Exception e) { return ""; }
    }

    /** A BYTE network: BYTE-Mesh-XXXX, an owner's BYTE-… name, "PW:dddddddd", or an offered random name. */
    boolean isByte(String ssid) { return ssid != null && (ssid.startsWith("BYTE-") || pwInName(ssid) != null || offered.containsKey(ssid)); }

    /** The password to join: offered, from the name, none for a network the scan reports open, else the computed one. */
    String passFor(String ssid) {
        if (offered.containsKey(ssid)) return offered.get(ssid);
        String d = pwInName(ssid);
        if (d != null) return d;
        if (openSeen.contains(ssid)) return null;
        return ssid.startsWith("BYTE-") ? passphraseFor(ssid) : null;
    }

    boolean hosting() { return reservation != null || rootHost || p2pHost; }

    /** Which way opens the own hotspot: auto (root -> Wi-Fi Direct group -> LocalOnlyHotspot), root, p2p, lohs (pref hotspot.host). */
    String hostMode() { String m = prefs().getString("host", "auto"); return m == null ? "auto" : m; }

    /** The device's @name for the hotspot name, as the node last told it (GET /api/hotspot own.nick, kept in pref hotspot.nick
     *  so the group opens under it before the node answers); "" while the wallet has no handle yet -> «BYTE 12345678». */
    String nickPref() { String n = prefs().getString("nick", ""); return n == null ? "" : n; }

    /** The node named the device's @name: keep it; a Wi-Fi Direct group running under another name is closed and reopened
     *  (the wallet took or bought a handle while the hotspot ran). */
    void nickFromNode(String nick) {
        String n = nick == null ? "" : nick.trim();
        if (n.equals(nickPref())) return;
        prefs().edit().putString("nick", n).apply();
        boolean reopen;
        synchronized (this) { reopen = p2pHost && hostSsid != null && !hostSsid.equals(p2pNameFor(n)) && !hostSsid.equals(hotspotNameFor(n, P2P_PREFIX_OLD)); }
        if (reopen) { stopHosting(); if (share() || enabled()) { synchronized (this) { hostFailedAt = 0; } step(); } }
    }

    // --- Root (phone A, Magisk) -------------------------------------------------------------------------------
    /** Runs one command as root; null when su is missing, refused, fails or takes longer than timeoutMs. Never throws. */
    static String su(String cmd, int timeoutMs) {
        try {
            Process p = new ProcessBuilder("su", "-c", cmd).redirectErrorStream(true).start();
            StringBuilder sb = new StringBuilder();
            Thread rd = new Thread(() -> {
                try (BufferedReader r = new BufferedReader(new InputStreamReader(p.getInputStream()))) {
                    String l; while ((l = r.readLine()) != null) sb.append(l).append('\n');
                } catch (Exception ignored) { }
            });
            rd.start();
            if (!p.waitFor(timeoutMs, TimeUnit.MILLISECONDS)) { p.destroyForcibly(); return null; }
            rd.join(1500);
            return p.exitValue() == 0 ? sb.toString() : null;
        } catch (Exception e) { return null; }
    }

    boolean root() {
        if (rootCached == null) { String o = su("id", 6000); rootCached = o != null && o.contains("uid=0"); }
        return rootCached;
    }

    /** The hotspot interface and its IPv4 address ({name, address}), null while none: ap0 / swlan0 / wlan1 / softap0 or a
     *  p2p interface with an address. Prefer apAddress(boolean): phone A 25.12.2026 16:01 (task 1f9e) restarted into the root
     *  soft AP while the Wi-Fi Direct group of the run before still held 192.168.49.1, took that address for BYTE-Mesh-6ABD,
     *  and the node answered «No own-hotspot address on this device»: no welcome page, no captive portal. */
    static String[] apAddress() { return apAddress(null); }

    /** The address of our kind of hotspot only: p2p = TRUE -> the Wi-Fi Direct group (p2p-wlan0-0 / p2p0), FALSE -> the soft AP /
     *  LocalOnlyHotspot (ap0 / swlan0 / softap0 / wlan1), null -> either. */
    static String[] apAddress(Boolean p2p) {
        try {
            Enumeration<NetworkInterface> it = NetworkInterface.getNetworkInterfaces();
            while (it != null && it.hasMoreElements()) {
                NetworkInterface ni = it.nextElement();
                String n = ni.getName();
                if (n == null || !apInterface(n, p2p)) continue;
                if (!ni.isUp()) continue;
                Enumeration<InetAddress> as = ni.getInetAddresses();
                while (as.hasMoreElements()) {
                    InetAddress a = as.nextElement();
                    if (a instanceof Inet4Address && !a.isLoopbackAddress()) return new String[] { n, a.getHostAddress() };
                }
            }
        } catch (Exception ignored) { }
        return null;
    }

    /** Is this interface name a hotspot of the asked kind (see apAddress(Boolean))? */
    static boolean apInterface(String n, Boolean p2p) {
        boolean group = n.startsWith("p2p"), ap = n.startsWith("ap") || n.startsWith("swlan") || n.startsWith("softap") || n.equals("wlan1");
        return p2p == null ? group || ap : p2p ? group : ap;
    }

    /** Does an interface that is up still carry this IPv4 address? The watch in tick(): our own hotspot address, not any hotspot. */
    static boolean hasAddress(String addr) {
        if (addr == null) return false;
        try {
            Enumeration<NetworkInterface> it = NetworkInterface.getNetworkInterfaces();
            while (it != null && it.hasMoreElements()) {
                NetworkInterface ni = it.nextElement();
                if (!ni.isUp()) continue;
                Enumeration<InetAddress> as = ni.getInetAddresses();
                while (as.hasMoreElements()) if (addr.equals(as.nextElement().getHostAddress())) return true;
            }
        } catch (Exception ignored) { }
        return false;
    }

    /** Open BYTE hotspot with root: `cmd wifi start-softap <BYTE-Mesh-XXXX> open` (Android 11+), then Android's own
     *  tethering stack gives the interface its address and DHCP (no NAT: the shell soft AP never shares the internet);
     *  the node is told (welcome page + captive DNS on that address), then the guest firewall points the guests at it. */
    private boolean startRootHosting() {
        String ssid = ssidFor(chat.me);
        if (Build.VERSION.SDK_INT < 30 || su("cmd wifi start-softap '" + ssid + "' open", 20000) == null) return false;
        String[] ap = null;
        for (int i = 0; i < 30 && ap == null; i++) { ChatService.sleep(500); ap = apAddress(false); }   // never a group's address
        if (ap == null) { su("cmd wifi stop-softap", 8000); return false; }
        dropStaleRules(ap[0]);   // rules of an earlier run nobody removed (the app was killed while hosting, another address)
        synchronized (this) {
            rootHost = true; rootIf = ap[0]; hostAddr = ap[1]; hostSsid = ssid; hostPass = null; hostedAt = System.currentTimeMillis(); apMissing = 0;
            role = "hosting"; reason = "This phone's BYTE hotspot " + ssid + " is open, no password. Whoever joins lands on the BYTE page.";
        }
        postOwn();
        applyFirewall();
        return true;
    }

    /** After the node opened the welcome page and its captive DNS on the hotspot address: the iptables rules (once). */
    private void applyFirewall() {
        String ifc, addr;
        synchronized (this) { if (!rootHost || fwRules != null) return; ifc = rootIf; addr = hostAddr; }
        String r = node("/hotspot", null);
        if (r == null) return;
        int web = 0, dns = 0;
        try {
            JSONObject w = new JSONObject(r).optJSONObject("welcome");
            if (w == null || !w.optBoolean("on")) return;
            String url = w.optString("url", "");
            Matcher m = Pattern.compile("^http://[^/:]+(?::(\\d+))?/").matcher(url);
            if (!m.find()) return;
            web = m.group(1) == null ? 80 : Integer.parseInt(m.group(1));
            dns = w.isNull("dns_port") ? 0 : w.optInt("dns_port", 0);
        } catch (Exception e) { return; }
        if (dns <= 0) return;   // the node's captive DNS is not up yet: next tick
        String[] rules = firewallRules(ifc, addr, dns, web);
        for (String rule : rules) if (su(iptables("-C", rule), 5000) == null) su(iptables("-I", rule), 5000);
        synchronized (this) { fwRules = rules; }
    }

    private void stopRootHosting() {
        String[] rules; String ifc;
        synchronized (this) { rules = fwRules; fwRules = null; ifc = rootIf; rootHost = false; rootIf = null; apMissing = 0; }
        if (rules != null) for (String rule : rules) for (int i = 0; i < 5 && su(iptables("-C", rule), 5000) != null; i++) su(iptables("-D", rule), 5000);
        if (ifc != null) dropStaleRules(ifc);
        su("cmd wifi stop-softap", 10000);
    }

    /** Every rule of ours on the hotspot interface (FORWARD and nat PREROUTING, «-i ap0»): Android keeps its own tethering
     *  rules in sub-chains (tetherctrl_*), so these are ours, also those of a run that ended without stopRootHosting. */
    static void dropStaleRules(String ifc) {
        for (String table : new String[] { "", "-t nat " }) {
            String chain = table.isEmpty() ? "FORWARD" : "PREROUTING";
            String out = su("iptables " + table + "-S " + chain, 5000);
            if (out == null) continue;
            for (String l : out.split("\n")) {
                l = l.trim();
                if (!l.startsWith("-A " + chain + " -i " + ifc + " ")) continue;
                su("iptables " + table + "-D " + l.substring(3), 5000);
            }
        }
    }

    /** The root soft AP or the Wi-Fi Direct group went away under us (Android's idle shutdown, Wi-Fi toggled, the system
     *  removed the group): clean up like a stop, tell the node, and let step() open it again at once while the own switch is on. */
    private void hostGone() {
        String ss; boolean wasRoot, wasP2p;
        synchronized (this) { ss = hostSsid; wasRoot = rootHost; wasP2p = p2pHost; hostSsid = null; hostPass = null; hostAddr = null; hostWifi = null; hostFailedAt = 0; role = "waiting"; reason = GONE; }
        if (wasRoot) stopRootHosting();
        if (wasP2p) stopP2pHosting();
        if (ss != null) postClosed(ss);
        step();
    }

    // --- No root: Wi-Fi Direct group whose name carries the password (owner 25.12.2026 13:21) -------------------------
    private boolean p2pReady() {
        if (Build.VERSION.SDK_INT < 29 || !a.getPackageManager().hasSystemFeature(PackageManager.FEATURE_WIFI_DIRECT)) return false;
        try {
            if (p2p == null) p2p = (WifiP2pManager) a.getApplicationContext().getSystemService(Context.WIFI_P2P_SERVICE);
            if (p2p != null && p2pCh == null) p2pCh = p2p.initialize(a.getApplicationContext(), Looper.getMainLooper(), null);
        } catch (Exception e) { return false; }
        return p2p != null && p2pCh != null;
    }

    /** createGroup with our name and the one password; Android answers on the main looper. Tries (p2pAttempt): «DIRECT-BYTE @name
     *  12345678» on the channel of the Wi-Fi the phone is on; the same after removeGroup (a group left from before, BUSY); the
     *  classic «DIRECT-By-BYTE @name 12345678» on 2.4 GHz (a chip that refuses the short prefix or the channel); then the
     *  LocalOnlyHotspot. */
    private void startP2pHosting() {
        if (!p2pReady()) { startLocalOnly(); return; }
        final boolean classic; synchronized (this) { classic = p2pAttempt >= 2; }
        final String name = hotspotNameFor(nickPref(), classic ? P2P_PREFIX_OLD : P2P_PREFIX), pass = PASSWORD;
        try {
            // On the channel of the Wi-Fi the phone is on (phone A 25.12.2026: the group on another channel made a single-radio chip
            // hop between both, its own Wi-Fi link dropped for minutes), else 2.4 GHz for every guest device
            int freq = classic ? 0 : staFrequency();
            WifiP2pConfig.Builder b = new WifiP2pConfig.Builder().setNetworkName(name).setPassphrase(pass).enablePersistentMode(false);
            if (freq > 0) b.setGroupOperatingFrequency(freq); else b.setGroupOperatingBand(WifiP2pConfig.GROUP_OWNER_BAND_2GHZ);
            WifiP2pConfig cfg = b.build();
            p2p.createGroup(p2pCh, cfg, new WifiP2pManager.ActionListener() {
                @Override public void onSuccess() { new Thread(() -> p2pHosted(name, pass)).start(); }
                @Override public void onFailure(int reason) { p2pFailed(reason); }
            });
        } catch (Exception e) { p2pFailed(-1); }
    }

    private void p2pFailed(int reason) {
        int n; synchronized (this) { n = ++p2pAttempt; }
        if (n <= 2) {   // BUSY (2) is usual when an old group of ours still exists: remove it, try again (the third try with the classic prefix)
            try { p2p.removeGroup(p2pCh, null); } catch (Exception ignored) { }
            main.postDelayed(this::startP2pHosting, 1500);
            return;
        }
        startLocalOnly();   // the random name, the last resort
    }

    /** The group is up: its interface (p2p-wlan0-0 / p2p0) gets 192.168.49.1 a moment later; then the node learns it. */
    private void p2pHosted(String name, String pass) {
        String[] ap = null;
        for (int i = 0; i < 30 && ap == null; i++) { ChatService.sleep(500); ap = apAddress(true); }
        if (ap == null) { try { p2p.removeGroup(p2pCh, null); } catch (Exception ignored) { } startLocalOnly(); return; }
        synchronized (this) {
            if (!enabled() && !share()) { hostStarting = false; }
            p2pHost = true; hostAddr = ap[1]; hostSsid = name; hostPass = pass; hostedAt = System.currentTimeMillis(); apMissing = 0; hostStarting = false; p2pAttempt = 0;
            role = "hosting"; reason = P2P_LINE(name);
        }
        if (!enabled() && !share()) { stopHosting(); return; }
        postOwn();
    }

    /** The frequency (MHz) of the Wi-Fi this phone is connected to, 0 when none. */
    int staFrequency() {
        try { if (wifiNetwork() == null) return 0; WifiInfo i = wm.getConnectionInfo(); return i == null ? 0 : Math.max(0, i.getFrequency()); } catch (Exception e) { return 0; }
    }

    static String P2P_LINE(String name) { return "This phone's BYTE hotspot " + name + " is open. The password is the number at the end of the name. Whoever joins opens the BYTE page at the address shown."; }

    private void stopP2pHosting() {
        synchronized (this) { p2pHost = false; apMissing = 0; }
        try { if (p2p != null && p2pCh != null) p2p.removeGroup(p2pCh, null); } catch (Exception ignored) { }
    }

    /** The node learns the own hotspot (and its address): it serves the welcome page there, with root also the captive DNS. */
    void postOwn() {
        String ss, pp, addr; boolean open, captive;
        synchronized (this) {
            if (!hosting() || hostSsid == null) return;
            if (hostAddr == null) { String[] ap = apAddress(p2pHost); if (ap != null) hostAddr = ap[1]; }
            ss = hostSsid; pp = hostPass; addr = hostAddr; open = pp == null || pp.isEmpty(); captive = rootHost; lastOwnPost = System.currentTimeMillis();
        }
        try {
            JSONObject j = new JSONObject().put("ssid", ss).put("passphrase", pp == null ? "" : pp).put("from", chat.name).put("own", true)
                    .put("open", open).put("captive", captive);
            if (addr != null) j.put("addr", addr);
            node("/hotspot/offer", j.toString());
        } catch (Exception ignored) { }
    }

    void postClosed(String ss) {
        if (ss == null) return;
        try { node("/hotspot/offer", new JSONObject().put("ssid", ss).put("own", true).put("closed", true).toString()); } catch (Exception ignored) { }
    }

    // --- Loop -----------------------------------------------------------------------------------------------
    /** One step of the rule; the node is asked for offers first, outside the lock (it may take a few seconds). */
    void tick() {
        long t = System.currentTimeMillis();
        if (t - lastOffers > 15000 && (enabled() || share())) { lastOffers = t; readOffers(); }   // also while only hosting: the node names the device's @name for the group name
        step();
        nudge(t);
        boolean up, watch, isP2p; String ha; synchronized (this) { up = hosting() && hostSsid != null; watch = rootHost || p2pHost; isP2p = p2pHost; ha = hostAddr; }
        if (watch) {
            boolean present = ha != null ? hasAddress(ha) : apAddress(isP2p) != null;   // OUR address, not any hotspot interface
            int missing; synchronized (this) { missing = apMissing = present ? 0 : apMissing + 1; }
            if (apGone(true, present, missing)) { hostGone(); return; }
        }
        if (up) {
            if (t - lastOwnPost > OWN_POST_MS) postOwn();   // the node keeps the welcome page while we re-post
            if (rootHost && fwRules == null) applyFirewall();
        }
    }

    /** A BYTE hotspot this phone joined (Wi-Fi suggestion, in the background): Android probed it the moment it joined, before our
     *  BYTE link stood, so a host with a captive portal (a PC, a rooted phone) answered with the portal and Android shows «Sign in
     *  to network» (a device with the app must never see that, owner 1.1.2027 15:41). Once joined, ask Android to look again
     *  (reportNetworkConnectivity): the host's portal now knows this device (its link stands, hotspot.known_device) and lets the
     *  probe through to the real answer, the popup goes. Three times: 8 s, 30 s and 90 s after the join, also on a Wi-Fi that is no BYTE name but stands flagged as a portal (the PC's own hotspot). */
    private void nudge(long t) {
        Network wn = wifiNetwork();
        String s; boolean host; synchronized (this) { s = wifiSsid; host = hosting(); }
        if (wn == null || s == null || s.isEmpty() || !(isByte(s) || captive(wn))) { nudgedSsid = null; nudges = 0; return; }
        if (!s.equals(nudgedSsid)) { nudgedSsid = s; nudgeSince = t; nudges = 0; return; }
        long since = t - nudgeSince;
        if ((nudges == 0 && since >= 8000) || (nudges == 1 && since >= 30000) || (nudges == 2 && since >= 90000)) {
            nudges++;
            try { cm.reportNetworkConnectivity(wn, true); } catch (Exception ignored) { }
        }
    }

    /** Has Android flagged this network as a captive portal (the «Sign in to network» notice stands)? Also the owner's own
     *  hotspot of a PC (Hotspot-24: not a BYTE name, the portal behind its switch) is asked again once our link stands there. */
    private boolean captive(Network n) {
        try { NetworkCapabilities c = cm.getNetworkCapabilities(n); return c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL); } catch (Exception e) { return false; }
    }

    private synchronized void step() {
        long t = System.currentTimeMillis();
        boolean on = enabled();
        Network wn = wifiNetwork();
        // Chat over a Wi-Fi that is not the default network (BYTE hotspot without internet): bind only the chat to it
        Network def = cm.getActiveNetwork();
        chat.lanNetwork = wn != null && !wn.equals(def) ? wn : null;
        if (hosting()) {
            String g = guard(hostWifi, wn != null, t - hostedAt);
            if (g.equals("close")) {     // the chip dropped the Wi-Fi for the hotspot: close it now, never again next to a Wi-Fi
                stopHosting();
                prefs().edit().putInt("sta_ap", 0).apply();
                hostFailedAt = t; hostFailReason = NO_PARALLEL;
                role = "unavailable"; reason = NO_PARALLEL; waitS = 0;
                return;
            }
            if (g.equals("kept")) { prefs().edit().putInt("sta_ap", 1).apply(); hostWifi = null; }
        }
        if (share()) {     // the own hotspot switch: open it now, whatever the automatic rule would do
            if ((!granted() || !locationOn()) && !root()) {
                if (!hosting()) {
                    role = "unavailable"; waitS = 0;
                    reason = !granted() ? "Allow location: Android opens a hotspot only with it." : "Turn on location: Android opens a hotspot only with it.";
                    return;
                }
            }
            wifiSsid = wn == null ? null : currentSsid();
            if (hosting()) { role = "hosting"; reason = rootHost ? "This phone's BYTE hotspot " + hostSsid + " is open, no password. Whoever joins lands on the BYTE page."
                    : p2pHost ? P2P_LINE(hostSsid) : "This phone's hotspot is open. Other devices can join it."; return; }
            if (!foreground) { role = "waiting"; reason = "Open BYTE to open the hotspot on this phone."; return; }
            String keep = keepWifi(wn != null, staAp(), learnedStaAp());
            if (keep != null) { role = "unavailable"; reason = keep; waitS = 0; return; }
            if (t - hostFailedAt < 60000) { role = "unavailable"; reason = hostFailReason; return; }
            role = "waiting"; reason = wn != null ? "Opening the hotspot next to your Wi-Fi" + (wifiSsid == null || wifiSsid.isEmpty() ? "." : " " + wifiSsid + ".") : "Opening the hotspot.";
            hostWifi = wn != null ? (wifiSsid == null || wifiSsid.isEmpty() ? "Wi-Fi" : wifiSsid) : null;
            startHosting();
            return;
        }
        if (!on) {
            stopHosting();
            cancelSpecifier();
            if (!suggestions.isEmpty()) { try { wm.removeNetworkSuggestions(new ArrayList<>(suggestions)); } catch (Exception ignored) { } suggestions.clear(); suggested.clear(); }
            role = "off"; reason = "The BYTE hotspot is switched off."; waitS = 0; searchingSince = 0; seen.clear();
            return;
        }
        wifiSsid = wn == null ? null : currentSsid();
        if (!granted() || !locationOn()) {
            // Without it there is no scan and no hotspot (Android requires it); the UI asks via Connection.ask / hotspotSearch
            seen.clear();
            if (!hosting()) {
                role = "unavailable"; waitS = 0;
                reason = !granted() ? "Allow \"" + Connection.scanTitle() + "\" to find BYTE hotspots (tap Search)." : "Turn on location to find BYTE hotspots (tap Search).";
                return;
            }
        } else scan(t);
        if (wn != null || hosting()) searchingSince = 0;
        else if (searchingSince == 0) searchingSince = t;
        int nb = chat.measurements().optInt("neighbors");
        Decision d = decide(true, wifiSsid, wn != null && isByte(wifiSsid), nb, hosting(), seen, searchingSince == 0 ? 0 : t - searchingSince, chat.me);
        role = d.role; reason = d.reason; waitS = d.waitS;
        if (!d.action.equals("join")) { joinTarget = null; joinSince = 0; }
        switch (d.action) {
            case "join":
                if (!d.target.equals(joinTarget)) { joinTarget = d.target; joinSince = t; }
                suggestAll();
                if (suggestionsBlocked) reason = "Android blocks BYTE's Wi-Fi suggestions. Allow them in the Wi-Fi settings, or tap Search.";
                else if (t - joinSince < 20000) reason = d.reason + " Android may ask once to allow suggested networks: tap Allow.";
                // Faster in the foreground: one system dialog for exactly this hotspot
                if (foreground && specCb == null && t - joinSince > 20000 && t - specAskedAt > 120000) requestSpecifier(d.target);
                break;
            case "host":
                if (!hosting()) {
                    if (!foreground) { role = "waiting"; reason = "Open BYTE to start a BYTE hotspot on this phone."; }
                    else if (t - hostFailedAt < 60000) { role = "unavailable"; reason = hostFailReason; }
                    else { hostWifi = null; startHosting(); }
                }
                break;
            default:
        }
    }

    void tickAsync() { new Thread(() -> { try { tick(); } catch (Exception ignored) { } }).start(); }

    /** Search button (ask = true): ask for the missing permission / location switch, scan now, decide now. The auto-connect
     *  (every 30 s) calls it with ask = false: scan and decide, never a prompt (0.144 asked each time; when denied for good
     *  Android refused at once and the app paused and resumed every 30 s, Phone C 30.12.2026). */
    String search(boolean ask) {
        if (!ask) { /* automatic: no prompt, no settings page */ }
        else if (!granted()) a.runOnUiThread(() -> { if (a instanceof MainActivity && ((MainActivity) a).vb != null) ((MainActivity) a).vb.askScan(); });
        else if (!locationOn()) a.runOnUiThread(() -> { try { Intent i = new Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS); i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK); a.startActivity(i); } catch (Exception ignored) { } });
        synchronized (this) { lastScan = 0; specAskedAt = 0; hostFailedAt = 0; suggestionsBlocked = false; }
        tick();
        return json();
    }

    /** startScan is throttled by Android (4 per 2 min in the foreground); the results of the system's own scans still come in.
     *  Battery saver (Saver.java, task 5194): every 30 s instead of 5. */
    private void scan(long t) {
        // No scan of our own while this phone hosts: a scan next to a Wi-Fi Direct group made a single-radio chip drop its own
        // Wi-Fi link for minutes (phone A 25.12.2026); the system's own scan results still come in, and a host joins nobody anyway
        if (t - lastScan > Saver.scanEvery() && !hosting()) { lastScan = t; try { wm.startScan(); } catch (Exception ignored) { } }
        Map<String, Integer> best = new HashMap<>();
        Set<String> open = new HashSet<>();
        try {
            for (ScanResult r : wm.getScanResults()) {
                String s = r.SSID;
                if (s == null || s.isEmpty() || s.equals(hostSsid) || !isByte(s)) continue;
                if (!best.containsKey(s) || best.get(s) < r.level) best.put(s, r.level);
                String c = r.capabilities == null ? "" : r.capabilities;
                if (!c.contains("WPA") && !c.contains("WEP") && !c.contains("SAE") && !c.contains("PSK")) open.add(s);   // open: no password
            }
        } catch (Exception ignored) { }
        openSeen.clear(); openSeen.addAll(open);
        seen.clear();
        for (Map.Entry<String, Integer> e : best.entrySet()) seen.add(new Seen(e.getKey(), e.getValue()));
    }

    // --- Join -----------------------------------------------------------------------------------------------
    /** Suggest every BYTE hotspot seen (exact SSIDs): Android connects by itself once the user has allowed BYTE's suggestions. */
    private void suggestAll() {
        List<WifiNetworkSuggestion> add = new ArrayList<>();
        for (Seen s : seen) {
            String p = passFor(s.ssid);
            boolean open = p == null && openSeen.contains(s.ssid);
            if ((p == null && !open) || (p != null && p.length() < 8) || suggested.contains(s.ssid + "|" + p)) continue;
            WifiNetworkSuggestion.Builder b = new WifiNetworkSuggestion.Builder().setSsid(s.ssid).setIsAppInteractionRequired(false);
            if (!open) b.setWpa2Passphrase(p);
            add.add(b.build());
            suggested.add(s.ssid + "|" + p);
        }
        if (add.isEmpty()) return;
        int st = wm.addNetworkSuggestions(add);
        if (st == WifiManager.STATUS_NETWORK_SUGGESTIONS_ERROR_APP_DISALLOWED) suggestionsBlocked = true;
        suggestions.addAll(add);
    }

    private void requestSpecifier(String ssid) {
        String p = passFor(ssid);
        boolean open = p == null && openSeen.contains(ssid);
        if (p == null && !open) return;
        specAskedAt = System.currentTimeMillis();
        try {
            WifiNetworkSpecifier.Builder sb = new WifiNetworkSpecifier.Builder().setSsid(ssid);
            if (!open) sb.setWpa2Passphrase(p);
            WifiNetworkSpecifier sp = sb.build();
            NetworkRequest rq = new NetworkRequest.Builder().addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
                    .removeCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET).setNetworkSpecifier(sp).build();
            specCb = new ConnectivityManager.NetworkCallback() {
                @Override public void onAvailable(Network n) { chat.lanNetwork = n; tickAsync(); }
                @Override public void onLost(Network n) { if (n.equals(chat.lanNetwork)) chat.lanNetwork = null; cancelSpecifier(); tickAsync(); }
                @Override public void onUnavailable() { cancelSpecifier(); }
            };
            cm.requestNetwork(rq, specCb);
        } catch (Exception e) { specCb = null; }
    }

    synchronized void cancelSpecifier() {
        if (specCb == null) return;
        try { cm.unregisterNetworkCallback(specCb); } catch (Exception ignored) { }
        specCb = null;
    }

    // --- Host -----------------------------------------------------------------------------------------------
    private void startHosting() {
        if (hostStarting) return;
        hostStarting = true;
        String mode = hostMode();
        main.post(this::dropStaleGroup);
        if ((mode.equals("auto") || mode.equals("root")) && root()) {   // phone A: open hotspot with captive portal and guest firewall; falls back
            new Thread(() -> {
                boolean ok = false;
                try { ok = startRootHosting(); } catch (Exception ignored) { }
                synchronized (HotspotManager.this) { hostStarting = false; }
                if (!ok) { synchronized (HotspotManager.this) { hostStarting = true; } startNamed(mode); }
            }).start();
            return;
        }
        startNamed(mode);
    }

    /** No root: the Wi-Fi Direct group with the password in its name, else the LocalOnlyHotspot with its random name. */
    private void startNamed(String mode) {
        // The named group also next to a Wi-Fi the phone is on (owner 1.1.2027 15:37: no random name any more), on that Wi-Fi's
        // own channel (staFrequency -> setGroupOperatingFrequency): a single-radio chip then never hops between two channels. That
        // hopping made phone A's own Wi-Fi stutter on 25.12.2026 (30 s gaps every two minutes) when the group sat on another
        // channel while the LocalOnlyHotspot, which Android puts on the Wi-Fi's channel, sat next to it without a hitch; the own
        // scan next to the group is off too (scan()). The uplink guard (guard()) still closes the group when the Wi-Fi drops.
        // mode lohs forces the random name (tests).
        if (mode.equals("lohs")) { startLocalOnly(); return; }
        synchronized (this) { p2pAttempt = 0; }
        main.post(this::startP2pHosting);   // WifiP2pManager wants the main looper
    }

    /** A group of ours left from an earlier run (Android keeps a group owner alive when the app dies): remove it once. */
    private void dropStaleGroup() {
        if (!p2pReady()) return;
        try { p2p.requestGroupInfo(p2pCh, g -> { if (g != null && g.isGroupOwner() && g.getNetworkName() != null && pwInName(g.getNetworkName()) != null && !p2pHost) p2p.removeGroup(p2pCh, null); }); } catch (Exception ignored) { }
    }

    private void startLocalOnly() {
        try {
            wm.startLocalOnlyHotspot(new WifiManager.LocalOnlyHotspotCallback() {
                @Override public void onStarted(WifiManager.LocalOnlyHotspotReservation r) { hosted(r); }
                @Override public void onStopped() { synchronized (HotspotManager.this) { reservation = null; hostSsid = null; hostPass = null; hostStarting = false; } }
                @Override public void onFailed(int code) {
                    synchronized (HotspotManager.this) {
                        hostStarting = false; hostFailedAt = System.currentTimeMillis(); role = "unavailable";
                        reason = hostFailReason = code == ERROR_INCOMPATIBLE_MODE ? "Switch off the phone's own hotspot or tethering, then BYTE can open its hotspot."
                                : code == ERROR_TETHERING_DISALLOWED ? "This phone does not allow a hotspot (a rule of the device or the operator)."
                                : code == ERROR_NO_CHANNEL ? "No free Wi-Fi channel for a hotspot right now. BYTE tries again in a minute."
                                : "This phone cannot open a BYTE hotspot right now (Android code " + code + "). BYTE tries again in a minute.";
                    }
                }
            }, main);
        } catch (Exception e) {
            hostStarting = false; hostFailedAt = System.currentTimeMillis(); role = "unavailable";
            reason = hostFailReason = "This phone cannot open a BYTE hotspot right now. BYTE tries again in a minute.";
        }
    }

    private void hosted(WifiManager.LocalOnlyHotspotReservation r) {
        String s = null, p = null;
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                s = r.getSoftApConfiguration().getSsid();
                p = r.getSoftApConfiguration().getPassphrase();
            } else {
                WifiConfiguration c = r.getWifiConfiguration();
                if (c != null) { s = c.SSID; p = c.preSharedKey; }
            }
        } catch (Exception ignored) { }
        synchronized (this) {
            if (!enabled() && !share()) { r.close(); hostStarting = false; return; }
            reservation = r; hostStarting = false; hostSsid = unquote(s); hostPass = unquote(p); hostedAt = System.currentTimeMillis();
            role = "hosting"; reason = "This phone is a BYTE hotspot. Other devices can join it.";
        }
        if (hostSsid != null) new Thread(() -> {
            for (int i = 0; i < 10 && hostAddr == null; i++) {   // the interface gets its address a moment after onStarted
                String[] ap = apAddress(false);
                if (ap != null) { synchronized (HotspotManager.this) { hostAddr = ap[1]; } break; }
                ChatService.sleep(500);
            }
            postOwn();
        }).start();
    }

    void stopHosting() {
        String ss; boolean wasRoot, wasP2p;
        synchronized (this) {
            ss = hostSsid; wasRoot = rootHost; wasP2p = p2pHost;
            if (reservation != null) { try { reservation.close(); } catch (Exception ignored) { } }
            reservation = null; hostSsid = null; hostPass = null; hostWifi = null; hostAddr = null;
        }
        if (wasRoot) stopRootHosting();
        if (wasP2p) stopP2pHosting();
        if (ss != null) postClosed(ss);
    }

    static String unquote(String s) { return s != null && s.length() > 1 && s.startsWith("\"") && s.endsWith("\"") ? s.substring(1, s.length() - 1) : s; }

    // --- Node (side channel for the random hotspot names) ---------------------------------------------------
    /** Offers of other devices from the local node: {"offers":[{"ssid","passphrase","from"}]}, and the device's @name (own.nick). */
    private void readOffers() {
        String r = node("/hotspot", null);
        if (r == null) return;
        try {
            JSONObject own = new JSONObject(r).optJSONObject("own");
            if (own != null && own.has("nick")) nickFromNode(own.optString("nick", ""));
        } catch (Exception ignored) { }
        try {
            JSONArray l = new JSONObject(r).optJSONArray("offers");
            Map<String, String> m = new HashMap<>();
            for (int i = 0; l != null && i < l.length(); i++) {
                JSONObject o = l.getJSONObject(i);
                String s = o.optString("ssid"), p = o.optString("passphrase");
                if (!s.isEmpty() && !s.equals(hostSsid) && p.length() >= 8) m.put(s, p);
            }
            synchronized (this) { offered.clear(); offered.putAll(m); }
        } catch (Exception ignored) { }
    }

    /** Like MainActivity.Host.mesh (signed, reply only with the node's proof), with short timeouts; null without a mesh
     *  token, when the node does not answer or when something else than our node answers on the port. */
    String node(String path, String body) {
        String tok = a.getSharedPreferences("mesh", Activity.MODE_PRIVATE).getString("token", "");
        return NodeAuth.json(tok, "/api" + path, body, 1500, 3000, 200_000);
    }

    // --- UI -------------------------------------------------------------------------------------------------
    static String qr(String ssid, String pass) {
        if (pass == null || pass.isEmpty()) return "WIFI:T:nopass;S:" + qrEscape(ssid) + ";;";   // open, like the node's wifi_qr
        return "WIFI:T:WPA;S:" + qrEscape(ssid) + ";P:" + qrEscape(pass) + ";;";
    }

    static String qrEscape(String s) { return s == null ? "" : s.replaceAll("([\\\\;,:\"])", "\\\\$1"); }

    synchronized String json() {
        try {
            JSONArray sl = new JSONArray(), ol = new JSONArray();
            for (Seen s : seen) sl.put(new JSONObject().put("ssid", s.ssid).put("signal", s.signal));
            boolean hosting = hosting() && hostSsid != null, open = hosting && (hostPass == null || hostPass.isEmpty());
            if (hosting && !open) ol.put(new JSONObject().put("ssid", hostSsid).put("passphrase", hostPass).put("from", chat.name));
            JSONObject j = new JSONObject().put("enabled", enabled()).put("present", a.getPackageManager().hasSystemFeature(PackageManager.FEATURE_WIFI))
                    .put("role", role).put("ssid", wifiSsid == null || wifiSsid.isEmpty() ? JSONObject.NULL : wifiSsid)
                    .put("host_ssid", hostSsid == null ? JSONObject.NULL : hostSsid).put("hosting", hosting).put("host_class", "random")
                    .put("can_join", true).put("reason", reason).put("seen", sl).put("offers", ol).put("wait_s", waitS);
            Boolean sa = staAp();
            int learned = learnedStaAp();
            j.put("parallel", learned == 0 || Boolean.FALSE.equals(sa) ? (Object) false : learned == 1 || Boolean.TRUE.equals(sa) ? (Object) true : JSONObject.NULL);
            if (hosting) j.put("qr", qr(hostSsid, hostPass));
            j.put("root", rootCached != null && rootCached);
            // the own hotspot switch in the same shape as the node's (connect.js CNX.ownHotspot): on, share, can, the line,
            // open / passphrase / qr / addr (the page's address) like the node's own
            boolean present = a.getPackageManager().hasSystemFeature(PackageManager.FEATURE_WIFI);
            j.put("own", new JSONObject().put("on", hosting).put("byte", hosting).put("ssid", hosting ? hostSsid : JSONObject.NULL)
                    .put("share", share()).put("can", present).put("blocked", share() && !hosting && NO_PARALLEL.equals(reason))
                    .put("open", hosting ? open : (rootCached != null && rootCached))
                    .put("passphrase", hosting && !open ? hostPass : JSONObject.NULL).put("qr", hosting ? qr(hostSsid, hostPass) : JSONObject.NULL)
                    .put("addr", hosting && hostAddr != null ? hostAddr : JSONObject.NULL).put("app", true)
                    .put("note", hosting && !open && !p2pHost ? "Android gives an app hotspot a random name and password that no app may change." : "")
                    .put("p2p", p2pHost)
                    .put("line", hosting ? "Open as " + hostSsid + (open ? " (no password)" : "") + " · others join here" : share() ? reason : "Closed"));
            // the device's @name and the group name this phone opens (or would open) under, like the node's own.nick / own.p2p_name
            j.getJSONObject("own").put("nick", nickPref()).put("p2p_name", p2pNameFor(nickPref()));
            return j.toString();
        } catch (Exception e) { return "{\"enabled\":false,\"present\":true,\"role\":\"unavailable\",\"reason\":\"Hotspot state failed.\"}"; }
    }
}
