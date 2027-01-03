# Performance: lean, light, fast (0.16)

decision of 12.12.2026: «The BYTE app must be slim and light and run fast.» This page says what was measured,
what slowed the app down, what changed, and the numbers before and after. Nothing was removed and the glass design is the same.

## How to measure

All tools run against the **real** apps, not a mock. Sound muted, nothing is brought to the front.

| Tool | What | Where |
|---|---|---|
| `tools/perf_measure.py OUT LABEL` | load timing, size of every file, tab switch time (Home, Browse, Host, Chat, Earn, Wallet, Settings: `go` until two frames are painted, median of 3), requests to the local service per 20 s on Home and on Settings, long tasks, DOM size, animations, backdrop blurs, JS heap | PC app over CDP (the installer starts it with `--remote-debugging-port=9230`) |
| `tools/perf_profile.py OUT.md --page home` | CPU profile of the main thread (self time by function and file), running animations, blur elements | PC app over CDP |
| `tools/perf_experiment.py` | CPU % of every process of the app for: as is / animations paused / blur off / veils off | PC (PowerShell samples) |
| `tools/perf_android.py OUT LABEL` | the same as perf_measure for the Android app (raw CDP over `adb forward tcp:9240 localabstract:webview_devtools_remote_<pid>`) | phone A |
| `tools/perf_android_profile.py OUT.md --page home` | CPU profile of the Android app's JS thread with callers | phone A |
| `tools/perf_startup.py LABEL` | fresh headless Chromium loads the app's page: DOMContentLoaded, first content, bytes | PC |
| `tools/perf_test.py` | the rules below as a headless test (21 checks) | any PC |
| the laptop | `ps`/`top` over ssh for `byte-app` and `WebKitWebProcess` | the laptop |

## What slowed the app down (measured 12.12.2026, 0.13)

Sorted by effect.

1. **Sound search on the main thread (phones, the laptop).** While the Sound way is on, `sound-search.js` decoded the last
 7 s of microphone audio in all four bands every 3 s, on the interface thread. phone A: `smDecode` 6.1 s busy of 8 s
 (77 % of the thread), long tasks of 3.05 s every 3 s, switching to Home took 3050 ms, Earn/Wallet/Settings up to 3.2-6.2 s
 when a decode was running. the laptop: WebKitWebProcess 42-45 % CPU at rest. The lite view had switched itself on on the
 phone A because of exactly this (it measures a slow repaint).
2. **Background veils with a live blur filter (PC, the laptop).** `#background .veil { filter: blur(70px) }` on two 70vmax
 layers. The main thread was idle (0.4 %), but the WebView2 renderer process burned 9-11 % of a core at rest: every
 frame of the small animations (connect ring, pulse) made the compositor re-filter the veils. Experiment on the PC: as is
 11.1 % → animations paused 0.2 % → veils off (animations on) 0.4 %. the laptop (software rendering in cage): byte-app 17-20 %
 + WebKit 42 %.
3. **Double polling of the node.** At rest on Home the PC app sent 106 requests in 20 s (5.3/s): `mesh/status` 13 (app
 round + connect tick), `mesh/call` 13, `mesh/nearby` 12 (nearby timer + connect tick), `mesh/whole_device` 11 (every
 1.5 s), `host/paths` 8, `host/chat/*` 7 each, `host/node` 7, `mesh/hotspot` 6, `mesh/stick` 6. Each one is a thread in
 the shell and a request into the Python node.
4. **World map at every start.** `world.js` (1,084 kB) parsed on every start although it is only needed by the Explorer map:
 618 ms of the 700 ms to DOMContentLoaded on the PC (warm), 2,046 ms after a fresh install; DOMContentLoaded 1,950 ms on
 the phone A.
5. Tab switches themselves are fast on the PC (12-25 ms) and fine on the phone A when nothing blocks (35-146 ms).

Not a BYTE problem: the node (`pythonw -m mesh.node`) shows ~780 MB «private bytes» in Task Manager, but so does every other
Python 3.10 process on this PC (the desk tiles too) with 50-70 MB working set; the node itself is at 2-3 % CPU.

## What changed (0.16)

- **Sound search decodes in a worker** (`ui/sound-worker.js`, `SoundSearch.decode`). The worker imports the same
 `sound-tables.js` and `sound-modem.js`; the buffer is transferred, the answer comes back as a message; without workers
 the old inline path remains. In addition `smBandActive` looks at one window per symbol first and skips a band with nothing
 in it (fewer than 6 windows where one tone carries > 40 % of the energy; a preamble alone gives 12). Same beacons, same
 bands, same answers (`tools/sound_modem_test.js` 15/15, `perf_test.py` decodes an encoded beacon in the worker).
