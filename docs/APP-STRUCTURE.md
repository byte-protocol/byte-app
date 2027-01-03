# Structure of the app: five areas, every function in one place (0.51-0.53, tidy-up 0.117)

New build of 2026-12-15 (task 61d8, the maintainer: «From scratch: how this app should be structured, wo man was finden sollte, wie
es beschriftet werden muss, damit man es versteht … ohne Overkill. Es muss einfacher werden.»). Earlier layout decisions
(Earn only earnings, Internet over BYTE in Settings > Connection, the Use/Relay table, seven entries in the bar) were released
by the maintainer for this and replaced; the list is in the internal decision log (15.12., 0.51). Pictures before/after: (internal test notes).

## One app, two flavors of the same interface (0.93, one APK again since 0.98)

`ui/flavor.js`: the **BYTE app** shows the five areas below and is, since 0.98, the one Android APK with the node inside
(the maintainer 22.12.2026: one standard app with everything built in; the core API stays open for foreign apps). The
**Core Wallet** flavor (`?core` on the desktop, `BYTE_FLAVOR=core` for a publisher who wants only that) shows Home,
Wallet and Settings, with the groups Ways to connect, My devices, **Apps**, Privacy, Appearance, Updates, Advanced and
Backup under «Me». Details and how a foreign app pairs: [`CORE-WALLET.md`](CORE-WALLET.md).

## Tidy-up rules (0.117, task 0b7f; owner 25.12.2026 «not tidy enough yet», «he may rearrange everything», 14:04 «is it needed at the top at all», 14:05 «Get found … in the wrong place»)

A walk through every page and sheet at 360 dp (pictures before/after in the internal test notes). The five areas and the
places above stay; these rules were applied everywhere and hold for new work:

1. **One function, one place.** A second entry point is a bug: the @name row left the Wallet, the short address left My
   profile, the Relay link left Ways to connect, Settings › My devices is the devices page itself.
2. **One line per row.** A row says what it is and one state; explanations longer than a line go into a sheet or away.
   Sentences under a choice are one line («Others also reach the internet through you · websites see your address»).
3. **Nothing stands twice on a page.** Privacy: the chosen card is the badge; My names: the fee sentence once; Home card
   «Internet over BYTE»: the line does not repeat the chip under it.
4. **Chips under their label on a phone** (`.hub-stack`): Light / Dark, Battery saver; never a sentence squeezed next to
   three chips.
5. **Facts of the same thing in the same card**: the chip line is a row of the earnings card, not a card between the
   earnings and the switch.
