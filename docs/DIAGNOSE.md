# Diagnosis folder of the Android app

**Why.** On the owner's phone E there is no USB debugging and nobody wants to take screenshots by hand after every
build. The app therefore writes what it knows into its **own folder on the shared storage**, and the owner's tools read it
over the phone's own shell (Termux SSH). Nothing leaves the phone by itself.

**Where.** `Android/data/org.bytenet.app/files/diag/` (`Context.getExternalFilesDir("diag")`; without shared storage the
app's private `files/diag/`, which only USB debugging can read). On Android 10 and older, apps with storage permission can
read that folder; from Android 11 on only the app itself and the owner's shell over USB.

| File | Written by | Content |
|---|---|---|
| `app.json` | `MainActivity` at every start | `event: opened`, time, version, install time |
| `node.json` | `NodeRunner` (the node inside the app), only when the state or the log changed | `state` (`unpacking`, `starting`, `running`, `failed (exit N)`, `failed: …`), `log_bytes`, `log` = the last 4000 characters of `files/node/node.log`; the app's own notes stand in that log as `[app] …` lines (which program it started, and whether it had to use the system linker) |
| `search.json` | the UI (`ui/finder.js`, `Core.diag`) after every ByteSearch | `q`, `hits`, `total`, the first five `titles`, `via_bluetooth` (the computer that answered over Bluetooth, if any), `ms`, `node` = the node state at that moment; `error` when the search failed; `late: true` for the merged result from the neighbours |
| `page.json` | the UI (`ui/hosting.js`) after a hosted site was shown or failed | `target` (`name.byte/…`), `site`, `bytes`, `stage` (`full` or `text and styles, pictures on a tap`), `way`, `ms`; `error` when it failed |
| `shot.json`, `shot.png`, `text.txt` | `Diag.watch` on request | Put an empty file `shot.request` into the folder: within 3 s the app draws its own view (the WebView) into `shot.png`, writes the visible text into `text.txt` and `shot.json` (size, `resumed` = app in the foreground, or `error`). Only the app's own screen, nothing else. **Only while USB debugging is on** in the phone's developer settings (security audit 6373 G5, task 3812: on Android 9/10 any app with storage permission could drop the request file and read the picture); with debugging off the request file is deleted and `shot.json` (`error: "debugging off"`) and `text.txt` (`debugging off`) say so. The owner's phones have USB debugging on; the Termux way to read the folder does not need root. |

Every file is written whole (next to it, then renamed), so a reader never sees a half file.

**Reading it from the PC** (the assistant): `python tools\byte_phone_a_diag.py status [--device phone E]` prints app, node, last search
and last page in one go and keeps the raw files under `reports/byte-phone E-diag/<time>/`; `… shot` asks for the picture and
fetches `shot.png` and `text.txt`. Both go through the device gate of the phone tools (only reading, plus the one
`shot.request` file in the app's own folder).

**What the Browser shows meanwhile.** When ByteSearch fails on Android, the empty page now says what the node inside the
app is doing: `unpacking`/`starting` («give it a moment»), or `failed …` with the last lines of its log, and that search and
sites come over Bluetooth from a BYTE computer nearby until the own node runs.

**Node start, second way.** Some phones may refuse to run a program out of the app's library folder (the maker's SELinux
rules). `NodeRunner.launch` then starts it through the system's dynamic linker (`/system/bin/linker64 <program> …`), which
is allowed wherever the app may load its own libraries. Both attempts are noted in `node.log`.

**Privacy.** The folder holds only what the app itself shows the owner: its state, the owner's own last search and page,
and on request a picture of its own screen (only while USB debugging is on, see above). No chat, no keys, no contacts. The
node's token is never written there. The folder stays on the shared storage on purpose (`getExternalFilesDir`): the owner's
tools read it over Termux without root; moving it to the private `files/` folder would shut them out.