- **Veils are plain radial gradients** (`ui/style.css`), a little larger and with softer stops instead of the filter. Mean
 pixel difference to before 0.9/255 (desktop) and 1.3/255 (phone), see ` (internal test notes).
 Every `.glass` surface keeps `backdrop-filter: blur(22px)`; the lite view is unchanged.
- **Shared reads** (`ui/core.js`): `meshRaw` GETs in flight or younger than 900 ms are answered once for every caller (own
 copy each); a POST forgets them. Also a `fetch` wrapper for `/host/node`, `/host/chat/nearby`, `/host/chat/state`,
 `/host/connection`, `/host/internet`; never `/host/chat/inbox` (reading takes the letters out).
- **World map on demand** (`ui/explorer.js` `WorldData.load`): `world.js` is appended as a script when a `WorldMap` first
 draws; until then the grid and markers show, then the outlines. `index.html` no longer lists it.
- **Quieter polling**: whole-device strip every 3 s on Home at rest (1.5 s only while switching or its sheet is open),
 incoming-call check every 6 s while the app is hidden (1.5 s visible, 0.4 s in a call), nearby list not while hidden.

## Numbers before and after

PC: Windows app, 601x795 window, node of the profile running, Home open, nothing else done. phone A (Android 11, WebView 97),
the laptop (Ubuntu, WebKitGTK in cage, software rendering). «After» = the branch build 0.14 (efc97ed/83c9036, the same interface code as 0.16) installed on the device.

| Measure | Before (0.13) | After (perf code, branch build 0.14 = 0.16 code) |
|---|---|---|
| PC: WebView2 processes at rest on Home, same window (A/B in one app, 12 s samples) | 12.6-14.6 % of a core (old veils) | 8.1 % (new veils); 1.1 % once the ring and pulse rest (after 30 s without focus) |
| PC: renderer process at rest, first measurement (window on the main monitor) | 9.1-11.1 % | — (same condition not reproducible later; see the A/B row) |
| PC: requests to the local service, Home, 20 s | 106 (5.3/s) | 81 (4.1/s) |
| PC: requests, Settings, 20 s | 67 (3.4/s) | 56 (2.8/s) |
| PC: DOMContentLoaded in the WebView (warm) | 700 ms | 241 ms |
| PC: files and bytes loaded at start | 42 scripts, 2,539 kB | 41 scripts, 1,484 kB (world.js only with a map) |
| PC: long tasks (> 50 ms) in 20 s on Home | 1 (344 ms) | 0 |
| PC: tab switch median Home / Browse / Host / Chat / Earn / Wallet / Settings | 23 / 23 / 18 / 13 / 18 / 15 / 25 ms | 17 / 24 / 16 / 28 / 9 / 22 / 20 ms (unchanged, fast) |
| PC: main-thread JS busy in 20 s on Home | 0.4 % | 0.3 % |
| phone A: JS thread busy while Home opens (8 s profile) | 77 % (`smDecode` 6.1 s) | 7.8 % (no modem on the thread) |
| phone A: long tasks on Home, 15 s | 3 × 3,050 ms | 0 |
| phone A: switch to Home / Browse / Earn / Wallet / Settings (median) | 3,050 / 109 / 146 / 44 / 70 ms | 29 / 110 / 89 / 55 / 67 ms (glass design on) |
| phone A: worst switch (Settings while a decode ran) | 6,232 ms | 129 ms |
| phone A: DOMContentLoaded (warm) | 1,950 ms | 672 ms |
| phone A: lite view | forced on by the blocked thread | off again, glass design (`byte.lite` cleared 12.12.) |
| the laptop: WebKitWebProcess + byte-app CPU at rest | 42-45 % + 17-20 % | not measured: the laptop left the PC hotspot after the node restart of the install (known trap, see `assistant` memory byte-gesamtbau) and was not reachable over the PC's hotspot, mDNS or the VPS tunnel |

Reports: ` (internal test notes)(`vorher-0.13.json`, `nachher-0.14.json`, `vorher-phone A-0.13.json`, `nachher-phone A-0.14-glas.json`,
`vorher-profil-home.md`, `nachher-profil-home.md`, `vorher-phone A-profil-home.md`, `nachher-phone A-profil-home.md`, `veil-vergleich-*.png`).

What is left on the PC at rest: `mesh/call` every 2 s (14 of 81 requests), the shell's `/host/paths` read (9), the node itself
(2-3 % CPU) and ~8 % of a core for the two composited animations while the window is focused or hovered; they rest after 30 s.

