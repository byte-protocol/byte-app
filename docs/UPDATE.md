# Update (Windows, Linux, Android)

*Status levels: ✅ working (really tested) · 🔧 in development (code started, untested) · 💡 planned; legend in the [README](../README.md#status-levels).*

**Level:** Windows and Linux (installed program): ✅ working, an old version took a signed update by itself on the PC and on the laptop, same path, no dialog (evidence below). Android: ✅ working, phone A loaded 0.18 over BYTE from the PC and installed it after one tap (2026-12-12, evidence below); Android itself asks for that tap (and Play Protect may ask to scan) on every update. Sources: own devices and neighbours over BYTE; the signed GitHub pre-releases of the public repositories as a second source behind the switch `github_on` (off by default, byte-mesh `mesh/update.py`). `update_url` of the node stays empty by default.

## One line: install, or up to date (0.168, task 8e40, 31.12.2026)

The owner (31.12.2026 16:38): «either the app can install an update or it cannot, as simple as that». Settings › Updates
and the card at the top of a page now say one of two things:

- **«New version 0.168 available»** with one **«Install»**. The node says `plain` for the version: it comes from a publisher
  this device trusts (the start list that came with the build, an own device, anybody followed) and nobody known got a
  different file; signature, size and SHA-256 were checked. One tap: the file comes over BYTE (free from a device next to
  you), the desktop shell swaps the program, Android hands the APK to the installer. No warning, no «details».
- **«You are up to date (0.167)»** with the round «Check now». The small print names the last check; a stranger's version
  or a disputed one is only named («… see Advanced»), the note of a quiet device («no release known yet») stays off the
  main line.

Everything else is under **Advanced** (`UP.open`): install by itself (node mode `trusted`), whom you trust (unfollow,
«Trust again» for a shipped key switched off, «Follow nobody»), who rebuilt the running version, other versions with the
warning and «Install anyway», the sources (BYTE always; GitHub releases behind a switch, off until the repositories are
public, the small print says that GitHub sees the device's address), free copies, last check and build id. Welcome lost
its Keep / Nobody chips. Test: `tools/update_ui_test.py` (47 checks at 360 / 420 / 1280 px, Android hand-over, Welcome).

## Receive beta versions (0.181, task de75, 31.12.2026; replaces the channels Stable/Test of 0.170)

Under Advanced › Sources, after the GitHub switch: ONE switch **Receive beta versions** (`POST /api/update/beta {"on"}`).
Off (default) takes finished releases only: a beta version the node heard of (a GitHub pre-release, or the same manifest
from a device next to you; the signed body says `channel: beta`) is never on the main line or the top card; the small
print says «beta version 0.181 is out · «Receive beta versions» under Advanced», and under Other versions it carries
«Beta version · only with «Receive beta versions» on»; «Install…» there shows a soft note (not the stranger warning) with
«Install anyway» = the user's own pick. On takes it as the main line with a plain «Install», at once. Both run on the one
main network, there is no test network. The note under the switch says what switching off means: the next stable version
replaces the beta version, Android never installs an older version, the wallet stays; with GitHub off it adds that beta
versions then come only from your devices over BYTE. A device that chose the Test channel on 0.170-0.180 comes over with
the switch on. Test: `tools/update_ui_test.py` section 9 (14 checks).

## A newer version: a card at the top, not a window (task 909d, 23.12.2026)

Since the start check (findings G6 on the laptop and phone B with 0.105): a newer version in the network is **one glass card
at the top of the screen** (`#up-banner`, `UP.paint`, `ui/update.css`), the page under it stays usable (the dark window
`#up-screen` of 0.59-0.105 covered every page until Install or Later). The card says: «Version 0.106 by <publisher>», the
check in one line («Not rebuilt yet by anybody you follow · you have 0.105 · installs only on your tap»; a not-checked
or DIFFERENT version in red with «never installs by itself»), the state («loads over BYTE: free from a device next to
you, over relays at the price per byte», «loading … 40 %», «has no file for this device yet»), and the node's error line
with its amounts in the app's units (`UP.nice`: «the update over relays costs about 11.66 MB, more than the balance here …»,
not «11667623.02 BYTE»). Install and Later as before (Later hides it until a newer version comes). «Last check» is one
fixed English form («Last check: 23 Dec 2026, 12:00»), not the system locale (T20). Test: `tools/settings_909d_test.py`.

## Settings > Updates: one compact card (0.85)

Since 0.85 (task 85ad, owner 21.12.2026) the page is one glass card with two summary rows and folded details:
- **Row 1, this version**: «Version 0.85» and one line of state: «Up to date», or the newer version, its publisher and
  the check in three words («0.86 by BYTE releases (first publisher) · checked by 2 you follow · loaded»; «not rebuilt
  yet»; «not checked»; red «DIFFERENT file reported»). Right: the round **Check now** (↻) and, when a newer version is
  there, the **Install** chip (the user's tap, as before).
- **Row 2, whom you follow**: «Following BYTE releases (first publisher)», «Following nobody» or «Following 3», with one
  line of what that means and, for a single name, its key in short («Key f6c6ab12… · They check new versions for you»;
  a name is only a label, task 4c8f); the rows under «Whom you follow» carry the key too. At the first start the one-time choice **Keep** / **Follow nobody** sits right here (the
  start list is the build's data file, see below). The chevron (⌄) opens the details; the row itself is tappable.
- **Details (folded)**: the switch «Install recommended versions by itself»; «Whom you follow» (Unfollow = round ×, and
  «Follow nobody» when a list exists); «Rebuilt the version you run» (Follow = round +); «Other versions in your network»
  (Follow +, Install… ↓; the warning before a not-checked version is unchanged); «Give copies for free» as four chips;
  last check and build id.
- **Responsive**: every row wraps its buttons under the text on a narrow screen instead of squeezing the text
  (`ui/update.css`: `.up-card .row { flex-wrap: wrap }`, text column `flex: 1 1 170px`). Checked in
  `tools/update_ui_test.py` at 360, 420 and 1280 px: no overflow, folded card 278 px at 420 px (before: about 900 px over
  five cards), narrowest text column 186 px (before 140 px). Pictures: assistant `reports/byte-update-85ad/`.
- **One click handler on the card** (`UP.bind`): the soft redraw (`app.js morph`) reuses buttons by position and keeps
  their old `onclick` property, so a per-button handler could belong to the button that stood there before («Keep»
  became the chevron and still posted keep). The card reads the DOM at click time instead; no `stopPropagation`.
The model below (who publishes, who rebuilds, what installs) did not change.

## Open updates: you decide (0.59)

Nobody holds a release key any more (byte-mesh `docs/UPDATE.md`, `docs/UPDATE-OPEN.md`). Anybody may publish a version,
anybody may rebuild it and sign that the same file comes out, and every device decides itself.
- **Out of the box** the app follows the **start list of its build**: the data file `mesh/start_follow.json` of the node
 code (today one entry, the first publisher), not a key in any program. The Welcome page and Settings > Updates ask once:
 **Keep** the list or **Follow nobody** (then every version is «not checked» and picked by hand). Settings > Updates
 «Whom you follow» lists the names with Unfollow and, under **«Rebuilt the version you run»**, the builders who rebuilt
 this very build with the same files, each with a «Follow» tap (they come from the network, nothing follows them by
 itself). Task b278, 16.12.
- **The window «New version 0.x»** names the publisher and what the check says: «Rebuilt with the same files by N you follow»,
 «Not rebuilt yet by anybody you follow», or red «Somebody you know got a DIFFERENT file». Its button is **Install**: the
 user's tap. Nothing installs without it, unless the user switched on **«Install recommended versions by itself»** (default
 off; only versions somebody it follows rebuilt with the same files). The old switch «Update automatically» and the
 «Update needed» screen are gone: no version can pause the network any more.
- **«Other versions in your network»**: versions of publishers the device does not follow, marked «Not checked». They are
 never loaded or installed by themselves. «Follow» takes the publisher into the list; «Install…» first shows the warning
 «Nobody you follow published or rebuilt this version. It could contain anything, also code that takes your BYTE.» with
 «Install anyway» / «Cancel».
- **«Give copies for free»**: Everyone nearby / Contacts / My devices / Nobody: whom this device gives the versions it holds,
 directly and free (own devices always; over relays the normal price per byte).
- Android: the installer checks the signature of the version's own publisher (`"pub"`), no built-in release key decides
 (`UpdateInstaller.java`, `LEGACY_PUB` only reads manifests without `"pub"`); Android itself still needs the same app
 signing key for an update of the same app id: what that means and what BYTE does about it is in byte-mesh
 `docs/UPDATE-OPEN.md` section 10 and below («Reproducible build and the app signing key»). Desktop: the node stages a
 bundle only after the decision; the shell swaps it.

## The update window (12.12.2026)

**Why the apps stayed silent on old versions (phone E 0.12, phone B 0.9 while 0.13 was out):** two reasons, found 12.12. (task e578).
1. Nothing was ever announced. The only signed manifest the nodes had seen was the test release of 11.12. (serial 2,
 `latest_app` 4 = 0.4, `<data>/update.json` on the PC profiles). Every build since (0.5 … 0.13) went onto the devices by
 script (`ec3b_pc.ps1`, `ec3b_laptop.sh`, APK over SFTP, serial shell), no `release_manifest.py`, no `update_dir`. A node
 reports `available` only from a signed manifest with a higher `latest_app`, so every app honestly said «up to date».
 Since 12.12. the PC profile Genesis is the release holder (`update_dir` = `%LOCALAPPDATA%\BYTE\release`, manifest
 serial 202612121100, 0.13 for android, windows, linux, linux-armv7; task 235c).
2. Even with a manifest the page showed a big window only below the minimum (`required`); a merely newer version was one
 small line in Settings > Updates, which nobody opens.

**Now (`ui/update.js`):** every newer version in the network opens the window **«New version 0.x available»** over the page,
with **Update now** and **Later** (Later hides it until a newer version comes). Below the minimum it is **«Update needed»**
(the network is paused, «Keep working offline» as before). Under the title the state says what is happening: «loads over
BYTE from one of your devices», «loading over BYTE from one of your devices · 40 %» (since 0.47 never a device name: «from one of your devices», «from your contact <name in your contact book>» or nothing), «checked and ready», «installs by itself in a moment,
BYTE restarts», «no file for this device yet» (the release has no entry for this platform, `/api/update` `file`).
- Android (phone E, phone A): a checked APK is handed to the Android installer once by itself (as before) and again on
 Update now: Android asks once, one tap. Before the file is there, Update now asks the node (`/api/update/check`), which
 starts the load over BYTE; the button says «Loading …» with the progress. The installer's answer («Updated», «Install failed:
 …») comes as a toast (`window.updateResult`) and, since 0.91, stays in the line under the version until the next try.
- **Android needs one switch, once (0.91, task cb9a):** Android lets an app hand over an APK only after the owner allowed it
 under Settings › Apps › BYTE › «Install unknown apps» (`REQUEST_INSTALL_PACKAGES` in the manifest is not enough). Phone A
 (21.12.2026, 0.87 → 0.88) got only the system dialog «not allowed to install unknown apps from this source», and because
 the page had handed the APK over once (`UP.tried`) and greyed Install while `may_install && downloaded`, the phone stayed
 on 0.87 with a grey button. Now `MainActivity.installUpdate` checks `canRequestPackageInstalls()` first: not allowed →
 the app opens exactly that setting (`ACTION_MANAGE_UNKNOWN_APP_SOURCES`, result code `CODE_INSTALL_SOURCES`), and when the
 owner comes back with the switch on, the update continues by itself (Android asks once, one tap). On Android the Install
 button stays usable as long as the file is loaded (`UP.handTap`): every tap hands the APK over again; a failed try frees
 the automatic hand-over. The installer itself refuses too without the switch (`UpdateInstaller.allowed`). Seen on phone A's
 stand-in (Phone C, MIUI 12.5, 22.12.2026): the moment the switch goes on, Android closes BYTE (the system kills the process of an
 app whose «Install unknown apps» changes), so «come back» means: open BYTE again. On that start the page hands the loaded APK to
 the installer by itself (`UP.auto`, `tried` is empty again) and Android asks once: one tap «Install».
- **Google's «App scan recommended» (0.177, task 6c93):** Play Protect asks it for every app file its server has not seen
 yet, so with every new BYTE version that installs outside the Play Store, on the user's way (installer dialog) as on a
 browser download. It cannot be switched off from the app's side, and nothing in the APK changes it (measured on 31.12.2026:
 same signature, same permissions, every new version asks again). Since 0.177 the Advanced part of the update card says so
 in one sentence («Installing on Android», Android only): «Scan app» is safe and makes the version known to Google, so later
 installers see the question less often; next to it the SHA-256 of the certificate the installed APK is signed with
 (`MainActivity.Host.signingSha256`, `PackageManager.GET_SIGNING_CERTIFICATES`, groups of eight) to compare with the publisher's
 release notes (the first publisher's value: byte-mesh `docs/START-HERE.md`, README «Installing on Android»). Our own test
 phones keep Play Protect on, as every user has it.
- Desktop shell (PC, the laptop, phone B): installs by itself as before (node stages, shell swaps and restarts minimized). With
 automatic updates off, Update now switches them on for this device and asks the node. After the restart a banner
 **«Updated to version 0.x»** shows once for 8 s (the page keeps the version it saw last in `updateSeen`).
- Settings > Updates shows the same state and Update now next to it; Check now asks the node.
- Node (`byte-mesh/mesh/node.py`): Check now re-reads the release holder's folder (a new release is taken and told to the
 neighbours without a restart), asks the neighbours for the file again, and a device without any source says «no release
 known yet: it comes from one of your devices over BYTE» instead of an error; a wanted file is asked again every minute.

