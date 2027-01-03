package org.bytenet.app;

import android.content.Context;
import android.net.wifi.WifiManager;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Chat over the BYTE mesh, same protocol as the desktop app (platforms/desktop/src/chat.rs):
 * UDP broadcast 47471, letters over TCP (one JSON line), sealed with X25519 + HKDF-SHA256 + ChaCha20-Poly1305,
 * store and forward for absent recipients.
 */
final class ChatService {
    static final int ANNOUNCE_PORT = 47471;
    static ChatService instance;
    final SecureRandom random = new SecureRandom();
    final byte[] secret;
    final String me, name;
    int tcpPort;
    final Map<String, JSONObject> neighbors = new HashMap<>();
    final List<JSONObject> outbox = new ArrayList<>(), inTransit = new ArrayList<>(), inbox = new ArrayList<>();
    final List<String> seen = new ArrayList<>(), delivered = new ArrayList<>();
    final File dir;
    // Measurements for the self-test (Connection.java)
    final Map<String, Long> inboundIp = new HashMap<>();
    volatile long outboundOk;
    volatile boolean udpDefault, tcpDefault;
    // Bluetooth route (null until Bluetooth is first used): neighbors heard over Bluetooth (keyed like neighbors) and when each was last greeted
    volatile BleTransport ble;
    /** Wi-Fi/LAN allowed for BYTE (set by Connection.applyPaths from the saved switches). */
    volatile boolean netAllowed = true;
    /** Wi-Fi that is not the default network (a BYTE hotspot without internet), set by HotspotManager: the chat's UDP and TCP go over it. */
    volatile android.net.Network lanNetwork;
    private DatagramSocket lanSocket;
    private android.net.Network lanSocketNet;
    final Map<String, JSONObject> btNeighbors = new HashMap<>();
    final Map<String, Long> btGreeted = new HashMap<>();
    // Devices that ask THIS phone over Bluetooth (a PC or Laptop with the BYTE bridge mesh/ble_chat.py: they scan, they do not
    // advertise): their name from the greeting, per Bluetooth address. They become neighbors "passive": reachable only when they ask.
    final Map<String, String> btCallerName = new HashMap<>();
    volatile long btOk;

    static synchronized ChatService start(Context ctx, String name) {
        if (instance == null) instance = new ChatService(ctx, name);
        return instance;
    }

    ChatService(Context ctx, String name) { this(ctx.getFilesDir(), name, ctx); }

    /** For tests on the PC: no network, no threads (tools/ble/BleTest.java). */
    ChatService(File dir, String name) { this(dir, name, null); }

