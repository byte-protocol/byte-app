package org.bytenet.app;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * ByteSearch without a node on this phone: the Browser's read-only questions go to a BYTE computer nearby and its node
 * answers (byte-mesh mesh/ble_lookup.py). The line is the same on every way the phone speaks (ChatService.handleLine:
 * Bluetooth LE now, Wi-Fi/hotspot TCP as soon as a computer asks there too); the computer's node then searches and fetches
 * over all its own ways and hops.
 *
 * The phone cannot call the computer (over Bluetooth the computer is the GATT client), so the computer asks every second:
 * {"lookup":1,"answers":[...]} -> this phone replies {"ok":true,"asks":[...]}. ask() waits for its answer.
 * Only reading public things is sent (ALLOWED, the computer checks again): search, suggestions, names, public sites.
 * A file of a site is read in pieces of PIECE bytes, so every message stays below BleFrame.MAX.
 */
final class NearLookup {
    static final int PIECE = 48 * 1024;
    private static final long FRESH_MS = 30000;        // a computer that asked within this time is "in reach" (Bluetooth LE
                                                       // exchanges of a Windows PC with several phones can pause for 10-20 s)
    private static final Pattern VIEW = Pattern.compile("^/shares/[0-9a-f]{16,64}$");
    private static final String[] ALLOWED = {"/find", "/suggest", "/names/aliases", "/names/resolve", "/shares/resolve", "/shares/read"};

    private static final long SEEN_MS = 300000;       // a computer seen within 5 min: a question waits for its next round
    private static final long RESEND_MS = 12000;      // handed out but no answer (the Bluetooth exchange broke): ask again
    private static final List<JSONObject> waiting = new ArrayList<>();
    private static final Map<String, JSONObject> handed = new HashMap<>();   // id -> question, while out at the computer
    private static final Map<String, Long> handedAt = new HashMap<>();
    private static final Map<String, String> answers = new HashMap<>();
    private static volatile long lastPoll;
    private static volatile String via = "";
    private static int seq;

    static boolean allowed(String path) {
        if (VIEW.matcher(path).matches()) return true;
        for (String a : ALLOWED) if (a.equals(path)) return true;
        return false;
    }

    /** A BYTE computer asked lately: it can answer for us. */
    static boolean active() { return System.currentTimeMillis() - lastPoll < FRESH_MS; }

    /** A BYTE computer was here within 5 min: worth waiting for its next round (Bluetooth LE can pause). */
    static boolean seen() { return System.currentTimeMillis() - lastPoll < SEEN_MS; }

    static String via() { return via; }

    /** The computer's lookup line (ChatService.handleBluetooth): take its answers, give it what is waiting. */
    static String poll(String callerName, JSONObject rq) {
        try {
            lastPoll = System.currentTimeMillis();
            if (callerName != null && !callerName.isEmpty()) via = callerName;
            JSONArray in = rq.optJSONArray("answers");
            JSONArray out = new JSONArray();
            synchronized (NearLookup.class) {
                for (int i = 0; in != null && i < in.length(); i++) {
                    JSONObject a = in.optJSONObject(i);
                    if (a != null && handed.remove(a.optString("id")) != null) answers.put(a.optString("id"), a.optString("text", "null"));
                }
                long now = System.currentTimeMillis();
                for (String id : new ArrayList<>(handed.keySet())) {
                    if (now - handedAt.getOrDefault(id, now) > RESEND_MS) waiting.add(0, handed.remove(id));
                }
                int bytes = 0;
                while (!waiting.isEmpty() && out.length() < 8 && bytes < 16000) {
                    JSONObject q = waiting.remove(0);
                    bytes += q.toString().length();
                    out.put(q);
                    handed.put(q.optString("id"), q);
                    handedAt.put(q.optString("id"), now);
                }
                NearLookup.class.notifyAll();
            }
            return new JSONObject().put("ok", true).put("asks", out).toString();
        } catch (Exception e) {
            return "{\"ok\":false}";
        }
    }

    /** Asks the computer; the answer text, or null when no computer answered in time. */
    static String ask(String path, String body, long timeoutMs) {
        if (System.currentTimeMillis() - lastPoll > SEEN_MS || !allowed(path)) return null;
        try {
            if ("/shares/read".equals(path)) return read(new JSONObject(body), timeoutMs);
            return one(path, body, timeoutMs);
        } catch (Exception e) {
            return null;
        }
    }

    private static String one(String path, String body, long timeoutMs) throws Exception {
        String id;
        synchronized (NearLookup.class) {
            id = "b" + (++seq);
            waiting.add(new JSONObject().put("id", id).put("path", path).put("body", body == null ? "" : body));
        }
        long end = System.currentTimeMillis() + timeoutMs;
        synchronized (NearLookup.class) {
            while (!answers.containsKey(id)) {
                long left = end - System.currentTimeMillis();
                if (left <= 0) {
                    for (int i = waiting.size() - 1; i >= 0; i--) if (id.equals(waiting.get(i).optString("id"))) waiting.remove(i);
                    handed.remove(id);
                    handedAt.remove(id);
                    return null;
                }
                NearLookup.class.wait(Math.min(left, 1000));
            }
            handedAt.remove(id);
            return answers.remove(id);
        }
    }

    /** A piece of a site file as the app asks for it (up to 1 MB): fetched in Bluetooth-sized pieces and put together. */
    private static String read(JSONObject rq, long timeoutMs) throws Exception {
        long start = rq.optLong("start", 0), end = rq.has("end") && !rq.isNull("end") ? rq.getLong("end") : start + PIECE;
        java.io.ByteArrayOutputStream all = new java.io.ByteArrayOutputStream();
        for (long a = start; a < end; ) {
            long b = Math.min(end, a + PIECE);
            String t = one("/shares/read", new JSONObject().put("id", rq.optString("id")).put("file", rq.optInt("file"))
                    .put("start", a).put("end", b).toString(), timeoutMs);
            if (t == null) return null;
            JSONObject r = new JSONObject(t);
            if (!r.has("data")) return t;                                     // an error: pass it on
            byte[] d = android.util.Base64.decode(r.getString("data"), android.util.Base64.DEFAULT);
            all.write(d);
            if (d.length < b - a) break;                                      // the end of the file
            a = b;
        }
        return new JSONObject().put("data", android.util.Base64.encodeToString(all.toByteArray(), android.util.Base64.NO_WRAP)).toString();
    }
}
