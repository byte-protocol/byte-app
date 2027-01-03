# Nearby (surroundings scan) in the app

The one round **Connect to BYTE** button on Home (Home and Connect are one page since 0.6, `ui/connect.js`) switches relaying on if it
was off, starts the surroundings scan of the node (byte-mesh, `docs/NEARBY.md` there) and links the best nodes by itself (at most 3).
Since 0.9 Home holds only the minimum and
fits one screen without scrolling (phone 360×640 to the laptop 1440×900, phone B in landscape 800×360). Every function exactly once:
- (1) **Connect to BYTE**: the big round button (the circle is the switch, default on) with its state «Connected · 3 peers» /
 «Looking for BYTE devices …» / «Not connected · tap the circle» (tap the state = the devices), the device name and build id
 small, and the round gear **Advanced** in the corner.
- (2b) Since 0.13 the cards Hotspot, Wi-Fi, Cable, Bluetooth, Sound and Phone call are fixed (switch + relay wage in percent each; Phone call «coming soon» without a phone way); «Add connection» only adds special ways under them.
- (2) Since 0.12 on its own tab **Earn**: **Share your connection**, so others reach BYTE through it: one card per connection. The **Hotspot** card comes first and is the suggested one (its round icon: name, QR and
 password while open); every other way (Bluetooth, Sound, Phone call, Wi-Fi, cable, USB, radio) is added with the round
 button **Add connection**, a list of the ways this device has (a way it cannot share, e.g. a Wi-Fi chip without hotspot
 mode, greyed with the reason). Each card: state, relay price in BYTE per byte (tap = choose, node `relay_way_markup`),
 switch (relay over this way on/off; switching on or adding asks the price first) and remove. Relaying is off until the
 owner answers the one question at the first start («Pass data on and earn BYTE?», Yes and 1 % chosen). Since 0.24 the
 tab Earn shows only the earnings, ONE switch «Share your connection» and ONE wage slider; the choice BYTE only / BYTE + Internet
 (gateway: node `POST /api/exit`), the gateway fee and these connection cards sit in **Settings > Connection**, card «Share your
 connection» (`CN.settingsHtml`), and the choice **Internet over BYTE: Off / BYTE app only / Whole device** (`ui/wholedevice.js`,
 byte-mesh `docs/WHOLE-DEVICE.md`) in its own card «Internet over BYTE» there: that is receiving internet, not sharing.
 Not connected: only «Connect first · then share your connection with others».
- **Advanced** (sheet over Home): the other ways (Wi-Fi with its networks nearby, cable, USB, USB stick …, «Details» = every way
 with its line), all devices (linked, last seen, nearby; tap = details, link / disconnect), **Internet**: With internet / Fully
 offline (node `internet_transport`) with «Internet gateway: <name> over <way>» / «No internet gateway in reach» and this device's
 own internet, **Roles** Host (own web sites, opens Hosting) and Relay (on/off, for whom, earned today and the relay price),
 and the chips **Gateway fee** (fee on top, default 1 %, Fastest / Cheapest), **This device** (earn and price, internet,
 self-test) and **All settings** (Settings > Connection). A sheet opened from Advanced goes back to Advanced on close.
An older node without the new fields still works: no gateway line, the With internet / Fully offline choice follows the
«internet» route switch.
**Settings > Nearby** opens the full scan list, like the Wi-Fi list on a phone.

- One row per node: way icon (Wi-Fi, cable, Bluetooth, sound, radio, ESP32, mobile data, laser), name, signal bars, delay, a tick when connected.
- Tap a row: all routes it was found on, speed, cost (free / uses mobile data), **Connect** or **Disconnect**.
- Switch "Look around" and "Look now" at the top; the chips show which routes the scan may use (the ones allowed in Ways to connect).
- Empty: "Nobody nearby yet" with the hint that BYTE keeps looking; **Find nodes over the internet** switches on Mobile data in Ways to connect (internet start node as fallback).
- Only routes allowed in Ways to connect go to the node (`/mesh/nearby/ways`); a missing permission is asked only when the route is switched on there.
- Battery: when the app is hidden the node scans less often (`/mesh/nearby/background`).

Files: `ui/nearby.js` (+ styles at the end of `ui/layout.css`), test `python tools/nearby_ui_test.py OUT_DIR` (stand-in shell and node, screenshots).
Mobile data limit (Settings > Ways to connect): a slider with the steps 100 MB, 500 MB, 1 GB, 2 GB, 5 GB, 10 GB and **No limit** (stored as `limit_mb` 0) sits below the Mobile data switch;
the chosen value is shown as a pill next to it, with "1.2 GB of 2 GB this month" (counted by the node). The app saves the limit in the shell (desktop `paths.json`, Android preferences)
and hands it to the node with the allowed routes; the node counts and enforces it (see byte-mesh `docs/NEARBY.md`). At the limit the UI shows
"Mobile data limit reached – paused until <date> or you raise the limit"; raising the limit or No limit lifts the pause. Status: ✅ UI tested with a stand-in shell and node
(`tools/mobile_limit_ui_test.py`, 360 px, no sideways scroll). 🟡 Android host side (`setPath(id, on, limitMb)`) unchanged and already stores the limit; not run on a phone; real mobile data not measured.

Status: ✅ UI tested with a stand-in node; real node over Wi-Fi tested in byte-mesh. Android: the list works as soon as the Android host offers `/nearby`
(Bluetooth scan reports through `/nearby/report`); not built or tried on a phone. 💡 Laser/light.
