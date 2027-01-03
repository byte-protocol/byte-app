<p align="center">
  <img src="docs/images/hero.png" alt="BYTE app for Android, Windows, Linux, macOS and iPhone. Network launch 3 January 2027." width="100%">
</p>

<h3 align="center">One app. Five areas. The node inside.</h3>
<p align="center">Home, Chat, Browse, Wallet, Settings: one shared user interface with thin shells per platform. Nothing to configure.<br><b>Bitcoin freed money. BYTE frees data:</b> chat, browse, publish and pay through the devices around you, byte for byte, and earn your way in by relaying.</p>

<p align="center">
  <img alt="Network launch: 3 January 2027" src="https://img.shields.io/badge/Network_launch-3_January_2027-4FE3B0?style=for-the-badge&labelColor=101633">
  <img alt="Status: pre-launch, expect changes" src="https://img.shields.io/badge/status-pre--launch-A9B8FF?style=for-the-badge&labelColor=101633">
  <img alt="Fair launch, no premine" src="https://img.shields.io/badge/launch-fair%2C_no_premine-5B7CFA?style=for-the-badge&labelColor=101633">
  <img alt="Android, Windows, Linux, macOS, iPhone" src="https://img.shields.io/badge/platforms-Android_·_Windows_·_Linux_·_macOS_·_iPhone-A9B8FF?style=for-the-badge&labelColor=101633">
  <img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-5B7CFA?style=for-the-badge&labelColor=101633">
  <a href="https://byte-protocol.github.io"><img alt="Website: byte-protocol.github.io" src="https://img.shields.io/badge/website-byte--protocol.github.io-4FE3B0?style=for-the-badge&labelColor=101633"></a>
</p>

> **Network launch: 3 January 2027.** Pre-launch: there is no network key, no genesis and no final release yet. The code is public so that everyone can read, test and improve it before the start. Expect changes until launch.
>
> **Beta versions:** every version that runs on the maintainers' devices is published here as a GitHub **pre-release** marked beta (signed APK, desktop builds, `byte-update.json`). In the app, Settings › Updates › Advanced › Sources has one switch, **Receive beta versions**: off takes finished releases only (none before the launch), on takes beta versions as soon as they are out. Both run on the one main network. The code is pushed once a day from the publication machine; only tested states, never half-finished work.

<p align="center">
<img src="docs/images/phone-setup.png" width="19%" alt="Welcome"> <img src="docs/images/phone-start.png" width="19%" alt="Wallet"> <img src="docs/images/phone-send.png" width="19%" alt="Send"> <img src="docs/images/phone-receive.png" width="19%" alt="Receive"> <img src="docs/images/phone-chat.png" width="19%" alt="Chat">
</p>
<p align="center"><img src="docs/images/desktop-start.png" width="82%" alt="Desktop: wallet"></p>
<p align="center"><sub>Demo data. Dark and light follow the system setting. Round icons instead of text: Send, Receive, Relay.</sub></p>

<table align="center"><tr>
<td align="center" width="33%"><a href="https://github.com/byte-protocol/byte"><img src="https://raw.githubusercontent.com/byte-protocol/byte/main/docs/images/tiles/tile-receipt.png" width="64" alt=""><br><b>byte</b></a><br><sub>What BYTE is: whitepaper, network rules, launch guides, Rust core</sub></td>
<td align="center" width="33%"><a href="https://github.com/byte-protocol/byte-mesh"><img src="https://raw.githubusercontent.com/byte-protocol/byte/main/docs/images/tiles/tile-relay.png" width="64" alt=""><br><b>byte-mesh</b></a><br><sub>The node: links, relays, receipts, rounds (Python)</sub></td>
<td align="center" width="33%"><a href="https://github.com/byte-protocol/byte-app"><img src="https://raw.githubusercontent.com/byte-protocol/byte/main/docs/images/tiles/tile-device.png" width="64" alt=""><br><b>byte-app</b> · you are here</a><br><sub>The app: Android, Windows, Linux, macOS, iPhone</sub></td>
</tr></table>

> **Starting on 3 January 2027?** The launch guides live in the main repository `byte`: `docs/JOIN.md` (join), `docs/NETWORK-RULES.md` (all rules), `docs/GENESIS-PROCEDURE.md` (fair simultaneous start), `docs/BUILD-FROM-SOURCE.md`, `docs/NODE-OPERATION.md`, `docs/FAQ.md`. Builds link with the public link key `PUBLIC_JOIN_KEY` of `mesh/network.py` unless the node config sets its own `join_key`.

