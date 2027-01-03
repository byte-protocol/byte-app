# Network Explorer (ui/explorer-tabs.js, ui/explorer.css; map: ui/explorer.js, ui/world.js)

Page "Explorer" (bottom bar / sidebar). Everything fits on one screen without scrolling on a phone, the phone B and a desktop:
a search field on top, a round glass tab bar (icons; on a phone only the open tab shows its name) and the open tab filling the rest.
Lists never scroll: they show as many rows as fit and page the rest (‹ 1 / 3 ›). A tap on a row opens its details in a sheet
(bottom of the screen on a phone, centred on a desktop). All texts English.

| Tab | Shows |
|---|---|
| Overview | your balance (byte units, exact on hover/tap; it is the account's whole balance, so while BYTE are locked for staking the line says «incl. 209.55 EB locked for staking» and the Wallet's free amount is smaller, task 4c8f); four tiles with a plain name and a line where it counts: Devices (in the network now), Relays (passing data on), Transactions (kept on this device · since checkpoint N once one is adopted: the node counts the receipts it still holds, the same number as status `receipts`; older ones live on as sums in the checkpoint, so two devices may name two numbers and both are right — task 909d, G12), Traffic (your links, last minute, B/s); the latest transactions. Desktop adds network, all BYTE, accounts, your links and online state. Counts are whole numbers (`fmtCount`), amounts byte units (`fmtAmount`, 0.65, task 27a7) |
| Transactions | every receipt this node knows, newest first: from → to (device name or short key), amount (+ in / − out), time, status (confirmed or waiting for the online check), kind (payment, relay earning, name fee, genesis). Filter All / Mine. Detail: full keys (copy), time, status, fee, transaction id, reference, search sender or recipient |
| Events | what this node did, newest first (settled rounds of the rule with their number, payments, relay invoices and earnings, reconciliations, links, online, calls). BYTE has no blocks; a settled round (every 10 minutes) is what a chain would show as a block: the chip «Rounds» shows only them (the node always sends the 20 newest rounds besides the 40 newest events), the overview says how many are settled (since 0.130, task 6329) |
| Accounts | balance of every known account, own account marked; detail with its transactions |
| Map | the offline world map and live location (below) |

**Search** (address, transaction or name): transaction id or start of it, start of an account key, device name. Results: matching
accounts first, then their transactions, newest first.

**Data**: the node's own ledger over `POST /mesh/explorer` (byte-mesh `mesh/explorer.py`, [`byte-mesh/docs/EXPLORER.md`](../../byte-mesh/docs/EXPLORER.md)).
A node without that interface (older version): the tab shows the own payments from `/mesh/status` events and says that a node update
shows the full list. No node: "Not on BYTE yet, no data". No transactions: "No transactions yet". Sample values only in the demo mode (`?demo`).
The tab asks the node every 5 s while it is open and the app is visible.

**Fee**: BYTE takes no transaction fee (shown as "none"); what a relay earns is its own receipt, shown as kind "Relay earning".