Test: `python tools/update_ui_test.py OUT` 30/30 (desktop shell with automatic on/off, Later, newer version again, no file,
Update needed, Settings card, banner after an update, Android loading / ready / installer handed over twice / toast), (internal test notes)(12.12.). Node: byte-mesh `tests/test_update.py` 27/27.

**Evidence on real devices (12.12.2026, release 0.15 = 7ac4cea/a7cf521, manifest serial 202612121144 in the PC holder folder):**
- PC, real app window (`reports/byte-update-e578/8_pc_real_app_window.png`): an isolated staging copy of the 0.15 program whose
 node reports 0.13 (own `BYTE_DATA`, port 8489, `update_dir` = the real release folder, no links) showed «New version 0.15 available ·
 You have version 0.13 · Update now · Later» over the Home page; its node log: `update 0.15 taken from the own release folder and checked`
 (holder stages itself). The staging node was stopped right after the picture (it still opened the hotspot welcome page and switched Wi-Fi
 on despite `hotspot.json enabled:false` / `nearby.json on:false`, so never leave such a node running: Memory byte-testknoten-hotspot).
- PC live: 0.15 installed by `ec3b_pc.ps1`, node Genesis `/api/update` `serves` android/linux/linux-armv7/windows, `latest 0.15`;
 links BYTE-Glen15 (Wi-Fi) and the laptop (Bluetooth) .
