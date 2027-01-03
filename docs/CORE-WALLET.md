# The core inside the BYTE app, the core API for other apps (0.93–0.98)

**Decision 22.12.2026 15:21 (the maintainer, variant A, task 5874): ONE standard BYTE app with everything built in**
(wallet, chat, browser, …). The core API and the pairing stay inside and open so that foreign apps can dock on later; an app
store comes later. **No two APKs that have to be paired any more.** Since 0.98 `platforms/android/build.sh` builds one APK
by default (`BYTE_FLAVOR=full`: package `org.bytenet.app`, label «BYTE», node inside, the whole interface). The split
below (0.93–0.97: BYTE Core + BYTE App) is kept as history and as two **optional** build flavors for other publishers
(`core` = the same APK with the small Core Wallet interface, `app` = an interface without a node that pairs with a core
next to it). Why: on the first real day the split confused more than it helped (a phone that took the core update lost
chat and browser until the second APK was installed and allowed; a withdrawn pairing left no visible way back), and nothing
in the open core API needs a second APK of our own to be useful to others. Phones that still carry `org.bytenet.byteapp`
can uninstall it; the full app has everything.

**Withdrawing an app** (Settings › Apps, 0.98): one tap on the trash opens a question under the row that says what
happens («loses its key to this core at once … Nothing of your BYTE is touched») and the way back («The app can ask again
any time; the request then shows up here and you allow it again»), with Withdraw / Keep. Before 0.98 it was «Tap again to
withdraw», and the maintainer withdrew the BYTE App by accident on 22.12.2026 without seeing how to get it back.

---

## History: BYTE Core and the BYTE app as two products from one source (0.93–0.97)

