# Live: publish sensors or camera, earn per viewer (ui/live.js)

*Words (byte-begriffe): a live channel is **published** into the network and fetched by viewers; «Share» means to one
person and is not used here. The card on Publish says «Go live · Publish sensors or camera, earn per viewer», the list of
own channels «Live from <device>» (task 909d).*

*Status levels: ✅ working (really tested) · 🔧 in development (code started, untested) · 💡 planned (idea only); legend in the [README](../README.md#status-levels).*

**In short:** Host tab → **Go live** → switch a source on. Whoever may watch fetches it from your device over BYTE and pays
you per byte (your price: 0 Free … 100 % = 1:1 … 500 %), plus the relays on the way. No platform, no ad deal, no follower
count. Node side: byte-mesh [`docs/LIVE.md`](../../byte-mesh/docs/LIVE.md) (`mesh/livestream.py`).

## Sources of this device

| Source | Kind | From the factory | How the app reads it |
|---|---|---|---|
| Location | sensor | **off**, contacts only, warning before it goes on | `navigator.geolocation.watchPosition`, at most one fix every 2 s (lat, lon, accuracy, altitude, speed) |
| Battery | sensor | off, anyone | `navigator.getBattery` every 10 s and on change (level, charging) |
| Motion | sensor | off, anyone | `devicemotion`, averaged over 1 s (acceleration x/y/z, rotation rate) |
| Camera | video | **off**, contacts only, warning | `getUserMedia` (back camera, 640×480 asked), a JPEG per tick from a canvas |
| Screen (PC only) | video | **off**, contacts only, warning | `getDisplayMedia`, the system picker asks which screen |

Every row: one switch, a gear for **Who** (Anyone / Contacts only), the **Price** slider (same marks as the relay wage:
«0 Free», «100 % 1:1», «500 %»; a new channel starts at 1:1 like a relay) and the channel's address (`hanspeter.byte/gps` with a bought name, else
`<device>/gps`). The line under the title says what is going on: «2 watching · 120 kB fetched · earned 12 BYTE», and for
pictures «320 px · 2/s · viewer line 420 kbit/s».

**Warning before location, camera and screen go live**: a sheet says that whoever may watch sees where the device is (or what the camera sees) as long as it is on,
that a viewer can keep what it fetched, that only contacts can watch unless «Who» is changed, and that it is the owner's
choice and responsibility. «Not now» or «Switch on»; the yes is remembered per source on this device.

Switched-on sensor channels survive an app restart: the node still lists them as on, and the app resumes the capture
when it starts (`LIVE.resume`). Camera and screen resume too; the system asks for the camera once (Android permission
`CAMERA`, `LocationChrome.onPermissionRequest`; Windows/Linux: the shell allows camera and location for the app page).

## Pictures that fit the line

The camera loop has six steps (`LIVE.LADDER`): 160 px at 1 picture/s up to 800 px at 5/s. After every published picture
the app compares what the step needs (bytes × 8 × rate) with the slowest viewer's line (`demand_kbit`, the viewers tell
their measured kbit/s with every pull): above 70 % of it one step down, below 30 % one step up; without a viewer the
picture stays small. A viewer whose line is under 40 kbit/s (Bluetooth, sound, a bad call) reads «Line too slow for
pictures: they come seldom» under the picture; nothing crashes, the pictures just come when they can.

## Watch

The card **Watch** lists every live channel of connected devices (from their signed offers): owner, title, price («free»,
«1 BYTE per byte»), «contacts only» when it is. One switch starts fetching. Under the row: the newest value (location as
«47.37000, 8.54000 · ±12 m», battery «81 % · charging», motion as acceleration and turn rates), or the newest picture,
and one line with the measured way: «3 relays · 420 kbit/s · 90 ms · 2/s · 120 kB · paid 12.5 BYTE». A refused channel
(contacts only, switched off) says why; a channel whose owner is out of reach says «Waiting for a route…» and continues
by itself.

## Files

`ui/live.js`, `ui/live.css`; the «Go live» card is put on top of the Host page by live.js (no change in hosting.js); Android
`platforms/android/src/org/bytenet/app/LocationChrome.java` (camera grant) and `AndroidManifest.xml` (`CAMERA`);
desktop `platforms/desktop/src/main.rs` (camera and location allowed for the app page).

## Later

- Audio with the pictures, a real video codec (WebCodecs/H.264 chunks instead of JPEG per pull), a recorder, republish by a relay.
- ESP32 and other devices publish into the node of a nearby phone or PC (byte-mesh `docs/LIVE.md`).