- phone A: 0.15 by `adb push` + `su -c pm install -r` (`versionName=0.15`), app started.
- phone E: no silent way; `byte-android-0.15.apk` copied to the Termux home over the device channel (21 700 228 bytes checked) and
 `termux-open` issued : the Android installer waits for one tap (not checked by picture: no screenshot way on the phone E).
- the laptop and phone B: not checked (the laptop unreachable over SSH while hanging on the BYTE-Glen15 hotspot; phone B serial shell in use by task
 235c). Both are desktop shells with `installed.json`: they take 0.15 by themselves as soon as their node is linked to the PC.
- phone D (BYTE-Glen15, linked to the PC): the old 0.13 page hands a loaded APK to the installer by itself; not checked.
- phone A over the WebView debug port (`adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>`, raw CDP, Playwright
 cannot attach to a WebView): the page had shown the window and «Later» was tapped (`UP.later = 16`); re-opened for the picture
 internal test notes («New version 0.17 available»). The same look showed the real defect: the phone's node
 reported `platform: linux-armv7`, `staged: true`, `downloaded: false`: it had loaded the Linux zip, never the APK (fix 0.18, byte-mesh
 `this_platform`, see CHANGELOG 0.18). phone E (`byte_phone_a_diag.py shot`): 0.15, node had «update 0.16 loaded over BYTE from
 Genesis and checked» (the wrong file too), page without the window (Later or dismissed, not provable there).