Plan byte `docs/CORE-SPLIT-PLAN.md` (16.12.2026, the maintainer 17:29: «a Core Wallet and our app as one proposal on top,
anybody can do it differently but on the same core»), steps C3 (Core Wallet), C4 (two APKs) and C5 (the package cut)
built on 22.12.2026 (task 45cd). Step C1, the core API v1 with a token and bounded rights per app, came in 0.92
(byte-mesh `docs/CORE-API.md`); step C2 (a rule which core builds count) is not needed since 0.74 (the place of a phone is
its chip's attestation key, whatever app made it).

*Status levels: ✅ working (really tested) · 🔧 in development · 💡 planned; legend in the [README](../README.md).*

## What is what

| Product | Like in Bitcoin | What is in it | Android | Desktop (PC, the laptop, phone B) |
|---|---|---|---|---|
| **byte-core** | `bitcoind` | the node: the four layers (keys, link + ways, relay + price, ledger), the chip place, the core API, updates over BYTE (byte-mesh `mesh/`, list `python -m mesh.layers --core`) | inside the Core APK (`NodeRunner`) | the node process on `127.0.0.1:8480`, as before |
| **BYTE Core** (Core Wallet) | `bitcoin-qt` | byte-core plus a small interface: Home (the circle, relay for others, internet over BYTE), Wallet (balance, send, receive, history, staking, explorer), Settings (ways to connect, my devices, **Apps**, privacy, appearance, updates, advanced, backup) | APK `org.bytenet.app`, label «BYTE Core», `BYTE_FLAVOR=core` | the same program with `BYTE_CORE=1` (`?core` in the address) |
| **BYTE App** (reference) | a wallet like Electrum, with more | everything: chat, calls, contacts, browse, publish, live, programs, names, explorer … | APK `org.bytenet.byteapp`, label «BYTE», `BYTE_FLAVOR=app`, **no node inside** | the same program without `BYTE_CORE` (as always) |

One interface, one source: `ui/flavor.js` decides at load time (`window.BYTE_FLAVOR` from `build-flavor.js`, or `?core`).
The Core Wallet hides what is a service of an app (Chat, Browse, names, hosting, calls) and keeps the rest unchanged;
nothing was removed for users of the BYTE app.

## Android: how the two APKs work together

- **BYTE Core** keeps the package name `org.bytenet.app` every build had: on phones with remote key provisioning the
  place in the round reward counts for this name only (byte-mesh `mesh/attest.py` `APP_PACKAGE`). It holds the node,
  the ways (hotspot, Bluetooth link, VPN for «whole device», chip signer), the owner's token. Updating a phone from 0.92
  to 0.93 turns the old app into BYTE Core: install the BYTE App APK next to it to have chat and the rest again.
- **BYTE App** (`org.bytenet.byteapp`) is the full interface without a node (the APK is a few MB instead of ~25). It talks to
  the core next to it over the core API (`CoreLink.java`): at its first start it asks the core to be paired
  (`POST /api/apps/pair`, name «BYTE», rights it needs: read, pay without a limit, send, settings, the service API, the
  message kind `byteapp`), Home shows one card «Allow this app in BYTE Core» with a button that opens BYTE Core; the
  owner allows it under **BYTE Core › Settings › Apps** (name, the rights in words, ✓ or ✗); the app collects its own
  token with the secret of its request and signs every call with it (`NodeAuth.appId` → header `X-Byte-App`). The owner
  can lower its rights or withdraw it any time there; the app then shows «ask again». The BYTE App has no special
  right: every other app asks the same way, and the owner sees the same list.
- No core on the phone: the app says so on Home («BYTE Core is missing») and does nothing else. Core installed but not
  running: «open it once» (Android starts the node when BYTE Core opens).
- **BYTE Core must survive in the background** (0.94, `NodeService.java`): while the BYTE App is in front, the core is a
  background process, and phone A (MIUI) killed it as «cached» within seconds (logcat `am_kill … PeriodicCleaner`), node
  included. The node's watchdog therefore runs a foreground service with one quiet notification («BYTE Core is running»)
  as long as the node runs. Phones with aggressive battery managers (MIUI, EMUI) may still need «no battery
  optimisation» / «manual launch management» for BYTE Core, as before for the one app.
- **The node comes back after the phone killed it** (0.186, `NodeKeeper.java`, release watch run 24): a periodic job
  (JobScheduler, every 15 minutes, kept across reboots) starts the node and its foreground service again when they are
  not running, and the core asks once per install for the battery exemption (the system dialog «Let BYTE always run in
  the background?», `ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS`). Found on phone C (Android 16) on 1.1.2027:
  at 04:00:13 the system ended BYTE with «Foreground kill» in Doze, the sticky service never came back and the node
  was away for more than two hours (the PC's log: link lost 04:00:13, back 06:12:46 once the exemption was set over
  adb). `diag/node.json` names `battery_exempt` and `keeper_runs`; `tools/node_keeper_test.py` checks the source.
  Some vendors end a foreground service after one hour in the background even with the exemption (phone C, Motorola
  «SmartBackground», 0.187): the node's service therefore hands over to a twin (`NodeServiceRelay`) every 40 minutes,
  the twin stops the old one once it is in the foreground; `diag/node.json` names `service_age_s` and
  `service_renewals`, `tools/node_service_renew_test.py` checks the source.
- The nearby beacon (`ChatService`, UDP 47471) runs in both APKs: the core's hotspot driver needs its name and LAN
  network, the app its nearby chat; the Core Wallet never shows a chat.
- Links: `byte://own/…` (pair an own device) opens BYTE Core, `byte://add/…` (a contact's invitation) opens the BYTE App
  (`build.sh` cuts the manifest per flavor; the VPN service exists in the core only).

## Settings › Apps (both flavors, the owner's interface only)

`ui/apps.js`: pending requests on top (name, «asks for:» + the rights as a short list, two round buttons allow /
decline), allowed apps below (name, the two main rights, spent today, one tap + confirm tap withdraws). A new request
is announced with a toast wherever the owner is. Expert mode adds one line how an app connects. An interface that is
itself an app on the core (the BYTE App on Android) gets 403 on `/api/apps` and never shows the group.

## Desktop

The core is the node process (as since 0.12), the app the shell beside it; nothing changed in the processes. `BYTE_CORE=1`
starts the shell as the Core Wallet (the same binary; PC, the laptop and phone B keep the full app). A foreign program on
the desktop pairs like the Android app (`docs/CORE-API.md` §5).

## byte-core only (C5, package cut)

The module cut stays the tested list in byte-mesh `mesh/layers.py` (`core_modules()`, `service_modules()`,
`is_core_file()`; the update modules `update`, `versions`, `transfer`, `buildinfo` belong to the core on purpose: it must
spread itself without an app). A node started with `--core-only` (or config `core_only: true`) answers the core API alone
and refuses the service API with 404 for everybody, the owner included (byte-mesh `tests/test_core_api.py` CoreOnly). Moving
files into `mesh/core/` and `mesh/services/` is still **not done, on purpose** (every path and test would change at once,
LAYERS.md); the lists are the contract.

## Build and install

- `tools/byte_gesamtbau.py` (the maintainer's build) runs `platforms/android/build.sh` twice: `BYTE_FLAVOR=core` →
  `byte-app-0.6-<tag>.apk` (BYTE Core), `BYTE_FLAVOR=app` → `byte-ref-0.6-<tag>.apk` (BYTE App), both signed with the
  release key. The release holder gets `byte-android-<v>.apk` (core) in the manifest as before and `byte-android-app-<v>.apk`
  **next to it, not in the manifest**: a platform name a node before 0.93 does not know would make the whole manifest
  invalid for it (`update.PLATFORMS`). So the BYTE App updated by hand (resolved in 0.98: one app, one update channel, see «Open, honest» below).
- Updates in the BYTE App: the Updates card shows the core's state; «Install» hands the **core's** APK to the installer
  (it updates BYTE Core), the app itself is installed by hand.

## Tests and real-device evidence (22.12.2026)

- `node tools/core_wallet_test.js`: flavor → tabs, pages, settings groups, welcome; rights in words; the link card states.
- byte-mesh `python -I -X utf8 -m unittest discover -s tests -t . -p test_core_api.py` (13, CoreOnly new; 0.95: an expired
  request is expired for the app too), `test_layers.py` (6).
- ✅ **Phone A (MIUI), 0.95, the whole way:** BYTE Core 0.95 installed over 0.92 (the old app becomes the Core Wallet: three
  tabs, Settings with Apps), BYTE App 0.95 installed next to it; the app asked within 5 s (`/api/apps` pending), its Home
  showed «Allow this app in BYTE Core»; in the Core Wallet Settings › Apps listed «BYTE asks for: send BYTE without a limit
  · send messages to other devices · take messages: byteapp · change settings · chat, browser, files and the other
  services · read balance and state», ✓ approved it; the app collected its token (prefs `token`, `app_id`), state
  `linked`, and read the core's node (`BYTE-Phone H`, build 0.95, 2 links) through the core API with `X-Byte-App`. The core
  stayed alive while the app was in front (`NodeService` notification «BYTE Core is running» present, 1 node process).
  Pictures in the maintainer's test notes (`phone_c_core_apps_pending.png`, `phone_c_core_apps_allowed.png`,
  `phone_c_byteapp_linked.png`).
- ✅ **Phone D (EMUI), 0.93 → 0.95:** the BYTE app 0.91 offered 0.93 itself (updates over BYTE from the release holder),
  Install → the phone showed BYTE Core (Home / Wallet / Settings, «You are in BYTE»); the BYTE App APK installed next to it
  through the package installer; the core's Settings overview said «Apps · One app asks to be allowed» and the toast «App
  «BYTE» asks to be allowed · Settings › Apps» came up on the Core.
- ✅ **Second reference app, PC:** byte-mesh `apps/core_sample.py` (60 lines, no node code) paired with the PC node as «Core sample» (read only, kind `sample`), the owner approved it, it read `status 200` (node BYTE-Brook06, build 0.95), `/api/apps/me`, got 403 on the service API and streamed 55 events with its own token and `X-Byte-App`; revoked afterwards.
- PC, the laptop, phone B: 0.95 as the full app on the node process, as before (`/api/status` build 0.95 on each).
- 🔧 Phone E (the maintainer's daily phone, no silent install): both APKs lie in its Termux home, the installer waits for a tap.

## Lessons of the first real run

- 0.93 → 0.94: MIUI killed the core as a cached process 7 s after the app came to the front → `NodeService`.
- 0.94 → 0.95: a pairing request the owner did not answer within 10 minutes was forgotten by the core but still «pending»
  for the app (`apps.collect` found the stale entry, `view()` hid it): the app waited forever. Now it learns «expired» and
  asks anew.
- Two APKs = two Play Protect dialogs on a phone without the maintainer's key in Play; the installer flow is the same as
  for every update (`docs/UPDATE.md`).

## Open, honest

- ✅ 0.98: the two-APK questions (own update channel of the BYTE App, «the app offers to install the core») are gone with
  the decision for one app; `BYTE_FLAVOR=app` stays a sample for other publishers without an update channel of ours.
- 💡 An app store for foreign apps on the core API: later, the maintainer's decision 22.12.2026.
- 💡 The desktop split into two processes (core service + app) is not needed for anything today and not done.
