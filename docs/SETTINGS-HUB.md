# Settings structure (ui/settings-hub.js)

Overview page `settings` (0.24, task 9158, the maintainer «as simple as possible»): the card **Me** on top (opens My profile: name,
picture, the main name, and the rows My names (one page for all names, 0.48), Backup, Restore of the group `account`), then the groups **Connection**, **Devices**
(own devices, add one), **Appearance**, **Privacy**, **Updates**, **Advanced**. The page `set_account` still
exists (deep link), but is not listed; `set_sound` is an alias of `set_connection` since task 909d (the sound band sits in
Ways to connect; a title without a page fell back to the wallet, T26). Everything technical sits in **Advanced** behind Expert mode: Run as node, the full
connection check list, Cellular allowed in, Calls for BYTE (countries), receipt sound, Nearby scan, Connection test, routes,
and on Android «Developer: WebView debugging» (security audit 6373 G6, task 3812: `S.settings.webdebug`, default off; the
switch calls `BYTEHost.setWebDebug`, the shell turns `WebView.setWebContentsDebuggingEnabled` on only with it, a debuggable
build is always open; until then a release build was open whenever the phone's USB debugging was on);
on Privacy Anonymous mode and statistics show only in expert mode. The card **Relays** (`ui/privacy.js`) is the first thing on Privacy: three plain choices Direct (red) / Hidden (yellow) / Anonymous (green, «Recommended»
= the default 3), a slider 0-5 with a mark on the default, one line of what it holds for, then the folded «Speed and
cost» and the folded expert card «Relay speed filter» (two handles, Prefer) for everyone. Fewer relays reachable than
set: `PV.ask` shows one sheet «Only X of 3 relays reachable right now» with every reachable number as its own choice
(«2 relays · Hidden», «1 relay · Hidden», «Direct · no relay», node `privacy.options`) and «Wait»
(send sheet, chat, browser, calls); `PV.dotN` / `PV.dotOf` draw the small level dot every connection shows.
owner 22.12.2026 17:49-17:59 (HARD): relays are drawn at random from the whole network, each device at most once per
chain; the level and its colour come ONLY from the number of relays (0 red, 1-2 yellow, 3+ green), the same for
everyone; the app shows nothing about owners anywhere (no «own device» level, no blue dot, no «different owners» count;
the expert filter says «N relays available right now»), and under the slider one sentence: «Relays are drawn at random
from the whole network for every connection; each device at most once.» An older node's `own` level is read as the
number of relays (`PV.colorOf`).

A module never wraps `PAGES.settings` anymore. It adds its card or row to a group:

 Hub.add("updates", 10, => `<div class="glass card hub-card">…</div>`, => { /* bind handlers after the page is drawn */ });

`Hub.add(group, order, html, bind)`: small `order` first. `html` may return "" (nothing shown). Inside handlers redraw with `draw`; `draw(true)` is the live refresh (since 0.19 it patches the changed card in place too, so an open sheet stays; a handler still uses `draw` so that a switch being pressed follows at once).
Rows that open a deeper page: `<div class="row hub-row" data-push="PAGE">`. Back goes one level up (`S.back`).
Pages that redraw themselves while open must test `S.page === "set_connection"` etc. (see connection.js, paths.js); `Hub.isSettings` covers all.
Test: `python tools/settings_hub_test.py OUT_DIR` (all pages at 390x844 and 1280x800, Back, no jump).

## Start check 23.12.2026 (task 909d)
- **Overview line Privacy** = the node's real number of relays (`PV.z.settings.relays`), «Relays · …» while a node runs
  but has not answered `GET /privacy` yet; the default 3 is shown only when the node says so. Before, the line took the
  default before the load and said «Anonymous · 3 relays (recommended)» on a laptop that runs 0 relays (G2).
- **Clock** (`connection.js` `Connection.clockCard`): the node's `status.clock` {drift_s, n, warn} (byte-mesh, the
  neighbours' heartbeats carry their time) shows, when `warn`, one orange card «Check this device's clock · This clock is
  about 72 min behind 3 other BYTE devices. Set the time of this device (automatic time), or rounds are missed.» on top
  of Ways to connect and the wallet page, and « · check this device's clock» in the overview line. A display only, no rule
  (N7).
- **Connection check**: the Repair button shows only with a problem, never next to «Connection good» (G18).
- **Ways to connect**: the Bluetooth LE line of a laptop without the Python library says «… · this computer has no
  Bluetooth LE support for BYTE» (`CNX.plainBle`); the library name («no bleak») only in expert mode (G8). The Wi-Fi sheet
  (icon tap) keeps its one switch «Use Wi-Fi for BYTE» for the rare case; the row itself has none («Automatic»), as
  APP-STRUCTURE says (T23: both are true, one switch, in the sheet).
- Test: `python tools/settings_909d_test.py OUT` (static page, 360x740 and 1280x800).

## Ways to connect: one switch per way (0.51)
Since 0.51 the group `connection` is called **Ways to connect**
and holds the connection check (`connection.js`) and ONE list «Ways to reach other BYTE devices» (`CN.settingsHtml` →
`CN.wayRow(t, "use")`): Hotspot = ONE switch «open your own hotspot so others can connect to you» (`data-hm-relay="hotspot"`,
lock says why; the icon opens name/QR and «Join BYTE hotspots nearby»), Wi-Fi WITHOUT switch (state + «Automatic»), Cable, Sound (icon opens the band), Bluetooth, USB,
Internet (= With internet / Fully offline, `data-cn-way="internet"`), Mobile with its monthly limit. One switch per row, no
Use/Relay columns, no legend, no in/out words. **Internet over BYTE** moved to Home (card), relaying and
everything about it to the Relay page (Home › Relay for others); one link row leads there. The overview order: Me ·
[Ways to connect, My devices] · [Privacy, Appearance] · [Updates, Advanced].

## Connection: «Internet over BYTE» and ONE list «Connections» with Use + Relay (0.38-0.50)
Since 0.38 the page has (1) the card **Internet over BYTE** (receiving, unchanged) and
(2) **one list «Connections»** (`CN.settingsHtml` → `CN.connRows` → `CN.shareCard`): one row per way of this device
(Hotspot, Wi-Fi, Phone call, Cable, Sound, Bluetooth, then USB/Radio, then Internet/Mobile) with the round icon and its dot,
the status line (`CNX.rowLine`) and two switches: **Use** = this device connects over it (`data-way`, the device way of
`ui/paths.js`, `Ways.toggle`; the hotspot: `data-cn-use="hotspot"` = `Hotspot.set`), **Relay** = others route through you over
it, you earn (`data-cn-share`, `CN.shareTap`, the relay way of the node). A legend and the column labels Use / Relay stand
above the list; the monthly mobile limit (`Ways.limitRow`) and the «switched off on the device» hint sit under their row;
`Ways.card` («This device connects over») returns nothing any more. Below the list: «What the relay passes on» (BYTE only /
BYTE + Internet, gateway fee, `CN.bridgeHtml`). Nothing on this page says «share»: relaying over Wi-Fi is not sharing the
Wi-Fi itself (you use it, others route through you at the same time); the hotspot is the one way where you open the network
and others join. A way holds «connected» (green) for 60 s after its last link (`CNX.holdWays`, no blinking dot). Tests:
`node tools/connect_test.js`, `tools/connect_shots.py` (modes setc, addc, price, mac = this page).

## Connection before 0.38: «Internet over BYTE» and «Share your connection» (0.24)
Since 0.24 the group `connection` holds two cards drawn by `ui/connect.js` `CN.settingsHtml`
(`Hub.add("connection", 20, …)`, clicks bound with `AFTER.home`, the same sheets as on Earn: price, Add connection, Host, Call,
Gateway fee): (1) **Internet over BYTE** = receiving: the slider Off / BYTE app only / Whole device of `ui/wholedevice.js`
(`WD.slot`, node `/whole_device`) with its details line; (2) **Share your connection** = what others get through this device
(BYTE only / BYTE + Internet, gateway fee) and over which connections (the cards Hotspot, Wi-Fi, Phone call, Cable, Sound,
Bluetooth; Add connection; expert things behind More). The switch and the wage slider stay on the tab Earn, which shows nothing
else. The overview row Connection says e.g. «Sharing BYTE only · Internet over BYTE: Off» (`CN.setLine`). Tests:
`node tools/connect_test.js`, `tools/connect_shots.py` (modes addc, price, mac = this page), `tools/wholedevice_shots.py`.

## Relay wage
Since 0.24 there is no «Prices» page under Settings: the tab **Earn** (`ui/connect.js`, page `relay`) is the one place with the
earnings, the big switch and the one wage field (0.182, task ce08: a number field with two decimals, − / + a tenth of a
percent that run and speed up while held, the chips Free and 1:1, 0 to 200 %; until 0.181 a slider 0 Free / 100 % = 1:1 /
500 %). The gateway fee in the sheet «Gateway fee» is the same field, 0 to 100 % on top. A new node
relays 1:1 (`markup: 0`, `platforms/desktop/src/node_run.rs::new_config`); the value is written only when
`<data>/node/config.json` is created. Test: `cargo test node_run`.