6. **No head on a main page** (14:04): Home, Chat, Browse, Wallet, Settings start with their content, the bar below names
   them (`header()` hides `#header`, `body.no-head`); every other page has one slim row, the back glass and the title; no
   account pill anywhere (the desktop's profile switcher is a row in Settings). The same glass card, the same round icon. A main
   page starts 10 px under the top edge on every device (0.121: on Android the frame keeps the status bar out, the page adds
   no cutout inset of its own); the only thing allowed over the edge is a band that reaches it (Browse's sticky field), never
   one that starts below it.
7. **A topic sits where its thing is** (14:05): Browse = search and view only; publishing and «Get found» sit on the Publish
   page, reached from My profile (your web site, program, live), My names and Live.

## The bar since 0.197: five tabs (variant A, owner 1.1.2027 18:35)

| Tab | What is there |
|---|---|
| **Home** | the circle, the pill, the ways strip, Internet over BYTE, the **Network** card (round, devices; a tap = the Explorer), the gear (Settings) at the top right on a phone |
| **Chat** | as below |
| **Browse** | the start page (search field, «Popular in BYTE», «New in BYTE»), pages and sites; Publish from there and from My profile |
| **Earn** (`ui/earn.js`) | Earnings (today big, 7 days · in total, where it comes from, recent) · Relay (the Relay page, fee card «Your fee +1 %» `CNX.feeCardHtml`) · Staking (stake card, paid per round, recent) |
| **Wallet** | balance, Send (Scan QR · @name · Contact, `ui/draft-flows.js` over `ui/nick.js`), Receive (byte://pay code, Print, Share image, Seller mode's payment request), History (All · Payments · Staking · Relay · Fees · Stats, `ui/history.js`) |
| Settings | the gear on Home (phone), the last sidebar entry (tablet, desktop; `NAV_BAR_HIDE`) |

`app.js`: `NAV_ORDER = home, contacts, mesh, earn, start, settings`, `NAV_SUB = { explorer: "home", relay: "earn", settings: "home" }`;
variant B (`?variant=b`, `localStorage byte.ia.variant = "b"`) keeps the earnings in the Wallet and the Explorer as a tab.
The draft and the decision: [`APP-STRUCTURE-DRAFT.md`](APP-STRUCTURE-DRAFT.md). The table below is the layout up to 0.196 and
still names where each function's code lives; its places «Wallet › Staking», «Relay page from the Home card» and «History
starts with Where your balance comes from» moved to Earn › Staking, Earn › Relay and History › Stats.

## The bar: five areas (up to 0.196)

| Area | What a beginner finds there | Opens from it |
|---|---|---|
| **Home** | Am I in BYTE (the round circle, tap = on/off; the pill = «2 direct · 6 in BYTE», wraps on a phone, never cut; the strip = which ways are on) · **Internet over BYTE** (card, one switch; while on: *BYTE app only* / *Whole device*) · **Relay for others** (card, one switch, what the relay role earned today: the node's `earn.total` minus `earn.stake` = relaying net + gateway + hosting + the chip place's round reward (`EARN.roleToday`, 0.107), the same number as the Relay page hero; the stake earns in the Wallet's Staking card) 0.110 (task b235): the Relay card shows «No round paid for N h» in the warn colour while the node counts more than four rounds without a certificate. | Relay page (tap on the card), Ways to connect (tap on the strip), Devices sheet (tap on the pill), Internet over BYTE sheet (tap on its text) |
| **Chat** | Contacts, conversations, calls, files, friend requests | Contact profile, add contact |
| **Browse** | search and view only (0.117: the chips «Publish» and «Get found» left; Publish is reached from My profile, My names and Live); a page open (0.119): ONE slim row back · address · reload · menu (Forward, Reader / Full page, Desktop / Phone layout), one small facts line (gateway · cost · relays), a desktop page without a phone viewport scaled to fit by itself (`WEB.desktop`, `FD.wideNow`, `FD.menu`) · ONE field like a normal browser (0.53): `name.byte` / `@name` opens the BYTE site, an address goes to the internet through BYTE, words search at the selected search (0.56: ByteSearch is a service in the network, picked like Google in a browser from the pill at the left of the field; more searches can be added, switched, removed, also internet searches through a gateway (DuckDuckGo, Bing); every search goes over BYTE and its cost shows above the hits; «Get found» submits an own site for 1 BYTE per byte, byte-mesh `docs/SEARCH-SERVICE.md`); a quiet link «Search the internet» under the results; 0.74: the list opens at once and a choice counts at once, only searches that answer are offered (DuckDuckGo, Bing; no Google, no Mojeek), a page shows a waiting card with host, gateway and seconds, errors in one icon and a few words with «Try again», the way line with icons; 22.12.2026 (task gp7-browse): an internet page comes as the WHOLE page (layout, style sheets, pictures) in a sealed frame like a hosted BYTE site (`WEB` in app.js: srcdoc, sandbox, CSP `default-src 'none'`, every src/href that is not data: removed, scripts out; on Android no script in the frame at all, the app reads the clicks), links in the page open through BYTE again, «Reader» at the right of the way line switches to reader mode and back (kept in `S.settings.pageMode`); before, every page was cut down to a card (the first `<article>` of the page, no styles: example.org showed one teaser); the browser asks for up to 1 MB a page, a bigger page comes without pictures, then as reader mode («without pictures · the page was too big» in the way line); 23.12.2026 (task 909d): the row under the field holds **Publish** and **Get found** once (the empty states repeat none of them), the title fills the header so Me sits at the right like everywhere, the search pill keeps its name on a phone, the relay dot in the way line is coloured by the number of relays only (0 red, 1-2 yellow, 3+ green; never who a relay is), the search cost above the hits is units like every API field (byte-mesh `search_service`); 24.12.2026 (task 803e, 0.111, the owner's three screenshots from phone A): a page open is (almost) the whole screen (title row hidden, address bar + one way line + the frame; `body.browsing`), links in a page open again (the answer «Use N relays now» holds for the page and the links followed from it, `loadPage.session`; before, the stale `confirmed` flag made every link fail with «Too few relays in reach»), a «Desktop» chip next to «Reader» lays the page out 800 px wide, scaled down (CSS zoom on the frame), so a site's top menu hidden behind a phone burger button is on the page; no date, task or version number in a sentence for the user · **Publish** (your web site, program, go live; the old Host tab; «Go live · Publish sensors or camera», «Live from <device>» — never «Share» for the network) | Publish, Live |
| **Wallet** | One balance (no Purse/Account since 0.65; a tap shows the exact digits, sized by their length), Send, Receive, History, Staking (0.107: ONE number = what is locked, one calm line «earned by staking · share of all stakes · you confirm payments» (0.109: «no round paid for 17 h» while the places certify no round; dates with the month as a word, task 9c9d), the lots folded into one line «4 lots · 1.33 EB unlocking · 990 PB free» with Collect beside it, then 25/50/75/100 % chips + slider + live amount + Lock; `stake.js`), Explorer (0.117: no name row here any more, the name sits on My profile and My names) | Send/Receive sheets (the Send sheet never grows past the screen: head and X stay, the body scrolls; without a route it says «<name> is not in reach right now», task 909d), Explorer |
| **Settings** | Me (name, picture, @name, your web site · program · live = Publish, backup) · Profiles (desktop: switch or add a profile, 0.117; until 0.116 a pill in the head) · Ways to connect · My devices (0.117: opens the devices page itself) · **Apps** (0.93: who may use this device's core, allow / decline / withdraw, `ui/apps.js`) · Privacy (relays, friend request price) · Appearance · Updates · Advanced | one page per group |

Before: Home, Browse, Host, Chat, Earn | Wallet, Settings (seven entries, a gap).

## Where each function lives (exactly one place)

| Function | Place | Code |
|---|---|---|
| Be in BYTE / look for devices | Home, the circle | `connect.js` `CN.page("home")`, `#cn-go` |
| Who is connected | Home, the pill → Devices sheet (0.106: direct · in BYTE · relays, the ways with a quality dot and ms, your own devices by name, exits in reach; no names of other people) | `CN.sheetHtml` kind `peers`, `CN.peersHtml`, `CNX.peerSummary` |
| Back with a sheet open (Devices, New chat, Send BYTE, Internet over BYTE, Explorer details, «Only 1 of 3 relays», friend-request price) | Back (the arrow, Escape, Android's back key) closes the sheet first and only then leaves the page; a page change drops its sheet (task 4c8f: Android Back left «New chat» open over the next page, where it caught the first tap) | `closeSheets`, `goBack`, `window.androidBack` in `app.js`; `MainActivity.onBackPressed` |
| Get internet over BYTE (like a VPN), BYTE app only / whole device, Automatic, cost, switch off; **Fastest / Cheapest** = the route of the own surfing (since 0.114 here, owner 25.12.2026 13:28: it is not a relay matter; until 0.113 in the Gateway-fee sheet) | Home, card «Internet over BYTE» (+ its sheet; the strip on every page while the whole device runs over BYTE) | `wholedevice.js` `WD.slot`, `WD.sheet`, `WD.routeHtml`, `WD.strip`; `CN.setProfile` |
| Relay for others on/off | Home, card «Relay for others» (the same switch stands on the Relay page). The switch only pauses or resumes relaying (node `pause_relay`); what runs through you (BYTE only / BYTE + Internet) is the node's saved choice and comes back as it was (task 909d: until 0.105 the switch re-decided the gateway from an app default and a fresh device lost it). The card line: «On · 1.23 kB earned today», the unit once | `#cn-earn-sw`, `CN.setEarn`, `HM.toggle`, `HM.on` (= node `relay.on`), `CN.relayLine` |
| Earned today / 7 days / in total: your own margin, net of what you pass on to the next hop (0.97) | Relay page (today also on the Home card) | `CN.page("earn")`, `EARN` (`home.js`, `EARN.net` = node `counters.earned - counters.forwarded`) |
| What was passed on in total and right now (0.105) | Relay page, under the numbers | `CN.flowHtml` (node `relay.live`) |
| Relay page (0.107, owner 23.12.2026 19:33 «one clear main number per page»): ONE number = what the relay role earned today (`EARN.roleToday`), one calm line «in 7 days · in total», a fold «Details» (closed, remembered in `byte.earn.details`) with the sources Relay · Relay reward · Gateway (· Hosting) and «Right now / Passed on in total»; NO Staking row there; then the switch with the wage, what runs through you, the ways (a way's wage pill shows a number only for an own wage, else the icon alone) | Relay page | `connect.js` `CN.page("earn")`, `CN.earnDetails`, `CN.toggleEarnDetails`, `Earnings.rowsHtml(nz, {skip: ["stake"]})` |
| Where the earnings come from (task 909d): «Earned from» with the four sources Relay (wage for passing on data) · Relay reward (the 80 % relay share of the round reward for the chip place; «Round reward» until 0.124) · Gateway (exit to the internet) · Staking reward (the 20 % staking share), Hosting only while not 0; each in total with today · 7 days; the rows add up to the hero numbers (earned today / 7 days / in total = node `earn.total`, one source since task 4c8f; relaying today = what the net counter grew by today, byte-mesh `earnings.note_net`) | Relay page, card under «passed on»; Relay reward and Staking reward each with a line «Issuance X · Fees Y» (new BYTE of the network rule apart from the fees paid out again, node 0.132, task e5bb; nothing shown from an older node); the same four on top of History as «Where your balance comes from» (then Received / Paid to relays / Sent and the balance) | `earnings.js` `Earnings.card`, `Earnings.origins` (node `earn`, byte-mesh `mesh/earnings.py`); `home.js` hangs it in with one line (`Earnings.hook`) |
| Every History row names its source in a badge: Relay fee · Gateway · Hosting · Relay reward · Staking reward · Payment / Gift · Relay cost · Wage ticket · Name · Search; the exit's part of a receipt and the staking part of a round are rows of their own. The round reward is never one row (task d441, owner 25.12.2026 23:54): «Relay reward» (80 %, the chip place) and «Staking reward» (20 %, the locked balance), a day bundle «80 % relay share · N rounds · X a round» (the share first, no badge that repeats the title); opened: the share in a sentence, «Round reward today: relay X + staking Y = Z», every round on its own line (`.hs-rounds`, scrolls after about ten) | Wallet › History | `history.js` (`RELAY_WHY`, `STAKE_WHY`, `HSNET.fix` migrates rows of 0.106–0.124, `Earnings.badge`, kinds `gateway`, `hosting`, `reward`, `stakereward`; node events `earned.gateway/hosting`, `round.roles.confirm/relay/route/start`) |
| Since 0.197 on a «price:fee» network (the node's `price_rule`): «Your fee» (0 Free · 1 % · default · up to 100 %), the line «1 % of everything through you · 0.01 B per byte · the sender pays it on top», never «1:1»; the receiver gets 100 % (task 0d96). Before: Wage (0 Free · 100 % = 1:1 · up to 200 %) with one line under it: what a byte brings and who pays it («0.8 B for every byte through you · the sender pays it», byte units like every amount; 0.97, since 0.113 without «less than 1:1, never a loss», which read like a hidden rule one should be able to set: there is none, the slider is the whole setting) | Relay page (the same control in the first-start question and in the wage sheet per way) | `#cn-wage`, `CNX.wageHtml`, `CNX.wageLine`, `CN.setWage` |
| What runs through you: BYTE only / BYTE + Internet (gateway) + gateway fee | Relay page, «What runs through you» | `CN.bridgeHtml` |
| Relay over which way | Relay page: «Over every way» by default; «Choose» shows one switch and the wage per way; the wage pill opens the sheet «Wage over Wi-Fi» with the SAME −/+ slider (0 Free · 100 % 1:1 marks), «Same as your wage» drops the own wage (task 909d: the pill grid 50 % … 150 % of 0.13 is gone, owner 12.12. 10:57: one control) | `CN.wayRow(t, "relay")`, `data-hm-relay` → `CN.shareTap(id, true)`, sheet `price` → `CN.setWayPrice` |
| For whom you relay right now | Relay page, under the ways | `CN.forChip` |
| Wi-Fi | Settings › Ways to connect: NO switch, only its state («BYTE devices in the same Wi-Fi are found by themselves», «Automatic»); a device whose Wi-Fi way was off gets it on once (`CN.wifiAuto`); the icon opens the networks nearby | `CN.wayRow(t, "use")` |
| Open your own hotspot so others connect to you (also offline) | Settings › Ways to connect, Hotspot = ONE switch (opens it and relays over it); the owner's lock on PC/the laptop stays and says why; next to the Wi-Fi only where the chip can, else one line why and the Wi-Fi stays (`own.blocked`, `why`); the icon opens name, password, QR and «Join BYTE hotspots nearby» | `data-hm-relay="hotspot"` → `CN.shareTap`, sheet `host` |
| Others join here (0.85, 0.114, 0.120): while the own hotspot is open, one big Wi-Fi QR code for the other phone's camera, the name, the **password big** (34 px, a tap selects it), why in one sentence (a phone without root: Wi-Fi Direct group `DIRECT-BYTE @glen482913 12345678` since 0.191, `DIRECT-By-PW:48213977` before, the name carries the password; the random `AndroidShare_…` only when no group can be made; `Password:48213977` on Windows since 0.150 (spelled out, owner 30.12.2026 21:07; `DIRECT-By-Password:48213977` on a phone), `PW:…` and `Passwort:…` as the other options: the Host sheet shows the names of the device as chips (`CNX.pwForms`, `data-cn-pwform`), the owner picks one, node `POST /api/hotspot {"pw_form"}` / Android `BYTEHost.setHotspotPwForm`; the older «PW:…», «Passwort …» and «BYTE pw …» names are still read), and the next step: «Whoever joins lands on the BYTE page by itself» where the captive portal runs, else «Then open on the joined phone» with the page's address big and its QR | Settings › Ways to connect, under the ways; the same block in the Hotspot sheet on Home while the hotspot is open | `CNX.hotspotJoin`, `CNX.joinHtml`, `CN.settingsHtml`, Host sheet in `CN.sheetHtml` |
| Cable, Sound, Bluetooth, USB, Internet (= With internet / Fully offline), Mobile + monthly limit | Settings › Ways to connect, one switch each; sound opens its band from the icon | `CN.settingsHtml`, `CN.wayRow(t, "use")` |
| Connection check, Repair | Settings › Ways to connect, on top; Repair only with a problem (G18) | `connection.js` `Connection.short` |
| Clock of this device against the neighbours' (task 909d, N7) | one orange card «Check this device's clock» on top of Ways to connect and the wallet page, « · check this device's clock» in the overview line; only while the node's `status.clock.warn` is set; a display, no rule | `connection.js` `Connection.clockCard` |
| Chip line of the Relay page (0.68, 909d, 0.117) | one small row INSIDE the earnings card: «Verified device · …» or «No chip to verify here · fees per byte yes · round reward only with a verified chip» (wraps on 360 px); the node's technical reason in expert mode. Until 0.114 a card of its own between the earnings and the switch | `place.js` `plainWhy`, `.pl-row` |
| Number of relays (anonymity) | Settings › Privacy (once, for everything); level = only the number of relays, relays at random from the whole network, each device at most once, nothing about owners anywhere (owner 22.12.2026, HARD) | `privacy.js` |
| Price of a friend request to me | Settings › Privacy; one row in Chat › New chat and on My profile leads there | `contacts.js` `FR.priceCard` |
| Own web site, program, go live; «Get found» (submit the site to the search) | Me › My profile › «Your web site, program, live» = the Publish page (0.117; until 0.116 Browse › Publish, Get found a chip on Browse); also from My names «Add web site» and from Live | `hosting.js` (`#ho-found` → `FD.getFound`), `programs.js`, `live.js`, `contacts.js` (the row on My profile) |
| Your name: ONE page «My names» (the free name, your own @word = word.byte, older web names, the short address, web paths) and ONE page «Choose a name» (type the word, the node checks it and names the price: «≈ what one relay place earns in 1 day / 1 month / 1 year», the fee goes into the next round's reward = the relay pot, not to a person; while no relay wage is settled yet the page says that the whole day's relay reward stands in for one place; with confirmers in the network «Not confirmed yet» until they sealed it) | My profile › @name row, Settings › Me (0.117: not in the Wallet any more; the short address only on My names) | `nick.js` (`PAGES.nick`, `PAGES.nicknew`), older domains `names.js` (`PAGES.namedetail`) |
| Add a contact: invitation (link, QR), «Find by @name» (only the exact name; a device name like BYTE-Fern4A is told apart and explained), paste a code | Chat › New chat › Add contact | `contacts.js`, `mychat.js` `INV`, `nick.js` `NK.search` |
| Emojis in a message: the smiley button in the bar, a panel with the groups and the recently used ones, large bubbles of emojis only, a word for a message over 2000 characters | Chat › conversation | `emoji.js` `EM` |
| Backup / Restore with 12 words | My profile (rows Backup, Restore); desktop shell only. Android and web builds have no 12 words: the rows and pages say «No 12 words on this device» / «Not possible on this device» (task 909d) | `profiles.js` (shell), `app.js` `PAGES.backup/restore` (other builds) |

## Pages that left the bundle (task 909d, 23.12.2026)

No entry led to them any more, or they contradicted a decision; `tools/all_pages_test.py` walks what is left (37 pages):

- `namenew` «Claim a name» (a second page for the same action as «Choose a name», T16).
- `chat` (old list with «Read a letter from e-mail»), `contact` (QR with the address), `chatsend` (amount chips): the tab Chat,
  Add contact and the Send-BYTE sheet replaced them; `chat` stays an alias of the tab for old links.
- `phonecontacts` «From the phone book» (promised «three words or a QR code», never ran on a real phone): the matching
  service stays in `phone-contacts.js`, see `CONTACTS-PHONE.md`.
- `shares` «Published» and `sharenew` «Publish on BYTE» (files with a price to view, private link): the maintainer chose
  Hosting instead of file publishing (11.12.2026 20:21); files only ever go to one contact who gets them (`files.js`).
  `sharedetail` (a publication opened from Browse) stays.
- `move` (purse ↔ account): one balance since 0.65.
- `mailletter` «Letters by e-mail» stays, but its only entry («Send by e-mail» on a contact's profile, envelope icon) shows in
  expert mode only: it packs the older nearby chat of the desktop shell, not the node chat.
- Not touched (package «home»): `firstcalls` (the old first-start country choice, no entry).

## Words (labels)

- **Internet over BYTE** = this device goes online through another BYTE device (gateway). Sentence: «Go online through another
 BYTE device · websites see the gateway, never you».
- **Relay for others** = others' encrypted data runs through you, you earn BYTE. Sentence: «Pass on encrypted data of others
 and earn BYTE». Never «Share» for relaying (byte-begriffe): *Share* = to a person, *Publish* = into the network.
- **Gateway** only as the exit to the internet: «BYTE + Internet» on the Relay page. On from the factory since 0.84
  (owner 21.12.2026 17:36): a device without a saved choice shares its internet with the relay; a chosen «BYTE only»
  stays (byte-mesh `pricing.GATEWAY_DEFAULT_ON`, exit only while the Relay switch is on: `Node.exit_on`). The node holds
  the choice (`exit.active`); the app sends it only from the first-start question (Yes = relay + internet, as the question
  says) and from the two chips «BYTE only / BYTE + Internet» (`CN.setBridge`), never from a relay switch (task 909d).
  `settings.shareInternet` is only a mirror for a device without a node, no default (`HM.inetDefault`).
- **Welcome** (first start, `PAGES.setup`): four rows, «Relaying earns BYTE · encrypted data of others passes through your
  device», Keep / Nobody for updates on their own line on a phone, the arrow in view on 360 x 740 without scrolling (task 909d).
- **Home pill**: «2 direct · 5 in BYTE» (was «in the network», cut on a 360 px phone), `CN.countLine`.
- **Connection check** (`connection.js`): «Running over a fallback route» = others cannot reach this device inbound, BYTE
  fetches itself; the orange card on the Wallet only when `missing` names something Repair can set up (task 909d).
- **Ways to connect** = Wi-Fi, hotspot, cable, sound, Bluetooth, USB, internet, mobile: how BYTE devices reach each other.
 No «in/out» words: Wi-Fi just works in the same Wi-Fi, the hotspot is «open your own hotspot so
 others can connect to you».
- **Publish** = put your own site/program/live channel into the BYTE network (the old «Host»).

## Look

One pattern on Home, the Relay page and Ways to connect (`ui/areas.css`, classes `hm-*`): a glass card, a round 3D icon on
the left (coloured while its thing is on), the name and ONE line, ONE switch on the right. No column headings, no legends,
no second switch per row. Home fits a phone screen without scrolling (390 x 844).

## Tests

- `node tools/connect_test.js` (Home cards, Relay page, Ways to connect, sheets)
- `node tools/earn_test.js` (earned today / 7 days / in total: net of the money passed on, 0.97)
- `python tools/areas_test.py [URL] [phone]` against a real shell + node (UI test bed): five areas, every new switch once
 and back, Relay page from its card, Browse › Publish
- `python tools/nav_shield_test.py OUT`, `tools/settings_hub_test.py OUT`, `tools/all_pages_test.py`, `tools/smooth_test.py OUT`
