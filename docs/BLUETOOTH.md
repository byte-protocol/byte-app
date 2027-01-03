# Bluetooth as a route (Android)

Two phones nearby find each other without Wi-Fi and internet, chat, send and exchange receipts. Status: 🔧 in development
(`tools/ble_test.py` 27/27 over a simulated link on 2027-01-01, not yet tried on two real phones; the node's own Bluetooth
way between two computers is measured, byte `docs/STATUS.md`).

## How it works

- `BleLink.java`: Bluetooth Low Energy. Every phone advertises the BYTE GATT service (UUID `5e1b7e00-0001-…`, only the UUID, no
 name) and scans for it. No pairing, no "discoverable" mode.
- To talk, a phone connects to the GATT server of the other one, switches on notifications (TX), writes ONE request line
 into RX and gets ONE reply line back as notifications. That is exactly the request/reply of the TCP route
 (`ChatService.handleLine`), so letters, receipts, store and forward and the sealing (X25519 + ChaCha20-Poly1305) are unchanged;
 Bluetooth only carries ciphertext.
- `BleFrame.java` cuts a line into pieces of MTU-3 bytes (4 byte length header, limit 256 KB). The MTU is negotiated up to 247.
- First contact is a greeting (`{"hello":true}`): the other phone answers with its public key and name, then it is a neighbor
 with route `bluetooth` (`ChatService.greetBluetooth`). Wi-Fi wins when both are there.
- The app shows the route: `nearby` carries `route`, the Network Explorer counts it under Bluetooth (`explorer.js`), the
 self-test card (`Connection.connection`) says whether Bluetooth runs and how many devices are near.

## Permissions

Bluetooth is no longer part of the first-start dialog. `ui/bluetooth.js` shows a card on the chat page (when Bluetooth is a
chosen route) with "Allow Bluetooth"; only that tap (or switching the Bluetooth chip on in the settings) asks Android for
`BLUETOOTH_SCAN/CONNECT/ADVERTISE` (Android 12+) or location (older). Later starts resume silently when it was allowed.

## Tests

`python tools/ble_test.py` (JDK + android.jar from `ANDROID_TOOLS`, a real org.json jar in `BYTE_JSON_JAR`):
framing, plus two real `ChatService` instances over a simulated GATT link with the small MTU of a real link
(greeting, letter, delivery receipt, 4.4 KB letter, out of range then hand-over, garbage answer).
This proves the protocol and the app logic, NOT the radio: scanning, advertising and GATT on real phones is not tested yet.

## Source changes outside this branch

`platforms/android` is not committed in the main checkout yet, so the edits to `ChatService.java`, `Connection.java`,
`MainActivity.java` and `AndroidManifest.xml` were made there directly. They are kept as `platforms/android/bluetooth-hooks.patch`.

## Next steps

1. Try it on two real phones (adb, `adb logcat`), check Android 12+ and older, a phone with a weak BLE chip.
2. Desktop: done as a bridge in byte-mesh `mesh/ble_chat.py` (Python, `bleak`, GATT client/central only): scans for the
 service, greets each phone, opens a local TCP port per phone and beacons it to the desktop chat on 127.0.0.1:47471, so
 `chat.rs` exchanges letters with the phone like with a Wi-Fi neighbour (each reply carries the phone's letters for the PC,
 so both directions work although the phone never finds the PC: the PC does not advertise). Real 11.12. with the
 phone D (phone D). Open: start it from the desktop app when the Bluetooth way is on; since 11.12. (knoten-a285) the desktop chat
 takes the bridge's beacons (from 127.0.0.1, marked `via: "bluetooth"`) while the Bluetooth way is allowed, also with
 Wi-Fi and cable off for BYTE; such a neighbour has `route: "bluetooth"` in `/host/chat/nearby` and a direct delivery
 answers `route: "bluetooth"` (Wi-Fi/cable neighbours: `"direct"`). Bluetooth off: these neighbours vanish at once and
 get no letters. A PC peripheral (advertising) would need WinRT.
3. Wi-Fi Direct (`WifiP2pManager`) as another stream under the same request/reply: not started, needs its own permission step.
4. Mesh node (byte-mesh `link.py`): Bluetooth is only "TCP over Bluetooth PAN" there; a GATT link for the node would need a bridge.