## Rules kept by `tools/perf_test.py`

Four parallel reads of one path = one request; a POST makes the next read fresh; copies are independent; `/host/node` and
`/host/chat/state` shared, `/host/chat/inbox` never; `world.js` not loaded at start and loaded when a map draws (266 countries);
`SoundSearch.decode` runs in a worker, finds an encoded beacon, and the main thread keeps ticking meanwhile; veils carry no
filter while `.glass` keeps its blur; Home at rest asks `whole_device` at most 3 times and `status` at most 4 times in 6 s.

## 16.12.2026 (0.68, task b17c): «extremely slow everywhere»

Measured on the PC with 0.66: the node of the Genesis profile answered `GET /api/status` in **15.4, 16.6 and 27.1 s**
(`curl`, three in a row) at 2.6 s of CPU since its start. `py-spy dump` showed twelve `_send_chat` threads, one per message
without a route in the outbox, each started again every 5 s by `_tick`: every try ran `routes_for` and then `_save_chat`,
which dumped the 195-kB `chat.json` **under the node lock**; `/api/status` (and every other API call) waited behind
them. Fixes in the node: `_save_chat` takes the lock only for the snapshot and writes outside it (one writer at a time), a
message without a route is retried with a growing pause (10 s … 5 min, at once when its peer is back in the mesh), a try
that changed nothing is not written, and the slow parts of the status (update listing, popular list) are cached for 4 and
10 s. App: the idle polling on Home was 4.2 requests/s (calls, paths, status, nearby, hotspot, stick, whole-device, chat
state); see the numbers in ` (internal test notes). Falle: the tab-switch figure over CDP is ~1600 ms whenever
the window is minimized (rAF throttled), not a real number.

## 16.12.2026 afternoon (after 0.69, task b17c): the phone A burns a core while in the background

`top -H` on the phone A (0.69, app behind the Settings app): process `org.bytenet.app` 104 % CPU, thread **RenderThread
83 %**, VizWebView 17 %; the node (`libbytepy.so`) only 4.5 %. The page over CDP reported `document.hidden = false` and
two running animations: `outward` (the green ring around the Connect button, 2.4 s, infinite) and `spin` (the dashed
ring, 40 s). Experiment over CDP (one style element, same page, same state):

| style injected | RenderThread | VizWebView |
|--------------------------------------------------------|-------------:|-----------:|
| none (as shipped) | 83 % | 17 % |
| both animations off | not in top | not in top |
| both on with `will-change: transform, opacity` | 83 % | 19 % |
| `outward` off, `spin` on | not in top | not in top |

So the pulse (`scale` + `opacity` on a `::after` ring over a button with large box-shadows) costs the whole core; the
slow spin costs nothing measurable. Fixes: the ring pulses **three times** when BYTE goes live, then rests
(`ui/layout.css`); `body.still` pauses endless animations while the page is hidden (`ui/core.js` visibilitychange);
`MainActivity.onPause/onResume` call `WebView.onPause/onResume`, so Android stops painting a backgrounded app and the
page sees `visibilityState hidden` (timers keep running: chats, node state). With the busy core the phone A's node answered
`/api/status` in 29.4 / 6.9 / 0.8 / 2.3 s (first call to last); the phone has 1.8 GB RAM, 31 MB free, 588 MB in
swap, so every busy thread is felt. The Android lifecycle part is in main untested on a device until the next build.

Mesh traffic seen the same afternoon: one onion request every 1–3 s between the phone B (Coral7E/«Ambio-4ae7») and the
ByteSearch service node (FlintF5) over phone A → phone D → PC → the laptop, in both directions, 540–1270 B with 70 B replies,
from until 14:24:58 on all five logs, then silence. The phone B was not reachable (SSH only over USB), so the sender is
not proven; the node's outbox retry got the growing pause for a present peer anyway (byte-mesh `node.py` `_tick`).

## Surfing (0.74, tasks f6a4 and 10b2, measured 16.12.2026)

What was slow: the «Search with» list asked the network for the name behind every search handle at every look and
switch (2 s each, in a row); reader mode built the full page with every picture first; the hit list came as the whole
engine page. Test net User - Relay - Gateway on one PC, the gateway with real internet (`tools/surf_test.py` for the
app, byte-mesh `docs/SEARCH-SERVICE.md` for the node calls).

| | before | after |
|---|---|---|
| «Search with» opens (node list) | 4.4 s | 0.002 s (app: sheet visible in 0.06 s) |
| switch or add a search | 8.8 s | 0.004 s (app: pill and field 0.2 s) |
| Bing search | 1.5 s, 5 hits | 0.3-1.0 s, 10 hits |
| DuckDuckGo search | 1.5 s | 0.8-1.0 s |
| page in reader mode (Wikipedia) | 19.4 s | 1.1 s |
| page in reader mode (a news site's weather page) | 13.7 s | 0.7 s |
| full page (Wikipedia) | 14.2 s | 1.6 s |

The app shows a waiting card at once (within 0.05 s of «Load»), asks the price once per gateway instead of before every
page, and a search switched while typing never shows «No results» for words that were not sent.


## 17.12.2026 (0.74 on the phone A, task 1fe5): the ring fix holds

Measured on the real phone A (Phone C, Android 11, 1.8 GB RAM) with the app in front, raw CDP (`tools/perf_android.py`, which
now connects without an Origin header: websocket-client 1.x was refused with 403):

| | before (0.69, 16.12. 14:50) | 0.74 (17.12. 09:5x) |
|---|---|---|
| app process CPU in front (`top`, 3 samples) | 104 % (RenderThread 83 %) | 8-11 % |
| node (`libbytepy.so … mesh.node`) | 4.5 % | 5-11 % |
| tab switch, median | (seconds while the core burned) | 33-82 ms (max 314 ms Chat) |
| node/host calls on Home, 15 s idle | | 1 (0.07/s) |
| DOMContentLoaded | | 1.8 s, 50 scripts |

What stays slow on that phone is memory: 47 MB free and 566 MB in swap with the app in front; the first load (1.8 s) is the
50 separate scripts. Surfing against four real nodes (`tools/surf_test.py`, 17.12.): list 0.08 s, switch 0.23 s, Bing
search 2.6-2.8 s (the gateway's own fetch of Bing is 0.3-3.4 s, Bing's own spread), a page 5.3-9.2 s for
a ski-report site, whose server alone needs 7 s for curl: the time is the site's, not BYTE's.

## Battery (0.108, task 5194, 24.12.2026)

Measured on phone B with 0.107, app in front, charger on, `top -H` over adb: the node's Python thread at 89-100 % of a core
for 13 hours (the welcome page server spinning on a hotspot address that was gone, fixed in byte-mesh `mesh/welcome.py`,
see its `docs/WELCOME.md`), the WebView's RenderThread at 73 % and VizWebView at 22 % (endless decorative CSS animations
at 60 frames a second while nobody touched the phone). Three answers in the app: a touch device rests after 30 s without a
touch (`ui/core.js` Rest, the existing `:root[data-rest]` rule pauses the ring, pulses and flow), the battery saver
(`ui/power.js`: Auto below 20 % off the charger or with Android's own saver; `:root[data-saver]` stops every animation, the
refresh round breathes at 10 s, `POST /api/power` calms the node, `Saver.java` slows the Wi-Fi scan to every 30 s and puts
the Bluetooth LE scan in low-power mode), and nothing else changed. How to measure again: `adb shell top -H -b -n 1 -m 15
-p <app pid> -p <node pid>`; the node's threads with their stacks: `GET /api/debug/threads` (owner token).

## Old WebView (0.165, task 5ba4, 31.12.2026): the phone B's Chromium 81

Measured over CDP on the phone B W-V730 (Android 10, WebView 81.0.4044, 720 x 1600 at 1.75): the shim pass of `ui/oldwebview.js`
itself costs 12-45 ms a page (`gapOne` + `put` in the profile), the rest is painting. `Performance.getMetrics` TaskDuration
over four tab switches (Home → Settings, History, Wallet, Browse): as designed 2.49 s, without animations and transitions
1.88 s, without box and text shadows 1.54 s, without both 1.28 s, lite view 1.07 s; twelve frames after a switch 640-700 ms
as designed, 250-280 ms in the lite view (History 650 ms either way: its own layout). So on an old engine (root `.oldengine`,
measured in `index.html`) `ui/core.js` LITE switches the lite view on from the start, not remembered; the owner's switch is
Settings > Appearance «Flat view» (`byte.lite` "1" / "0"). The round buttons' symbols sat at the left edge there because the
engine ignores `display: grid` on a `<button>` (a div was fine): `.no-gridbutton` makes them flex boxes. How to measure again:
WebView debugging on in Settings > Advanced (expert), `adb forward tcp:9241 localabstract:webview_devtools_remote_<pid>`,
then `Runtime.evaluate` and `Performance.getMetrics` over the socket (`tools/perf_android.py` does the same set).
