package org.bytenet.app;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * BYTE hotspot without radio hardware (run with tools/hotspot_test.py): the shared naming (vectors computed with Python
 * hashlib, the same as the node) and the pure rule HotspotManager.decide.
 */
public class HotspotTest {
    static int checks = 0;

    static void check(boolean ok, String what) {
        checks++;
        System.out.println((ok ? "ok    " : "FAIL  ") + what);
        if (!ok) { System.out.println("--- test failed"); System.exit(1); }
    }

    static List<HotspotManager.Seen> seen(Object... a) {
        List<HotspotManager.Seen> l = new ArrayList<>();
        for (int i = 0; i < a.length; i += 2) l.add(new HotspotManager.Seen((String) a[i], (Integer) a[i + 1]));
        return l;
    }

    public static void main(String[] args) {
        // Naming: python -c "import hashlib; s='BYTE-Mesh-'+id[:4].upper(); 'bytemesh-'+hashlib.sha256(('BYTE-Mesh-v1|'+s).encode()).hexdigest()[:16]"
        check(HotspotManager.ssidFor("e2f1ecae6301").equals("BYTE-Mesh-E2F1"), "ssid e2f1ecae6301 -> BYTE-Mesh-E2F1");
        check(HotspotManager.passphraseFor("BYTE-Mesh-E2F1").equals("bytemesh-d8fc843ea4d9d471"), "passphrase BYTE-Mesh-E2F1 -> bytemesh-d8fc843ea4d9d471");
        check(HotspotManager.ssidFor("0000aaaa").equals("BYTE-Mesh-0000"), "ssid 0000aaaa -> BYTE-Mesh-0000");
        check(HotspotManager.passphraseFor("BYTE-Mesh-0000").equals("bytemesh-53b6bf222e9efa67"), "passphrase BYTE-Mesh-0000 -> bytemesh-53b6bf222e9efa67");
        check(HotspotManager.delayFor("e2f1ecae6301", 2) == 37, "delay e2f1 rank 2 = 2*15 + 0xe2f1 % 10 = 37 s");
        check(HotspotManager.delayFor("0000aaaa", 2) == 30, "delay 0000 rank 2 = 30 s");
        check(HotspotManager.qr("BYTE-Mesh-E2F1", "bytemesh-d8fc843ea4d9d471").equals("WIFI:T:WPA;S:BYTE-Mesh-E2F1;P:bytemesh-d8fc843ea4d9d471;;"), "qr string (same order as the node's wifi_qr)");
        check(HotspotManager.qr("a;b", "p:q").equals("WIFI:T:WPA;S:a\\;b;P:p\\:q;;"), "qr escapes ; and :");
        check(HotspotManager.qr("BYTE-Mesh-E2F1", null).equals("WIFI:T:nopass;S:BYTE-Mesh-E2F1;;"), "qr of an open hotspot (root): nopass");
        // Password in the name (owner 21.12.2026 18:38), the same digits as the node (hotspot.digits_for / pw_in_name)
        check("75822990".equals(HotspotManager.digitsFor("e2f1ecae6301")), "digits e2f1ecae6301 -> 75822990");
        check("70141128".equals(HotspotManager.digitsFor("0000aaaa")), "digits 0000aaaa -> 70141128");
        check("48213977".equals(HotspotManager.pwInName("PW:48213977")), "PW:48213977 -> password 48213977");
        check("48213977".equals(HotspotManager.pwInName("Passwort 48213977")), "the older Passwort 48213977 is still read");
        check("48213977".equals(HotspotManager.pwInName("Passwort:48213977")) && "48213977".equals(HotspotManager.pwInName("DIRECT-By-Passwort:48213977")), "Passwort:48213977 is read too (PW or Passwort, colon)");
        check("48213977".equals(HotspotManager.pwInName("BYTE pw 48213977")), "the oldest BYTE pw 48213977 is still read");
        check(HotspotManager.pwInName("PW:4821397") == null && HotspotManager.pwInName("PW 48213977") == null, "PW needs the colon and 8 digits");
        check(HotspotManager.pwInName("Passwort 4821397") == null && HotspotManager.pwInName("BYTE-Mesh-0000") == null, "no password in other names");
        // Wi-Fi Direct group of a phone without root (owner 25.12.2026 13:21, task 5b74): DIRECT-xy prefix, the password in the name
        check("DIRECT-By-Password:75822990".equals(HotspotManager.p2pNameFor("e2f1ecae6301")), "p2p name e2f1 -> DIRECT-By-Password:75822990 (owner 30.12.2026 21:07: spelled out)");
        check("48213977".equals(HotspotManager.pwInName("Password:48213977")) && "48213977".equals(HotspotManager.pwInName("DIRECT-By-Password: 48213977")), "Password:48213977 is read (English, spelled out)");
        check(HotspotManager.pwInName("Password 48213977") == null, "the English word without the colon was never a BYTE name");
        check(HotspotManager.p2pNameFor("e2f1ecae6301").getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 32, "p2p name fits an SSID");
        check("75822990".equals(HotspotManager.pwInName("DIRECT-By-PW:75822990")), "the password is read anywhere in the name");
        check(HotspotManager.pwInName("DIRECT-By-PW:758229901") == null, "nine digits are no password");
        // Both forms owner named (30.12.2026: «PW or Passwort, then a colon»): two options, the owner picks, every reader takes both
        check(HotspotManager.PW_FORMS.length == 3 && "Password:".equals(HotspotManager.PW_FORMS[0]) && "PW:".equals(HotspotManager.PW_FORMS[1]) && "Passwort:".equals(HotspotManager.PW_FORMS[2]), "three name forms: Password: (default), PW:, Passwort:");
        check("Password:".equals(HotspotManager.pwForm("password")) && "PW:".equals(HotspotManager.pwForm("pw")) && "PW:".equals(HotspotManager.pwForm("PW:")) && "Passwort:".equals(HotspotManager.pwForm("Passwort")) && "Passwort:".equals(HotspotManager.pwForm("passwort:")), "a form is read with or without the colon, any case");
        check("Password:".equals(HotspotManager.pwForm(null)) && "Password:".equals(HotspotManager.pwForm("")) && HotspotManager.pwForm("Kennwort") == null, "empty = Password:, an unknown form is refused");
        check("DIRECT-By-Passwort:75822990".equals(HotspotManager.p2pNameFor("e2f1ecae6301", "Passwort:")), "p2p name in the other form -> DIRECT-By-Passwort:75822990");
        check(HotspotManager.p2pNameFor("e2f1ecae6301", "Passwort:").getBytes(java.nio.charset.StandardCharsets.UTF_8).length <= 32, "the longer form fits an SSID (27 bytes)");
        check("75822990".equals(HotspotManager.pwInName(HotspotManager.p2pNameFor("e2f1ecae6301", "Passwort:"))), "the password is read from the other form too");
        try {
            org.json.JSONArray forms = HotspotManager.p2pNamesFor("e2f1ecae6301");
            check(forms.length() == 3 && "DIRECT-By-Password:75822990".equals(forms.getJSONObject(0).getString("ssid")) && "DIRECT-By-PW:75822990".equals(forms.getJSONObject(1).getString("ssid")) && "DIRECT-By-Passwort:75822990".equals(forms.getJSONObject(2).getString("ssid")), "all names offered to the owner: " + forms);
        } catch (Exception e) { check(false, "p2pNamesFor threw " + e); }
        // Guest firewall (HART 21.12.2026 18:39): no forwarding, DNS and HTTP of the guests to the node on the hotspot address
        String[] fw = HotspotManager.firewallRules("ap0", "192.168.200.160", 8453, 8480);
        check(fw.length == 3 && fw[0].equals("FORWARD -i ap0 -j DROP"), "firewall: nothing forwarded from ap0");
        check(fw[1].equals("-t nat PREROUTING -i ap0 -p udp --dport 53 -j DNAT --to-destination 192.168.200.160:8453"), "firewall: guests' DNS to the node");
        check(fw[2].equals("-t nat PREROUTING -i ap0 -p tcp --dport 80 -j DNAT --to-destination 192.168.200.160:8480"), "firewall: guests' HTTP to the welcome page");
        check(HotspotManager.iptables("-I", fw[0]).equals("iptables -I FORWARD -i ap0 -j DROP"), "iptables add");
        check(HotspotManager.iptables("-D", fw[1]).equals("iptables -t nat -D PREROUTING -i ap0 -p udp --dport 53 -j DNAT --to-destination 192.168.200.160:8453"), "iptables delete in the nat table");

        String id = "e2f1ecae6301";
        HotspotManager.Decision d;
        d = HotspotManager.decide(false, null, false, 0, true, seen("BYTE-Mesh-0001", -50), 99000, id);
        check(d.role.equals("off") && d.action.equals("stop"), "disabled -> off / stop (even while hosting)");
        d = HotspotManager.decide(true, "Home", false, 2, false, seen("BYTE-Mesh-0001", -40), 0, id);
        check(d.role.equals("staying") && d.action.equals("stay"), "Wi-Fi with BYTE neighbours -> staying");
        d = HotspotManager.decide(true, "Home", false, 0, false, seen("BYTE-Mesh-0001", -40), 99000, id);
        check(d.role.equals("staying") && d.action.equals("stay"), "Wi-Fi without neighbours, BYTE hotspot seen -> still staying (never leave a Wi-Fi)");
        d = HotspotManager.decide(true, "", false, 0, false, seen(), 99000, id);
        check(d.role.equals("staying"), "connected, SSID unknown -> staying, never hosting");
        d = HotspotManager.decide(true, "BYTE-Mesh-AB12", true, 0, false, seen(), 0, id);
        check(d.role.equals("joined") && d.action.equals("stay"), "on a BYTE hotspot -> joined");
        d = HotspotManager.decide(true, null, false, 0, false, seen("BYTE-Mesh-0001", -70, "BYTE-Mesh-0002", -50), 0, id);
        check(d.action.equals("join") && d.target.equals("BYTE-Mesh-0002") && d.role.equals("searching"), "join the strongest (-50 over -70)");
        d = HotspotManager.decide(true, null, false, 0, false, seen("BYTE-Mesh-BBBB", -60, "BYTE-Mesh-AAAA", -60), 0, id);
        check(d.action.equals("join") && d.target.equals("BYTE-Mesh-AAAA"), "tie -> lowest ssid");
        d = HotspotManager.decide(true, null, false, 0, true, seen("BYTE-Mesh-0001", -30), 0, id);
        check(d.role.equals("hosting") && d.action.equals("host"), "hosting and a hotspot seen -> keep hosting");
        d = HotspotManager.decide(true, null, false, 0, false, seen(), 10000, id);
        check(d.role.equals("waiting") && d.action.equals("wait") && d.waitS == 27, "nothing seen after 10 s -> waiting, 27 s left");
        d = HotspotManager.decide(true, null, false, 0, false, seen(), 36500, id);
        check(d.action.equals("wait") && d.waitS == 1, "36.5 s -> still waiting 1 s");
        d = HotspotManager.decide(true, null, false, 0, false, seen(), 37000, id);
        check(d.role.equals("hosting") && d.action.equals("host"), "nothing seen after 37 s -> host");
        d = HotspotManager.decide(true, null, false, 0, false, seen(), 30000, "0000aaaa");
        check(d.action.equals("host"), "id 0000aaaa hosts after 30 s");
        d = HotspotManager.decide(true, null, false, 0, false, seen(), 29000, "0000aaaa");
        check(d.action.equals("wait") && d.waitS == 1, "id 0000aaaa waits at 29 s");

        // Client and hotspot at the same time (owner 15.12.2026): never sacrifice the Wi-Fi the phone is on
        check(HotspotManager.keepWifi(false, false, 0) == null, "no Wi-Fi: the own hotspot may open (nothing to keep)");
        check(HotspotManager.keepWifi(true, true, -1) == null, "Android 11+ says client + hotspot work: may open next to the Wi-Fi");
        check(HotspotManager.NO_PARALLEL.equals(HotspotManager.keepWifi(true, false, -1)), "Android says no: keeps the Wi-Fi, says why");
        check(HotspotManager.keepWifi(true, null, -1) == null, "older Android, never tried: tries once, the guard watches");
        check(HotspotManager.NO_PARALLEL.equals(HotspotManager.keepWifi(true, null, 0)), "the Wi-Fi went off once: never again next to a Wi-Fi");
        check(HotspotManager.NO_PARALLEL.equals(HotspotManager.keepWifi(true, true, 0)), "learned drop wins over Android's answer");
        check(HotspotManager.guard(null, false, 0).equals("none"), "hotspot opened without a Wi-Fi: nothing to guard");
        check(HotspotManager.guard("Home", false, 3000).equals("close"), "Wi-Fi gone after opening: close the hotspot");
        check(HotspotManager.guard("Home", true, 3000).equals("watch"), "Wi-Fi still there after 3 s: keep watching");
        check(HotspotManager.guard("Home", true, HotspotManager.GUARD_MS).equals("kept"), "Wi-Fi still there after 15 s: kept");
        // Root soft AP closed by Android itself (idle 10 min, phone A 25.12.2026, task 5b74): noticed after GONE_TICKS ticks without an address
        check(!HotspotManager.apGone(false, false, 9), "no root hotspot: nothing to notice");
        check(!HotspotManager.apGone(true, true, 9), "interface with an address: the hotspot is up");
        check(!HotspotManager.apGone(true, false, 1), "one tick without an address: wait one more (the address comes a moment after the start)");
        check(HotspotManager.apGone(true, false, HotspotManager.GONE_TICKS), "two ticks without an address: gone, clean up and open again");
        // Our own kind of hotspot only (phone A 25.12.2026 16:01, task 1f9e: the root soft AP took the stale group address 192.168.49.1)
        check(HotspotManager.apInterface("p2p-wlan0-0", true) && HotspotManager.apInterface("p2p0", true) && !HotspotManager.apInterface("ap0", true), "p2p kind: only the group interfaces");
        check(HotspotManager.apInterface("ap0", false) && HotspotManager.apInterface("swlan0", false) && HotspotManager.apInterface("wlan1", false) && !HotspotManager.apInterface("p2p0", false), "soft AP kind: never a group interface");
        check(HotspotManager.apInterface("p2p0", null) && HotspotManager.apInterface("ap0", null) && !HotspotManager.apInterface("wlan0", null), "either kind: both, never the station wlan0");
        check(HotspotManager.hasAddress("127.0.0.1") && !HotspotManager.hasAddress("192.0.2.77") && !HotspotManager.hasAddress(null), "the watch asks for our own address, not for any hotspot interface");
        System.out.println("--- " + checks + " checks passed");
    }
}
