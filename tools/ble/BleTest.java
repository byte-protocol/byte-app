package org.bytenet.app;

import java.io.File;
import java.nio.file.Files;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Bluetooth route without radio hardware (run with tools/ble_test.py).
 * 1) BleFrame: one message cut into pieces for every possible GATT piece size and put together again.
 * 2) Two real ChatService instances (the same code as in the app) talk through a simulated GATT link: each exchange is cut
 *    into pieces with the small MTU of a real link, put together on the other side and answered by the other service.
 *    No Wi-Fi, no TCP, no UDP: greeting, chat letter, delivery receipt, store-and-forward.
 */
public class BleTest {
    static int checks = 0;

    static void check(boolean ok, String what) {
        checks++;
        System.out.println((ok ? "ok    " : "FAIL  ") + what);
        if (!ok) { System.out.println("--- test failed"); System.exit(1); }
    }

    /** Simulated GATT link to another service: request and reply travel as pieces of (mtu - 3) bytes, like BleLink. */
    static class FakeGatt implements BleTransport {
        final String address;
        String from;          // own Bluetooth address as the far side sees it (like BleLink: handleBluetooth); null = plain handleLine
        ChatService far;
        final int mtu;
        boolean reachable = true;
        long exchanges, pieces;

        FakeGatt(String address, int mtu) { this.address = address; this.mtu = mtu; }

        public String exchange(String a, String request) throws Exception {
            if (!reachable || !address.equals(a)) throw new Exception("Bluetooth timeout");
            exchanges++;
            BleFrame.Assembler atFar = new BleFrame.Assembler();
            String line = null;
            for (byte[] p : BleFrame.chunks(request, mtu - 3)) { pieces++; line = atFar.feed(p); }
            String answer = from == null ? far.handleLine(line) : far.handleBluetooth(from, line);
            BleFrame.Assembler atMe = new BleFrame.Assembler();
            String back = null;
            for (byte[] p : BleFrame.chunks(answer, mtu - 3)) { pieces++; back = atMe.feed(p); }
            return back;
        }

        public Map<String, Long> seen() {
            Map<String, Long> m = new HashMap<>();
            if (reachable) m.put(address, System.currentTimeMillis());
            return m;
        }

        public String state() { return "on"; }
    }

