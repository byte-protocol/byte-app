# My devices (own devices, signed pairing)

Settings > My devices. The app knows which devices belong to the owner; nothing is typed in.

## How a device is paired
1. Both devices run BYTE and are mesh neighbors (same network). The other device appears under "Add a device".
2. On the new device tap "Add to my devices". Both screens show the same four digits.
3. On the other (already paired, or the first) device the owner checks the digits and taps "Yes, it is mine". Both sides have confirmed.
4. The first pairing opens the group under the owner wallet key of that device (group id = account id). **Since the wallet
 audit of 22.12.2026 (task eedf) only this first device adds and removes devices**; every other device can leave the group
 by itself (My devices › Leave this group). Before, any member could add or remove any other one: a stolen phone could throw
 the owner's PC out of its own group, write itself a certificate dated far in the future that no removal could beat, and two
 removals against each other were settled by the order they arrived in (every device saw another group). Now a device never
 certifies itself, certificates dated more than an hour ahead are refused, certificates of strangers are not kept, and the
 group is the same everywhere. Is the first device lost for good, the others leave and one of them opens a new group (each
 device keeps its own account and balance; the group never moves money). A certificate carries two signatures (the first
 device and the new device); no private key moves and none is shown. Certificates are synchronised over the mesh among
 members, so a device paired through the PC is known to the laptop although they are no direct neighbors. A removed device
 can be paired again by the first device: its newest certificate counts, a revocation only removes certificates that are
 older than itself (0.79). The book keeps only the newest certificate and the newest revocation per device (a flood of forged entries cannot push the real removal out of a sync message). Byte-mesh `tests/test_wallet_audit.py` plays the stolen phone through (10 tests, incl. the new group after the first device is lost). The QR text is `byte-own:1:<device id>:<host:port,…>:<secret>`; the address list is empty when
 the inviting node has no listen address of its own (the PC app), then only a neighbor that is already linked can join with it (0.79).
 **0.91 (task cb9a):** the same invitation also comes as a link `byte://own/1/<device id>/<host:port,…>/<secret>` (`/api/own/invite`
 `link`); opened on an Android phone (a tap on it, or a tool of the owner: `am start -a android.intent.action.VIEW -d <link>`)
 BYTE goes to My devices and joins like the QR text, nothing typed, the inviting device grants by itself (`INV.open` in
 `ui/mychat.js`, node `own_join` reads both forms). That is how the owner's phone on mobile data, whose only neighbour is the
 laptop over the tunnel, became one of the own devices without typing a code.
 **Security audit 6373 D5 (task 3812): one question before any join.** Scanning a stranger's code joined at once, and the
 join hands chat, contacts, the internet-way secret and the first checkpoint to the inviter. Now `OD.join` first asks the node
 `POST /api/own/preview {text}` (owner only, byte-mesh `docs/CORE-API.md`): it reads the invitation WITHOUT joining and
 says whose it is: `kind: qr`, `device` (the inviter's id), `short` (its first 8 characters), `name` (the real name when
 that device is a neighbour or known in the topology, else its anonymous BYTE name `BYTE-<word><2 hex>`, never a lookup in
 the network), `known`, `reachable`, `addresses`, `member`; a short code gives `kind: code, neighbors: N` (it names no device:
 the code goes to every neighbour, the inviter confirms). The Add device page then shows the card «Join the devices of
 **<name>** (<short id>)? Only if it is your own other device. This device will share chat, contacts and the first
 checkpoint with that device group, and that device can add or remove your devices.» with **Join** / **Cancel**; only Join
 calls `/api/own/join` (`OD.joinNow`). The `byte://own` link goes through the same card (the browser `confirm` of audit dc24
 is gone). An older node without the preview still gets the card with what the code itself says (device id).

**The group is not one wallet (0.124, task 16d3).** The card reads «Not one wallet: every device keeps its own key, balance
and stake. The group shares trust (first checkpoint, chat, direct links), never money» and names the group after its first
device; until 0.123 it said «Your devices, one wallet» and «Wallet of this group: <account>», which read like shared money
(owner 25.12.2026 22:35: «Is the group a shared wallet?»). The ledger of 25.12.2026 showed seven separate balances
(PC 7236 EB, phone A 5834 EB, phone B 5 EB, the laptop 0). The Wallet page shows the spendable balance of THIS device's account.
**Chip per device:** every row says «Verified chip · can be drawn as a relay, gets the round reward», «No verified chip · carries
data and earns relay fees, no relay place, no round reward» or «Chip not checked here yet» (node `GET /api/own` `devices[].chip`
true / false / null: this device from its own place, the others from their proven account in the map, exactly what the relay draw
and the round reward use). Reason: six devices read «Reachable now» while only two could relay (one verified chip = one relay
place, owner 22.12.2026 17:58), so the list looked like it lied.

Code: `byte-mesh/mesh/owndevices.py`, node API `GET /api/own` (`root` = this is the first device), `POST /api/own/{ask,accept,decline,remove,leave}`
(via `/mesh/own...`; `remove` only on the first device, the node says so otherwise). The core API treats all of it as owner only.
Data on the device: `<node data>/own-devices.json` (public ids, names, signatures only).

## Connection test
Lists only paired devices. Unreachable ones are grey with a clear message and are not tested. The test tool reaches a device by
its kind (Windows = pc, Linux/Mac = laptop, Android = phone D), so only one device per kind can be tested for now.
Developer option, the old fixed list: `localStorage byte.dev.fallbackDevices = "1"`.

## Not built yet
QR code / typed short code for devices that are not mesh neighbors; the owner wallet key signs only the first certificate.

Tests: `python -m unittest tests.test_own_devices` (byte-mesh), `python tools/owndevices_ui_test.py OUT_DIR` (byte-app).
