package org.bytenet.app;

import android.content.Context;
import android.util.Base64;
import android.util.Log;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.Signature;
import org.json.JSONArray;
import org.json.JSONObject;

/**
 * The chip signs the beacon of every round (byte-mesh mesh/rounds.py, audit 16.12.2026 K3, owner 17:26 «Part 1 is good»):
 * a phone's place in the round reward lives only while the key in its security chip signs the node's commitment and
 * reveal of every round. The node lists what it needs (GET /api/place/sign: the challenge that names the key's alias and
 * the texts), this thread signs them with the keystore key PlaceKey made (SHA256withECDSA, DER signature, base64) and hands
 * the signatures back (POST /api/place/sign); only then the node sends its beacon messages. Runs as long as the app process
 * lives (the node is its child process), like WholeDeviceWatch; nothing to tap, nothing shown. A phone without an attested
 * place gets an empty list and sleeps.
 */
final class PlaceSigner {
    private static final String TAG = "BYTE-place";
    private static Thread thread;

    static synchronized void attach(Context ctx) {
        if (thread != null) return;
        final Context app = ctx.getApplicationContext();
        thread = new Thread(() -> loop(app), "byte-place-signer");
        thread.setDaemon(true);
        thread.start();
    }

    private static void loop(Context app) {
        long pause = 3000;
        while (true) {
            try {
                Thread.sleep(pause);
                String tok = ByteVpnService.token(app);
                if (tok.isEmpty()) { pause = 5000; continue; }
                String s = NodeAuth.json(tok, "/api/place/sign", null, 1500, 3000, 1 << 20);
                if (s == null) { pause = 5000; continue; }
                JSONObject o = new JSONObject(s);
                JSONArray texts = o.optJSONArray("texts");
                String challenge = o.optString("challenge", "");
                if (texts == null || texts.length() == 0 || challenge.length() < 24) { pause = 3000; continue; }
                JSONArray sigs = new JSONArray();
                for (int i = 0; i < texts.length(); i++) {
                    JSONObject t = texts.getJSONObject(i);
                    String sig = sign(challenge, t.getString("text"));
                    if (sig != null) sigs.put(new JSONObject().put("id", t.getString("id")).put("sig", sig));
                }
                if (sigs.length() > 0) {
                    NodeAuth.json(tok, "/api/place/sign", new JSONObject().put("sigs", sigs).toString(), 1500, 3000, 1 << 16);
                    pause = 1000;   // the next text (the reveal after the commitment) may wait already
                } else {
                    pause = 5000;
                }
            } catch (InterruptedException e) {
                return;
            } catch (Throwable t) {
                Log.w(TAG, "signer: " + t);
                pause = 5000;
            }
        }
    }

    /** Signature of the keystore key behind this challenge over the text (hex), base64 DER; null when the key is gone. */
    static synchronized String sign(String challengeHex, String textHex) {
        try {
            String alias = PlaceKey.ALIAS + challengeHex.substring(0, 24);
            KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
            ks.load(null);
            KeyStore.Entry e = ks.getEntry(alias, null);
            if (!(e instanceof KeyStore.PrivateKeyEntry)) return null;
            PrivateKey k = ((KeyStore.PrivateKeyEntry) e).getPrivateKey();
            Signature sg = Signature.getInstance("SHA256withECDSA");
            sg.initSign(k);
            sg.update(PlaceKey.hex(textHex));
            return Base64.encodeToString(sg.sign(), Base64.NO_WRAP);
        } catch (Throwable t) {
            Log.w(TAG, "sign: " + t);
            return null;
        }
    }
}
