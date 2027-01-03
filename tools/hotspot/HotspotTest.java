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
        // The hotspot name «BYTE @name 12345678» (owner 1.1.2027 15:38/15:39), the same as the node (hotspot.hotspot_name_for / pw_in_name)
        check("12345678".equals(HotspotManager.PASSWORD), "one password for every BYTE hotspot");
        check("BYTE @glen482913 12345678".equals(HotspotManager.hotspotNameFor("@glen482913", "")), "free name -> BYTE @glen482913 12345678");
        check("BYTE @glen482913 12345678".equals(HotspotManager.hotspotNameFor("glen482913", "")), "with or without the @");
        check("BYTE 12345678".equals(HotspotManager.hotspotNameFor("", "")) && "BYTE 12345678".equals(HotspotManager.hotspotNameFor(null, "")), "no handle yet -> BYTE 12345678");
        check("DIRECT-BYTE @glen482913 12345678".equals(HotspotManager.p2pNameFor("@glen482913")), "group name: the BY of BYTE are Android's two characters");
        check(HotspotManager.utf8(HotspotManager.p2pNameFor("@glen482913")) == 32, "a free name fills the 32 bytes exactly");
        check("DIRECT-BYTE 12345678".equals(HotspotManager.p2pNameFor("")), "group without a handle");
        check("BYTE @hanspeterhuberimm 12345678".equals(HotspotManager.hotspotNameFor("@hanspeterhuberimmergut", "")), "a bought long handle is shortened (17 characters fit)");
        check("DIRECT-BYTE @hanspeterh 12345678".equals(HotspotManager.p2pNameFor("@hanspeterhuberimmergut")), "shortened behind DIRECT-");
        check("DIRECT-By-BYTE @hanspet 12345678".equals(HotspotManager.hotspotNameFor("@hanspeterhuberimmergut", HotspotManager.P2P_PREFIX_OLD)), "shortened behind the classic DIRECT-By-");
        check("BYTE @\u00fcmlaut 12345678".equals(HotspotManager.hotspotNameFor("@\u00fcmlaut", "")), "bytes, not characters, are counted");
        check("BYTE @hanspeter 12345678".equals(HotspotManager.hotspotNameFor("@ha ns\tpeter", "")), "no blanks inside the @name");
        for (String nick : new String[] { "", "@a", "@glen482913", "@willow123456", "@xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "@\u00fcmlaut_n\u00e4me_ganz_lang_und_l\u00e4nger" })
            for (String prefix : new String[] { "", "DIRECT-", "DIRECT-By-" }) {
                String n = HotspotManager.hotspotNameFor(nick, prefix);
                check(HotspotManager.utf8(n) <= 32 && n.startsWith(prefix + "BYTE") && n.endsWith(" 12345678") && "12345678".equals(HotspotManager.pwInName(n)), "fits and is read: " + n);
            }
        // every reader finds the password anywhere in the name (0.191 and the older forms of devices not yet updated)
        for (String n : new String[] { "BYTE @glen482913 12345678", "DIRECT-BYTE @glen482913 12345678", "DIRECT-By-BYTE @x 12345678", "BYTE 12345678",
                "Password:12345678", "DIRECT-By-Password: 12345678", "PW:12345678", "PW: 12345678", "Passwort:12345678", "Passwort 12345678", "BYTE pw 12345678" })
            check("12345678".equals(HotspotManager.pwInName(n)), "password read from " + n);
        check(HotspotManager.pwInName("BYTE @glen 1234567") == null && HotspotManager.pwInName("BYTE @glen 123456789") == null, "eight digits, no more, no less");
        check(HotspotManager.pwInName("BYTE-Mesh-0000") == null && HotspotManager.pwInName("Password 48213977") == null && HotspotManager.pwInName("PW 48213977") == null && HotspotManager.pwInName("Home") == null, "no password in other names");
        check(HotspotManager.pwInName("Byte @glen 12345678") == null, "BYTE in capitals, as the device writes it");
        // the old digits of the node id still exist for the older names
        check("75822990".equals(HotspotManager.digitsFor("e2f1ecae6301")), "digits e2f1ecae6301 -> 75822990");
        check("70141128".equals(HotspotManager.digitsFor("0000aaaa")), "digits 0000aaaa -> 70141128");
        check(HotspotManager.qr("BYTE @glen482913 12345678", "12345678").equals("WIFI:T:WPA;S:BYTE @glen482913 12345678;P:12345678;;"), "qr of the new name: nothing to escape");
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
