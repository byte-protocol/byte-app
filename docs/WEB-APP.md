# BYTE web app for the iPhone (PWA, testnet)

*Status levels: ✅ working (really tested) · 🔧 in development (code started, untested) · 💡 planned (idea only); legend in the [README](../README.md#status-levels).*

A stopgap for iPhone users until there is an iPhone app: Safari opens the web app, "Share → Add to Home Screen"
puts it on the home screen like an app. It takes part in the BYTE test network **only over the internet**, through a
BYTE gateway node (`byte-mesh/mesh/webgate.py`, [docs/WEB-GATEWAY.md](../../byte-mesh/docs/WEB-GATEWAY.md)).
No App Store, no Apple developer account, nothing to pay.

**Not online (since 2026-12-11, project rule):** BYTE has no public website, gateway or tunnel until the
project lead explicitly allows it. The server gateway and the Cloudflare quick tunnel are removed; the web app exists
only in this repository and runs only locally for tests (`web_root` of a local gateway).

Code: `web/` (no build step, plain HTML/CSS/JS).

## What it does

| Feature | Level | Evidence |
|---|---|---|
| Profile: create, pick, several per device, remove | ✅ working | WebKit iPhone 15 emulation (Playwright, headless), live run 2026-12-11 (gateway since removed) |
| Key made in the browser and kept there (IndexedDB), never sent | ✅ working | live 2026-12-11: all 13 requests of a session captured (4 to the gateway); the seed is in none of them, the public key is; reload keeps the profile |
| Backup code (`byte1-…`, with check characters) and restore | ✅ working | live 2026-12-11: restore in an empty browser gives the same key; a code with one wrong character is refused («A character of the code is wrong») |
| Balance | ✅ working | live: 500 test BYTE, after sending 20 and receiving 7: 487 |
| Send to devices and other web users (receipt signed on the phone) | ✅ working | live: 20 BYTE to the PC app «Genesis», its balance +20 |
| Receive from devices | ✅ working | live: PC app sent 7, accepted, shown in the web app |
| Chat with devices and other web users, both ways | ✅ working | live: web app → PC app «Genesis» received; PC app → web app «delivered», shown |
| Connect page with the same traffic light as the apps; only «Internet» can be switched | ✅ working | screenshot `live-06-connect.png`: Internet «Connected», all other ways «Not available in Safari» |
| Offline start of the app shell (service worker) | 🔧 in development | service worker controls the page (live check), but the offline reload could not be tested: Playwright WebKit failed with an internal error; not tested on a real iPhone |
| On a real iPhone with Safari | 🔧 in development | **not tested on a real device**; only WebKit emulation on Windows |
| Welcome test balance for new web users (500, at most 3 per IP and day) | ✅ working | `tests/test_webgate.py`; live the limit stopped the 4th test profile of the day |
| Nearby, hotspot, Bluetooth, ultrasound, USB, SMS, relaying, sharing internet | 💡 planned | not possible in Safari; the native apps do this |

Clearly marked as **TESTNET** at the top of every screen and "Test balance, no value" under the balance. No sale,
no exchange, no promise of value.

## Keys and signatures

- The seed (32 random bytes) is made with `crypto.getRandomValues` and stored in IndexedDB of this origin. Where the
 browser has Ed25519 in WebCrypto (Safari 17 and newer, Chrome), it signs natively; otherwise `web/ed25519.js`
 (RFC 8032 with BigInt, SHA-512 from WebCrypto). Both give the same bytes: `tools/web_test.py` checks 24 of 24
 signatures WebCrypto = ed25519.js = Python `cryptography`, and the canonical receipt text equals `mesh/balance.py`.
- The public key is the web user's id and account. Every call is signed (`X-Byte-Id`, `X-Byte-Sig` over
 `BYTE-web|path|body`, with time and nonce); the gateway refuses old calls and replays.
- Receipts are signed on the phone in the same form as the nodes (`BYTE-receipt|` + canonical JSON).
- **Backup:** the key exists only on this iPhone. Safari can delete website data (for example after weeks without use,
 or "Clear History"); a home-screen app is kept longer, but the backup code is the only safe way back. The app asks
 for a backup on the wallet screen until it was copied.

## Honest limits

- Chat messages to and from web users are encrypted on the way through the mesh, but the **gateway can read them**
 (it keeps them for the browser). Payments cannot be forged by the gateway (signed on the phone).
- One gateway at a time. If it is down, the web app shows «offline»; nothing is lost on the phone.
- The gateway reaches the mesh only through nodes that connect to it.
- **Public address: none (since 2026-12-11).** The anonymous Cloudflare quick tunnel (2026-12-11)
 and the gateway on the server are switched off and deleted (units, web server site, `cloudflared`, `/opt/byte-gateway`);
 the old tunnel address answers only with Cloudflare error 530. Lesson kept for a later launch: the public address must
 never point to the project lead's own server IP or domain; before switching a PWA off, first serve a kill service worker.

## Test

```
python tools/web_test.py # signatures and receipt text (Chromium, headless, muted)
cd ../byte-mesh && python -m unittest tests.test_webgate # gateway: signed calls, send, receive, chat (5 tests)
```