    private ChatService(File dir, String name, Context ctx) {
        this.name = name;
        this.dir = dir;
        File f = new File(dir, "chat.key");
        byte[] g;
        try { g = fromHex(new String(Files.readAllBytes(f.toPath()), StandardCharsets.UTF_8).trim()); } catch (Exception e) { g = null; }
        if (g == null || g.length != 32) {
            g = new byte[32];
            random.nextBytes(g);
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(hex(g).getBytes(StandardCharsets.UTF_8)); } catch (Exception ignored) { }
        }
        secret = g;
        me = hex(X25519.mul(secret, X25519.BASE));
        if (ctx == null) return;
        try {
            WifiManager wm = (WifiManager) ctx.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            WifiManager.MulticastLock l = wm.createMulticastLock("byte-chat");
            l.setReferenceCounted(false);
            l.acquire();
        } catch (Exception ignored) { }
        new Thread(this::listen).start();
        new Thread(this::announceAndListen).start();
        new Thread(() -> { while (true) { sleep(3000); BleTransport b = ble; if (b != null) b.tick(); greetBluetooth(); deliver(); } }).start();
    }

    // --- UI ---------------------------------------------------------------------------------
    synchronized String nearby() {
        JSONArray a = new JSONArray();
        long cutoff = System.currentTimeMillis() - 12000;
        for (JSONObject n : reachable()) if (n.optLong("last_seen") > cutoff) {
            try { a.put(new JSONObject().put("adr", n.getString("adr")).put("name", n.getString("name")).put("node", n.optString("node")).put("route", n.optString("via", "wifi"))); } catch (Exception ignored) { }
        }
        return a.toString();
    }

    String send(String to, String m) {
        try {
            JSONObject plain = new JSONObject().put("from", me).put("name", name).put("node", "").put("m", new JSONObject(m)).put("time", System.currentTimeMillis() / 1000.0);
            JSONObject b = seal(to, plain.toString());
            String id = b.getString("id");
            JSONObject n;
            synchronized (this) { n = reachable(to); }
            if (n != null && handOver(n, new JSONArray().put(b)).contains(id)) {
                return new JSONObject().put("delivered", true).put("id", id).put("route", "bluetooth".equals(n.optString("via")) ? "bluetooth" : "direct").toString();
            }
            int carriers = 0;
            List<JSONObject> all;
            synchronized (this) { outbox.add(b); all = reachable(); }
            for (JSONObject x : all) if (!handOver(x, new JSONArray().put(b)).isEmpty()) carriers++;
            return new JSONObject().put("delivered", false).put("in_transit", true).put("carrier", carriers).put("id", id).toString();
        } catch (Exception e) {
            return "{\"delivered\":false}";
        }
    }

    synchronized String inbox() {
        JSONArray a = new JSONArray();
        for (JSONObject e : inbox) a.put(e);
        inbox.clear();
        return a.toString();
    }

    synchronized String state() {
        try {
            return new JSONObject().put("me", me).put("name", name).put("outbox", outbox.size()).put("in_transit", inTransit.size()).put("delivered", new JSONArray(delivered)).toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    // --- Encryption -------------------------------------------------------------------------------
    JSONObject seal(String to, String plaintext) throws Exception {
        return sealWith(random, to, plaintext);
    }

    static JSONObject sealWith(SecureRandom random, String to, String plaintext) throws Exception {
        byte[] target = fromHex(to);
        byte[] eph = new byte[32];
        random.nextBytes(eph);
        byte[] ephPub = X25519.mul(eph, X25519.BASE);
        byte[] k = derive(X25519.mul(eph, target), ephPub, target);
        byte[] n = new byte[12];
        random.nextBytes(n);
        Cipher c = Cipher.getInstance("ChaCha20-Poly1305");
        c.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(k, "ChaCha20"), new IvParameterSpec(n));
        byte[] ct = c.doFinal(plaintext.getBytes(StandardCharsets.UTF_8));
        byte[] id = new byte[12];
        random.nextBytes(id);
        return new JSONObject().put("id", hex(id)).put("to", to).put("eph", hex(ephPub)).put("nonce", hex(n)).put("ct", hex(ct))
                .put("expires", System.currentTimeMillis() / 1000.0 + 7 * 86400);
    }

    JSONObject open(JSONObject b) {
        try {
            byte[] eph = fromHex(b.getString("eph"));
            byte[] k = derive(X25519.mul(secret, eph), eph, fromHex(me));
            Cipher c = Cipher.getInstance("ChaCha20-Poly1305");
            c.init(Cipher.DECRYPT_MODE, new SecretKeySpec(k, "ChaCha20"), new IvParameterSpec(fromHex(b.getString("nonce"))));
            return new JSONObject(new String(c.doFinal(fromHex(b.getString("ct"))), StandardCharsets.UTF_8));
        } catch (Exception e) {
            return null;
        }
    }

    static byte[] derive(byte[] shared, byte[] eph, byte[] to) throws Exception {
        byte[] salt = new byte[64];
        System.arraycopy(eph, 0, salt, 0, 32);
        System.arraycopy(to, 0, salt, 32, 32);
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(salt, "HmacSHA256"));
        byte[] prk = mac.doFinal(shared);
        mac.init(new SecretKeySpec(prk, "HmacSHA256"));
        mac.update("byte-chat-v1".getBytes(StandardCharsets.UTF_8));
        mac.update((byte) 1);
        return mac.doFinal();
    }

    // --- Network ---------------------------------------------------------------------------------------
    void listen() {
        try {
            ServerSocket ss;
            try { ss = new ServerSocket(47472); } catch (Exception e) { ss = new ServerSocket(0); }
            tcpPort = ss.getLocalPort();
            tcpDefault = tcpPort == 47472;
            while (true) {
                final Socket s = ss.accept();
                new Thread(() -> accept(s)).start();
            }
        } catch (Exception ignored) { }
    }

    /** Process incoming letters (over any connection): open our own, carry the others. */
    JSONArray incoming(JSONArray letters) throws Exception {
        JSONArray accepted = new JSONArray();
        for (int i = 0; letters != null && i < letters.length(); i++) {
            JSONObject b = letters.getJSONObject(i);
            String id = b.getString("id");
            accepted.put(id);
            synchronized (this) {
                if (seen.contains(id)) continue;
                seen.add(id);
            }
            if (me.equals(b.optString("to"))) {
                JSONObject v = open(b);
                if (v == null) continue;
                if (v.has("receipt")) {
                    synchronized (this) { delivered.add(v.getString("receipt")); remove(outbox, v.getString("receipt")); }
                    continue;
                }
                synchronized (this) {
                    inbox.add(new JSONObject().put("id", id).put("from", v.optString("from")).put("name", v.optString("name"))
                            .put("node", v.optString("node")).put("m", v.opt("m")).put("time", v.optDouble("time")));
                }
                JSONObject q = seal(v.optString("from"), new JSONObject().put("from", me).put("receipt", id).toString());
                synchronized (this) { outbox.add(q); }
            } else {
                synchronized (this) { inTransit.add(b); while (inTransit.size() > 400) inTransit.remove(0); }
            }
        }
        return accepted;
    }

    synchronized JSONArray lettersFor(String to) {
        JSONArray a = new JSONArray();
        for (JSONObject b : outbox) if (to.equals(b.optString("to"))) a.put(b);
        for (JSONObject b : inTransit) if (to.equals(b.optString("to"))) a.put(b);
        return a;
    }

    synchronized void markDone(String to, List<String> ids) {
        for (String id : ids) {
            for (int i = 0; i < outbox.size(); i++) {
                JSONObject b = outbox.get(i);
                if (to.equals(b.optString("to")) && id.equals(b.optString("id"))) { outbox.remove(i); delivered.add(id); break; }
            }
            for (int i = 0; i < inTransit.size(); i++) {
                JSONObject b = inTransit.get(i);
                if (to.equals(b.optString("to")) && id.equals(b.optString("id"))) { inTransit.remove(i); break; }
            }
        }
    }

    /** One connection = reconciliation in both directions: request {me, letters, acked}, reply {accepted, letters}. */
    void accept(Socket s) {
        try {
            s.setSoTimeout(10000);
            synchronized (this) { inboundIp.put(s.getInetAddress().getHostAddress(), System.currentTimeMillis()); }
            String line = new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8)).readLine();
            OutputStream o = s.getOutputStream();
            o.write((handleLine(line) + "\n").getBytes(StandardCharsets.UTF_8));
            o.flush();
            s.close();
        } catch (Exception ignored) { }
    }

    /** A request line that came over Bluetooth from `address` (BleLink): answered like over TCP, and the asking device
     *  becomes a neighbor over Bluetooth. A PC/Laptop never advertises, so this phone only learns about it this way. */
    String handleBluetooth(String address, String line) {
        try {   // a BYTE computer asks for the Browser's questions (ByteSearch without a node on this phone, NearLookup.java)
            JSONObject lk = new JSONObject(line);
            if (lk.optInt("lookup") == 1) {
                String n;
                synchronized (this) { n = btCallerName.get(address); }
                return NearLookup.poll(n, lk);
            }
        } catch (Exception ignored) { }
        String reply = handleLine(line);
        try {
            JSONObject rq = new JSONObject(line);
            long t = System.currentTimeMillis();
            synchronized (this) {
                if (rq.optBoolean("hello")) {
                    String n = rq.optString("name", "").trim();
                    if (!n.isEmpty()) btCallerName.put(address, n.length() > 40 ? n.substring(0, 40) : n);
                    while (btCallerName.size() > 64) btCallerName.remove(btCallerName.keySet().iterator().next());
                }
                String who = rq.optString("me", "");
                if (who.length() == 64 && !who.equals(me) && who.matches("[0-9a-f]{64}")) {
                    JSONObject old = btNeighbors.get(who);
                    if (old != null && !old.optBoolean("passive")) old.put("last_seen", t);   // we reach it ourselves already
                    else btNeighbors.put(who, new JSONObject().put("adr", who)
                            .put("name", btCallerName.getOrDefault(address, old == null ? "Device" : old.optString("name", "Device")))
                            .put("node", "").put("via", "bluetooth").put("btaddr", address).put("passive", true)
                            .put("last_seen", t).put("since", old == null ? t : old.optLong("since", t)));
                    btOk = t;
                }
            }
        } catch (Exception ignored) { }
        return reply;
    }

    /** One request line in, one reply line out: the same for TCP and Bluetooth. */
    String handleLine(String line) {
        try {
            JSONObject rq = new JSONObject(line);
            if (rq.optInt("lookup") == 1) return NearLookup.poll(null, rq);   // the same lookup line on every way (NearLookup.java)
            // Greeting over Bluetooth: only tell who we are (the letters follow in the normal exchange)
            // lookup=true: a computer's bridge may carry ByteSearch for this phone (NearLookup.java)
            if (rq.optBoolean("hello")) return new JSONObject().put("ok", true).put("pub", me).put("name", name).put("lookup", true).put("accepted", new JSONArray()).put("letters", new JSONArray()).toString();
            JSONArray accepted = incoming(rq.optJSONArray("letters"));
            JSONArray back = new JSONArray();
            String who = rq.optString("me", "");
            if (!who.isEmpty()) {
                JSONArray q = rq.optJSONArray("acked");
                List<String> ids = new ArrayList<>();
                for (int i = 0; q != null && i < q.length(); i++) ids.add(q.getString(i));
                if (!ids.isEmpty()) markDone(who, ids);
                back = lettersFor(who);
            }
            return new JSONObject().put("ok", true).put("accepted", accepted).put("letters", back).toString();
        } catch (Exception e) {
            return "{\"ok\":false}";
        }
    }

    // --- Bluetooth ---------------------------------------------------------------------------------------
    /** Neighbors that can be reached right now: over Wi-Fi if heard there lately, otherwise over Bluetooth. */
    synchronized List<JSONObject> reachable() {
        List<JSONObject> l = new ArrayList<>();
        long cutoff = System.currentTimeMillis() - 12000;
        for (JSONObject n : neighbors.values()) if (n.optLong("last_seen") > cutoff) l.add(n);
        for (JSONObject n : btNeighbors.values()) if (!neighbors.containsKey(n.optString("adr")) || neighbors.get(n.optString("adr")).optLong("last_seen") <= cutoff) l.add(n);
        return l;
    }

    synchronized JSONObject reachable(String adr) {
        for (JSONObject n : reachable()) if (adr.equals(n.optString("adr"))) return n;
        return neighbors.get(adr);
    }

    /** Hand the Bluetooth transport over (BleLink, started after the permission was granted). */
    void useBluetooth(BleTransport t) { ble = t; }

    /** Greet every BYTE device heard over Bluetooth: learns who it is (public key, name) and keeps it as a neighbor. */
    void greetBluetooth() {
        BleTransport b = ble;
        if (b == null) return;
        long t = System.currentTimeMillis();
        for (Map.Entry<String, Long> e : b.seen().entrySet()) {
            String addr = e.getKey();
            if (e.getValue() < t - 12000) continue;
            JSONObject known = null;
            synchronized (this) {
                for (JSONObject n : btNeighbors.values()) if (addr.equals(n.optString("btaddr")) && !n.optBoolean("passive")) known = n;
                Long g = btGreeted.get(addr);
                // Known and heard lately: only refresh the time. New: greet now. After a failure: try again after 10 s.
                if (known != null) { try { known.put("last_seen", e.getValue()); } catch (Exception ignored) { } continue; }
                if (g != null && t - g < 10000) continue;
                btGreeted.put(addr, t);
            }
            try {
                JSONObject a = new JSONObject(b.exchange(addr, new JSONObject().put("hello", true).put("me", me).put("name", name).toString()));
                String pub = a.optString("pub");
                if (pub.length() != 64 || pub.equals(me)) continue;
                btOk = System.currentTimeMillis();
                synchronized (this) {
                    JSONObject old = btNeighbors.get(pub);
                    btNeighbors.put(pub, new JSONObject().put("adr", pub).put("name", a.optString("name", "Device")).put("node", "").put("via", "bluetooth")
                            .put("btaddr", addr).put("last_seen", System.currentTimeMillis()).put("since", old == null ? System.currentTimeMillis() : old.optLong("since")));
                }
                deliver();
            } catch (Exception ignored) { }
        }
        // Heard no more for a while (out of range or Bluetooth off): forget
        synchronized (this) {
            for (java.util.Iterator<JSONObject> i = btNeighbors.values().iterator(); i.hasNext(); ) if (i.next().optLong("last_seen") < t - 60000) i.remove();
        }
    }

    void announceAndListen() {
        try {
            DatagramSocket d = new DatagramSocket(null);
            d.setReuseAddress(true);
            d.setBroadcast(true);
            d.bind(new InetSocketAddress(ANNOUNCE_PORT));
            udpDefault = true;
            d.setSoTimeout(500);
            long last = 0, lastSweep = 0;
            Map<String, Long> answered = new HashMap<>();
            byte[] buf = new byte[2048];
            while (true) {
                // Wi-Fi and LAN both switched off for BYTE ("Ways to connect"): no announcing, no listening
                if (!netAllowed) { sleep(500); continue; }
                if (System.currentTimeMillis() - last > 3000 && tcpPort > 0) {
                    last = System.currentTimeMillis();
                    byte[] r = new JSONObject().put("byte_chat", 1).put("pub", me).put("name", name).put("port", tcpPort).put("node", "")
                            .toString().getBytes(StandardCharsets.UTF_8);
                    // no LAN at all (mobile data alone): 255.255.255.255 would leave over the default network, the paid one
                    if (!localNetwork().isEmpty()) try { sendUdp(d, new DatagramPacket(r, r.length, InetAddress.getByName("255.255.255.255"), ANNOUNCE_PORT)); } catch (Exception ignored) { }
                }
                // Even when all inbound traffic is blocked: knock on each address (the reply gets through as the counterpart of our own packet)
                if (System.currentTimeMillis() - lastSweep > 15000 && tcpPort > 0) {
                    lastSweep = System.currentTimeMillis();
                    byte[] r = announce(false);
                    for (String ip : localNetwork()) {
                        try { sendUdp(d, new DatagramPacket(r, r.length, InetAddress.getByName(ip), ANNOUNCE_PORT)); } catch (Exception ignored) { }
                    }
                }
                try {
                    DatagramPacket p = new DatagramPacket(buf, buf.length);
                    d.receive(p);
                    JSONObject v = new JSONObject(new String(p.getData(), 0, p.getLength(), StandardCharsets.UTF_8));
                    String pub = v.optString("pub");
                    if (pub.length() != 64 || pub.equals(me)) continue;
                    String fromIp = p.getAddress().getHostAddress();
                    if (!v.optBoolean("reply", false) && System.currentTimeMillis() - (answered.containsKey(fromIp) ? answered.get(fromIp) : 0L) > 4000 && tcpPort > 0) {
                        answered.put(fromIp, System.currentTimeMillis());
                        byte[] a = announce(true);
                        sendUdp(d, new DatagramPacket(a, a.length, p.getAddress(), ANNOUNCE_PORT));
                    }
                    boolean isNew;
                    long since;
                    synchronized (this) {
                        isNew = !neighbors.containsKey(pub);
                        since = isNew ? System.currentTimeMillis() : neighbors.get(pub).optLong("since", System.currentTimeMillis());
                        neighbors.put(pub, new JSONObject().put("adr", pub).put("name", v.optString("name", "Device"))
                                .put("node", v.optString("node")).put("ip", p.getAddress().getHostAddress())
                                .put("port", v.optInt("port")).put("last_seen", System.currentTimeMillis()).put("since", since));
                    }
                    if (isNew) new Thread(this::deliver).start();
                } catch (java.net.SocketTimeoutException ignored) { }
            }
        } catch (Exception ignored) { }
    }

    /**
     * UDP out. Normally over the main socket. With a lanNetwork (BYTE hotspot, mobile data stays the default network) over a
     * second socket bound to that network only (Network.bindSocket), so the rest of the app keeps its internet.
     * Replies still arrive on the main socket: it listens on all interfaces and peers answer to port 47471.
     */
    void sendUdp(DatagramSocket d, DatagramPacket p) {
        android.net.Network n = lanNetwork;
        if (n != null) {
            try {
                if (lanSocket == null || !n.equals(lanSocketNet)) {
                    if (lanSocket != null) lanSocket.close();
                    lanSocket = null;
                    DatagramSocket s = new DatagramSocket();
                    s.setBroadcast(true);
                    n.bindSocket(s);
                    lanSocket = s;
                    lanSocketNet = n;
                }
                lanSocket.send(p);
                return;
            } catch (Exception e) {
                if (lanSocket != null) lanSocket.close();
                lanSocket = null;
            }
        }
        try { d.send(p); } catch (Exception ignored) { }
    }

    byte[] announce(boolean antwort) {
        try {
            return new JSONObject().put("byte_chat", 1).put("pub", me).put("name", name).put("port", tcpPort).put("node", "").put("reply", antwort)
                    .toString().getBytes(StandardCharsets.UTF_8);
        } catch (Exception e) { return new byte[0]; }
    }

    /** All other addresses of the /24 networks of all LAN interfaces (LanSweep: no mobile data, no VPN) for knocking, plus their
     *  broadcast addresses (at the end of the list). Empty when the phone is on mobile data alone. */
    static List<String> localNetwork() {
        List<String> l = new ArrayList<>(), rund = new ArrayList<>();
        try {
            for (java.net.NetworkInterface ni : java.util.Collections.list(java.net.NetworkInterface.getNetworkInterfaces())) {
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (java.net.InterfaceAddress ia : ni.getInterfaceAddresses()) {
                    byte[] a = ia.getAddress().getAddress();
                    if (a.length != 4 || (a[0] & 0xff) == 169 || rund.size() >= 8) continue;
                    if (!LanSweep.sweepable(ni.getName(), ia.getNetworkPrefixLength(), ni.isPointToPoint())) continue;   // mobile data, VPN: no neighbours, paid bytes
                    if (ia.getBroadcast() != null) rund.add(ia.getBroadcast().getHostAddress());
                    for (int h = 1; h < 255; h++) if (h != (a[3] & 0xff)) l.add((a[0] & 0xff) + "." + (a[1] & 0xff) + "." + (a[2] & 0xff) + "." + h);
                }
            }
        } catch (Exception ignored) { }
        l.addAll(rund);
        return l;
    }

    /** Self-test measurements, like chat.rs::measurements. */
    synchronized JSONObject measurements() {
        long t = System.currentTimeMillis();
        int nb = 0, ok = 0, blocked = 0;
        try {
            for (JSONObject n : neighbors.values()) {
                if (n.optLong("last_seen") < t - 12000) continue;
                nb++;
                Long e = inboundIp.get(n.optString("ip"));
                if (e != null && e > t - 30000) ok++;
                else if (t - n.optLong("since", t) > 15000) blocked++;
            }
            return new JSONObject().put("neighbors", nb).put("inbound_ok", ok).put("probably_blocked", blocked)
                    .put("bluetooth", ble == null ? "off" : ble.state()).put("bluetooth_neighbors", btNeighbors.size()).put("bluetooth_ok", btOk > t - 60000)
                    .put("bluetooth_names", btNames()).put("bluetooth_heard", ble == null ? 0 : ble.seen().size())
                    .put("outbound_ok", outboundOk > t - 30000).put("tcp", tcpPort).put("tcp_default", tcpDefault).put("udp_default", udpDefault);
        } catch (Exception e) { return new JSONObject(); }
    }

    /** Names of the devices connected over Bluetooth right now (heard in the last 12 s), for the status line. */
    synchronized JSONArray btNames() {
        JSONArray a = new JSONArray();
        long cut = System.currentTimeMillis() - 12000;
        for (JSONObject n : btNeighbors.values()) if (n.optLong("last_seen") > cut) a.put(n.optString("name", "Device"));
        return a;
    }

    /** One honest line about Bluetooth for the connect page: {state: on|wait|warn|off, line}. */
    JSONObject bluetoothLine() {
        JSONObject r = new JSONObject();
        try {
            BleTransport b = ble;
            String st = b == null ? "off" : b.state();
            if (b == null) return r.put("state", "off").put("line", "Off · tap to let BYTE use it");
            if (!"on".equals(st)) return r.put("state", "warn").put("line", "Bluetooth is not running (" + st + ")");
            JSONArray names = btNames();
            if (names.length() > 0) {
                StringBuilder s = new StringBuilder();
                for (int i = 0; i < names.length() && i < 3; i++) s.append(i > 0 ? ", " : "").append(names.getString(i));
                if (names.length() > 3) s.append(" +").append(names.length() - 3);
                return r.put("state", "on").put("line", "Connected with " + s);
            }
            int heard = b.seen().size();
            return r.put("state", "wait").put("line", heard > 0
                    ? "Looking for BYTE devices over Bluetooth · " + heard + " heard, greeting …"
                    : "Looking for BYTE devices over Bluetooth · none found yet");
        } catch (Exception e) { return r; }
    }

    void deliver() {
        List<JSONObject> nb = reachable();
        long cutoff = System.currentTimeMillis() - 12000;
        for (JSONObject n : nb) {
            if (n.optLong("last_seen") < cutoff) continue;
            String adr = n.optString("adr");
            JSONArray l = lettersFor(adr);
            synchronized (this) { for (JSONObject b : outbox) if (!adr.equals(b.optString("to"))) l.put(b); }
            List<String> ok = handOver(n, l);
            List<String> forPeer = new ArrayList<>();
            for (int i = 0; i < l.length(); i++) {
                JSONObject b = l.optJSONObject(i);
                if (adr.equals(b.optString("to")) && ok.contains(b.optString("id"))) forPeer.add(b.optString("id"));
            }
            if (!forPeer.isEmpty()) markDone(adr, forPeer);
        }
    }

    static boolean remove(List<JSONObject> l, String id) {
        for (int i = 0; i < l.size(); i++) if (id.equals(l.get(i).optString("id"))) { l.remove(i); return true; }
        return false;
    }

    List<String> handOver(JSONObject n, JSONArray letters) {
        List<String> r = new ArrayList<>();
        try {
            JSONObject a = exchange(n, new JSONObject().put("me", me).put("letters", letters).put("acked", new JSONArray()));
            outboundOk = System.currentTimeMillis();
            JSONArray ok = a.optJSONArray("accepted");
            for (int i = 0; ok != null && i < ok.length(); i++) r.add(ok.getString(i));
            JSONArray back = a.optJSONArray("letters");
            if (back != null && back.length() > 0) {
                JSONArray ids = incoming(back);
                exchange(n, new JSONObject().put("me", me).put("letters", new JSONArray()).put("acked", ids));
            }
        } catch (Exception ignored) { }
        return r;
    }

    JSONObject exchange(JSONObject n, JSONObject request) throws Exception {
        if ("bluetooth".equals(n.optString("via"))) {
            BleTransport b = ble;
            if (b == null) throw new Exception("Bluetooth not started");
            // A PC/Laptop that asks us over Bluetooth has no BYTE service to call: its letters wait in the outbox and go
            // with its next request (every 3 s), so no 15 s connection attempt here
            if (n.optBoolean("passive")) throw new Exception("waits for the other device to ask");
            JSONObject a = new JSONObject(b.exchange(n.getString("btaddr"), request.toString()));
            btOk = System.currentTimeMillis();
            return a;
        }
        try (Socket s = new Socket()) {
            android.net.Network lan = lanNetwork;   // peers heard on the BYTE hotspot are only reachable over it
            if (lan != null) try { lan.bindSocket(s); } catch (Exception ignored) { }
            s.connect(new InetSocketAddress(n.getString("ip"), n.getInt("port")), 3000);
            s.setSoTimeout(10000);
            OutputStream o = s.getOutputStream();
            o.write((request.toString() + "\n").getBytes(StandardCharsets.UTF_8));
            o.flush();
            return new JSONObject(new BufferedReader(new InputStreamReader(s.getInputStream(), StandardCharsets.UTF_8)).readLine());
        }
    }

    static void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException ignored) { } }

    static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(String.format("%02x", x));
        return s.toString();
    }

    static byte[] fromHex(String h) {
        byte[] b = new byte[h.length() / 2];
        for (int i = 0; i < b.length; i++) b[i] = (byte) Integer.parseInt(h.substring(2 * i, 2 * i + 2), 16);
        return b;
    }

    /** X25519 per RFC 7748 (Montgomery ladder with BigInteger; fast enough for chat volumes). */
    static final class X25519 {
        static final BigInteger P = BigInteger.ONE.shiftLeft(255).subtract(BigInteger.valueOf(19));
        static final BigInteger A24 = BigInteger.valueOf(121665);
        static final byte[] BASE = new byte[32];
        static { BASE[0] = 9; }

        static BigInteger le(byte[] b) {
            byte[] r = new byte[33];
            for (int i = 0; i < 32; i++) r[32 - i] = b[i];
            return new BigInteger(r);
        }

        static byte[] mul(byte[] scalar, byte[] u) {
            byte[] k = scalar.clone();
            k[0] &= (byte) 248; k[31] &= 127; k[31] |= 64;
            byte[] uu = u.clone();
            uu[31] &= 127;
            BigInteger kk = le(k), x1 = le(uu).mod(P), x2 = BigInteger.ONE, z2 = BigInteger.ZERO, x3 = x1, z3 = BigInteger.ONE;
            boolean swap = false;
            for (int t = 254; t >= 0; t--) {
                boolean kt = kk.testBit(t);
                if (swap ^ kt) { BigInteger h = x2; x2 = x3; x3 = h; h = z2; z2 = z3; z3 = h; }
                swap = kt;
                BigInteger a = x2.add(z2).mod(P), aa = a.multiply(a).mod(P), b = x2.subtract(z2).mod(P), bb = b.multiply(b).mod(P);
                BigInteger e = aa.subtract(bb).mod(P), c = x3.add(z3).mod(P), d = x3.subtract(z3).mod(P);
                BigInteger da = d.multiply(a).mod(P), cb = c.multiply(b).mod(P);
                x3 = da.add(cb).pow(2).mod(P);
                z3 = x1.multiply(da.subtract(cb).pow(2)).mod(P);
                x2 = aa.multiply(bb).mod(P);
                z2 = e.multiply(aa.add(A24.multiply(e))).mod(P);
            }
            if (swap) { x2 = x3; z2 = z3; }
            BigInteger r = x2.multiply(z2.modPow(P.subtract(BigInteger.valueOf(2)), P)).mod(P);
            byte[] be = r.toByteArray(), out = new byte[32];
            for (int i = 0; i < 32 && i < be.length; i++) out[i] = be[be.length - 1 - i];
            return out;
        }
    }
}