*Status levels: ✅ working (really tested) · 🔧 in development (code started, untested) · 💡 planned (idea only); legend in the [README](../README.md#status-levels).*

**Level:** Explorer tabs ✅ working: headless Chromium against the new node code on a copy of the live PC testnet ledger
(20 transactions incl. test payments PC → the laptop 25 and 3, the laptop → PC 2 on 2026-12-11), phone 390×844, phone B size 360×640
and desktop 1440×900, no page scrolls (overflow 0 px), search and details checked; `byte-mesh` `tests/test_explorer.py` 6 tests.
In the installed apps since 0.130 (2026-12-26: the PC's Explorer listed the certified rounds of the running network). Map and live location 🔧 in development (no end-to-end test between two real devices).

## Privacy rules (enforced in code)

- Other people's regions are only returned by `MapData.cells` while the user shares their own rough region (`S.settings.map.share` and a cell).
 Without it the map draws land only and shows "Share your location to see the network map"; only network-wide totals are visible.
- Opt-in switch, default off. Region = 2-degree grid cell (about 200 km), taken from the device location or by tapping the map. The exact position is
 rounded at once and never stored. Cells with fewer than 3 devices are never shown. No IP address is shown or sent in the payload.
- Live location: exact GPS, only chat letters (X25519 + ChaCha20-Poly1305, as for all chat) to the friends the user taps, for 15 min / 1 h / 8 h, stop any time.
 Default route = phone to phone (only sent while the friend is a nearby contact; nothing is queued at carriers). "+ BYTE network" is an option.
 Received positions live in memory only and vanish at the end time. Letters with `m.live` never appear in the chat history. Never on the network map.

## Node interface (byte-mesh, `/api/map`; if it is missing the map is empty: "Not on BYTE yet, no data"; sample data only in demo mode, `?demo`)

- `GET /mesh/map` -> `{ "devices": n, "nodes": n, "regions": n, "cells": [[lat0, lon0, count], ...] }` (lat0/lon0 = south-west corner, multiples of 2)
- `POST /mesh/map/share` `{ "cell": [lat0, lon0] | null }`

Live letter payload (`m`): `{ live: { t: "pos", id, lat, lon, acc, time, until } | { t: "stop", id }, routes: [...] }`; `routes` tells the host which transports it may use.

## Android

`LocationChrome.java` lets the page use the device location (permission ACCESS_FINE/COARSE_LOCATION; first tap asks the system dialog).

## Run as node

Settings > "Run as node" (default on). On open, the desktop app starts the mesh node of this device (byte-mesh, `python -m mesh.node`, no window; config in `<data>/node/config.json`,
key and token from the byte-mesh folder) unless a node already runs on port 8480; then that one is used. The watchdog restarts it while the switch is on. Switch off: the app no longer starts it.
Windows done; Linux and Android: the switch exists, the app cannot start the node there yet (Android battery rules still to design).

## Transfer by e-mail (desktop app; free-choice route next to phone to phone)

Contact profile > "Read a letter from e-mail" (since 0.24 no longer in the chat list), and in a conversation the share button ("Send by e-mail"). The app packs every letter that still waits for that contact (messages and receipts) into one text block
`BYTE-LETTER-1:<hex>` (copy, "Open e-mail" for short ones, or save as `.byteletter` file). The block is sealed for the recipient like every letter (X25519 + ChaCha20-Poly1305), so the mail provider cannot read it.
The receiver pastes or loads it: the app opens its own letters, keeps foreign ones to pass on, and the receipt goes back the same way (or directly). Sender check: every letter carries an HMAC-SHA256 made with the static key pair of both sides
(a shared-key authenticator, not a public signature); a letter whose check fails is dropped, shown messages say "sender checked". Older letters without the check are still accepted.
Tested with two app instances: export, import, read, import again (no duplicate), receipt back by e-mail (delivered), garbage rejected. Android: not built yet (the Android chat has no export/import).

## Country lists (sign-up "Calls for BYTE" and Settings)

Home country and "these countries" use the full ISO 3166-1 list (`ui/countries.js`, English names, A-Z, search field). The world map uses the same list: every map country carries its ISO code and shows `countryName(code)`; 238 of 255 map shapes have a code, the rest are disputed or special areas (e.g. Kosovo, Northern Cyprus, Akrotiri) and keep their Natural Earth name. 234 of the 249 can be picked for calls: they have a dial code in `ui/phone.js`.
Without an entry of their own (shared code, covered by the bigger country or no phones): Jersey, Guernsey, Isle of Man (UK), Svalbard (Norway), Mayotte (Reunion), Saint-Barthelemy, Saint-Martin (Guadeloupe), Western Sahara, Antarctica and four uninhabited territories.
Caribbean countries of the +1 plan use their area codes, so allowing Jamaica never allows the United States.
