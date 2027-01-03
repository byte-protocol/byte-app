# Hosting and the Browser

Version 0.7 (2026-12-11). Code: `ui/hosting.js`, `ui/hosting.css`, `ui/finder.js` (Browser), `ui/names.js` (names),
`ui/app.js` (`loadPage`, `sanitize`). Test: `tools/hosting_test.py`. Nothing here is online: everything runs only between
BYTE devices.

## In short: as simple as it gets

1. **Build** your web site anywhere, with any tool (an editor, a site generator, a design tool, by hand). BYTE has no
 site builder and none is planned.
2. **Drop it in:** tab **Host**, pick the finished site: a **ZIP** (every device), a **folder** (Windows and Linux; the
 Android picker has no folder button) or the site's **files**. It needs an `index.html`; a single HTML file becomes the
 start page by itself.
3. **Name it and tap the arrow:** `yourname.byte` is checked while you type and claimed for one year with test credit.

That is all. **BYTE replaces the web host, the server and the domain**: the site is served from your device into the
BYTE network, found by ByteSearch, opened by anyone with BYTE. Hosting again under the same name replaces the site.
Limits today: 25 MB and 500 files per site (`SITE_MAX`, `SITE_FILES` in `ui/hosting.js`), whole sites only (no general
file upload). The Host page shows this as three icons on top: «Build it anywhere → Drop it in → yourname.byte · No web
host, no server, no domain» (since the build after 0.24; headless (internal test notes).

In the BYTE network you do three things: **host** your own data (a web site), **relay** traffic for others (voluntary,
earns BYTE) and **offer a gateway** (your way out to the internet, for others). Reading and publishing live in Browse:

| Where | What it does |
|---|---|
| **Browse** | One field: words search at the selected search (ByteSearch from the start), `name.byte` or `@name` opens the BYTE site, an address goes to the internet through a gateway. Address bar, Back/Next, reload, a line that says how the page came (gateway, cost, size, time, relays as a coloured dot by their number only), «Reader» / «Full page» at its right. Under the field one row: **Publish** and **Get found** (once; the empty states repeat none of them, task 909d). |
| **Browse › Publish** | Put ONE web site into the network under your own name `yourname.byte` (tab Web site), run a program at `yourname.byte/app/<prog>` (tab Program), or **Go live**. The drop-in card says «Your web site»; on a 360 px phone the titles and the three steps wrap instead of being cut (task 909d). |

## Hosting

- What can be hosted: a whole web site only, no loose files. HTML, CSS, JS, pictures, fonts, audio,
 video, PDF, JSON, SVG; as a ZIP, a folder (Windows/Linux) or several files. `index.html` is the start page (a single
 HTML file becomes `index.html`; one folder around everything is removed; `__MACOSX`, `.git`, `.DS_Store` are dropped).
- Limit for now: **25 MB and 500 files per site** (`SITE_MAX`, `SITE_FILES` in `ui/hosting.js`). the maintainer will set the
 size rules later; this is only a sensible start value.
- Name: taken from the page title as a proposal, checked while typing (`/names/check`), claimed for 1 year if it is
 free (`/names/claim`, the name fee goes to the Team fund as before). Own names can be reused: hosting again under the
 same name replaces the site (the old version is removed).
- Visitors pay (0.182, task ce08, owner 1.1.2027 00:42): the card «Visitors pay» under the Host button is the wage field of the Relay
 page (`ui/connect.js` `CNX.wageHtml`, `CNX.hostOf` / `CNX.hostBody`, `HO.payHtml` / `HO.setPrice`): what a visitor pays per
 byte your pages send, 1:1 by default (as many BYTE as bytes), 0 = Free, up to 200 %, steps of 0.01 %, − / + run while
 held; node `POST /api/settings {host: {wage_bp, free}}`, status `host.wage_bp`. A node before 0.182 shows the field
 greyed («Setting this needs BYTE 0.182 on this device»). Not yet (follow-up): the site carrying the relay fees at 0 or
 below, pay once per content hash per visitor, payout only to checked chips. Shots and checks: `tools/hosting_shots.py`.
- Earn for every visit (0.193, task 37d2, owner 1.1.2027 16:01): a site of another device comes over the paid way of the node
 (`SITE.quote` -> `POST /api/site/quote`, `SITE.bytes` -> `POST /api/site/file`; byte-mesh `node.site_quote` / `site_fetch`, request
 kind `site`): the host gets its «Visitors pay» rate per byte it delivers, relays their wage, the visitor pays per byte. Before the
 first page the browser asks once per site with the same card as before an internet page («About N BYTE for this site ·
 name.byte · hosted by … · size of data · Load», `SITE.askHtml`, `#site-ask #yes-load`); at a price of 0 nothing is asked. The way
 line then says «hosted by … · N BYTE paid»; the host's History shows «Earned from visits» (ui/history.js, the hosting part of a
 receipt), the Earnings card «Hosting · earned from visits to your sites, pages and programs». Own sites and own copies stay free
 (nothing travels). A page opened again within 10 min costs nothing (the node's visit cache; Reload too). Until 0.191 the browser
 read every site over the free Share flood (`SH.readPiece`), so the host never earned; the node now hands out no piece of a priced
 site over that flood (free sites travel it as before). Checks: `tools/hosting_test.py` (the question on B, Load, A earned, B paid,
 «Earned from visits»; `BYTE_TEST_PORTS=18860` for a second run side by side), byte-mesh `tests/test_visitor_pay.py`.
- Visitors get paid (task 2b3b, 1.1.2027): the card «Visitors» offers three choices, Free / Visitors pay / Visitors get paid
 (`ui/visitpay.js`, it wraps `HO.payHtml`). «Visitors get paid» takes BYTE per visit and a budget (the most paid in total,
 taken from the balance visit by visit) and sets the per-byte price to Free. Node: byte-mesh `mesh/visitpay.py`,
 `GET /api/visitpay`, `POST /api/visitpay/set {amount, budget}` (units). The offer carries `visit_pay {amount, sites}` while
 budget and balance cover one more visit; the visitor's Browser asks `POST /api/visitpay/check {sid}` and shows «This site
 pays you X BYTE for visiting» above the site before it loads, then `POST /api/visitpay/claim {sid}` once the site is shown:
 a request of kind `visit` to the owner with the sender proof, the owner pays that device with a normal signed receipt, note
 «Paid for visiting <site>» (the owner's History reads «Paid a visitor of <site>»). Once per visitor account and device per
 site and UTC day; own devices and the own account get nothing; budget used up or balance below one visit = nothing
 announced, nothing paid. Only the owner's own sites pay (republished copies do not). No network rule changes.
 A visit is a page the owner's node delivered: every page of an own site carries a one-time visit ticket in its head
 while visits earn (the paid way above, also behind relays), the claim must bring it within 30 min; a copy read from the
 flood or the own store earns nothing. The claim names the visitor's device (it has to, to be paid) and takes the
 Relays choice of the site. Limit: many new accounts that really fetch the site can together take up to the budget.
- Publishing: one public Publish (`/shares/upload/*`, `vis: public`, price 0, topics `site`, `site:<name>`), then the
 name points to it (`/names/set`, entry kind `content`). Title, description (`<meta name="description">` or body
 text) and a small picture (favicon/logo) go into the signed search card, so **ByteSearch** finds the site by its words.
- «Publish on BYTE» (any file) is gone from the interface: the header button, the Publish chip and «Published» now
 lead to Hosting / «My sites». Older publications stay in the network and are still found and opened.

## Programs: the second way

Since 0.35 the Host page has a switch **Web site | Program** above the drop-in card. A **program** is server-side code
that RUNS on your device: it answers requests from the BYTE network (forms, JSON APIs, dynamic pages), wakes up on a
timer (a bot), reaches the internet only where you allow it and sends BYTE only within the limits you give. Code:
`ui/programs.js`, `ui/programs.css`; node: byte-mesh `mesh/programs/` (concept and ABI: byte-mesh `docs/PROGRAMS.md`,
security model: byte `docs/PROGRAMS-SECURITY.md`). Test: `tools/programs_test.py` (32 checks, the install through the UI under `name.byte/app/<program>` against two real nodes, (internal test notes).

- **Drop in** a package: a ZIP with `program.json` and the WebAssembly module (any language that compiles to wasm32; Rust
 SDK and two examples in byte `examples/programs/`, packed with byte-mesh `tools/program_pack.py`). Up to 8 MB.
- **What it may do** is shown in plain words before you install, each right with a switch: «May send up to N BYTE per day
 from your balance (M per payment)», «May reach the internet, only: rpc.example.org»; data, CPU and memory limits
 are listed. Nothing is granted that the package does not ask for; you can lower everything later (settings sheet).
- **Under your name**: pick one of your own names (the main name first; none yet: «Choose your name»). The program hangs
 under it as a path, `yourname.byte/app/<program>` (`<program>` from the package's name; decision 16.12.2026, see «Paths
 under a name» below), the line shows that address; the site at `yourname.byte`, wallet and device stay. Tap the play
 arrow: it starts and its page opens in the Browser. **My programs** lists each with its address and a status dot (running / stopped / crashed after errors), one line
 of status from the program, Open, Start/Stop, Log (with «Simulate a transfer» for a program in test mode), Settings
 (rights, the program's own settings from `program.json`, counters, Remove).
- **In the Browser** a program's page opens like a site (`yourname.byte/app/<program>`, same sandboxed frame, same CSP: no network, no
 access to the app). Links and forms inside come back to the app and are answered by the program; a `POST` travels over
 BYTE to the host and the answer is shown. JSON and text answers are shown as they are. The way line says «BYTE
 network · via a BYTE device · N relays · bytes» or «your own program · free».
- **Phones:** the Android app has no program engine yet; the Host page says so, web sites work as before.
- **Examples:** `hello-api` (form, visit counter, JSON API, a stylesheet from `www/`) and `exchange-bot` (watches an
 ERC-20 token for payments to a merchant address and pays the buyer BYTE; real run on a test chain 14.12., see
 byte-mesh `docs/PROGRAMS.md`). No real money anywhere: test chain, test token, test credit.

## Paths under a name (16.12.2026, 0.72)

Like the web: `yourname.byte/<folder>` is another whole site of yours (a second Publish), `yourname.byte/app/<program>`
a program, `yourname.byte/live/<channel>` a live channel. Set in Settings > Me > My names > **Web paths** > Add a path
(where: one of your names or your free short address `three-words.id.byte`; what: a site, a program, a live channel; a
folder word for a site). The browser resolves the whole address: the longest matching path wins, the rest is the file
inside that site or the program's path; nothing matching means the main site. Node side: byte-mesh `docs/IDENTITY.md`.

## Browser: ByteSearch

- Searches hosted sites, pages of BYTE services and older publications on this device and its neighbours (`/mesh/find`).
 No type filters any more. A hit of a hosted site shows its name (`gartenwelt.byte`); names that arrived after the app
 started are fetched again (`/names/aliases`, at most every 10 s).
- Addresses: `yourname.byte`, `yourname.byte/about.html`, `byte-share:<id>/<path>`.
- Wide windows: the results use the whole width. Same on every device.

## Browser on a phone without a node (over Bluetooth)

Since 0.8 the Android app runs its own node (opening the app starts it, `NodeRunner.java`). The lookup below stays as the
fallback: when the phone's node answers nothing or finds nothing, the question goes to a BYTE computer nearby. Real
12.12. (phone A, build 2591f5f/43c7cf8): the in-app node found «Garden World» itself in 60 ms over its Bluetooth
link to the PC and opened gartenwelt.byte (internal test notes), `phone A-8…`).

The Android app has no BYTE node of its own. Its Browser asks a BYTE computer nearby instead:

- The computer's Bluetooth LE bridge (byte-mesh `mesh/ble_chat.py` + `mesh/ble_lookup.py`) asks every phone that said
 `lookup: true` in its greeting: `{"lookup":1,"answers":[...]}` -> the phone replies with its waiting questions
 `{"asks":[{"id","path","body"}]}`; every second while the phone searches, otherwise every 3 s.
- Only reading public things: `/find`, `/suggest`, `/names/aliases`, `/names/resolve`, the view of a public Share,
 `/shares/resolve` (by id) and `/shares/read` (at most 48 kB per answer, the phone puts the pieces together). Paying,
 settings, publishing, private or paid Shares are refused by both sides; the owner's local folder is never sent.
- Android `NearLookup.java`: when the own node does not answer (or finds nothing), the question goes to the computer that
 asked within the last 5 min; a question handed out but not answered within 12 s is asked again (Android changes its
 Bluetooth address, a Windows PC with several phones pauses). The same line is answered over every way the phone speaks
 (`ChatService.handleLine`), the computer then searches and fetches over all its own ways and hops.
- The results say how they came: «BYTE network · through Genesis over Bluetooth»; a site: «via Genesis (Bluetooth)».
- Without a computer in reach: «No BYTE device in reach … nothing to start on this phone» with Connect and Try again.
- Limits: answers are the computer's view, the phone does not check the signed cards again; hosting a site FROM the phone
 still needs a node on the phone (not in the Android app yet).

## Progressive loading (slow lines)

decision of 11.12.: on a slow line the Browser shows the text at once and fills in the rest, by the measured speed
of the line (the first file of the site, kB/s, `SITE.mode` in `ui/hosting.js`):

| Line | What happens |
|---|---|
| fast (100 kB/s or more) | the whole page at once, as before |
| slow (10-100 kB/s) | text first (no styles, grey boxes for pictures), then with styles, then with the pictures |
| very slow (under 10 kB/s, e.g. Bluetooth LE) | text, then styles; pictures only after a tap on «Load pictures» |

The way line shows the stage («text · loading styles …», «very slow line · pictures on a tap»). Scripts run only with the
whole page. Tests: `tools/hosting_test.py` (very slow, tap, slow order). Not yet: a rough preview of a picture before the
sharp one (needs smaller copies made when hosting), and the same for internet pages through a gateway (the gateway still
sends the whole page with its pictures, byte-mesh `webgate`).

## Showing a site safely

A site is shown in a sandboxed frame (`<iframe sandbox srcdoc>`), never in the app's own page:

- Every file of the site is put in as a `data:` address (CSS `url` and `@import`, pictures, scripts, media, fonts);
 the frame's Content-Security-Policy allows nothing else: no network (`connect-src 'none'`), no forms, frames, workers,
 objects, no `<base>`, no `<meta http-equiv>` of the site.
- Desktop (Windows, Linux): `sandbox="allow-scripts"` without `allow-same-origin` = an own, opaque origin. The site's
 scripts run but cannot read the app, its storage, the wallet, the session cookie or the node (checked in
 `tools/hosting_test.py`: parent blocked, storage blocked, fetch blocked).
- Android: the shell's Java bridge is visible in every frame, so site scripts stay **off** there
 (`sandbox="allow-same-origin"` without `allow-scripts`, nothing in the frame can run); the app itself reads the link
 clicks. The line under the address says «scripts off on this device».
- Links inside the site come back to the app (postMessage `byteNav`, or the app's click reader on Android) and open the
 next page of the same site in the Browser, with its own history step. Links to other sites/the internet open in the
 Browser too, never in an outside browser. If a site's script navigates its frame away itself, the app puts the site
 back at once (code in `SITE.mount`, not covered by a test yet).
- Known limit: a site script on the desktop can still start ONE navigation of its own frame before the app puts the site
 back; that request leaves over the device's own connection. Not closed yet (needs a navigation block in the shell).

## Browser: Internet only through a gateway

decision of 11.12. (hard): the BYTE browser **never** uses the device's own internet. Internet pages and the internet
search come through the BYTE network from **another** device that shares its internet (gateway), paid per relay and
gateway at their own price (default 0). The own internet is only given to others. 21:28: this stays inside the BYTE app;
a system-wide adapter (like a VPN) is a later, separate step.

- `loadPage` (app.js) asks the node for a web route (`/mesh/routes`); with no other device as gateway it shows «No
 gateway in reach» and loads nothing. The direct way (`/host/fetch`, `BYTEHost.fetch`, the fallback in `Mesh.load`) was
 unused since then and is removed (security audit 6373 G9, task 3812): no shell fetches a page over the device's own internet.
- Internet search (DuckDuckGo html version, Bing) also goes through `/mesh/browser` (`type: web`).
- Pages are cleaned (`sanitize`): pictures only as the gateway brought them along (`data:`), no `srcset`/`source`/
 `input`; links open in the BYTE browser again.
- The way line: «BYTE network» for hosted sites, «Internet via <gateway> · N relays · free/price» for internet pages,
 «No gateway» otherwise.

## Real test 2026-12-11 (PC -> phone over Bluetooth only)

Build 92f2f6d/062ffe5. phone A (org.bytenet.app 0.7, no node on the phone: `/status` locally null) linked to the PC
«Genesis» only over Bluetooth LE: ByteSearch «Hochbeete» found Gartenwelt / `gartenwelt.byte` in 2-3 s, the line said
«through Genesis over Bluetooth»; opening the site took 35 s (10 kB, three files) and showed it. Screenshots assistant
`reports/byte-ble-suche-04c7/`. Since `gartenwelt.byte` is in English («Garden World», decision 23:45: all BYTE
sample content in English).

## Real test 2026-12-11 (PC -> the laptop)

PC «Genesis» (Windows app 0.7, build eed2ac5/0781ec8 app part, its node unchanged) hosted `gartenwelt.byte` (ZIP with 2
pages, CSS, picture) in the real app; the laptop «the laptop» (Linux app 0.7, visible window) found it with
ByteSearch («Hochbeete Kompost»), opened it, followed the link to `about.html` and opened it again by its address; Wi-Fi
link over the PC hotspot. Screenshots: (internal test notes).
