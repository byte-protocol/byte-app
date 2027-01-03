"""Web app (web/): the JS Ed25519 fallback signs exactly like WebCrypto and like the nodes (Python cryptography),
and the receipt text (canonical JSON) is the same bytes as in byte-mesh/mesh/balance.py.

python tools/web_test.py        (needs playwright with Chromium; headless, sound off)
"""
import functools
import http.server
import json
import os
import sys
import threading

from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey, Ed25519PublicKey
from cryptography.hazmat.primitives import serialization
from playwright.sync_api import sync_playwright

WEB = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "web")


def canonical(obj):
    return json.dumps(obj, sort_keys=True, separators=(",", ":"), ensure_ascii=False).encode()


def main():
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=WEB))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    seeds = [os.urandom(32).hex() for _ in range(6)]
    msgs = ["", "BYTE-web|/api/state|{\"t\":1}", "BYTE-receipt|" + "\u00e4\u20ac\U0001f600" * 20, "x" * 3000]
    receipt = {"network": "ab" * 32, "from": "cd" * 32, "to": "ef" * 32, "amount": 12345, "counter": 7, "reference": "", "chip": None}
    fails = 0
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--mute-audio"])
        page = b.new_page()
        page.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html")
        out = page.evaluate("""async ([seeds, msgs, receipt]) => {
          const res = [];
          for (const s of seeds) {
            const seed = unhex(s);
            const k = await crypto.subtle.importKey("pkcs8", unhex(PKCS8_PREFIX + s), {name: "Ed25519"}, true, ["sign"]);
            const nativePub = hex(b64u((await crypto.subtle.exportKey("jwk", k)).x));
            const jsPub = hex(await Ed25519.publicKey(seed));
            for (const m of msgs) {
              const data = new TextEncoder().encode(m);
              res.push({seed: s, m, nativePub, jsPub,
                        native: hex(await crypto.subtle.sign({name: "Ed25519"}, k, data)), js: hex(await Ed25519.sign(seed, data))});
            }
          }
          return {res, canon: canonical(receipt)};
        }""", [seeds, msgs, receipt])
        b.close()
    for r in out["res"]:
        k = Ed25519PrivateKey.from_private_bytes(bytes.fromhex(r["seed"]))
        pub = k.public_key().public_bytes(serialization.Encoding.Raw, serialization.PublicFormat.Raw).hex()
        py_sig = k.sign(r["m"].encode()).hex()
        ok = r["nativePub"] == r["jsPub"] == pub and r["native"] == r["js"] == py_sig
        Ed25519PublicKey.from_public_bytes(bytes.fromhex(r["jsPub"])).verify(bytes.fromhex(r["js"]), r["m"].encode())
        fails += not ok
    ok_canon = out["canon"].encode() == canonical(receipt)
    print(f"signatures: {len(out['res']) - fails}/{len(out['res'])} identical (WebCrypto = ed25519.js = Python)")
    print(f"canonical receipt text identical: {ok_canon}")
    sys.exit(0 if not fails and ok_canon else 1)


if __name__ == "__main__":
    main()