    public static void main(String[] args) throws Exception {
        // 1) Framing
        String[] texts = {"", "a", "{\"ok\":true}", "\u00e4 \u00f6 \u00fc \u6f22\u5b57 \uD83D\uDE00 " + "x".repeat(3000)};
        for (int piece : new int[]{1, 7, 20, 244, 512}) {
            for (String t : texts) {
                BleFrame.Assembler a = new BleFrame.Assembler();
                String got = null;
                List<byte[]> l = BleFrame.chunks(t, piece);
                for (int i = 0; i < l.size(); i++) {
                    String r = a.feed(l.get(i));
                    if (i < l.size() - 1 && r != null) { check(false, "message complete too early"); }
                    got = r;
                }
                if (!t.equals(got)) check(false, "framing piece=" + piece + " length=" + t.length());
            }
        }
        check(true, "framing: 5 piece sizes x 4 texts (also Unicode, 1 byte pieces) are put together exactly");
        boolean tooBig = false;
        try { BleFrame.chunks("x".repeat(BleFrame.MAX + 1), 20); } catch (IllegalArgumentException e) { tooBig = true; }
        check(tooBig, "framing: message over the limit is refused");
        BleFrame.Assembler bad = new BleFrame.Assembler();
        boolean refused = false;
        try { bad.feed(new byte[]{(byte) 0x7f, 0, 0, 0, 1}); } catch (IllegalArgumentException e) { refused = true; }
        check(refused, "framing: impossible length from a stranger is refused");

        // 2) Two chat services over simulated Bluetooth
        File da = Files.createTempDirectory("ble-a").toFile(), db = Files.createTempDirectory("ble-b").toFile();
        ChatService a = new ChatService(da, "Phone A"), b = new ChatService(db, "Phone B");
        FakeGatt toB = new FakeGatt("AA:00:00:00:00:0B", 23), toA = new FakeGatt("AA:00:00:00:00:0A", 23);   // 23 = Android default MTU, 20 bytes per piece
        toB.far = b; toA.far = a;
        toB.from = "AA:00:00:00:00:0A"; toA.from = "AA:00:00:00:00:0B";   // the far side learns who asks (as in BleLink)
        a.useBluetooth(toB); b.useBluetooth(toA);
        check(a.nearby().equals("[]"), "A starts without neighbors");

        a.greetBluetooth(); b.greetBluetooth();
        JSONArray na = new JSONArray(a.nearby()), nb = new JSONArray(b.nearby());
        check(na.length() == 1 && na.getJSONObject(0).getString("adr").equals(b.me) && na.getJSONObject(0).getString("route").equals("bluetooth"),
                "A finds B over Bluetooth (public key + name + route \"bluetooth\", no Wi-Fi involved)");
        check(nb.length() == 1 && nb.getJSONObject(0).getString("name").equals("Phone A"), "B finds A over Bluetooth");

        JSONObject r = new JSONObject(a.send(b.me, "{\"text\":\"Hello over Bluetooth\"}"));
        check(r.getBoolean("delivered") && "bluetooth".equals(r.optString("route")), "A -> B: letter delivered directly, route \"bluetooth\": " + r);
        JSONArray in = new JSONArray(b.inbox());
        check(in.length() == 1 && in.getJSONObject(0).getJSONObject("m").getString("text").equals("Hello over Bluetooth")
                && in.getJSONObject(0).getString("from").equals(a.me), "B reads the letter (sealed, only the right key opens it)");

        b.deliver();
        check(a.delivered.contains(r.getString("id")), "A: letter " + r.getString("id").substring(0, 8) + "… is marked delivered (receipt came back over Bluetooth)");
        check(b.outbox.isEmpty(), "B: receipt handed over, nothing left waiting");

        // Large letter over small pieces
        String big = "Long text. ".repeat(400);
        r = new JSONObject(a.send(b.me, new JSONObject().put("text", big).toString()));
        check(r.getBoolean("delivered") && new JSONArray(b.inbox()).getJSONObject(0).getJSONObject("m").getString("text").equals(big), "4.4 KB letter in 20 byte pieces arrives complete");

        // Out of range: the letter waits, then goes out at the next contact
        toB.reachable = false; toA.reachable = false;
        a.btNeighbors.get(b.me).put("last_seen", 0);
        r = new JSONObject(a.send(b.me, "{\"text\":\"later\"}"));
        check(!r.getBoolean("delivered") && r.getBoolean("in_transit") && a.outbox.size() == 1, "B out of range: letter stays on its way (outbox 1)");
        toB.reachable = true; toA.reachable = true;
        a.greetBluetooth(); a.deliver();
        check(a.outbox.isEmpty() && new JSONArray(b.inbox()).length() == 1, "back in range: A hands the waiting letter over, B receives it");

        // Bigger MTU: far fewer pieces
        long before = toB.pieces;
        FakeGatt fast = new FakeGatt("AA:00:00:00:00:0B", 247); fast.far = b; a.useBluetooth(fast);
        a.send(b.me, new JSONObject().put("text", big).toString());
        check(fast.pieces < before / 5 + 10, "MTU 247: " + fast.pieces + " pieces for one exchange (MTU 23 needed far more)");

        // Self-test numbers for the app
        JSONObject m = a.measurements();
        check("on".equals(m.optString("bluetooth")) && m.optInt("bluetooth_neighbors") == 1 && m.optBoolean("bluetooth_ok"), "self-test: Bluetooth on, 1 neighbor, exchange works: " + m);

        // A stranger that answers with rubbish is not taken as neighbor
        FakeGatt rubbish = new FakeGatt("AA:00:00:00:00:99", 23) {
            public String exchange(String adr, String rq) { return "{\"ok\":true,\"pub\":\"abc\"}"; }
            public Map<String, Long> seen() { Map<String, Long> x = new HashMap<>(); x.put("AA:00:00:00:00:99", System.currentTimeMillis()); return x; }
        };
        ChatService c = new ChatService(Files.createTempDirectory("ble-c").toFile(), "C");
        c.useBluetooth(rubbish); c.greetBluetooth();
        check(c.btNeighbors.isEmpty(), "answer without a valid public key: not a neighbor");

        // 3) PC/Laptop bridge (byte-mesh mesh/ble_chat.py): it scans and asks, it never advertises. The phone must still list it
        //    (it only learns about it from the requests), must not try to call it, and letters to it go with its next request.
        ChatService phone = new ChatService(Files.createTempDirectory("ble-p").toFile(), "VOG-L29");
        ChatService pc = new ChatService(Files.createTempDirectory("ble-pc").toFile(), "Genesis");
        FakeGatt phoneRadio = new FakeGatt("PC:00:00:00:00:01", 247) {   // the phone hears nobody advertising, cannot call the PC
            public Map<String, Long> seen() { return new HashMap<>(); }
            public String exchange(String adr, String rq) throws Exception { exchanges++; throw new Exception("no BYTE service at " + adr); }
        };
        FakeGatt pcRadio = new FakeGatt("PH:00:00:00:00:01", 247);   // the PC hears the phone and asks it
        pcRadio.far = phone; pcRadio.from = "PC:00:00:00:00:01";
        phone.useBluetooth(phoneRadio); pc.useBluetooth(pcRadio);
        check(phone.bluetoothLine().optString("line").equals("Looking for BYTE devices over Bluetooth · none found yet") && "wait".equals(phone.bluetoothLine().optString("state")),
                "phone alone: honest line \"" + phone.bluetoothLine().optString("line") + "\"");
        pc.greetBluetooth();
        JSONArray pn = new JSONArray(phone.nearby());
        check(pn.length() == 1 && pn.getJSONObject(0).getString("adr").equals(pc.me) && pn.getJSONObject(0).getString("name").equals("Genesis")
                && pn.getJSONObject(0).getString("route").equals("bluetooth"), "phone lists the PC that asked it (name from the greeting, route bluetooth): " + pn);
        check(phone.bluetoothLine().optString("line").equals("Connected with Genesis") && "on".equals(phone.bluetoothLine().optString("state")),
                "phone line: \"" + phone.bluetoothLine().optString("line") + "\"");
        r = new JSONObject(phone.send(pc.me, "{\"text\":\"Hi PC over Bluetooth\"}"));
        check(!r.getBoolean("delivered") && r.getBoolean("in_transit") && phoneRadio.exchanges == 0,
                "phone -> PC: letter waits for the PC's next request, no call attempt at the PC (" + phoneRadio.exchanges + " attempts)");
        phone.deliver();
        check(phoneRadio.exchanges == 0, "phone deliver round: still no call attempt at a passive neighbor");
        pc.deliver();
        JSONArray pin = new JSONArray(pc.inbox());
        check(pin.length() == 1 && pin.getJSONObject(0).getJSONObject("m").getString("text").equals("Hi PC over Bluetooth"), "PC picks the letter up with its exchange and reads it");
        pc.deliver();
        check(phone.delivered.contains(r.getString("id")), "receipt back to the phone over the PC's next request: letter marked delivered");
        r = new JSONObject(pc.send(phone.me, "{\"text\":\"Hi phone\"}"));
        check(r.getBoolean("delivered") && new JSONArray(phone.inbox()).getJSONObject(0).getJSONObject("m").getString("text").equals("Hi phone"), "PC -> phone: delivered directly");
        JSONObject pm = phone.measurements();
        check(pm.optJSONArray("bluetooth_names").length() == 1 && pm.optBoolean("bluetooth_ok"), "phone self-test: names " + pm.optJSONArray("bluetooth_names") + ", exchange works");
        phone.btNeighbors.get(pc.me).put("last_seen", 0);
        check(phone.bluetoothLine().optString("line").startsWith("Looking for BYTE devices"), "PC silent for 12 s: phone says it is looking again");
        pcRadio.from = null;   // a request without "me" (greeting only from an unknown device): no neighbor from rubbish
        ChatService p2 = new ChatService(Files.createTempDirectory("ble-p2").toFile(), "P2");
        p2.handleBluetooth("XX:00:00:00:00:01", "{\"hello\":true,\"name\":\"x\"}");
        p2.handleBluetooth("XX:00:00:00:00:01", "{\"me\":\"abc\",\"letters\":[]}");
        check(p2.btNeighbors.isEmpty(), "greeting alone or a bad key: no neighbor");

        System.out.println("--- " + checks + " checks passed");
    }
}