**One app for Android, Windows, Linux, macOS and iPhone**, built from one shared user interface with thin shells per
platform. The app runs the BYTE node on the device (byte-mesh) and shows five areas: Home, Chat, Browse, Wallet,
Settings. Pre-launch: the code is public, the network has not started yet, there is no network key, no genesis and no final release; expect changes until the start on 3 January 2027.

What BYTE is: the [`byte` README](../byte/README.md). What the node does: [`byte-mesh`](../byte-mesh/README.md).

- [BYTE in one minute](#byte-in-one-minute)
- [Where everything is](#where-everything-is)
- [Installing on Android](#installing-on-android)
- [Building](#building)
- [How the app talks to the node](#how-the-app-talks-to-the-node)
- [Layout](#layout)
- [Status](#status)
- [Open](#open)

## BYTE in one minute

| | What | How simple |
|---|---|---|
| 🔵 | **Be on BYTE** | Home: one round button. Tap it and the device looks for BYTE devices over every way it has (Wi-Fi, hotspot, Bluetooth, cable, sound) and connects. The pill says how many devices are connected. |
| 🛡️ | **Internet over BYTE** | Home, one switch: like a VPN, pages come through another BYTE device (gateway); websites see its address, never yours. *BYTE app only* or *Whole device*. |
| 💰 | **Relay for others** | Home, one switch; tap the card for what you earned, the wage (0 = free, 100 % = one BYTE per byte) and over which ways. Devices with a verified chip also take part in the round reward. |
| 💬 | **Chat anonymously** | No account, no name, no number. End-to-end encrypted; relays carry messages without reading them. Only contacts can write; a stranger pays your price to ask. |
| 📞 | **Call** | Call button at every online contact, also without internet. |
| ✉️ | **Add friends** | Invitation link + QR (once, 7 days) or the exact `@name`. No list of people nearby. |
| 🔎 | **Browse** | One field: a `name.byte` opens a BYTE site, an address opens an internet page through a gateway, words search with ByteSearch, DuckDuckGo or Bing (chosen from the pill at the left, the list opens at once). Only searches that really answer are offered. While a page comes, a card shows the host, the gateway and the seconds; the way line shows gateway, price, time and relays with icons. |
| 🌐 | **Your web site** | Browse › Publish: drop the finished site (ZIP, folder or files) under your name; `@word` for contacts is `word.byte` for the site. Replaces web host, server and domain. |
| 📡 | **Go live** | Browse › Publish › Go live: location, battery, motion or camera as a live channel; viewers pay you per byte at your price. Off and contacts-only from the factory. |
| 👛 | **Wallet** | One balance in byte units (B, kB, MB … YB), Send, Receive, History with where every BYTE came from, Staking, your names, the Explorer. |

Being a gateway (sharing your internet) shows *your* address to websites, like an open Wi-Fi. Since 0.84 (the owner
21.12.2026) the Internet option of «Relay for others» is **on from the factory**: a new install, or a device whose owner
never chose, shares its internet as soon as relaying is on (the first-start question says so plainly). «BYTE only» on the
Relay page switches it off, and that choice stays. Nothing is shared while the Relay switch is off.

**Your own hotspot (0.85, owner 21.12.2026):** guests of a BYTE hotspot never get your internet directly, only through
BYTE (paid, over a gateway). Where the device can, the hotspot is open, without a password, and whoever joins lands on
the local BYTE page (what BYTE is, the app, the internet through BYTE): Linux (phone B) and a rooted Android (phone A).
Where a password is a must, the name carries it, spelled out so everyone understands it: `Password:48213977` (the Host
sheet also offers `PW:48213977` and `Passwort:48213977`, the owner picks one per device). A normal Android phone may not
name a hotspot, so it opens a Wi-Fi Direct group instead, `DIRECT-By-Password:48213977`, which every phone and laptop joins like an
ordinary Wi-Fi (the random `AndroidShare_…` hotspot only when no group can be made). Settings › Ways to connect and the
Hotspot sheet show «Others join here»: one big Wi-Fi QR code for the other phone's camera, the name and the password
big, the reason in one sentence, and the address of the BYTE page to open next (where the page cannot open by itself).
The Windows Mobile Hotspot hands out the PC's internet, so BYTE never opens it any more.

## Where everything is

Five areas, every function in exactly one place; the words the app uses and why: [`docs/APP-STRUCTURE.md`](docs/APP-STRUCTURE.md).
Settings: Me · Ways to connect · My devices · Privacy · Appearance · Updates · Advanced ([`docs/SETTINGS-HUB.md`](docs/SETTINGS-HUB.md)).

| Topic | Document |
|---|---|
| Structure, labels, look | [`APP-STRUCTURE.md`](docs/APP-STRUCTURE.md), [`SETTINGS-HUB.md`](docs/SETTINGS-HUB.md) |
| One BYTE app with the core inside (0.98), the core API for foreign apps, Settings › Apps, the optional Core Wallet flavor | [`CORE-WALLET.md`](docs/CORE-WALLET.md) |
| Hosting a site, the sandboxed site view, progressive loading | [`HOSTING.md`](docs/HOSTING.md) |
| Live channels | [`LIVE.md`](docs/LIVE.md) |
| Profiles with their own wallet, 12 words | [`PROFILES.md`](docs/PROFILES.md), [`OWN-DEVICES.md`](docs/OWN-DEVICES.md) |
| Contacts by phone number, the Nearby page, Bluetooth | [`CONTACTS-PHONE.md`](docs/CONTACTS-PHONE.md), [`NEARBY.md`](docs/NEARBY.md), [`BLUETOOTH.md`](docs/BLUETOOTH.md) |
| Network Explorer | [`NETWORK-EXPLORER.md`](docs/NETWORK-EXPLORER.md) |
| Updates: versions, the update window, release over BYTE | [`UPDATE.md`](docs/UPDATE.md) |
| Performance and the lite view on weak devices | [`PERFORMANCE.md`](docs/PERFORMANCE.md) |
| Sound search, diagnosis folder, web app for iPhone, setup | [`SOUND-SEARCH.md`](docs/SOUND-SEARCH.md), [`DIAGNOSE.md`](docs/DIAGNOSE.md), [`WEB-APP.md`](docs/WEB-APP.md), [`SETUP.md`](docs/SETUP.md) |

**Words (fixed):** *online* = the ordinary internet, *on BYTE* = connected to the BYTE network. *Relay for others* =
pass on encrypted data of others and earn; never «share» for relaying. *Share* = send something to a person. *Publish* =
put a site, program or live channel into the network. *Gateway* = the exit into the internet («BYTE + Internet»).

## Installing on Android

The app is one APK (`org.bytenet.app`) from a release of a publisher you trust ([`docs/UPDATE.md`](docs/UPDATE.md)); Android
asks once for «install unknown apps» for the app that opens the file. **Google's question «App scan recommended»** comes
with every new version installed outside the Play Store: Play Protect asks it for every app file it has not seen yet. That is
normal. Tapping **Scan app** is safe; Google then knows the version and asks others less often. What tells the publisher
apart is the signing certificate: every APK of the first publisher («BYTE releases») is signed with one certificate,
SHA-256

`77ace7cd 82b682b9 1713e1b6 a7fad385 20aa2eb8 4223617e 40ed1c3e f5261528`

The app shows the value of the installed APK under Settings › Updates › Advanced › «Installing on Android»; on a PC
`apksigner verify --print-certs byte-android-<version>.apk` (Android SDK build-tools) prints it without the spaces, and
`keytool -printcert -jarfile byte-android-<version>.apk` prints it with colons. A different value is a different publisher's
build (a rebuilder signs with an own key); the first day with BYTE step by step: byte-mesh `docs/START-HERE.md`.

## Building

One version name for every platform: `APP_VERSION_NAME` in byte-mesh `mesh/update.py`. The history: [`CHANGELOG.md`](CHANGELOG.md).
Release and update over BYTE: [`docs/UPDATE.md`](docs/UPDATE.md).

| Platform | Command | Result |
|---|---|---|
| Windows | `cd platforms\desktop` then `cargo build --release` | `target\release\byte-app.exe` |
| Linux x86_64 | `python tools/build_linux_docker.py OUT` (Docker) or locally with `libwebkit2gtk-4.1-dev` | `OUT/byte-app` |
| Linux armv7 (small Linux phones) | `python tools/build_linux_arm_docker.py OUT` (Docker, Alpine) | `OUT/byte-app` |
| Android | `sh platforms/android/build.sh` (Java without Gradle; the node's Python runtime is put into the APK by `platforms/android/node_runtime.py`; reproducible, own app id and key per publisher: `docs/UPDATE.md`). `BYTE_FLAVOR=full` (default since 0.98) = **the BYTE app** `org.bytenet.app` with the node and the whole interface; `core` = the same APK as the small Core Wallet, `app` = an interface without a node `org.bytenet.byteapp` on top of a core next to it, both for other publishers (`docs/CORE-WALLET.md`) | `platforms/android/build/byte-app.apk` (signed), `byte-app-unsigned.apk` (what rebuilders compare) |
| macOS | GitHub Actions (job macos) | `BYTE.app`, unsigned |
| iPhone | GitHub Actions (job iphone): XcodeGen, `xcodebuild` for the simulator | simulator app |

Environment (desktop): `BYTE_NODE` (node address), `BYTE_NAME` (device name in the chat), `BYTE_DATA` (data folder),
`BYTE_MINIMIZED`, `BYTE_LITE=1` (lite view from the start). `byte-app --service` runs without a window.

**iPhone and Mac:** a real iPhone needs an Apple account (free Apple ID: 7-day installs through Xcode; TestFlight or App
Store: the Developer Program). The Mac build runs unsigned (right click, Open).

## How the app talks to the node

- **Desktop:** the program starts a service on `127.0.0.1` (random port), serves the UI and forwards `/mesh/*` to the
 node; `/core`, `/mesh` and `/host` need the session cookie (without it: HTTP 403). The node's token comes from
 `BYTE_MESH_TOKEN` or the wrapped `mesh-token.bin` in the data folder (DPAPI on Windows, the device-secret box on
 Linux/macOS, like the 12 words; an old clear `mesh-token.txt` is taken over once, security audit 6373 G7, task 3812). The
 token itself still stands in `node/config.json`, which the node reads.
- **Android:** the app starts its own node (`NodeRunner.java`) and makes the token itself; every call to the node is
 signed and a reply is used only with the node's proof (`NodeAuth.java`, byte-mesh [`docs/INTERFACE.md`](../byte-mesh/docs/INTERFACE.md)),
 so another app on 127.0.0.1:8480 gets neither the token nor a hearing. Bluetooth sockets and the attested key for the
 round reward are held by the app and handed to the node (`BtLinkBridge.java`, `PlaceKey.java`).
- **Web app (iPhone, Safari):** own key in the browser, talks to a BYTE web gateway ([`docs/WEB-APP.md`](docs/WEB-APP.md)).

## Layout

```
ui/ shared UI (HTML/CSS/JS, fonts embedded; CI variant "Network")
 app.js screens and navigation (five areas), Wallet, Settings
 connect.js Home (the circle, «Internet over BYTE», «Relay for others»), the Relay page, Ways to connect
 chatui.js, contacts.js, call.js Chat, contacts and requests, calls
 finder.js, hosting.js, programs.js, live.js Browse, Publish (site, program, go live)
 history.js, payout.js, stake.js, explorer*.js History with origins, round reward, staking, Explorer
 names.js, nick.js, identity.js, profiles.js, owndevices.js names, @name, identity card, profiles, own devices
 privacy.js, wholedevice.js, update.js, settings-hub.js privacy (relays), whole device, updates, settings
 unit.js, price.js byte units (fmtAmount, fmtCount), the wage slider
 sound-search.js, receipt-sound.js, nearby.js, connection.js sound, nearby, self-test
platforms/
 desktop/ Rust (tao + wry): Windows, Linux, macOS; local service, TPM, profiles
 android/ Java without Gradle: WebView shell, node runner, Bluetooth bridge, key attestation, badge, VPN service
 iphone/ Swift (XcodeGen): WKWebView
web/ iPhone web app (PWA)
tools/ headless UI tests against a real node (`*_test.py`, `*_test.js`), screenshot runners, build scripts
docs/ one document per area (see above)
```

## Status

Every feature carries one level, ✅ working · 🔧 in development · 💡 planned, with its evidence. The table for the app:
[`docs/STATUS.md`](docs/STATUS.md). The project-wide table: byte [`docs/STATUS.md`](../byte/docs/STATUS.md).

## Open

- The relay reward (the chip place's 80 % of the round reward) on phones needs an accepted key attestation with a locked
 boot loader; rooted phones and Linux phones relay and earn fees but get no relay share (the Relay page says so).
- macOS and iPhone are CI builds only, never run on a real device.
- Calls with a real microphone and loudspeaker in the installed apps are not yet tried (test audio only).
- Sound and ESP32 as ways of the phone's node; today the phone uses sound only to find devices.
- Chat and contacts are moving from the device key to the identity (one identity for all own devices).