- ** phone A, the whole way over BYTE (release 0.18 = ed1150d/4d5f7a5, serial 202612121304):** node with the platform fix
 reports `platform: android`; 8 s after the PC came back: `update 0.18 loaded over BYTE from Genesis and checked`; page: «New version
 0.18 available · Version 0.18 is checked and ready. Android asks once, one tap.» and the Android installer in front
 (internal test notes: MIUI first asks to allow installs from BYTE, once); with that allowed the install went
 through by itself (`versionName=0.18`, `lastUpdateTime 13:09:42`), the app came back as 0.18 with the banner «Updated to version 0.18»
 (internal test notes). phone E: 0.18 installed 13:07:31 after the one tap (APK over the device channel; its node carried the old
 platform code, from 0.18 on the APK comes over BYTE). the laptop (SSH unreachable on every way, Bluetooth link to the PC flapping) and
 phone B (serial shell gone after task 235c): not checked; both have `installed.json` and take the release by themselves when linked.
- Note: a phone restarts its node with the app; until 38cfa52 (`UpdateState.resume`, next build) a checked APK was loaded again after
 every restart (seen on the phone A: `downloaded` false again after a relaunch, loaded again in 8 s over LAN).

**Release rule (so this never happens again):** a version exists for the devices only when the signed manifest and the files are
in the release holder's folder. Every common build ends with `byte-mesh/tools/release_manifest.py --key <release key> --serial
<YYYYMMDDHHMM> --min-app 1 --latest-app <code> --apk … --apk-url … --file windows=… --file linux=… --file linux-armv7=…`
into `%LOCALAPPDATA%\BYTE\release` (`ec3b_bau.py` step `release`, task 235c); the holder takes it at its next start or on Check now,
and when the holder itself is behind it stages its own file from the folder (no neighbour needed). One version name = one build:
never install a branch build under a name main also uses (12.12.: a branch 0.14 on the PC, so main's release became 0.15).

## Windows and Linux: one fixed place, update by file swap

BYTE is installed once at ONE path, without administrator rights: `tools/install_desktop.py --exe byte-app[.exe] --mesh <byte-mesh>`
puts the program and the node code there (Windows `%LOCALAPPDATA%\BYTE\`, Linux `~/.local/opt/byte/`: `byte-app`, `mesh-code/`,
`installed.json`) and makes the shortcut «BYTE» (desktop and start menu on Windows, `byte.desktop` on Linux). Firewall rules of
Windows hang on the program path, so this path is asked for once; every later update replaces the file at the same path and
raises no dialog (no UAC, no firewall question). Rule for everybody (agents too): never start a network-listening test run from
another path; put new builds in place only through the installer or through the update, and test with a localhost-only bind.
The exe carries the publisher «BYTE» in its file properties (`platforms/desktop/res/byte.rc`); a signed publisher name in the
firewall dialog would need a code-signing certificate (not bought).

Flow: the node (`mesh/update.py`) fetches the signed manifest from `update_url`, loads the bundle of its platform (zip with the
program and `mesh-code/`), checks signature, size and SHA-256, unpacks it into `<node data>/update/staged/<N>/` and writes
`ready.json`. The shell (`platforms/desktop/src/updater.rs`, only for a program that has `installed.json` beside it; a build
from a work folder never replaces itself) checks every 20 s, stops the node, replaces `mesh-code/` (the device secret is carried
over) and the program (Windows: the running file is renamed to `byte-app.old.exe` first, Linux: renamed over), writes
`installed.json` and starts the program again in the same session. Settings > Updates has the switch «Update automatically».
A device below the minimum version sees «Update needed», a newer version «New version 0.x available» (`ui/update.js`, section above); the network stays paused only below the minimum, offline functions work.

Evidence (2026-12-11, test server on localhost, manifest signed with the release key): the laptop version 1 -> 2 (`Update 2 is ready,
installing` / `Updated to version 2` in `byte-app.log`, program file and `installed.json` replaced), PC and the laptop 3 -> 4 with the
restart fix (`Updated to version 4, the app starts again`, new process from the same path, `installed.json` 4, firewall rule
count unchanged, no elevation dialog). Release: `tools/release_desktop.py` (zip per platform), then `byte-mesh/tools/release_manifest.py --file windows=ZIP=URL --file linux=ZIP=URL`. Since 11.12. the packer refuses a program that still names the build machine's home folder (user name in panic paths, SECURITY_REVIEW F15); build releases with `RUSTFLAGS="--remap-path-prefix=<home>=/build"`. Test: `python tools/release_trace_test.py [EXE]` 6 of 6; the current `target/release/byte-app.exe` (11.12.) would be refused.

ARM phones with Linux (Ambio OS on the phone B, Alpine armv7/musl) use the platform key `linux-armv7` (byte-mesh
`mesh/update.py` picks it on ARM, so an ARM device never installs the x86 `linux` bundle). Build the program only on the PC:
`tools/build_linux_arm_docker.py` (Docker linux/arm/v7 with Alpine's rust, about 17 min), bundle it like the other desktop
zips (`tools/release_desktop.py --platform linux-armv7`, since 12.12.) and list it with `--file linux-armv7=ZIP=URL`. Installed
on the phone B 11.12.2026 at the fixed place (HOME `/data/linux/byte-app`); an update run over BYTE on the phone B is not recorded yet.

**phone B in the whole build (12.12.2026):** the PC build script of the owner (` (internal test notes), one frozen commit
for Windows, Android, Linux x86_64 and armv7) now ends with two more steps by default, so the phone B never stays behind:
`release` packs the three desktop zips and the APK, signs `byte-update.json` (serial = minute stamp, minimum stays 0.1) into
`%LOCALAPPDATA%\BYTE
elease` = `update_dir` of the PC node (release holder, see «Without internet» below), and `phone B`
installs the armv7 build on the phone B at once (serial shell at the PC USB in 48 kB pieces, else the SSH ways), restarts the
app and checks that a new process logs the new build. Evidence 12.12.: phone B 0.9 -> 0.13 (`installed.json` 13, Home and
Settings > Updates show «Version 0.13 · build c808e18/5f85288», screen (internal test notes); PC node
`/api/update` `serves: ["android", "linux", "linux-armv7", "windows"]`, `latest 13`. Limit: the update over BYTE needs a direct
link to the release holder; a phone hotspot that isolates its clients (phone D, 12.12.) gives the phone B none, so there the
`phone B` step of the build is the automatic way.

## Android

Android flow: the node (byte-mesh `mesh/update.py`) checks the signed release manifest and downloads the APK. The page (`ui/update.js`)
calls `BYTEHost.installUpdate` once `/api/update` reports `downloaded` and `available`. `UpdateInstaller.java` then
loads the APK from the node (`/api/update/apk`, mesh token), checks manifest signature (`ManifestSignature.check`: Ed25519
over `BYTE-update|` + body with the key in `pub`; valid / INVALID / not checkable), SHA-256, size and version again, and hands
it to the `PackageInstaller` (`USER_ACTION_NOT_REQUIRED`). Android asks once if it does not allow a silent update, and
requires the same app signature. Any failure installs nothing; the message goes to `window.updateResult(msg)` if the page
defines it, and every answer stands in logcat under `BYTE-Update` (`answer: …`, `signature check of <key>…: …`).

No Android of the lab has Ed25519 in its Java providers (measured 31.12.2026 with the signed 0.180 manifest as a dex via
`app_process` on Android 10, 10, 11 and 16: AndroidOpenSSL, BC and HarmonyJSSE all answer «Ed25519 Signature not
available»). There the app's look says «not checkable» and the node's check (its own cryptography library, reply proven
by NodeAuth) is the one that counts; «signature invalid» is said only when the key or the signature have the wrong form,
or a verifier exists and refuses the key or the signature. Until 0.180 every exception but a missing algorithm counted as
«invalid» (the owner's phone said so on 31.12.2026 for a correctly signed 0.180; task 0d72).

## Without internet: over BYTE from an own device

A trusted own device (the PC) is the release holder: its node config names a folder with the signed `byte-update.json`
and the files (`"update_dir": "<folder>"`, made with byte-mesh `tools/release_manifest.py`; on the maintainer's PC
`%LOCALAPPDATA%\BYTE
elease`, filled by the `release` step of the whole build since 12.12.2026). Neighbours learn the newer
signed manifest in the hello and load their platform file piece by piece over the BYTE link; the checks are the same as
for a download (byte-mesh `docs/UPDATE.md`, «Over BYTE»). Since 0.47 over the common transfer layer (byte-mesh
`docs/TRANSFER.md`): checked pieces, resume after a break, several neighbours in turn, over relays when no neighbour holds it. Desktop: staged and swapped by the shell as above. Android: the
node marks the APK as downloaded and the page hands it to the installer (Android asks once: one tap). A device that holds
a checked file serves it on. Nothing goes online.

## Build id

`tools/build_id.py` makes «Version 0.6 · build <byte-app commit>/<byte-mesh commit> · <date>» (a «+» after a commit = built
from a working tree with changes). Android: `build.sh` writes `assets/ui/build.js`. Desktop: `build.rs` puts it into the
program (env `BYTE_BUILD`, Docker builds get it from the PC) and the shell serves `/build.js`. Node: `mesh/build.json`
(`install_desktop.py` writes it, `release_desktop.py` packs it; write it first with `--json ../byte-mesh/mesh/build.json`).
Settings shows it under Updates; the node's build is added when it differs.

## Node configuration

The node on the phone is started outside this repo (byte-mesh). Its config needs one line so it offers the Android APK:

```json
"update_platform": "android"
```

## Keeping versions in sync

`APP_VERSION_NAME` in `byte-mesh/mesh/update.py` (`"0.5"`) is the single source of the BYTE version. Every app shows it
the same way, «Version 0.5» (Windows, Linux the laptop/phone B, Android, web, docs; the ESP32 firmware reports it as `version`).
Versions start below 1: 0.5, 0.6, … 0.10, later 1.0. For comparisons (handshake, minimum version, `installed.json`,
android:versionCode) the code follows from it: major*100+minor (0.5 -> 5, 0.6 -> 6, 1.0 -> 100, always rising, so the
codes 1-5 of the releases before 2026-12-11 stay valid and mean 0.1-0.5).
- Node: `/api/update` sends `app` (code) and `app_name`, `latest_name`, `min_name`; `ui/update.js` shows the names
 (`vname`, the same rule for an older node that only sends codes).
- Android: `platforms/android/build.sh` reads it and passes `--version-name 0.5 --version-code 5` to `aapt2 link`, so
 the APK always matches the node (the manifest has no version attributes: aapt2 would ignore its options).
- Windows/Linux: `tools/install_desktop.py` writes the code to `installed.json`, the release zip is `byte-<platform>-0.5.zip`;
 `platforms/desktop/build.rs` writes 0.5 into the Windows file properties; `linux/deb-build.sh` names the package with it.
- ESP32 (`byte/esp32`): `build.rs` reads it, the firmware reports `"version": "0.5"`.
- Web app (`web/`): Profile > Details shows «BYTE version 0.5» from the gateway (`/api/info` `version`, byte-mesh `mesh/webgate.py`).
Default path `../../../byte-mesh` (repos side by side); otherwise set `BYTE_MESH=<path to byte-mesh>`.
`LEGACY_PUB` in `UpdateInstaller.java` must equal `LEGACY_PUB` in `mesh/update.py` (only reads manifests without `"pub"`).
Release: raise `APP_VERSION_NAME` (0.5 -> 0.6), add the entry to `CHANGELOG.md`, build, sign the manifest in byte-mesh
(see its `docs/UPDATE.md`).


## Reproducible build and the app signing key (task b278)

**Reproducible.** `platforms/android/build.sh` and the desktop bundles give the same bytes for the same commits on any
machine with the same toolchain: `SOURCE_DATE_EPOCH` = the newest commit time of byte-app and byte-mesh
(`tools/build_id.py --epoch`) is the time of every zip entry (assets, the node runtime zips of `node_runtime.py`,
`classes.dex` and the libraries, the desktop zips of `tools/release_desktop.py`) and the date in the build id; file lists
are sorted, modes fixed, the Windows program is built with `--remap-path-prefix`. `build.sh` writes
`build/byte-app-unsigned.apk` (aligned, before `apksigner`) next to the signed `build/byte-app.apk` and `build/SHA256SUMS`.
A rebuilder runs `tools/repro_build.py --app-commit C --mesh-commit C --work DIR --out DIR` (fresh worktrees, own cargo
target and Docker cache per work folder; needs `ANDROID_TOOLS` or `--android-tools`) and `tools/repro_compare.py A B`.
Evidence of two independent builds with the same SHA-256: byte-mesh `docs/UPDATE-OPEN.md` section 11.

**The reference app's key (21.12.2026, task bb34).** Since 21.12.2026 the reference app `org.bytenet.app` is signed with a
release key of its own, not with the debug keystore of the build machine any more: RSA 4096, SHA384withRSA, valid until
2056-12-13, certificate SHA-256 `77ace7cd82b682b91713e1b6a7fad38520aa2eb84223617e40ed1c3ef5261528`, subject
`CN=BYTE Release, OU=Android, O=BYTE` (no person, no country). The keystore lives outside every program folder, encrypted,
with its password protected by the OS account and a second copy in the maintainer's vault; the build tool refuses to sign
with anything else and verifies the signer after every build (the signer's certificate hash is written into
`build.json` as `apk_signer`). Devices that had the debug-signed build (0.81 and older) install the new build once by hand
(Android refuses the key change as an update; the installer says «App not installed» until the old app is removed).
Planned key rotation: `apksigner rotate` from this key to its successor gives the lineage file that `BYTE_LINEAGE` carries
into the next build; devices that installed a build with that lineage accept the successor. Honest gap: the Android app
has no 12-words backup / restore yet (that part lives in the desktop shell, `platforms/desktop/src/profiles.rs`), so on
a phone the reinstall today means a new account; the «move by words» path of the next paragraph is desktop-only until
the Android host gets it.

**Own publisher on Android.** Android installs an update of an app id only with the same signing key (or a key the old
one handed over to by signing lineage). Therefore: `BYTE_APP_ID=<your id>` (the manifest package is renamed at link time,
`aapt2 --rename-manifest-package`; another id = another app, installable next to the first), `BYTE_KEYSTORE`,
`BYTE_KS_PASS` (`pass:...`), `BYTE_KS_ALIAS`, and `BYTE_LINEAGE` (a file from `apksigner rotate`, the orderly hand-over
of an app id to a new key). Without them `build.sh` signs with the local debug keystore under `org.bytenet.app`, as it
always did. The hash every rebuilder compares is the unsigned APK (`unsigned.android` in the version, `android-unsigned`
in a rebuild note), so a rebuild with another key still counts as «same». If a publisher loses the key, their app id is
over: users move by Backup words → install the new app id → Restore (balance, name and contacts follow the account key;
the chip place starts anew). Honest: Android keeps one key per app id; BYTE makes the id replaceable, the content
checkable without the key, and the key irrelevant for trust.

## Restart without focus (12.12.2026)

After an update installed in the background the desktop app starts again minimized and without focus (`BYTE_MINIMIZED=1`, `platforms/desktop/src/main.rs` `relaunch(token, quiet)`), so it never jumps in front of what the owner is doing. A profile switch the owner taps himself comes back visible.

## 0.108: variant B in the app (task 5194)

A version in the state «check» (a publisher you follow, nobody you follow has rebuilt it yet) shows the warning and
«Install anyway» before anything installs, in the list of versions and in the banner at the top (`needsWarning`,
`warnText` in `ui/update.js`); only «recommended» installs on a plain tap. A key you followed that retired itself
(byte-mesh `docs/UPDATE-OPEN.md` §13) shows under «Following» as «… retired», with its note and the successor it names and a
«Follow the successor» tap; nothing follows by itself.
