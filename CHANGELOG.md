# BYTE changelog

One version for every BYTE app (Windows, Linux the laptop/phone B, Android, ESP32 firmware, web). Single source:
`APP_VERSION_NAME` in `byte-mesh/mesh/update.py`. Versions start below 1 (0.5, 0.6, …); the version code used for
comparisons is major*1000+minor since 0.100 (up to 0.99 it was major*100+minor; the older numbers 1-5 are the same
releases as 0.1-0.5, and 0.100 has the code 100). How to release:
`docs/UPDATE.md`.


## Next (in main; the price rule ships with the reset of the start network)

- **The Publish page, made anew** (0.201, task c33b, owner 1.1.2027 20:38). Empty: «Publish your first site» with three ways (ZIP file, Folder,
  HTML file) and an optional template («Start from a template»: a title and a sentence make a one-page site). With a file chosen the page
  is four numbered steps: File · Preview (the start page as a visitor sees it, styles and pictures put in, no scripts) · Address
  (an own .byte name, «Free address» = a link and a QR code without a name, or get a name) · Price (Free / Small 10 % / Standard 1:1 /
  Custom, «Pay visitors» only when the node has it; the live line says «Visitors pay you ≈ X per visit» and what 1,000 visits bring),
  then one Publish button that says what is still missing while it is grey. «My sites» below: a card per site with its address, visits
  (30 days and today) and earnings, Update (same address), Price and Share (QR, copy, send). Problems are plain: too big, no
  index.html, a damaged ZIP, node not running each say what to do. Nothing of the old page is gone: folder, ZIP, loose files, drop
  a file or folder, Get found, Go live (now at the end of the page), the Web site | Program switch. Node: `GET /api/mysites` (byte-mesh
  paidvisits.mine: pages delivered per hosted site, the paid ones, what the visitors' promises paid). Relay fee card under the price:fee rule:
  «For every 1 GB you relay you earn 10 MB (1 %)». tools/hosting_shots.py (48 pictures: 360 dp light/dark, old WebView, desktop),
  tools/hosting_test.py (real nodes, My sites numbers), tools/hosting_unit_test.js, contrast audit steps for Publish (0 below the ratio).
- **Only the @name goes outwards** (0.200, task fe29, 1.1.2027). «hosted by BYTE-MonthF5» is «hosted by @coral634469» now: the node (byte-mesh 4e612cf, `Node.name_of`/`nick_shown`) names every other device by its @name (handle of the device, else the main handle of the account in its offer) in the site question, the route line, relay lists, requests and the explorer; the automatic device name BYTE-<word><2 hex> only shows where no handle exists yet and to its owner (Linked devices). The network still carries the name field in offers (signed; no network rule changed, no reset needed).
- **Publish a ZIP on an older phone** (0.199, task fc2d, 1.1.2027). Phone E (WebView 81) and phone B (WebView 97) picked the
  ZIP in the file picker and then said «Failed to construct 'DecompressionStream': Unsupported compression format»: the
  browser's own unpacker knows `deflate-raw` only since Chrome 103. `ui/hosting.js` now unpacks with `PKG.inflate` (raw DEFLATE
  after zlib's puff.c) where that is missing; `tools/hosting_unit_test.js` checks stored, fixed and dynamic blocks and a
  three-entry ZIP byte for byte.
- **The chat no longer knocks over mobile data or a VPN** (release watch run 28, 1.1.2027). Android's own counters (`dumpsys
  netstats`, the app's uid) showed the phone B on mobile data sending 41.7 MB every 2 hours and receiving 0.4 MB (171 bytes a
  packet, 33.7 a second, about 500 MB a day), the phone F 81 MB in a day and a half for 0.7 MB back; a capture at the PC
  showed the packets: the chat beacon `{"byte_chat":1,...}` to port 47471, once to each of the 253 other addresses of every own
  /24 every 15 s, also of the two mobile data links (ccmni0/ccmni1, a carrier /8) and the WireGuard tunnel. Now only a real
  LAN is knocked on (Wi-Fi, hotspot, Wi-Fi Direct group, cable, USB tethering): Android `LanSweep.java` (no rmnet/ccmni/wwan/
  clat, no tun/wg/ppp/VPN, no /31-/32 or point-to-point link), the 3 s broadcast only with such a LAN; the desktop chat
  (`chat.rs` `sweepable`) skips tunnel, VPN and mobile broadband cards the same way. Tests: `tools/chat_sweep_test.py` (19
  interface cases compiled with the JDK, source checks, red on the old code), `cargo test` `sweepable_names_and_masks`.

- **The receiver gets 100 %, a relay only its fee** (task 0d96, owner 1.1.2027 19:12/19:13: the core idea of BYTE). A network rule
  bound to the genesis name like the unit (byte-mesh `price:fee`, `fairnet new` writes it by default, `mesh/pricing.py`,
  `docs/PRICING.md` «The price rule»): a new device asks 1 % of what it carries (0.01 B per byte; before 100 % = 1:1), at most
  100 %; the gateway gets its fee alone (before 1:1 + 1 %); a payment counts as its amount in whole BYTE for every relay, so a
  relay's fee is its percentage of the amount (1000 BYTE over one relay at 1 %: 1010, the receiver 1000, the relay 10; before one
  flat BYTE per relay) and the receiver refuses a payment that announced less. App: the node says `price_rule`; on such a network
  the Relay page says «Your fee», the chips «Free» and «1 % · default», the line «1 % of everything through you · 0.01 B per
  byte · the sender pays it on top», the gateway sheet «Your fee» and «x % of the bytes · who surfs pays it, nothing else», the
  first-run question preselects 1 %, never «1:1»; the Send sheet asks the quote with the amount and again when it changes
  («at most X goes to the relays (their fee, a share of the amount)»). A network before 0.197 keeps its words and prices.
  Tests: byte-mesh `tests/test_fee_rule.py` (13, three real nodes: host +100 %, relay +1 %), `tools/connect_test.js` «price:fee».

## 0.197 (2027-01-01)

- **Five tabs: Home · Chat · Browse · Earn · Wallet** (owner's yes 1.1.2027 18:35 to variant A of the branch `ia-five-tabs`,
  task fc2d). Earn holds three segments, Earnings (earned today big, 7 days and in total, where it comes from, recent
  earnings), Relay (the Relay page with the fee card «Your fee +1 %», an example with a real amount «For every 1 GB you
  relay you earn ≈ 1.01 GB», the ratio small under it) and Staking (the stake card, what was paid per round, recent staking
  rewards). The Explorer opens from the Network card on Home and starts with the round, four tiles and Rounds · Payments ·
  Accounts. One History with the tabs All · Payments · Staking · Relay · Fees · Stats (bar charts per day and «Where your
  balance comes from»); every other page shows a «Recent» excerpt with «See all». Send has three equal ways, Scan QR ·
  @name · Contact, over the ways of 0.191 (no contact needed, a seller's payment request opens its pay sheet), own devices
  apart; Receive shows the @name as the byte://pay code with Copy, Print and Share / Save image, and Seller mode's payment
  request under it. Publish shows the visitor price in words («Visitors pay you ≈ 200 kB per visit», 1,000 visits as the
  example) under the three choices Free / Visitors pay / Visitors get paid. Linked devices read like a messenger. Settings:
  the gear on Home on a phone, the last sidebar entry on a computer. Variant B stays behind `?variant=b` (Explorer a tab of
  its own, the earnings inside the Wallet). Earn redraws every round like the Relay page did.
- **Me at the top right, Publish on Browse** (owner 19:56): every main page has a slim head with its name and your round
  picture (the letter of your @name, or your profile picture); a tap opens My profile (@name, picture, QR, your names).
  On Home the gear (Settings) stands next to it. Browse's start page has «Publish a site» and «My sites» right under the
  search. Settings holds only settings.
- **Publish works on a phone** (owner 18:47): a tap on «Publish your website as ZIP» (and on every other file field: Files,
  a contact picture, a program package) opened nothing on Android, the app's WebChromeClient had no `onShowFileChooser`.
  Android's file picker opens now (`LocationChrome`, `MainActivity.onActivityResult`), several files where the field allows
  it. On a computer «Drop it in» takes a dropped file, ZIP or whole folder (it had no drop handler), and a file dropped
  anywhere else no longer takes the window away.
- **Send: you pick the relays and see the highest fee first** (task c7cd, owner 1.1.2027 18:37, replaces «own devices pay
  over relays too» of 22.12.2026). The Send sheet offers «Direct · free», «1 relay · up to 1.01», «2 relays · up to 2.02» …
  (chips that are not possible right now say «not now»); the fee line reads «Fee up to X · N relays». 0 relays = direct = free
  for everyone; one of your own devices is paid directly unless you pick a number; everyone else gets your Relays setting.
  The node (`POST /api/pay/quote`) names the guaranteed highest fee = the N most expensive relays that could be drawn; the
  draw itself stays random and blind to the price, and a chain that would cost more than shown is refused before anything
  is booked (`POST /api/pay {relays, max_fee}`). History shows what it really cost («· fee 2.02»). Direct to a stranger says
  «<name>'s device sees yours».
- **Relay draws come from the operating system's random source** and large pages never run over a relay leg that measured
  too little speed (a payment or chat line takes every way, Bluetooth included; with no fast enough chain the slow way is
  used and said so). The «Prefer Fast / Cheap» chips under Privacy are gone: the node has not read them since 22.12.
- **«Never use the internet»** is the new wording of «Fully offline» under Connect › Internet, with one sentence: only nearby
  devices (Wi-Fi, hotspot, Bluetooth, cable), no payment, page or relay of yours runs over the internet; with internet on:
  relays hide who pays whom, but your provider still sees that you use BYTE.
- Also in this build: the USB stick way «Save to a file» (task 2b3b W10). Contrast: the small line of an empty list reads
  4.5:1 on light glass.

- **Emojis in the chat** (owner's yes 18:36, `ui/emoji.js`, `ui/emoji.css`, task ad74). A smiley button in the message bar opens a glass panel above it: nine groups as round icon tabs (smileys, people, hearts, nature, food, activities, travel, objects, symbols), «Recently used» first once there is one (this device only, `byte.emoji.recent`), a tap puts the emoji where the cursor is, and a message of up to three emojis alone is drawn large. Everything offline: the system's own emoji font (Noto Color Emoji on Android, Segoe UI Emoji on Windows), no web font, nothing fetched; the list stops at Emoji 12.0, the set of Android 10 (phone A's WebView 81 and phone B's 97 both carry `NotoColorEmoji.ttf`, checked over adb), and an emoji the engine still cannot draw is measured once on a canvas and left out. The message itself goes as before (text in the node's end-to-end chat, UTF-8); the node keeps 2000 code points, so the bar now refuses a longer message with a word instead of the node cutting it. No change to the node, the protocol or any rule of the network. Tests `tools/emoji_test.js` (seven cases) and `tools/emoji_test.py` (phone 360 dp, desktop, phone with the old-WebView shims forced on); contrast audit step `contacts-emoji` (light, dark, Android width: 0 below ratio).

## 0.196 (2027-01-01)

- **Foreign apps cannot spend the balance through the services any more** (release watch run 27, task 81b0). A test app
  paired at the PC node 0.195 with the rights «services», «settings» and «send» but without «pay» was refused on every
  owner path, yet it passed the gate of the paid services (visiting a site, the browser, live channels, installing a
  program or changing its rights) and could have made the node pay a host of its maker's choice. Now these services need
  «services» and «pay» without a limit (the reference app asks exactly that), the visit budget of «Visitors get paid», the
  stall watch and «Start over from the network» are the owner's (byte-mesh `mesh/apps.py` PAID_SERVICE,
  `tests/test_app_paid_services.py`, `docs/CORE-API.md`). The Android revocation list checked against Google's list of the
  day: current (byte-mesh `tools/attest_status_check.py`).
- Also in this build (task 2b3b): Browse start page, Visitors get paid, Live video with sound, profile fields.

## Unreleased (not distributed, no version)

- **Seller mode** (owner's idea 1.1.2027 15:45, corrected 16:39: ratings for the @name only; task 6d91). My profile has one switch «Seller mode» (off = everything as before). On: the row «Payment request» makes a QR code / link with what it is for and the amount (`byte://pay/@name?…&sig=…`, signed by the seller's wallet; the plain Receive code of 0.193 still works), and «Your rating» shows what buyers see. A buyer who scans or pastes the code (Send › Scan, the @name field, the camera on Android) sees before paying: the @name (the node checks the code was signed by its owner), «Seller · 4.8 ★ · 12 ratings», what it is for, the amount, the fee; the receipt carries `sale:<id>`. Right after paying a seller the rating sheet opens (stars, a few words, Later); History keeps «Rate seller» / «Change rating» on that payment, one rating per payment. Find by @name and a contact's profile show the badge and the rating, a seller's hit has «Pay» instead of Send. Ratings are signed by the buyer's key, bound to the receipt and counted by a node only when that payment is real in its ledger (byte-mesh `mesh/seller.py`, `docs/SELLER.md`). New files `ui/seller.js`, `ui/seller.css`; Android opens `byte://pay/…` links. Tests `tools/seller_test.py` (two real nodes, 40 checks, 14 screenshots), byte-mesh `tests/test_seller.py` (8). Not distributed, no version.
## 0.194 (2027-01-01)

- **Earn for every visit** (task 37d2, owner 1.1.2027 16:01): opening somebody else's site in the browser now pays its host. The
  host gets its «Visitors pay» rate (1:1 by default, 0 = free) for every byte it delivers, relays on the way their wage. Before the
  first page the browser asks once per site, with the same card as before an internet page: «About N BYTE for this site · name.byte
  · hosted by … · Load»; at a price of 0 nothing is asked. The way line says «hosted by … · N BYTE paid», the host's History shows
  «Earned from visits». A page opened again within 10 minutes costs nothing (no double payment), own sites and own copies stay
  free. Until 0.191 the browser read every site over the free Share flood and the host never earned; a priced site no longer
  travels that flood (byte-mesh `node.site_quote` / `site_fetch`, `POST /api/site/quote` / `/api/site/file`, `tests/test_visitor_pay.py`;
  app `ui/hosting.js` SITE.quote / SITE.askHtml, `tools/hosting_test.py`).

## 0.193 (2027-01-01)

- Send like Twint (owner 1.1.2027 15:43): BYTE go to a @name without a contact. Wallet › Send has the recipient's @name on top (Find), a Scan button for the code on the other person's Receive page (camera where the browser can read codes, else a sentence says to type the name), and the contacts below; every @name hit has Send (Add stays for people who are no contact yet, chat and calls still need the contact). Receive shows the own @name as a code (text byte://pay/@name) and says «Anyone with BYTE sends to this name … No contact needed». The node (byte-mesh e21c0eb) sends to every known device and takes every payment but a blocked device's («The recipient has blocked you»); this lifts «BYTE only to contacts» of 14.12. for payments. An own device found by @name says «Your own device», not «Already a contact». Relays that hold too little BYTE to pay the next hop forward are not drawn any more (1.1.2027 14:53: a relay with 0 BYTE left a payment unconfirmed). Tests byte-app `tools/send_ways_test.js` (11 checks, sandbox over nick.js and mychat.js), byte-mesh `tests/test_contact_fee.py`, `tests/test_privacy.py`. Task 0b79.

## 0.191 (2027-01-01)

- **The hotspot name is `BYTE @name 12345678`, the password the same for every BYTE hotspot** (owner 1.1.2027 15:36-15:41,
  task d43c). Where a password is a must (Windows, a phone without root) the name says, in this order, `BYTE`, the device's
  **@name** (the wallet's free or bought handle, `own.nick` from the node) and the **password**, which is `12345678` on every
  BYTE hotspot because guests only reach the BYTE welcome page anyway. The @name is shortened to the 32 bytes of an SSID, BYTE
  and the password never. A phone without root opens its Wi-Fi Direct group as `DIRECT-BYTE @glen482913 12345678`: Android
  demands `DIRECT-xy` (two characters, **no hyphen after them**, AOSP `^DIRECT-[a-zA-Z0-9]{2}.*`), so the BY of BYTE are those
  two; a chip that refuses it gets the classic `DIRECT-By-BYTE @… 12345678` on 2.4 GHz as the third try, the LocalOnlyHotspot
  with its random name only as the last resort (`HotspotManager.hotspotNameFor`, `p2pNameFor`, `p2pAttempt`; node
  `hotspot.hotspot_name_for`, `HOTSPOT_PASSWORD`). **No random-name hotspot next to a Wi-Fi any more:** the named group opens
  there too, on the channel of the Wi-Fi the phone is on (`staFrequency` → `setGroupOperatingFrequency`), so a single-radio
  chip never hops between two channels (the hopping made phone A's Wi-Fi stutter on 25.12.2026: 30 s gaps every two
  minutes); the own scan stays off while hosting and the uplink guard still closes the group when the Wi-Fi drops. The name
  forms of 0.150 (`Password:` / `PW:` / `Passwort:` chips in the Host sheet, `pw_form`, `BYTEHost.setHotspotPwForm`) are
  gone; the sheet shows the name to come and its password (`CNX.nameToCome`). Every reader still takes the older names
  (`Password:…`, `PW:…`, `Passwort …`, `BYTE pw …`) of devices not yet updated (`CNX.PW_NAME`, `HotspotManager.PW_NAME`,
  node `PW_NAME`).
- **Two kinds of guests, kept apart** (owner 15:41): a guest **without** the app joins with the password from the name and
  lands on the BYTE page where the host runs the portal (a PC, a rooted phone; a phone without root cannot run one, Android's
  system DHCP/DNS). A device **with** the app joins a BYTE hotspot by itself (Wi-Fi suggestion, in the background) and must never
  see Android's «Sign in to network»: Android probes the hotspot the moment it joins, before the BYTE link stands, so a host's
  portal answers the probe; 8 s and 30 s after the join the app now asks Android to look again
  (`ConnectivityManager.reportNetworkConnectivity`, `HotspotManager.nudge`) — the host's portal knows a linked device
  (node `hotspot.known_device`) and lets the probe through, the popup goes.
- **Android's sign-in window stays outside «Whole device over BYTE»** (`ByteVpnService.OUTSIDE` + `com.android.captiveportallogin`):
  with the TUN on, the window could not reach the portal of the Wi-Fi it was on (a hotel Wi-Fi, a BYTE hotspot with its page)
  and stayed white.
- Tests: `python tools/hotspot_test.py` 92 checks (naming, the 32-byte fit for free, bought and empty handles, every reader),
  `node tools/connect_test.js` (nameToCome, PW_NAME, hotspotJoin, the Host sheet), `english_only_test.py`, `error_text_test.py`;
  byte-mesh `tests/test_hotspot.py` 56 (PasswordInName 4: naming, scan readers, hosting and joining under the name, a new
  handle renames a running hotspot), `test_welcome.py`. Docs: byte-mesh `docs/HOTSPOT.md` «Naming since 0.191», `README.md`.

## 0.190 (2027-01-01)

- Payments and every other route no longer go through a relay that would refuse them (byte-mesh `mesh/route_selection.py`, `mesh/privacy.py`, the offer field `relay_from`, release watch run 26). Live on 1.1.2027 14:59: the PC's payment to the entry point was planned through phone D, which relays only on some of its Wi-Fi ways and answered «does not relay over this way»; Send said «not delivered» (the money reached the recipient by gossip). The offer said only «wifi», which covers Wi-Fi, cable and hotspot; now it names the neighbours the relay takes. Tests byte-mesh `tests/test_relay_ways.py`, `tests/test_net_security.py`. No rule change, no reset.
- Carried along (committed on main by other tasks since 0.189, not distributed before): byte-mesh 723183d (own-device chat not copied to the device group), a8e9932 (no friend request to a cut id), ea8f913 (stake share with four significant digits), 6130fa8, 75ddc22, 5779723 (shares and site bounds, in-depth review area 4); byte-app 57df1b4, bfa8b40 (wallet, contacts and Send in plain words), 98ec98a (Explorer rounds), 251cec9, 62b6f09 (Connect and Home pill), 2352185, f4715b4 (hosting, browser and Updates card).

## 0.189 (2027-01-01)

- After a restore from the words the node pays and stakes nothing from the restored account until a neighbour has sent its records (byte-mesh `mesh/words.py`, `mesh/node.py` `_restore_gate_*`, `mesh/balance.py` `Ledger.sync_gate`, release watch run 26). Measured in run 16: a fresh device that paid before the stake records arrived saw its staked money as available, signed a payment the network refused, and never got its own stake back. Now Send, Staking and every fee of the node answer «This account was just restored from its words: BYTE waits for a neighbour's records before the first payment or stake …» until a neighbour's list head arrives while the own list is as long and no own stake statement waits; `/api/status` `restore_sync`. Test byte-mesh `tests/test_restore_gate.py` (5 tests, red without the gate). No rule change, no reset.
- Carried along: the stake share with two significant digits, never «< 1 %» (`ui/unit.js` fmtShare, commit 2f82187 of 1.1.2027, `tools/units_test.js`).

## 0.188 (2027-01-01)

- The Home pill says why nobody can be found when the cure is a system switch (`ui/connect.js` CN.offWhy, release watch / task 8713). Phone C, 1.1.2027 13:06: Wi-Fi switched off in the quick settings; the circle said «Looking» and the pill «Nobody in reach yet» for an hour while the node could not look anywhere (no cable, Bluetooth off, its own hotspot open with nobody on it); only the Wi-Fi tile in the ways sheet knew («Wi-Fi is off · tap to open settings»). Now the circle reads «Wi-Fi off», the pill «Wi-Fi is off · turn it on to find devices» and a tap on it opens the Wi-Fi setting (as a tap on the tile does); the Devices sheet says the same instead of «No direct link right now». Not while another way has a live link (the count speaks), not when Wi-Fi is switched off for BYTE on purpose. Measured the same day: the node itself ran through five service handovers of 0.187 (process age 3 h 36 min, beacon socket 8477 and port 8481 open), the link to the PC ended 22 s after the Wi-Fi switch and was back 16 s after Wi-Fi came on. Test `tools/connect_test.js` (four cases).


## 0.187 (2027-01-01)

- The node's foreground service on a phone is never an hour old (BYTE Core, `NodeService.java` + `NodeServiceRelay.java`, release watch run 25). Phone C still lost its node every few hours after 0.186: its vendor battery app (`com.motorola.batterycare`, «SmartBackground») checks at every full hour with the screen off and ends each foreground service of a type it has no rule for that has run longer than one hour, unless the owner opened the app in that hour (read from the vendor app: `config_fore_internal_other`, default 3 600 000 ms). Logcat on 1.1.2027 at 04:00:13, 08:00:39 and 10:00:16: «OtherImpl Timeout package name : org.bytenet.app … Kill and add restrictions», and right after it the keeper job of 0.186 was refused («restricted process start because of alarm or job»); the PC lost the phone from 08:00:39 to 08:48:55. The battery exemption does not count for that rule. Now the service starts a twin every 40 minutes, and the twin stops the old one only once it is in the foreground itself, so there is never a moment without a foreground service; only with the battery exemption (a background start of a foreground service needs it). `diag/node.json` names `service_age_s` and `service_renewals`. Test `tools/node_service_renew_test.py` (red on 0.186: fourteen findings).

## 0.186 (2027-01-01)

- The node on a phone comes back after the phone killed it (BYTE Core, `NodeKeeper.java`, release watch run 24). On 1.1.2027 at 04:00:13 phone C (Android 16, in Doze) ended BYTE with «Foreground kill»; the sticky service never came back, the process returned only as a cached prewarm and the node was away for more than two hours. The phone holds a chip place and part of the stake, and without it four of six places never agreed on one state: no checkpoint since the network start. Now a job every 15 minutes (kept across reboots) starts the node and its foreground service when they are not running, and the core asks once per install for the battery exemption («Let BYTE always run in the background?»). The exemption stands in `diag/node.json` (`battery_exempt`, `keeper_runs`). Measured: with the exemption set over adb at 06:12:34 the PC's link to phone E was back at 06:12:46. Test `tools/node_keeper_test.py` (red on 0.185: nine findings).

## 0.185 (2027-01-01)

- A way switched off sends nothing, also to fixed addresses (byte-mesh `Nearby.allows_route`, release watch run 23). On 1.1.2027 the PC's Cable switch closed the link to phone B on USB tethering at once, but the PC still opened a TCP connection to phone B's fixed address every 10 s and only then gave up, so phone B logged a rejected handshake every 10 s. Now the node asks the route before it dials (a UDP socket that sends nothing tells the own address and so the way), the address waits with `way_off` in its dial state and is dialed within 2 s once the way is on again. Measured on the real devices: Cable off and on again across a round start, the link back in 4 s, round 15 certified with the same digest on the PC and phone B.

## 0.184 (2027-01-01)

- A node that is alive but stuck heals itself (byte-mesh `mesh/stall.py`, task 7f64). On 31.12.2026 the node of phone B stood
  still for 17 minutes: its reader threads stuck in a message, every link cut as «no sign of life for 60 s», each new link stuck
  in its first frames, 340 sleeping threads, and the app only said «starting» because the process lived. Now a reader or a link
  sync busy for 60 s writes a thread dump (`stall.txt`, `/api/debug/stall`), busy for 180 s ends the node with exit 4 (at most
  three times an hour) and it is started again at once. Android: a node process that lives but has not answered for 90 s is
  restarted by the app (`NodeRunner`), the dump is copied to the diag folder, `node.json` counts `hung_restarts` and
  `self_restarts`. Desktop: the watchdog ends a node that lives but has not answered for 60 s before it starts a new one.
  Also: the listener's per-address handshake count is free right after the handshake (eight stuck syncs of one neighbour
  refused every further connection of that address), and a stray pong no longer kills a link's measuring thread.

## 0.183 (2027-01-01)

- Relay wage in steps of 0.01 % and a realistic ceiling (owner 31.12.2026 23:34, task ce08). The wage and the gateway fee
  are a number field with − and + (`ui/connect.js` `CNX.wageHtml` / `CN.bindWage`): type the percent straight in («100.05»),
  a tap on − / + moves a tenth of a percent, held they run and speed up (a tenth, then whole, then ten percent), the chips
  Free and 1:1 set the two marks; the coarse slider 0-500 % and its marks are gone. Ceiling 200 % (`CNX.WAGE_MAX`; 500 before,
  the node took 1100): twice 1:1 is the most a lone relay can justify, the route choice takes the cheapest path anyway, and a
  cap of 2x keeps a dead-zone hotspot from becoming a toll gate; the gateway fee goes to 100 % on top, the same 200 % in all.
  Node (byte-mesh `mesh/pricing.py`): basis points `wage_bp`, `relay_way_wage_bp`, `exit.markup_bp` next to the rounded
  whole-percent fields, so older apps and nodes read the same price to the percent; the offer rate is a whole number of
  units per byte as before (100.05 % = 100,050,000 units under «units:8», whole percent under the two-decimal rule), so
  no node in the network needs the update to price such a relay right; an old 500 % is clamped to 200 %. `ui/price.js`
  reads rates in the network's unit (`window.UNIT.per`). Tests byte-mesh `tests/test_wage_fine.py` (13), `connect_test.js`
  (50); `tools/connect_shots.py` takes `BYTE_SHOT_SIZES` and `BYTE_SHOT_OLDWEBVIEW=1` (the phone B's picture with every shim).
- Visitors pay (owner 1.1.2027 00:42, task ce08): what a visitor pays per byte of your pages is the same number field,
  on Browse > Publish under the Host button: 1:1 by default (as many BYTE as the page sends bytes), 0 = Free, up to
  200 %, steps of 0.01 %; node `POST /api/settings {host: {wage_bp, free}}` (byte-mesh `pricing.host_rate`, status
  `host.wage_bp`); greyed on a node before 0.182. Not in this version: a negative price (the site pays the visitor),
  the site carrying the relay fees at 0 or below, pay once per content hash, the bot guards; `docs/HOSTING.md`.
  New `tools/hosting_shots.py`.
- A node that knows only whole percent (no `wage_bp` in its status, e.g. a node of 0.183 under this app; owner 1.1.2027
  01:36: the PC nagged «Steps finer than 1 %» at every tap and kept 101 %): the wage and fee fields then step by 1 %, round
  what is typed and say «Whole percent on this node · steps of 0.01 % come with the next node version»; no toast
  (`CNX.coarse`, `CNX.coarseFee`). `tools/wage_field_test.py` drives the field in a real browser: typed to 0.01 %, − / +
  a tenth, held runs and speeds up, the ceiling, the chips, the bodies the node gets, and the whole-percent node.

- A round certificate that arrives late, after later rounds were minted, still mints (release watch run 22, task 06b2).
  On the real network (dress rehearsal 10) round 4 got its certificate at 00:27, when rounds 2, 3, 6, 7 and 8 held 160 EB;
  every running node refused the certified body («more than the reward of the round or than the cap of the rule»), while
  a node replaying the same certificates in order would have minted it: a supply divergence between honest nodes. The
  ledger's schedule bound (a rule without a total) is now the schedule up to the highest round minted, not the receipt's
  own round (`byte-mesh mesh/balance.py` `Ledger.top_minted_round`, `tests/test_late_cert_cap.py`, 5 tests); every round
  is still bounded by its own reward. At the next start `heal_minted` mints the held certificate of round 4 on every node.

## 0.182 (2026-12-31)

- Captive portal on the PC's own hotspot really opens by itself (owner 31.12.2026 22:02 and 22:04 «PCs too», task 7078).
  The systems' probes go to port 80 of the hotspot address; on the owner's PC neither Caddy nor the node holds
  `0.0.0.0:80` but a Windows port proxy of the IP Helper service for another site, so the node's bind fails and the page
  sits on 8480. The node now looks for itself (`welcome.port80_ours`: one probe to port 80 of its address at most every
  20 s, its own answer known by the header `X-BYTE-Welcome: portal` on every probe answer): a forwarder of the system
  (`netsh interface portproxy add v4tov4 listenaddress=192.168.137.1 listenport=80 connectaddress=192.168.137.1
  connectport=8480`, administrator) is enough for `welcome.self_opening`; `probe_port_ours` in `/api/hotspot welcome`,
  `captive_reason` names the way («forward it to port 8480»). Measured on the owner's PC 31.12.2026 23:41: the probes
  `/generate_204`, `/hotspot-detect.html`, `/connecttest.txt` through port 80 answer 302 to the page; phone D (Android
  10) joined «Hotspot-24» and recognised the portal («tap here to sign in»). `docs/WELCOME.md` «A forwarder on port 80 is
  enough». Test `test_welcome.CaptivePortal.test_a_forwarder_on_port_80_makes_the_page_self_opening`.

## 0.181 (2026-12-31)

- Android in-app update: «Update rejected: signature invalid» never again for a version the node had checked (owner's
  phone F, Android 16, 31.12.2026 22:01, task 0d72). The app's own look at the publisher's Ed25519 signature is now
  `ManifestSignature.check` with three honest answers: valid, INVALID (wrong form of key or signature, a verifier that
  refuses the key or says no: nothing is installed), not checkable (this Java has no Ed25519 at all: measured on the four
  phones of the lab, Android 10 to 16, none has it; then the node's check with its own library counts, as before). Every
  answer carries its reason on the screen and in logcat (`BYTE-Update: answer: …`, `signature check of f6c6ab12…: …`),
  the file check names sizes and hashes, a failure names the exception class. JVM test
  `platforms/android/test/ManifestSignatureTest.java` with the real signed manifest of 0.180 (run.sh runs it with the
  tunnel test).
- Captive portal on every BYTE hotspot and on the PC's own hotspot (owner 31.12.2026 22:02/22:04, task 7078): whoever
  joins a BYTE hotspot without the app lands on the BYTE page by itself, like at a hotel, also where the name carries the
  password («Password:dddddddd»; until 0.180 only on an open hotspot). The node's captive DNS answers every name with the
  hotspot address and the probes of Android, MIUI, phone E, iPhone/Mac, Windows, Firefox, GNOME and NetworkManager get the
  page. The PC's own Windows Mobile Hotspot (BYTE never opens its own there) gets the switch **BYTE page for whoever
  joins** in the Hotspot sheet (node `captive_foreign`, `POST /hotspot`): on Windows the socket on the hotspot address
  takes the guests' DNS before the system's ICS; devices with the app that are linked to the PC keep their names (their
  queries are forwarded to the PC's own DNS servers), guests without the app see the page. Android without root cannot
  open the page by itself (the system runs the group's DNS): the sheet says so and shows the address and the QR code.
  byte-mesh `mesh/welcome.py` (`CaptiveDns forward_ok`, `system_dns`), `mesh/hotspot.py` (`captive_foreign`,
  `known_device`, `NO_ROOT_PORTAL`), docs/WELCOME.md «Captive portal» and «Limits»; `tests/test_welcome.py`
  `OwnersHotspotPortal`, `tests/test_hotspot.py` `OwnersHotspotPortal`, `tools/connect_test.js` `portalSwitch`.
- Updates: the two channels Stable/Test of 0.170 are gone (owner 31.12.2026 22:00: too complicated). Settings › Updates ›
  Advanced › Sources has ONE switch, **Receive beta versions**: off = finished releases only, on = beta versions
  (GitHub pre-releases) come at once. Both run on the one main network, there is no test network and no separate
  genesis. The main line stays one sentence («New version 0.181 available» / «You are up to date»). Node: `UpdateState.beta`,
  `POST /api/update/beta {"on"}`, `/api/update` carries `beta`, `beta_newer`, per version `beta` / `allowed`; the signed
  manifest says `channel: beta` (`release_manifest.py --channel beta`; the word `test` of 0.170-0.180 manifests reads as
  beta); config `update_beta`. A device that chose the Test channel on 0.170-0.180 comes over with the switch on, Stable
  as off. GitHub pre-releases are titled «BYTE 0.x (beta)», their notes say «Beta version». byte-mesh
  `tests/test_update_beta.py` (16, replaces test_update_channel), `tools/update_ui_test.py` section 9 (14 checks);
  docs/UPDATE.md, byte-mesh docs/UPDATE.md and UPDATE-OPEN.md §16 (task de75).
- Explorer, laptop (task 4cd4, the owner 31.12.2026 21:57 «there are strange lines in the Explorer, look at the Ultrabook, under
  Latest»): the «Latest» card (and every sheet of the same rule: Send BYTE, asks, profiles, Connect details, info window)
  was tinted with a two-stop gradient of ONE colour (10 % white) over the ground. WebKitGTK 2.52 on the laptop painted that
  translucent layer again on every repaint of the card without clearing the old one; the explorer redraws the card every
  5 s, so it gathered white stripes until it was white after an hour (reproduced in a WebKitGTK test window: faint after
  12 s, solid after 58 s; the Chromium on the PC and the Android WebViews never showed it). The tint is one mixed opaque
  colour now (`color-mix`, the old phones get it computed by `ui/oldwebview.js`), the same look, nothing to add up.
  `tools/sheet_tint_test.py` keeps a same-colour gradient out of every stylesheet.

## 0.180 (2026-12-31)

- Network rule «committee:body» (byte-mesh docs/REWARD.md §40, release watch run 21): the body of a round names every chip
  place of its committee, and a round certificate is checked against exactly those places on every node. Until 0.179 each
  node counted the places IT had seen revealing, so on 31.12.2026 a three-vote certificate was final at a node that knew
  four places and «pending» for ever at one that knew five: no round was certified from 361 on, and the stake views split.
  A place votes only for a body whose places verify here whole; a certificate whose body leaves out a place this node saw
  waits two rounds for a stronger one; two certificates of a round rank by signing places, then by the body's place count.
  `tests/test_committee_body.py` (8).
- Dress rehearsal 10: new rehearsal block `c7b166c0…` (start 2026-12-31 20:30 UTC) with «committee:body» and
  `MIN_PLACES` (0.179, task 0242) on top of the nine rules of 0.134. Every device starts at zero on it (the owner's
  decision of 31.12.2026 20:02 after the slashes of 18:43); the files of the old network move to `networks/` and are not
  deleted. The 7-day run of the release checklist (R12) counts from this start.

## 0.179 (2026-12-31)

- Node (rule, the owner's «Ja» of 19:59, task 0242): a device that knows fewer than two chip places certifies no round,
  sets no checkpoint and never falls back to the stakers of its own list; it waits for a link or a resync. Found on
  31.12.2026: a phone that had never linked to anybody restarted with 69 rounds open, remembered no place, minted every
  one of them alone through its own stakers' committee (32 EB each) and, remembering one place (itself), certified a
  checkpoint «by 1 confirmers» (one of one was two thirds). The network start with exactly two devices works unchanged
  (2 of 2 from round 0); a network of one device mints nothing by design (byte-mesh `docs/REWARD.md` §39,
  `tests/test_lone_node_0242.py`). The version the network restarts with (release watch run 21).

## 0.178 (2026-12-31)

- Android: after an update the node comes back by itself on every phone. The update receiver started the app's activity
  and trusted that call; Android 10 and newer suppress a background activity start silently, so the tethering phone got
  0.168 at 17:47 on 31.12.2026 and ran no node for 47 minutes. Now the core service and the node watchdog start in every
  case, the activity only where the system allows it (task b5a3).
- Node: a link closed by a switch, the data limit, the scan or an unlink says why in the log (`Nearby._drop(nid, reason)`;
  before, the PC log showed «connected to …» three times in a row with no end in between); the app server (`AppServer`,
  8480) no longer prints a traceback when a page closes its request early (`tests/test_app_server_quiet.py`).
- Measured on the devices (task b5a3, matrix of ways × device pairs, Assistant report `reports/byte-wege/`): Bluetooth RFCOMM
  PC ↔ laptop linked 65 s after the switch (the laptop dialed, 1.5 s to connect; the PC's own dial fails on Windows with
  WinError 10051), 238-327 kbit/s, a 1 BYTE payment over it in 286 ms; cable (USB tethering) PC ↔ phone B 38-216 Mbit/s;
  hotspot PC ↔ phone B 16-347 Mbit/s and a web page over BYTE through the phone B's mobile data in 731 ms; internet P2P
  PC ↔ tethering phone, a payment in 1.1 s; Wi-Fi PC ↔ laptop, a payment in 179 ms.

## 0.177 (2026-12-31)

- Updates › Advanced, Android only: «Installing on Android» explains Google's question «App scan recommended» in one
  sentence (normal for an app outside the Play Store, «Scan app» is safe and makes the version known) and shows the
  SHA-256 of the certificate the installed APK is signed with (`BYTEHost.signingSha256`, groups of eight) to compare with
  the publisher's release notes. README «Installing on Android» and byte-mesh `docs/START-HERE.md` carry the first
  publisher's value and how to check it on a PC (`apksigner verify --print-certs`). Task 6c93.

## 0.176 (2026-12-31)

- Node only (release watch run 20, rounds): a resync carries the vote memory along. At 18:42 the PC and the LTE-only
  phone resynced by the 0.164 view count, voted again for the other version of slots they had voted for before, and the
  network slashed both within a minute («voted for two versions of one payment»): `voted`/`cp_voted` of ledger.json had
  gone aside with the list. `Node.resync` now copies both into the fresh list, like the vault counter. Slashes already
  recorded in the other lists are not undone by this build.

## 0.175 (2026-12-31)

- Node only (release watch run 20, rounds, same day as 0.174): one chip place is enough for the island resync when the
  asymmetry is proven: that place's own newest stake statement is taken in my list while it parks mine, so my list is the
  superset and the extra money is mine alone. Measured with 0.174: the LTE-only phone and phone A each linked to one chip
  place (the PC), so two acks never came and nothing healed. Two islands parking each other never move; a node that
  merely lags never has a parking place. `GET /api/resync` `island` carries `held`.

## 0.174 (2026-12-31)

- Node only (release watch run 20, rounds): an island resyncs its ledger on the places' word, not only on a majority
  view. On 31.12.2026 from round 361 on five chip places held three to four stake views at once (the LTE-only phone
  covered a stake of its own that nobody else held, the phone on an old build its island money, phone A a statement above
  what the others hold for it); no view was a majority, so the 0.164 minority resync never fired and no round certified
  for over an hour. Now a node whose newest stake statement two linked chip places answer with «parked» for a whole round,
  while nothing certifies for three rounds, starts its ledger over from the network's certificates (`Node.island_by_acks`,
  same limits as before; `GET /api/resync` shows it as `island`). `tests/test_island_resync.py` (12). No app change.

## 0.173 (2026-12-31)

- Second pre-release from the publication tree: the end-to-end check of the Test channel (a device on Test loads and
  installs it from the GitHub release list by itself, a device on Stable ignores it). Node: `mesh/tor.py` has its layer
  (link) in `mesh/layers.py`. No other change.

## 0.172 (2026-12-31)

- Version only: the first version built from the publication tree and published as a GitHub pre-release
  (`byte-protocol/byte-app`, tag `v0.172`, signed APK, desktop bundles, `byte-update.json`); devices on the Test channel take it
  by themselves, Stable waits for the first stable release.
- Fix: the GitHub switch and the channel chips under Advanced › Sources did nothing in 0.168–0.171: the node did not
  route `POST /api/update/github` and `/api/update/channel` over HTTP (404 «unknown»); now it does.

## 0.171 (2026-12-31)

- Start nodes over Tor (byte-mesh `docs/START-NODES.md`, task a03b): a device that knows nobody dials the published .onion
  start nodes through Tor. The Internet / Mobile data tile says what is happening in plain words: «linked to a start node
  over Tor (name)», «Tor is starting, then the start nodes are dialed», «Tor found (127.0.0.1:9050) · dialing 1 start
  node», or «the start nodes need Tor: start Orbot (Android) or the tor daemon / Tor Browser (computer)». Node: start list
  `mesh/start_peers.json`, `mesh/tor.py`, `/api/status` `tor` + `start_peers`. `tools/connect_test.js` (one test).

## 0.170 (2026-12-31)

- Update channel (Settings › Updates › Advanced › Sources): **Stable** takes finished releases only, **Test** also test
  versions (GitHub pre-releases; the version's signed manifest says `channel: test`). On Stable a test version is only
  a note («test version 0.170 is out · Test channel under Advanced») and sits under Other versions with a soft note; on
  Test it is the main line with a plain «Install». Going back to Stable: the next stable version replaces the test
  version (Android never installs an older version; your wallet stays). Node: `POST /api/update/channel`,
  `/api/update` `channel`, `test_newer`, per version `test` / `in_channel`; GitHub asks `/releases/latest` on Stable and
  the release list on Test. Until the network launch every published version is a pre-release; the GitHub text no longer
  says «off until the code is public» (it is). byte-mesh `tests/test_update_channel.py` (9), `tools/update_ui_test.py`
  (60 checks).

## 0.169 (2026-12-31)

- Settings overview: the Updates row says «New version 0.169 available · tap to install» or «Version 0.169 · up to date»
  (it still said «versions, whom you follow»); no other change.

## 0.168 (2026-12-31)

- Updates in one line (Settings › Updates and the card at the top of a page): «New version 0.168 available» with one
  «Install», or «You are up to date (0.167)». A version from a publisher the device trusts (the publisher that came with
  the build, an own device, anybody followed) installs on one tap, no warning, no «details»; the node checks signature,
  size and SHA-256 before anything is offered (Android: the installer checks once more). Strangers' versions, the warning
  with «Install anyway», whom you trust (unfollow, trust again, follow nobody), rebuilt-by suggestions, «install by
  itself», free copies, the sources and the build id sit under «Advanced». The note of a quiet device («no release known
  yet …») is no longer on the main line. Welcome has no Keep / Nobody chips any more.
- Node (byte-mesh 0.168): the build's start list is trusted by itself; a phone whose follow list was empty from an older
  choice showed «known, but nobody you follow checked it» for every release and had nothing to install. «Follow nobody»
  and an unfollow are remembered (`muted`). New switch mode «install by itself» = `trusted`. GitHub releases as a second
  source behind a switch (off until the repositories are public): `POST /api/update/github {on}`; the release's asset
  `byte-update.json` is checked exactly like a manifest from a neighbour.

## 0.167 (2026-12-31)

- Hotspot host links with its guests (byte-mesh): the node counts a Wi-Fi Direct group interface (`p2p0`, `p2p-wlan0-0`) and every soft-AP interface (`swlan0`, `softap0`, `ap0`) as Wi-Fi and lets a socket on the own hotspot's address through whatever the Wi-Fi / cable switches say. Measured 31.12.2026 on the phone B (host, `DIRECT-By-Password:88383825`) and phone B (guest): every handshake ended «rejected: connection closed» for 7 minutes because the host classed p2p0 as cable (release watch run 19).
- Connect › Ways: «Wi-Fi is off on this device» only when the radio is off (`Connection.paths` asks `WifiManager.isWifiEnabled`); before, a phone hosting a group without a station link read as switched off.

## 0.166 (2026-12-31)

- Island healing (byte-mesh): a proposer's stake view is counted the moment its vote request arrives, before the answer is decided; before, a body whose slot lay behind the one this place had acted in (every place proposes in every lap) was never counted, so the phone B on 0.165 never saw that three places held another view and never resynced. Only a prevote that signs exactly that body in that slot counts (task 4357).

## 0.165 (2026-12-31)

- Old Android WebView (Chromium 81 on the phone B W-V730): the symbols of the bottom bar and of the round buttons (Send / Receive / History, the move button) sat at the left edge of their circles, because that engine lays a `<button>`'s content out the old way whatever `display: grid` says (a div as a grid was fine; measured over CDP). `index.html` now measures that once (`.no-gridbutton`), `ui/oldwebview.css` makes the known buttons flex boxes with centred children before the first paint and `ui/oldwebview.js` does the same for every other grid button. The orange focus frame the old engine drew around the tapped entry of the bottom bar (no `:focus-visible` there) is off on an old engine (`.oldengine button:focus`). The shim's pass over the page skips SVG elements (a third of them) before it reads any style (task 5ba4).
- Slow on an old engine: four tab switches cost the phone B's main thread 2.5 s with shadows, the page fade and the transitions, 1.1 s in the lite view (shadows alone 38 %, motion alone 25 %; CDP metrics). On an old engine (root `.oldengine`, measured in `index.html`) the lite view is on from the start without being remembered, so a WebView update brings the full look back; Settings > Appearance has the switch «Flat view» (localStorage `byte.lite` = "1" on / "0" off, "0" also stops the automatic switch after slow repaints), on every device (task 5ba4).

## 0.164 (2026-12-31)

- Island healing in the node (byte-mesh): a chip place whose stake view is held by fewer proposer places than another view in each of the last three open rounds starts its ledger over from the network's certificates (ledger and certificate archive set aside as `*.island-<stamp>`, the own vault counter and own stake statements kept, the beacon memory and the open rounds kept), then asks every neighbour for its ledger pages, stakes and certified rounds again (`ledger_ask`, `checkpoint_ask`). Why: on 31.12.2026 no round certified from 344 on; the phone C (cut off on 29.12., certified alone, lone checkpoint) and the tethering phone (a build of 25.12. until 13:23) held two of four places with ledgers lacking the others' money, so their bodies named one staker and the PC's and phone A's three, and two of four places are never two thirds. `GET /api/resync` shows the state, `POST /api/resync` starts it by hand, `resync_auto: false` in the node config switches the automatic one off. At most once in four hours, never in the first ten minutes of a run, never against a single other place, never on a tie (task 4357).
- Waiting payments («Payment received offline – not confirmed»): the recipient asks a LINKED payer for its purse history every five minutes (`history_ask`); before, only the payment itself carried the history once, and a recipient that had missed an older receipt waited for ever. A payer out of reach (the Notebook since 30.12.) waits as before until it is back.

## 0.163 (2026-12-31)

- Version only: the release that phone A (0.162) and the owner's PC (0.162) take through the in-app update, to measure the one-flow update of 0.162 on real devices (task a256). No code change.

## 0.162 (2026-12-31)

- **Android: the update is one flow, the app comes back by itself** (task a256, owner 13:58: «the app has to be closed, closes, and I have to open it again myself»). A new receiver for `MY_PACKAGE_REPLACED` (`UpdateRestart.java`) starts the app again right after Android replaced the package and shows «BYTE updated to 0.162 · tap to open» on its own notification channel where the system forbids a silent start (Android 10+ background activity starts). The desktop app restarts itself since 0.59 (`platforms/desktop/src/updater.rs` → `relaunch`).
- **Android: the installer answers only its own session.** 0.161 tried to abandon the leftover sessions; measured on phone A, a committed session ignores that (Android: «Ignoring abandon after commit relinquished control»), 25 stayed. The receiver now compares `EXTRA_SESSION_ID` with the session it created and never forwards an old session's «please confirm» dialog, so the file the user confirms is the file that was loaded; every step is in logcat under `BYTE-Update`. byte-mesh unchanged apart from the version.

## 0.161 (2026-12-31)

- **Android: the in-app update installs the file it loaded, not a leftover** (task a256, owner: «the update function in Settings does not work»). Measured on phone A (0.159): Settings › Updates found 0.160 from the PC over BYTE, loaded and checked it («Version 0.160 is loaded and checked»), the Android dialog came, the tap ended in «App not installed»; logcat: «Downgrade detected: Update version code 156 is older than current 159». `dumpsys package installer` showed 23 install sessions owned by the app since 25.12., each committed and waiting for a user tap, none ever finished: Android worked on an old 0.156 session instead of the new one. `UpdateInstaller.cleanup` abandons every own session at app start, before a new session and after a failed one (`UpdateInstaller.java`, `MainActivity.onCreate`). byte-mesh unchanged apart from the version.

## 0.160 (2026-12-31)

- **Error texts in plain words (release checklist R31, run 18).** Measured with 0.159 on the owner's PC: a request the node could not read answered with a Python internal and the app put it into a toast as it was: `POST /api/own/accept {}` → «'id'», `/api/pay {"amount": "abc"}` → «invalid literal for int() with base 10: 'abc'», `/api/genesis {}` → «'network'»; and a transport failure of the desktop fetch reached the Send screen as «TypeError: Failed to fetch» or «HTTP 500». Now the node (byte-mesh 0.160, `node.api_error_text`) names a missing field («missing field 'id'»), says «a whole number is needed, not «abc»» for a number that is not one and turns a fault of its own (TypeError, AttributeError) into one sentence that points to the node log, which keeps the traceback; the modules' own sentences («Unknown recipient», «The code has 8 characters») pass through. The app routes every caught error through `errText(e, fallback)` (ui/core.js): «The BYTE node on this device does not answer · open the app again; History shows what was booked», «The BYTE node took too long to answer · try again in a moment», «The node answered with an error (HTTP 500) · try again; if it stays, restart BYTE», «The node does not know this request · update the app and the node to the same version»; 28 sites in 12 files (Send, Stake, Updates, Shares, Finder, Names, Nick, Files, Hosting, Programs, Identity, Place). Guard: `tools/error_text_test.py` (source scan over ui/*.js plus 17 cases of `errText` run with Node.js, in `run_app_tests.py`) and byte-mesh `tests/test_api_errors.py` (7 tests on a real node: the measured requests and a sweep over 60+ POST paths with empty and wrong-typed bodies). Also: `ui/sound-tables.js` was the one Latin-1 file of the bundle (a «·» in its first comment), now UTF-8 like the rest; a name check says «At least 1 character» (was «characters»).

## 0.159 (2026-12-31)

- **byte-mesh 0.159: the node's `/api/status` hands the app the full stake view** (`not_counted_by`, `neighbours`, `members`): 0.157 put them into `/api/stake` only, which the app never reads, so the phone B (0.158, no neighbour) still showed no «No other device in reach» line. App unchanged apart from the version.

## 0.158 (2026-12-31)

- **Staking card: a device with no neighbour says so** (task a256, the phone B alone on cellular read «100 % (1 staker: you)» without a word on why): «No other device in reach: this device counts only itself · the network's stakers are not in its list · what it earns alone is its own count until it meets the network again» (node `neighbours` of 0.157). `ui/stake.js`. byte-mesh unchanged apart from the version.

## 0.157 (2026-12-31)

- **One look on every phone: cards and the bottom bar are opaque, the old Android WebViews render every page like the PC** (task a256, owner: «the design looks different on every phone, partly warped, the bottom bar see-through on the phone C»). `.glass` no longer blurs what is behind it; its tint sits on the page ground (dark `rgba(255,255,255,.16→.09)` over `--ground`, light `.85→.62`), the recipe the Android overrides of Home and Connect used since 0.51, now the rule everywhere (`ui/style.css`, `ui/history.css`); the lighter repaint band over the Settings cards of the phone B and the see-through bar of the phone C are gone with the blur. New `ui/oldwebview.js` (loaded after the stylesheets): measures the engine and, only where it lacks a feature, fetches the stylesheets as text and computes every `color-mix()` in sRGB with the root's variables (re-done when the design changes), writes `inset` as four sides, turns every flex `gap` into margins between the children (the gap on top of a child's own margin, `auto` margins left alone, `display: contents` boxes resolved) and gives every element with an `aspect-ratio` its height (resize observer); the hand-written gap margins of `ui/oldwebview.css` (0.147, Home and Connect only) are gone, its circle frame stays. Measured: `tools/oldwebview_test.py` renders five pages at 360 px as a current engine and with every shim forced (`?oldwebview=all`) and compares: Home 0.14 %, Settings, Explorer, History 0.0 % of the pixels differ (Wallet 4.8 %: live numbers), no `color-mix` left in the patched copies apart from element-level variables, every flex gap spaced, the balance disc square, the bottom bar and every glass card without a backdrop filter; contrast audit dark 813 and light 811 places at 360 px, 0 below AA.
- **Staking card: the share is named as this device's view, an island and parked stakes are said** (task a256, owner 11:50: «100 % of all stakes is not right, other devices stake too»). «your share of the stake this device counts: 42 % (3 stakers)» instead of «42 % of all stakes»; a share below half a percent reads «< 1 %», never «0 %» (the laptop's 65 million BYTE); an amber line when the device stands alone with its stake while others claim one («Only your stake is in the list this device holds · 2 other stakers claim 4.37 ZB this device cannot verify … its 100 % is not the network's»), when other stakers' statements wait unverified, and when neighbours answered that they do not count this stake (node 0.157 `stake_ack` → `not_counted_by`: «1 neighbour does not count your stake (BYTE-MothF5): your balance is not in the list it holds · you earn no staking share there»); one hint line explains the share. Relay page: «of the stake this device counts». `ui/stake.js`, `ui/payout.js`.
- **Wallet: «Payments received offline · not confirmed yet» names the payer and what the payment waits for** (task a256, owner: the PC read «Offline payments – not confirmed yet» while it was online): «3 payments from BYTE-HeathD3 · part of the payer's payment history is missing here; it arrives when that device is back in reach · then in your balance» from the node's `pending_in` `from_name` and `note` (`ui/sendbyte.js`).
- Seven comments quoting the owner's German words about the hotspot name forms are English now (`tools/english_only_test.py` 0 places, release checklist R37).
- byte-mesh 0.157: see the node's `docs/STATUS.md` (stake view named, `stake_ack`, `pending_in` notes; `tests/test_stake_view_a256.py`). No rule change, no reset.

## 0.156 (2026-12-31)

- **Third-party code checked against known advisories (release checklist R19, release watch run 17).** byte-mesh `tools/third_party_check.py` lists every third-party component of both repositories with its exact version (byte-mesh `requirements.txt`, the packages installed on the building PC, the Android wheel pins of `platforms/android/node_runtime.py` and a built APK runtime, `platforms/desktop/Cargo.lock` with 343 crates) and asks OSV (PyPI, GitHub and RustSec advisories); the committed result is byte-mesh `docs/THIRD-PARTY-CHECK.md`, judged advisories carry a reason and a re-read date in `tools/third_party_accepted.json`.
- **byte-app: the desktop shell's local HTTP server takes tiny_http 0.12.2 from crates.io** instead of the vendored 0.12.0: 0.12.0 ignored `Transfer-Encoding` (HTTP request smuggling, RUSTSEC-2026-0730) and accepted CR/LF in header values (header injection, RUSTSEC-2026-0729); 0.12.2's thread-pool dispatch is the very fix BYTE had patched into its vendored copy (a new connection could wait until a keep-alive connection closed), so `platforms/desktop/vendor/` is gone, and with it the crate's example TLS key the export scan used to hit. curve25519-dalek 4.1.3 → 4.1.4 (RUSTSEC-2026-0620, AVX-512 backend). Same shell code, `cargo check` clean.
- **byte-mesh 0.156: the internet exit opens images as JPEG, PNG, GIF or WebP only** (`internet_exit.IMAGE_FORMATS`, `Image.open(..., formats=...)`): before, any image of a web page went through whichever Pillow decoder matched (TIFF, EPS via Ghostscript, PDF, BMP, FlashPix, MSP, …), where most of Pillow's 2026 advisories sit; measured: 0.155 turned a TIFF into a 290-byte JPEG, 0.156 leaves it out. Pillow on the PC 12.0.0 → 12.3.0 (the newest wheel for Python 3.10; `requirements.txt` minimum 12.3.0). The JPEG/PNG/GIF/WebP decoders of 12.3.0 stay reachable at an exit until the PC node runs Python ≥ 3.11 with Pillow 13 (accepted until 31.01.2027). No rule change, no reset.

## 0.155 (2026-12-31)

- **byte-mesh 0.155: rounds.json no longer carries the archive's certificates, a save writes a quarter of the bytes** (release checklist R27/R13, release watch run 15). Measured on the owner's PC with 0.154: the node rewrote rounds.json (8.9 MB: 4.4 MB certificates of the last two days, 2.8 MB votes, 1.2 MB beacon history) about 8 times a minute and had written 2.8 GB in 101 minutes (about 40 GB a day on a chip place that re-proposes open rounds; the quiet laptop and entry point 1.6 MB/min). Every certificate is in the archive `rounds_certs.jsonl` already and the votes of a certified round are never used again, so the file now carries a certificate only while its archive write failed and the votes of open rounds only; a restart holds the same certificates (the last 288 rounds also below the checkpoint). The PC's state is 2.2 MB instead of 9.0 MB. `tests/test_rounds_save_lean.py` (6 tests). No rule change, no reset. App code unchanged.

## 0.154 (2026-12-31)

- **byte-mesh 0.154: the whole node suite is green with one command** (release checklist R07, release watch run 14). `python -I -X utf8 tools/run_suite.py` runs every test module in its own process with time limits and names red and flaky modules (fresh worktree: 1605 tests, 0 red, 0 flaky). A timing race in `test_late_stranger` fixed; a UDP socket whose bind failed is closed at once (`P2P.make_socket`). No rule change, no reset. App unchanged apart from the version.

## 0.153 (2026-12-30)

- **byte-mesh 0.153: a ledger rule switched on later by its tag is applied by the ledger** (release checklist R15, release watch run 13). The confirmers' signal (more than 2/3 of the stake) used to end in a list only the status read; now the ledger checks the rule from the next epoch (`balance.LATER_RULES`, empty in this version), old nodes stay on their chain (`tests/test_rule_switch.py`). No rule change, no reset. App unchanged apart from the version.

## 0.152 (2026-12-30)

- **byte-mesh 0.152: the «stakes» event names both staker lists with short ids and amounts** («stakes: body 1 staker(s):
  da857c50 2.54e+29, here 1 staker(s): f05a1ade 1.2e+28»), and «my view of its inputs changed» is written only by a
  place of the round (task 532c, addendum). App unchanged apart from the version.

## 0.151 (2026-12-30)

- **«No round paid for 3 hours» (30.12.2026, from round 278 on): the chip places proposed round bodies with different
  staker lists and refused each other's for three hours** (task 532c). A proposer had kept the body it derived when the
  round opened and proposed it unchanged, while it checked every other body against its live ledger; the staker's
  statements (phone A, 16:13 and 18:10) were admitted at different moments on the different places (the PC at 18:20,
  the phones kept them parked for want of cover), so every place proposed a body nobody else could verify. byte-mesh
  0.151: the proposer derives tickets, places, stakes and fees of its body anew at proposal time (the beacon part stays),
  a restart never changes a node's stake view (the saved statements are rechecked after the saved certificates are
  back, the parked ones retried), parked statements are retried every minute, and the event names both counts
  («stakes: 1 staker(s) in the body, 0 here»). No rule change, no reset. App unchanged apart from the version.

## 0.150 (2026-12-30)

- **The hotspot name is «Password:dddddddd», spelled out in English, with «PW:dddddddd» and «Passwort:dddddddd» as the
  other options; the owner picks** (owner 30.12.2026: «PW or Passwort, a colon, then the password», 21:07 «das
  Wort ausschreiben, damit es wirklich jeder versteht: Password:», task f242). The Host sheet (Connect › Hotspot) shows the
  names of this device as chips and marks the one in use; a tap switches, a hotspot running under another form closes and
  reopens under the pick. Desktop: node `hotspot.json` `pw_form`, `POST /api/hotspot {"pw_form"}`, `own.pw_forms` in
  `/api/hotspot`. Android: pref `hotspot.pw_form`, `BYTEHost.setHotspotPwForm`, Wi-Fi Direct group
  `DIRECT-By-Password:…` (27 bytes), `DIRECT-By-PW:…` or `DIRECT-By-Passwort:…`. Every reader takes all three forms
  (and the older «Passwort …», «BYTE pw …»). ESP32 unchanged.

## 0.149 (2026-12-30)

- **Both forms owner named are read: «PW:dddddddd» and «Passwort:dddddddd»** (30.12.2026, task 6c29: «PW or Passwort, a colon, then the password»; also with a space after the colon). BYTE itself still names its hotspot `PW:dddddddd` (shortest). The ESP32 repeater keeps its normal name.

## 0.148 (2026-12-30)

- **The hotspot name is «PW:» + the password: «PW:48213977»** (owner 30.12.2026 19:09, task 6c29; 0.144 had
  «Passwort 48213977»). The Windows Mobile Hotspot is `PW:dddddddd`, a phone without root opens the Wi-Fi Direct group
  `DIRECT-By-PW:dddddddd` (21 of the 32 bytes an SSID may have). The older `Passwort dddddddd` and `BYTE pw dddddddd` are
  still recognised (`HotspotManager.PW_NAME`, node `hotspot.PW_NAME`, `CNX.hotspotJoin`); a hotspot still running under
  one of them is reopened under the new name. The colon is allowed everywhere the name goes and is escaped in the Wi-Fi QR
  code (`S:PW\:48213977`). Open hotspots (Linux, rooted Android, ESP32) keep `BYTE-Mesh-XXXX`. Tests:
  `tools/hotspot_test.py`, `tools/connect_test.js`, node `test_colon_survives_every_scan_reader`.

## Readable on old Android WebViews, permissions asked once (2026-12-30, task faa8)

- **Sheets and Home cards are opaque again on an old WebView** (owner: the Phone C's «So BYTE works right away» card «still
  transparent, badly solved»): their ground was written with `color-mix()`, which Chromium 97 (Phone C) and 81 (Phone B) drop, so
  every sheet fell back to the see-through glass. The ground is now `var(--ground)` under a white veil (same colour, no
  `color-mix`); the first-start permissions box uses it too and needs no backdrop blur.
- **The Connect circle is round on the Phone B** (Chromium 81: no `aspect-ratio`, no flex `gap`, no `inset`): `index.html`
  measures the engine and marks the root `.no-aspect` / `.no-flexgap`; `ui/oldwebview.css` gives the circle a square spacer
  and spaces the Home rows with margins. Current browsers never match these rules.
- **Permissions are asked once, then never again by themselves** (owner 19:23): the first-start dialog remembers «Later» and
  Android's answer for good (before: per session, and it reopened when coming back to the app); switching the Wi-Fi way on,
  which the app also does by itself at start, no longer asks for Location (the Wi-Fi scan permission is asked only from
  BYTE hotspot on / Search, task e3f6). Location for the map is asked only when you share your region or live location.

## 0.144 addendum 4 (2026-12-30)

- **Phones stay upright** (owner, task 7301): the Android app asks for portrait when the smallest screen width is under 600 dp
  (`MainActivity.PHONE_MAX_DP`); tablets, large screens and the desktop interface still rotate and use the wide layout (the
  landscape CSS stays for them and for the laptop/phone B). Test: `tools/orientation_test.py`.

## 0.144 addendum 3 (2026-12-30)

- **The update line never says «Up to date» on silence** (owner, Phone C 0.138, task 2b66). A device that follows nobody
  has no target, so the card said «Up to date» although 0.144 existed; a device that had heard of no release at all said
  it too. The node now reports `newer` (newest known version above this app, whoever signed it), `known_n` and
  `up_to_date` (true only when some version is known and none is newer). The card says «Version 0.x is known, but nobody
  you follow checked it · open the details to pick it», «No release heard of yet, so this version cannot be compared» or,
  only on evidence, «Up to date». Test: `test_up_to_date_only_on_evidence_never_on_silence`, `tools/update_ui_test.py`.

## 0.144 addendum 2 (2026-12-30)

- **One hotspot name: «Passwort 48213977»** (owner 30.12.2026). Nothing in front of it, no device name: the Windows Mobile
  Hotspot is `Passwort dddddddd`, a phone without root opens the Wi-Fi Direct group `DIRECT-By-Passwort dddddddd` (27 of the
  32 bytes an SSID may have, so the digits are never cut off). The old `BYTE pw dddddddd` is still recognised
  (`HotspotManager.PW_NAME`, node `hotspot.PW_NAME`, `CNX.hotspotJoin`); a hotspot still running under it is reopened
  under the new name. Tests: `tools/hotspot/HotspotTest.java`, `tools/connect_test.js`, node `tests/test_hotspot.py`.

## 0.144 addendum (2026-12-30)

- **Older Android WebView draws the switches again** (Phone C, WebView 97 without `color-mix`): the fill tokens `--vaf`/`--vbf`
 and `--text2`/`--text3`/`--edge` are fixed colours there (`@supports not (color: color-mix(...))` in style.css), so switch
 tracks, active chips and the nav button have their fill and secondary text keeps its colour. Task 1b6a.

## 0.144 · amber text reads on light cards, the contrast audit lives in the repository (release watch run 9, task 2b39)

The status-dot amber (`--st-wait`) carried text and icons on light cards at 1.5-1.8:1: the Wallet's «Offline payments · not confirmed yet» amount and clock, the «offline» badge on History entries (white clock on amber) and the Relay card's «No round paid for n h» lines (2.9:1). New tokens `--warn` (amber words and icons, dark `#F5B83D`, light `#8A5A00`) and `--warn-fill` (`#9A6200` under a white icon) replace them; the status dots keep their colour. `tools/contrast_audit.py` is the audit of task 9ee0 as a repository tool with exit codes (`docs/TESTING.md`); measured after the fix on 29 screens: light 835 places, dark 837, 360 dp width 817, none below WCAG AA. No node code, no rule change (`byte-mesh/docs/STATUS.md`, 30.12.2026).

## 0.144 · rebase onto a pinned peer's checkpoint (task c95d)

New node config `trusted_checkpoint_peers` (list of node ids, empty by default): a node takes the NEWER checkpoint of such a peer without the committee check, also when it holds a checkpoint already. It lifts a node whose checkpoint the majority contradicts (30 December: the PC and the laptop lacked the money of two rounds and could not pass the places quorum of the entry point's checkpoint). No account or key is special in the protocol.

## 0.143 · a fork under a checkpoint heals, no more «No round paid» for 13 hours (task c95d)

On 29/30 December no round was certified from 23:13 to noon: round 208 had been certified twice (phone B alone, and the entry point with phone A), the entry point's checkpoint covered its version and never handed it over again, so the PC kept the weaker one; the ledgers then differed by one round's money, the PC could not cover phone A's newer stake statements, derived other stakes for every open round and refused every proposal («the proposer's inputs do not verify here (stakes)»). Now a node hands a new peer the last 96 certificates below its checkpoint once (the peer's fork choice ranks them as before), and a node keeps up to 8 waiting stake statements per account instead of only the newest. «100 % of all stakes» was no display fault: only one staker account exists in the network's ledgers.

## 0.142 · a phone alone on USB tethering finds its PC (release watch run 7, task 77c5)

Phone B shared its mobile data with the PC over the USB cable and ran as an island for a day, minting the round reward for itself: its only route was the tethering subnet (no default route), so the node found no own address, the Wi-Fi/cable scanner never started and no beacon socket was opened. Now `nearby.local_ips` lists every interface address, so the scanner starts on a device whose only network is the cable; beacons never go into a tunnel subnet. The PC side of a USB cable is its cable switch (Settings › Ways to connect › Cable, off by default while the PC has Wi-Fi). No network rule change, no reset (`byte-mesh/docs/STATUS.md`, 29.12.2026).

## 0.141 · beacon history once per peer: the 2.4 MB reconnect is gone (release watch run 6, task 9c92)

The node sent the beacon history of the last 288 rounds to every new link, also to a neighbour that had it already; on the phone on mobile data that was 2.4 MB in each direction per reconnect, every few minutes (measured with the traffic profile of 0.139). Now `Rounds.on_link` notes, per peer, the round up to which the history went over and a link that comes back gets only the rounds since; what arrives later travels live anyway. First daily data figure before the fix: about 400 MB/day for phone A's tunnel peer. Finding of the run: the node on phone A died in the background at 16:42 and was not restarted, the app is not on Android's battery-optimisation allow-list (next step of this angle). No network rule change, no reset (`byte-mesh/docs/STATUS.md`, 29.12.2026).

## 0.140 · divergence alarm over the fleet, certificate hand-over fixed, digest in every settled round (release watch run 5, task 0251)

`byte-mesh/tools/fleet/divergence.py` compares the round certificates of any set of nodes (data dir, ssh, a phone's diag log over adb, the API) and ends with an exit code: 0 agree, 2 divergence, 3 stall, 1 unreachable; one log line per run for the 7-day long run. Its first real run showed PC, laptop and entry-point server on one chain for all 161 certified rounds and the same ledger, phone B on an island chain of its own (alone on USB, 12 rounds certified with itself as the only relay), and 14 certificates the PC never got from the server because `Rounds.on_link` noted the hand-over to a returning peer before sending: fixed, the note follows every successful send. Every settled round event now ends with «· digest …» (and carries the full digest), so the logs of two devices compare round by round. No network rule change, no reset (`byte-mesh/docs/STATUS.md`, 29.12.2026).

## 0.139 · traffic profile per message type on every link (release watch run 4, task 3ca1)

Every link of the node now counts the bytes of whole frames per message type in both directions; the status API lists `bytes_out`, `bytes_in` and `traffic` (biggest types and «other») for every open link, so a phone on mobile data can show WHAT its links carry. Background: with the eco beat phone A still lost 8.7-16.2 % battery per hour, its link to the entry point fell every few minutes and every reconnect moved 2.4 MB each way (`byte-mesh/docs/STATUS.md`, 29.12.2026). Diagnostics only, no network rule change, no reset.

## 0.138 · every network parser fuzzed, 16 places hardened (release watch run 3, task e1f3)

New `tests/fuzz/` with a seeded generator and `tests/test_fuzz_parsers.py` (22 tests) drive every parser that takes bytes from the network (wire frames, handshake, codebook, gossip receipts/certificates/stakes/checkpoints, release manifests, names, SMS and stick seals, call frames, TPM proofs, meeting-point datagrams, attestation chains) with random and mutated input; closes checklist row R10. Found and fixed: one malformed receipt (a list as payer) from a neighbour aborted that neighbour's whole gossip page, honest receipts included; values nested thousands deep ended in a RecursionError (`canonical` now raises ValueError, stake statements keep only their signed fields); a checkpoint with `epoch: -inf` or `slashes: null`; a parity SMS frame shorter than a data segment; X25519 points of small order in the handshake and in seals; frames too short or not an object; `int(inf)` in meeting-point datagrams; call frames of the wrong length. No network rule change, no reset.

## 0.137 · first sync keeps every receipt (release watch run 2, task b19b)

A fresh node (first start, or a recovery with the words) took a neighbour's pages sorted by number across payers and could lose receipts for good (22 of 60 random worlds in the new property test, a neighbour never repeats a page); now the sender's record order is kept and only each payer's own receipts are ordered (`mesh/balance.py` `_page_order`, 0 of 60). New tests: money properties (sums, no double spend, any order with certificates) and recovery with the 12 words on a clean folder. No network rule change, no reset.

## 0.136 · attestation revocation list renewed (task 1b2f)

Google's list of revoked Android attestation keys renewed (1896 serials, nothing un-revoked); three doc statements corrected (privacy.py relay draw, REWARD.md §32b, ttest.py snapshot date). No network rule change, no reset.

## 0.135 · the phone's battery, part two: an internet link beats once in 25 s; the decentralisation audit (tasks 5ad1 + 93e2)

owner 27.12.2026 10:29: «the battery use is still horrible, it has to get much better». After 21c9 the Phone A phone still lost about 13 %/h (VPS 10:30: 2.9 kB/s in + 3.5 kB/s out on its tunnel,
1.1-1.4 kB frames). The bulk was the offers: every node sends its signed offer every 5 s and every neighbour passes each one on, so each link carried the whole map every 5 s, plus the heartbeat,
a list head every 20 s and a connection to 1.1.1.1 every 20 s: a frame every second or two, the LTE modem never slept.
Node (byte-mesh branch `akku2-5ad1`, `mesh/node.py`, `tests/test_akku_5ad1.py`, `tests/test_akku_5ad1_link.py`, `docs/NEARBY.md`): an eco link (internet way, or the neighbour said so) gets offers (the newest of each node), the list head
(every 50 s) and the sign of life as ONE burst every `ECO_S` = 25 s; the new `pace` message tells the neighbour the beat so its silence limit is 3 beats + 5 s (a neighbour without `pace` still gets the 0.134 rhythm);
offers live 100 s (`OFFER_LIFE_S`, was 60); the round-trip ping on an eco link every 5 min, the 1.1.1.1 check once a minute while the internet is up, the heartbeat loop sleeps 2 s when there is no LAN link.
Measured on two real nodes over an internet link (third node behind): 635 B/s with 0.134, 97 B/s now. Rounds, receipts and payments are untouched (they are sent when they happen).

Also in 0.135 (task 93e2, decentralisation audit, byte-mesh `docs/SECURITY-AUDIT-93E2.md`): a round body's relay traffic is checked symmetrically in the first laps (`SYMMETRIC_LAPS` 3), an invoice names a round near the current one only, a name reservation binds the reserving key's money, placed (chip) exits are drawn first, a ticket held since an earlier round cannot be left out. Together with 0.134's `akku-21c9` and the contrast fixes of `kontrast-9ee0` already in main.

## 0.134 · the empty restart: a relay short of BYTE says so by name, feed cards stay in their network, the Phone A phone's battery (tasks 383a + 21c9)

owner 27.12.2026 09:40: «Make a new start of the network again. Delete everything. No transactions, nothing, I want to do it myself.» Two findings on the way
(task 383a):
- **«Not enough balance» in the Browse page of the Phone A phone was the dial-in relay's balance, not the phone's.** The VPS relay (12 BYTE) refused at
  09:37-09:38 with «BYTE-Brook95: own balance does not cover the relaying» (its node log): a relay pays the next hop forward from its own balance before a
  page is fetched (no credit, byte-mesh `node._relay`), and the promise covers the largest allowed reply (1 MB). The phone's own balance was 29.9 EB. The
  browser showed the relay's sentence as a raw error under «Page not reachable», which read like the surfer's balance. Now: the node's error names the relay
  with both numbers («this relay holds 12.00 BYTE, N BYTE needed to pay the next hop forward; the asker's balance is not the issue»), `node.browse` retries
  with the small page (400 kB) on that error as it does for the own balance, and the browser (`ui/app.js` `pageError`) shows «A relay cannot pay this page
  forward» with the relay's sentence, never «Not enough BYTE for this page». A relay that starts at 0 (the rule since 21.12.: no gift) can relay only once
  it holds BYTE; the dial-in node on the VPS therefore needs BYTE from its owner before a phone on mobile data can surf through it.
- **«Garden World» pages nobody made this week** are the sample site `gartenwelt.byte` the PC node has hosted since 14.12. (two cards: Garden World and
  Gartenwelt), plus «Hotspot Garden» (phone A, 22.12.) and «Phone B Kompost Garten» (phone B, 22.12.) from the hotspot tests: Shares in `shares/items.json` of
  those devices, which every reset so far kept (keys, contacts and Shares were «the device's»), announced again on every link and read into every BYTE
  Search index. They were never booked in anybody's balance (the explorer of the rehearsal network: 60 transactions, all rule receipts). Now: the feed cards
  (`sh_karten`) are network-bound in byte-mesh (a device on another network cannot announce into this one), and a data dir that changes its network drops
  the feed cards and the BYTE Search index of the old one (own and saved Shares stay); the reset tool of the owner's devices deletes the Shares store, the
  search index, files and programs too (`reset_383a.py`). The sample sites were deleted on the PC and (12:05 UTC, over the USB serial shell) on phone B; phone A keeps its hotspot-test site until it is reached.
- Network: new rehearsal block (dress rehearsal 9, same nine rule tags as 0.133, start 27.12.2026 11:00 UTC), every device reset to an empty start: no
  Shares, no payments, no gifts, circulation 0 until the first round pays its chip places.

Also in this build (branch `akku-21c9`, task 21c9) · the Phone A phone's battery: internet links spare the radio

owner 27.12.2026: «the battery of the Phone A phone drops so fast». Measured: nights 3.5 %/h before BYTE ran on it (22.12.), 12-18 %/h since (27.12. 00:00-05:05: 99 -> 7 %, the phone shut down at 05:05 with an empty
battery and came back at 05:18). The VPS saw 15 kB/s both ways around the clock on its WireGuard link: a 48 kB throughput probe every 30 s per link and a heartbeat every 2 s kept the LTE modem awake (about 1.3 GB a day).
Node (byte-mesh branch `akku-21c9`, `mesh/node.py`, `tests/test_akku_21c9.py`, `docs/NEARBY.md`): a link over the internet (kind `internet`, or wifi dialed over a tunnel) pings every 5 s (`HEARTBEAT_INTERNET_S`, dead after 15 s
as before) and runs its 48 kB probe every 10 min (`MEASURE_BULK_INTERNET_S`); the small round-trip ping stays every 30 s. Compatible with older nodes (only what this node sends changes).

## 0.133 · the fine halving: 32 EB a round to start, exactly 1 YB after 17 months, then 1 EB a round for ever (tasks 2b49 + 8990)

**Also in 0.133 (task 0df5, dress rehearsal 8, the reset to zero):** the block of the network now carries all nine rules (`pay:traffic`, `fees:work` as well); the History of an old network leaves with it (`events.jsonl`, `earn_days.json` are network-bound in byte-mesh); the desktop shell and the Android runtime build link with the public link key (`PUBLIC_JOIN_KEY`, byte-mesh `mesh/network.py`) when there is no `.secret.json`, so a build from source joins the same network as everybody; the launch guides are in the main repository (`docs/JOIN.md`, `NETWORK-RULES.md`, `GENESIS-PROCEDURE.md`, `BUILD-FROM-SOURCE.md`, `NODE-OPERATION.md`, `FAQ.md`).

owner 26.12.2026 20:11 (final; it replaces a flat rule, a straight line, a 1-2-5 rule, a digit staircase and a halving with a 100 PB tail he chose earlier the same evening, none ever used by a
network). A network rule, not applied to any running network: byte-mesh `mesh/reward.py` reads the new tag `supply:halving:32EB/20000/1YB/1EB/1000s` from the genesis name (`units.SUPPLY_HALVING`, default of every
block cut from now on). Rounds last **1000 s** (600 s in every older network); an **era is 2×10^7 s = 20,000 rounds** (231 days); a round pays **32 EB, 16 EB, 8 EB** until the total minted is
**exactly 1 YB** (after 45,000 rounds = 17.1 months; a round that would pass the line is cut to the rest), then **1 EB a round for ever** (31.5 ZB a year, about 3 % of the circulation a year,
falling slowly), never 0, **no upper bound**. 80 % relays / 20 % stakers as before, whole units. 0.82 YB after one year, 1.02 after two, 1.27 after ten, 1.90 after thirty. It combines with the
tags `pay:traffic` and `fees:work`. The older tags (2^80/2^16 of 0.125-0.132, 2^82/2^16, legacy) stay valid, so a device still serves the network it was started with.
- App: the Explorer's «Max supply» says «none · 1 EB a round for ever» on a network with this rule (the node names `max_supply: null`; the tooltip carries the rule); the texts «every N minutes a round closes»
  (Explorer, Rounds chip, reward row) and the «every N min» of the Round-reward card on the Relay page read the round length from the node's status (`roundMinutes()` in `ui/unit.js`: 10 min at 600 s,
  17 min at 1000 s) instead of the fixed «10 minutes»; the amounts need no change (`fmtAmount` already counts up to YB). `tools/units_test.js` checks the steps 32 / 16 / 8 / 1 EB and 1 YB.
- Node: `mesh/reward.py`, `mesh/units.py`, `mesh/fairnet.py`, `mesh/balance.py` (no fixed cap: `reward.cap_at`), round length by rule, «a day of rounds» counters 86 instead of 144, `tests/test_halving_8990.py`;
  docs byte-mesh `docs/REWARD.md` §37 with the graphic `docs/issuance-halving-rule.png`, byte `docs/STATUS.md`, `docs/OWNER-ENTSCHEIDE.md`, `docs/START-RULE.md`.

## 0.132 · security audit of 26.12.2026: the owner's 24 decisions built (task 3812; the 29 fixes of task 6373 came with 0.131)

owner 26.12.2026 16:03 (a vulnerability analysis of the whole BYTE code) and 17:21 («yes, yes, yes, yes»: every recommendation
of the reviewer). Findings, fixes and decisions in byte-mesh `docs/SECURITY-AUDIT-6373.md` (section 2 now says what was
built for each decision). The node side of 0.132 (byte-mesh): symmetric body check in the first lap and the `commit:node`
tag for new blocks (B1/B5), certificates count for two hours and a certified slot is never re-certified (C1/C8), unbonding
from first sight (C4), stakes covered by certified money only (C5), free keys cannot flood stake statements (C6), the
checkpoint body is never cut (A3), first checkpoint on trust from own devices only (C3), web wallet receipts follow the
ledger's rules (A1), exit upstream budget and thread bounds (E7), handshakes and links bounded per IP (E6b), offline fees
need coverage (A6), pairing origin only on the own port (F8), linear route map and a byte bound (E4), program network calls
over the public-address check (F4), manifests rated per line (F5). The 29 small fixes of the audit itself (critical G1
reader-mode XSS, G2, G3, G8 in the app; 25 in the node) are in main since 0.131 (merged by task 4ce2); the four app ones:

- **Critical (G1):** in reader mode the page HTML went into the app's own document after a block-list filter;
  `<map>`/`<area href="javascript:...">` with `usemap`, `<base>`, `formaction`, `ping` survived it, and the GATEWAY picks
  the mode by its reply header. A bad gateway (any node that offers internet) ran script with the owner's rights (the
  12 words, signing, earnings, pay; on Android the `BYTEHost` bridge). `ui/app.js sanitize` is an ALLOW list now:
  `alt title colspan rowspan lang dir width height`, `href` only on `<a>` (rewritten), `src` only on data: pictures.
- **High (G2), Android:** `shouldOverrideUrlLoading` keeps the WebView on `app.byte.invalid`; any other top-level
  navigation is refused (a foreign page would get the bridge with the owner's token). `setAllowFileAccess(false)`.
- **Medium (G3), desktop:** `with_navigation_handler` keeps the window on the own local service (no foreign page in the
  BYTE window); `/_instance/show` refuses a request with an `Origin` header (a browser page could raise the window).
- **Low (G8):** the session token leaves the address (`?t=`) right after start (`history.replaceState`).
- Checked: `node --check`, javac 17 against android-34, `cargo check`.

The owner's decisions on the app shells (task 3812):
- **Medium (G4), Android (task 3812):** the dialog for a `mesh_token` start extra names who asks: the calling app's label and
  package (`MainActivity.callerName`, referrer / calling package) or «the shell (adb)» for `am start` over USB debugging, in
  English, with «That app would then own the node of this phone» for an app; dismissing refuses. The adb way of the device
  tests still works.
- **Medium (G5), Android (task 3812):** the file-triggered screen dump of the diagnosis folder (`shot.request` → `shot.png`,
  `text.txt`) runs only while USB debugging is on in the phone's developer settings (`Diag.adbOn`); otherwise the request
  file is deleted and `shot.json` / `text.txt` say «debugging off». The passive files (app/node/search/page.json) stay, the
  folder stays on the shared storage (the owner's tools read it over Termux without root).
- **Low (G6), Android (task 3812):** WebView remote debugging no longer follows the phone's ADB switch: a release build opens
  it only with the new setting Settings › Advanced (expert mode) › «Developer: WebView debugging» (`S.settings.webdebug`,
  default off, `BYTEHost.setWebDebug` → `WebView.setWebContentsDebuggingEnabled`; the shell keeps the value in its
  preferences so it holds before the page loads). A debuggable build is always open. Desktop: the shell never opens CDP by
  itself; port 9230 comes from `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` set by the owner's installer script, unchanged.
- **Info (G7), desktop (task 3812):** the shell's copy of the node token is wrapped for this device like the 12 words:
  `<profile>/mesh-token.bin` (`secret::seal`: DPAPI on Windows, the sealed device-secret box on Linux/macOS) instead of the
  clear `mesh-token.txt`; an old clear file is taken over once (read, wrapped, read back, then deleted). The token still
  stands in clear in `node/config.json` (the node reads it from there); tools that read `mesh-token.txt` (`tools/profiles_test.py`,
  the owner's PC tooling) read `node/config.json` → `token` now.
- **Info (G9), both shells (task 3812):** the unused direct page fetch over the device's own internet is gone
  (`/host/fetch` and `fn fetch`/`url_decode` in `main.rs`, `BYTEHost.fetch` in `MainActivity.java`, the fallback in
  `ui/core.js Mesh.load`): the browser loads through a BYTE gateway only (`docs/HOSTING.md`).
- **Info (D5), app + node (task 3812):** a scanned, pasted or tapped `byte-own` invitation no longer joins at once. The Add
  device page first asks «Join the devices of <name> (<short id>)?» with one sentence on what the join shares (chat, contacts,
  first checkpoint; that device can add or remove your devices) and Join / Cancel. The name comes from the new node call
  `POST /api/own/preview {text}` (byte-mesh, owner only: reads the invitation without joining; the neighbour's real name when
  known, else its anonymous BYTE name; a short code says only how many neighbours would be asked). The `byte://own` link
  (`INV.open`) uses the same card instead of the browser `confirm` of dc24. byte-mesh `tests/test_own_devices.py` +1 (13/13).
- Checked (task 3812): javac 17 against android-34, `cargo check` + `cargo test node_run::tests` (3/3, the token test),
  `node --check ui/*.js`, all `tools/*_test.js`, byte-mesh `test_own*.py` 13/13 and `test_security_6373.py` 19/19.
## 0.132 (branch `gebuehren-a-e5bb`, not built yet) · fees by work, apart from the issuance (task e5bb)

owner 26.12.2026 18:23: «Yes to variant A» for the fees (byte `docs/FEES-VARIANTS.md`). Node rule, tag `fees:work` (byte-mesh
`docs/REWARD.md` §36, branch `gebuehren-a-e5bb`, built together with `pay:traffic` of task b4d1 and in line with the flat 1 YB
rule of task 2b49): the fees of a round are paid apart from the issuance, 20 % to the stakers by stake and 80 % to the relays by
the work the network receipted (wage tickets, with `pay:traffic` the receipted traffic), no free place lot for fees; a round
without work gives the relay fees to the stakers. **App: no code change.** The «Issuance» and «Fees» lines of the branch
`split-e5bb` (below) show the fee receipts of such a network exactly (the node sends the exact amount instead of the share
estimate); an older node and every network without the tag stay as they are. Not in any network, no reset.

## 0.132 (branch `split-e5bb`, not built yet) · the round reward told apart in Issuance and Fees (task e5bb)

owner 26.12.2026 17:50: the part of a round reward that is NEW BYTE (the issuance of the network rule `supply:…`) and the
part that comes from FEES (name fees, network fees that the rule account pays out again with the next round) were one
number everywhere. A round pays out one pot, so every receipt is the same share of both; the node derives the split from the
receipt's chip (byte-mesh `reward.fee_part`, `docs/REWARD.md` §33; no new field, no consensus change, old receipts without
`fees` are all issuance). The app shows two named pieces, «Issuance» and «Fees», wherever the node tells (an older node sends
no split and the app guesses nothing):
- Relay page «Earned from» and History «Where your balance comes from» (`earnings.js`): under Relay reward and Staking reward
  a line `Issuance X  Fees Y`, the exact value on a tap.
- History rows (`history.js`): each stored round row carries its fee part; the opened row lists Issuance and Fees of that
  share and of both shares of the day, every round line names its fees, a collapsed row ends with `· fees X` when there are
  some. A day that mixes a round of an older node says nothing about fees.
- Wallet · Staking card (`stake.js`): `Issuance X  Fees Y` under «earned by staking». Old Payout origins (`payout.js`): two
  «of which» rows.
- Explorer (`explorer-tabs.js`): the round sheet and a reward receipt show Issuance and Fees apart.
Tests: `tools/earnings_test.js`, `tools/history_test.js` (case e5bb) green.
## Unreleased · 0.132 (built, NOT applied): the relay pot by receipted traffic, tag `pay:traffic` (task b4d1)

owner 26.12.2026 17:56: the round reward no longer goes to a chip place by lot; every round it is split between all taking-part
relays by what they forwarded for others and had receipted (data that did not run over relays is no traffic). Node only
(byte-mesh `lottery.traffic_by_account`, round body `traffic`, `fairnet.make(pay="traffic")`, `--pay traffic`), no app code, no
text of the app changed yet. Only a network whose genesis name carries `pay:traffic` follows it; every network made before,
also the bundled main network, derives as before. Not a default and not applied: a lab network with it must run first.
A round without traffic splits the relay pot equally between the chip places. Known limit and the proposed next step (route
draw by lot, speed class by measured receipts): byte-mesh `docs/REWARD.md` §32.

## 0.131 · two islands end on one certificate; a place takes part only with the relay switch on (task 4ce2)

owner 26.12.2026 13:50 («0 in the wallets»), 14:23 («richtig richtig»), 17:44 («except on the PC all show 0»). Node only
(byte-mesh `mesh/rounds.py`), no app code: when two chip places certified one round alone (cut off from each other, as the PC
and phone A at the start of the network of 17:00) and their certificates meet, every node now keeps the same one (more
places that signed, then the smaller digest) instead of its own for good; the loser's reward leaves its ledger. The Notebook's
node sat out rounds 0-3 because a fresh node starts with «Relay for others» off and sends no beacon without it (documented,
NETWORK.md §6; switched on over its API). Devices without a verified chip (laptop, VPS, phone B) show 0 BYTE by the rule:
one verified chip = one place; they earn relay and gateway fees. `tests/test_islands_4ce2.py` 3/3.

## unreleased (branch `kontrast-9ee0`) · readable text: 4.5:1 on the glass, light and dark (task 9ee0)

owner 26.12.2026 17:49: «Relay reward» in the Round-reward window was so pale it could hardly be read. Cause: the amount and
the green words used the mint `--current` (1.5:1 on the light glass), the grey helper texts `--text3` were ink at 42 % (3:1),
and white text sat on the light-teal end of the filled gradient (2.4-2.9:1). Measured with a script that renders every page,
hides the text, takes the real glass behind each word and computes WCAG contrast (light and dark, desktop and phone width):
130 places under 4.5:1 (light) and 141 (dark) before, 0 after (what is left sits behind a sheet's dimming layer).
- Tokens (`ui/style.css`): `--text2` 66 → 74 % (dark 78 %), `--text3` 42 → 64 % (dark 62 %); `--pos` = green for «in» amounts and
  online words (light `#0B7A44`, dark the mint); `--vat` = accent for small text/icons; `--vaf`/`--vbf` = the filled-glass
  gradient ends, darker so white text on chips, toggles, the Connect ball and the nav keep 4.5:1.
- Places: Explorer amounts + row names, History in/out/wait colours, Where-your-balance-comes-from numbers, Relay/Own devices
  «Reachable now», chips and tabs «on», the unread badge (`#c91d45`), the gloss spot under white text on the Connect ball and
  the green status ball, disabled buttons (Lock 0 B, hosting go, pager: dimmed but 3:1+, no longer a ghost).
- Design unchanged: glass, round, same layout; the filled gradients are a deeper teal.
- Tool: `assistant/state/tmp/kontrast/audit.py` (not in Git) next to `tools/byte_ui_probe.py`. Unbuilt, nothing on a device.

## 0.130 · rounds in the Explorer: BYTE has no blocks, a settled round takes their place (task 6329)

owner 26.12.2026 15:15 («Find out why there are no blocks in BYTE»). There are none by design: the ledger is a list
of signed receipts, and every 10 minutes a ROUND closes (byte-mesh `mesh/rounds.py`), certified by its chip places and minted
the same on every device; a settled round is what a chain would show as a block. The app hid exactly that: the node's
«round» events (`Round 66 settled (certified): …`) were not in the Explorer's events filter, so the Events tab showed
links and reconciliations but never a round, while the Start card promised «Blocks, payments and devices».
- Explorer › Events lists the rounds of the rule (settled, empty, dead, stuck, replaced; not the repeated «no certificate
  yet» waiting lines) with a clock icon; the chip «Rounds» shows only them, a tap shows the round number and how it was settled.
  The node always sends the 20 newest rounds besides the 40 newest events, so a phone that connects and disconnects all
  the time cannot push the rounds out of the list. Rounds of an earlier network (the device's log survives a restart from
  zero, 26.12.2026: rounds 74-76 of the old block stood next to «round 0 runs») are left out.
- Explorer › Overview: row «Rounds» (how many are settled, which round runs, when the next closes, open ones) from the node's
  status; before round 0 it says when the network starts.
- Start card: «Rounds, payments and devices of the network».
- byte-mesh `mesh/explorer.py`: `round` in the events filter (`shown`), fields `round` and `how`; `docs/EXPLORER.md`; test
  `tests/test_explorer.py` 7/7. Checked against the PC's real log of 26.12. (2343 round events, 408 settled rounds).

## 0.129 · the Notebook TPM is a chip place; new block as a start rehearsal; the wallets were right (task 4ce2)

owner 26.12.2026 13:50 («on all devices I see 0 in the wallets»), 14:23 («right, really right, once and for all»),
14:25 (every device with a real security chip must count as a place), 15:03 (yes to a restart from zero as a start test).

- **What the wallets really showed (checked on the devices, nothing changed in the display):** the PC's app showed 840.2 PB
  (window capture at 14:4x), its node 828114186436020984.67 BYTE after rounds 0-70 of block 206b901a; phone A's app showed
  «42.31 PB earned today · incl. relay reward» once in front (its node had minted its half of rounds 66-70); the laptop,
  the VPS, phone B and the Notebook showed 0 because they hold no place (no TPM, unlocked bootloader, AK not enrolled), and
  phone A showed 0 until 13:43 because it joined the new network at 13:13 (first half round 13:43). `tools/units_test.js`
  now renders exactly these numbers (text twins, raw unit digits, a JSON Number beyond 2^53) and fails if any comes out as 0.
- **Third chip place (node):** the Notebook's Nuvoton TPM 2.0 is enrolled by credential activation on the device itself
  (byte-mesh `tools/tpm_helper/enrol_ak.py`, `mesh/roots/tpm_aks.json`, `tests/test_tpm_aks.py`); phones with an unlocked
  bootloader (phone B, the custom-ROM phone) stay without a place, the chip itself reports them as unverified.
- **New block Vor-Start-Netz 9** `2ab016bf…`, start 2026-12-26T16:00:00Z (17:00 local), all six main-network tags: the
  network starts again from zero with three chip places as a rehearsal of the real start. The reward rule is unchanged:
  with `lot:place` every chip place on the closing list earns the same share each round; the commit-reveal seed of the
  chips decides only which account of a place takes part, the ticket draws and the proposer order (byte-mesh
  `docs/NETWORK.md`, new: the whole network in plain words with a picture).
- Same build for app and node: byte-app + byte-mesh, version from `mesh/update.py`.

## 0.128 · one device never fixes the ledger alone; every relaying device is a relay; new block (task fed9)

owner 25.12.2026 23:59 (screenshot of phone A «Only 1 of 3 relays reachable»): «what is still missing is that all relays
are recognised and used at random. You can set the chain to zero and restart it. Then the treasury should be right again. Solve
the problem of why there was a conflict at all.»

- **Why the ledgers split (node):** phone A, cut off for a few hours on 25.12., held 96 % of the stake in its own view and
  certified checkpoints **alone** (with the money it had minted alone inside, and again at 00:01 inside the running
  network); the PC never passed them. Both then refused every round body as «stakes», nobody was paid since round 449.
  Now a checkpoint needs more than 2/3 of the stake **and** two thirds of the chip places seen in the last day
  (`notary.CheckpointCommittee`), and a round without a place is not handed to the stakers while places are remembered
  (byte-mesh docs/REWARD.md §30, `tests/test_island_checkpoint_fed9.py`).
- **Relays (owner 16.12.2026 13:52 «Any device may relay», 25.12. 23:59):** every device that relays is drawn
  for the chain, chip or not, at random, each once; the verified chip decides the round reward only. The sheet says
  «Only N other devices relay for others in this network right now» instead of the chip sentence; My devices: «No
  verified chip · relays and earns fees, no round reward».
- **New block:** the network is Vor-Start-Netz 8 (`206b901a…`, 26.12.2026 01:20 UTC, 2^80 units a round, eight decimals,
  stake:live). Every device moves the old network's data to `networks/` by itself; keys, contacts and devices stay.
- Also in this build: Bing asked once more when it says «no results», every desktop node listens for neighbours
  (branch relay-2e51, below).

## 0.127 · no row is called «Round reward» any more: Relay reward and Staking reward, every round listed (task d441)

owner 25.12.2026 23:54, screenshot of the phone A's History (0.123/0.124): «Staking reward +341.98 EB» (33 rounds) next to «Round reward +620 EB» (30 rounds), «that makes no sense: with the round rewards it is not clear what was for staking and what was for relaying». The rule is unchanged (15.12.2026 19:47 + 21.12.2026 22:41: 80 % of every round reward in equal parts to the verified chip places on the closing list, 20 % to the stakers by stake; byte-mesh `mesh/reward.py`). **History:** the round reward comes as two rows that say what they are, **«Relay reward · 80 % relay share · N rounds · X a round»** and **«Staking reward · 20 % staking share · N rounds · Y a round»** (a single round: «80 % relay share · round N»; the share comes first because a phone cuts the line after about 30 letters, and no badge repeats the title); opened, each row explains its share in one sentence, says **«Round reward today: relay X + staking Y = Z»** (the sums per kind of the day, the same line in both rows) and lists **every round on its own line** («Round 447 · 14:20 · +20 EB», scrolling after about ten; before: the row's own name eight times and «+25 more»). Rows stored by 0.106–0.124 get their round number from their text, a row that still held both shares in one amount is split once (`HSNET.fix`). The same words everywhere: «Earned from» and «Where your balance comes from» rows «Relay reward» / «Staking reward», the History badges, the Explorer's receipt labels («Relay reward · 80 % of the round reward», «Staking reward · 20 % of the round reward»), the Home relay card «incl. relay reward». Tests: `tools/history_test.js` (two new: the opened rows, the migration), `tools/earnings_test.js`. Carries 0.125 (task 0a10). 0.127 is the second build of the same night: 0.126 (00:10, twenty minutes on the PC, the laptop, the dial-in server and phone B) had the share at the END of the line and a badge that repeated the title, and the real screenshot of the PC app at phone width showed «Relay reward · 133 rounds · about 2…»: the share was cut off. Now the share comes first and no badge repeats the title.

## 0.125 · the round reward is 2^80 units, a rule of the network «supply:2^80/2^16» (task 0a10)

owner 25.12.2026 23:11–23:29: the reward of a round should be a round figure instead of 2^82 units; final word 23:29: **exactly
2^80 smallest units a round** (about 12.09 PB at eight decimals), the round stays 10 minutes, halved every 65,536 rounds
(455 days) by an integer shift, so 80 exact halvings down to one unit (main payout about 10 years: 40 % after one year, 89 % after four, 99.6 % after ten, then a very long tail of minimal remainders down to the last unit after about 101 years), total **2^16 × (2^81 − 1)
= 2^97 − 2^16 units ≈ 1.585 ZB**; a day mints 1.74 EB, the first year 635 EB (40.1 %), ten years 99.6 %. New tag in the
genesis name (byte-mesh `docs/REWARD.md` §29, `docs/UNITS.md`), the default of every block cut since 0.125; the tag
`supply:2^82/2^16` of 0.122–0.124 stays valid (a quarter less now), a network without a tag keeps 50 EB / 210,000 / 21 YB. No
running network changes (generalprobe 7 has no tag); the app itself is untouched: it shows whatever `max_supply` the node names
(«Max supply 1.58 ZB» on a new block). `tools/units_test.js` checks the new total and the new round reward.

## 0.124 · every History row says what it is; My devices says chip / no chip and «not one wallet» (task 16d3)

owner 25.12.2026 22:35 at the PC: «the PC seems to get everything», «is Round reward always from the relay?», «always only
1 relay although six devices are connected», «is the group My devices one shared wallet?». **Findings, no money rule touched:**
the round reward is split as decided (21.12.2026 22:41, `lot:place`): 80 % in equal shares to the verified chip places on the
closing list of the round, 20 % to the stakers by stake; the PC took the whole 80 % from 16:04 to 22:58 because the phone A
(the second chip place) had rebooted at 18:12 and neither its tunnel nor BYTE came back, so the PC was the only chip place on
the list (VPS log: «5 relay(s) on the closing list, 3 reward receipt(s)» = PC relay + two staking shares); the phone A still took
the larger part of every round through its stake (9.62 EB of 10 EB). Devices without a verified chip (the laptop, phone B, the
Linux phone, the dial-in server) never get a place or the round reward (owner 16.12.2026 13:52) and are never drawn as relays
(22.12.2026 17:58): two chip places in the network = at most 1 relay for a chip device, whatever My devices lists as reachable.
**App:** History rows read «Round reward · round N · your chip place's share of the relay pot (80 %)», «Staking reward · round N ·
your share of the stakers' 20 %», «Relay fee · data carried for X», «Relay fees paid»; a day bundle says how many rounds and what
one round brought («12 rounds · 4.04 EB a round»); the Wallet's Staking card shows the sum, today and the last settled round
(node `rounds.last_paid[].roles`); the Home card «Relay for others» says «incl. round reward» when its number holds it; the
«Round reward» row of «Earned from» says «no verified chip on this device · no relay place, no round reward» where that is
the reason; My devices says per device «Verified chip · can be drawn as a relay, gets the round reward» or «No verified chip ·
carries data and earns relay fees, no relay place, no round reward» (node `/api/own devices[].chip`), and the card reads
**«Not one wallet: every device keeps its own key, balance and stake. The group shares trust, never money»** (`shared_money:
false`; it said «Your devices, one wallet» and «Wallet of this group» before, which read like shared money; the ledger shows
seven separate balances). Tests: `tools/history_test.js`, `tools/earnings_test.js`, byte-mesh `tests/test_lohn_16d3.py`.

## 0.123 · audit of the core: two critical money holes closed, consensus made live, 45 findings (task dc24)

owner 25.12.2026: «The blockchain, the base and the core must be checked once more for logic errors, weaknesses and bugs.» Six read-only reviewers over the ledger, rounds, payments, keys/link/core API, attestation/names/updates and the wallet,
then five repair branches, 73 new tests (`byte-mesh/tests/test_audit_dc24_*.py`), all red before the fix. **Critical, closed:**
(1) the `context` of a TPM-purse payment carried round-reward receipts to the victim's ledger unfiltered: anybody could replay a
public receipt of the PC's purse with invented reward receipts and the victim booked them as secure money (50 receipts → 2000 EB;
the ledger now refuses every rule receipt that did not come from its own derivation); (2) a chained name record with an embedded
self-signed fee was certified without commit and without money (every wished name free, no fee into the round reward, reveal
front-running; chained records now pay only with the certificate). **High, closed:** a proposer that collected the binding votes and
kept silent stalled a round until the checkpoint floor (every place now assembles the certificate itself, locked places ask again in
their slot; REWARD §24 items 2 and 4 done: two full certificates are ranked alike everywhere, a commitment 5 s late is still heard);
a slashed staker could unlock its stake; an honest confirmer could be pushed into a double-vote proof; a full fraud-proof store
(1024) switched blocking off; receipts had no size bound (32 KB references were immune to proofs); relay credit was only bounded by
`max_unpaid` 10^9 BYTE (a relay now refuses after 60 s of unpaid invoice, default 10^8); hosted destinations never checked the
promised price (content for free); the offer's `account` was unsigned, so any chipless node could pose as a chip relay (now
`account_sig`; nodes without it are no chip-relay candidates until updated); a stranger's `upd_get` made a node buy a release over
paid relays; `identity.members_of` still used «any member adds/revokes» for third parties (a revoked phone could lend the identity to
a thief; now founder-only everywhere); a payment debited but not delivered came back as an `error` (the app said «nothing booked»,
History empty, a second tap paid twice; now booked as an offline payment, answer `head.reason "unsent"`, no `error`); the name
price doubled to the whole day's pot on every node that adopted a checkpoint (the wage table now survives checkpoints);
future-dated name records were certified. **App (the only UI changes):** a `byte://own/…` link asks before joining a device group
(chats, contacts and identity would have gone to the inviter's group without a word), and staking «100 %» takes the node's exact
`available_text` above 2^53 (`node tools/stake_test.js` 9 ok). Medium and low findings, the ones left as recommendations (flat price
for any small packet, hub claims from the LAN, gateway upstream, refused payments shown as «sent», FLAG_SECURE for the words, restore
inside a device group) and everything checked and found correct: maintainer's report of 25.12.2026 (task dc24), byte-mesh
`docs/REWARD.md` §27–§28, `docs/NOTARY.md`, `docs/PRICING.md`, `docs/PRIVACY.md`, `docs/CORE-API.md`, `docs/IDENTITY.md`. No money
rule changed; network id unchanged.
## 0.122 · eight decimals and the power-of-two issuance as rules of the network (task 44bc)

owner 25.12.2026 14:27 «Ok make it 8 digits», 14:49–14:51: halving about yearly, start reward and interval as powers of two, the
total free. Two new tags in the genesis name (byte-mesh `docs/UNITS.md`, `docs/REWARD.md` §26): **`units:8`** = 1 BYTE =
100,000,000 units (like satoshi and bitcoin), **`supply:2^82/2^16`** = 2^82 units ≈ 48 PB a round, halved every 65,536 rounds
(455 days), total ≈ 6.338 ZB, every halving exact. A network made before keeps its rules (100 units per BYTE, 50 EB / 210,000 /
21 YB): the node reads the rules of its block, nodes of any version count the same on one network.

- **The app takes the unit from the node** (`/api/status` `unit`: `UNIT.apply` in `ui/unit.js`, on every status in `core.js`,
  remembered for the next start). Amounts still read in byte units (B, kB … YB); below 1 kB every decimal that is not zero
  shows («0.00000001 B»), from 1 kB on at most two. Typed amounts become a digit string above 2^53 (Send sheet `exact`), the
  node reads both; the friend-request presets (1 MB … 1 GB) and «At least 1 B» follow the unit. `tools/units_test.js`: 123
  checks under both rules; `tools/earnings_test.js` pins the legacy unit for its old numbers.
- Nothing else of the surface changes; the Explorer shows «Max supply 6.33 ZB» on a new network and the old 21 YB on an old one.
## next build · the own hotspot never takes another hotspot's address (task 1f9e)

Follow-up to 0.120 on phone A (25.12.2026 16:01): the app was restarted into its rooted soft AP while the Wi-Fi Direct
group of the run before still held 192.168.49.1 (Android keeps a group owner alive when the app dies). `apAddress()`
returned the first hotspot-like interface with an address, so BYTE-Mesh-6ABD was announced at 192.168.49.1, the node
answered «No own-hotspot address on this device», and the welcome page and the captive portal stayed off until the next
restart (`/api/hotspot` welcome on=false, measured). Now the address is read for our own kind only: `apAddress(true)` the
group (p2p-wlan0-0 / p2p0), `apAddress(false)` the soft AP or LocalOnlyHotspot (ap0 / swlan0 / softap0 / wlan1), and the
watch in `tick()` asks whether OUR address is still there (`hasAddress`) instead of whether any hotspot interface exists,
so a lost address re-opens the hotspot within two ticks as 0.114 meant it. `python tools/hotspot_test.py` 53 checks
(4 new). Unbuilt: the next build carries it (version number given then). Still open from 0.120: a real guest joining the
group (phone B's attempt left phone B on another Wi-Fi), phone E (Phone A) only after the owner's tap.

## 0.121 · Browse without any edge at the top, no dead strip under the status bar on Android (task aee6)

owner 25.12.2026 14:31 from phone E: «In the Wallet tab there is a strange transition at the top that the others do not have»,
then «Make that better». The pictures were the Browse page; 0.119 had softened the band behind the sticky search field,
but measured on phone A (0.120, 15:40) the band still began 24 px under the top edge: a hard line between the colour veil
above and the dimmed band below. Three ways were photographed on phone A (band to the edge / no band / the field scrolls
away) and the first one is built: the band reaches the top edge of the page (`.fd-top::before`, top at `-10px - --sat`)
and fades only at its bottom, so Browse begins like Chat and Wallet, and the result rows still pass dimmed and blurred
under the field. **Android inset:** the frame around the WebView (MainActivity) already keeps status bar, cutout and keyboard
out, yet the WebView reported the display cutout as `env(safe-area-inset-top)` (28 px on phone A) = a dead strip at the top
of every main page and the Home head. All insets are now the variables `--sat` / `--sab` (`style.css`), and `index.html`
sets both to 0 when the page runs in the Android app (`window.BYTEHost`); the web app on an iPhone keeps the browser's
values. Measured on phone A: Browse field at 12 px instead of 40, Chat card and Home head 28 px higher. No money rule
touched, nothing online.

## 0.120 · the password in the hotspot name on a phone without root (task 5b74)

owner 25.12.2026 13:21 from phone E («AndroidShare_8846»): «put the password into the name». A phone without root may not name a
hotspot, but it may own a **Wi-Fi Direct group** with a chosen name and passphrase (Android 10+), and every phone and
laptop joins a group owner like an ordinary WPA2 Wi-Fi. So the own hotspot of a phone without root is now
`DIRECT-By-BYTE pw 48213977` (Android demands the `DIRECT-xy` start; the eight digits are the password, the same digits a
Windows PC puts in its `BYTE pw …` name), on 2.4 GHz, address 192.168.49.1, no NAT: guests never get the phone's internet,
and the BYTE page waits at `http://192.168.49.1:8480/` (no captive portal without root, the block says the address). When
the group cannot be made, the LocalOnlyHotspot with its random name comes as before. The app watches the group like the
rooted soft AP and opens it again when Android drops it. **Next to a Wi-Fi the phone is on, the random-name hotspot stays
the way** (measured on phone A: the group owner beside the station link made the phone's own Wi-Fi stutter, 30 s gaps
every two minutes, the LocalOnlyHotspot beside it did not): the named group comes on mobile data or without any
network, which is where guests meet a phone anyway. A group left by a killed app is removed at the next start. Every reader of names (`HotspotManager.pwInName`, node
`hotspot.pw_in_name`, `CNX.hotspotJoin`) finds «BYTE pw dddddddd» anywhere in a name. Pref `hotspot.host` =
auto | root | p2p | lohs forces a way (tests). `python tools/hotspot_test.py` 49 checks, `node tools/connect_test.js` 45 ok,
byte-mesh `tests/test_hotspot.py` 51. The 12.12. decision «no Wi-Fi Direct» stays for BYTE links: no pairing, a guest
joins like any Wi-Fi.
## 0.119 · a slim browser bar, pages scaled to fit, Browse without the dark band (task 0b7f)

owner 25.12.2026 14:31, two screenshots from phone E (Browse against Chat): «In the Wallet tab there is a strange
transition at the top that the others do not have.» The pictures show the Browse page: a darker bar above the search field that the
other main pages do not have. It was the ground-coloured band behind the sticky field (`.fd-top::before`, 92 % ground, a
hard edge at 72 %), which stood out as soon as the head above it was gone (0.117), because the page behind carries the colour
veils. The band is now mostly blur (40 % ground, fading from 60 %), so the veils show through like on every other main page;
the rows under the field are still dimmed and blurred while the results scroll. Pictures before/after in the internal test
notes (`band_before_mesh.png`, `band_after_mesh.png`).

- **The browser bar like a mobile browser** (owner 14:38, three screenshots of swapmesports on phone E, «Make that better»:
  the chips BYTE, cost, relays, Desktop and Reader overlapped under the address bar and were cut, the bar was high and
  restless, the page wider than the screen). Now ONE row: back · address · reload · a three-dot menu; under it one small
  line of facts that never wraps or overlaps (gateway · cost · relays; size and seconds on wider screens); Forward, Reader /
  Full page and Desktop / Phone layout sit in the menu (`FD.menu`, the `fd-sheet`). The chrome is 73 px instead of 130, the
  page takes the rest.
- **Pages scaled to fit.** A page without a phone viewport meta is a desktop page (`WEB.desktop`): the frame lays it out
  800 px wide and shows it scaled down by itself, like a mobile browser's 980 px fallback; a page with `width=device-width`
  stays in its phone layout. The owner's choice in the menu («Desktop layout» / «Phone layout») overrides it; «Layout by the
  page» gives it back (`S.settings.pageWide` unset = by the page, `FD.wideNow`). Playwright 360×740: desktop page
  `wide: true`, phone page `wide: false`, bar 42 px, facts 27 px, frame 666 px, no overflow in the facts line
  (`chrome_desktop.png`, `chrome_menu.png`, `chrome_phone.png`).

### in 0.128 (branch relay-2e51, task 2e51) · Bing asked twice, every desktop node listens

owner 25.12.2026 14:29 on the road, phone E over 4G: «It still says only 1 relay available. Are the phones, PC,
laptop and notebook not connected?» The count is the chip rule, not a bug: the network has two verified chip places (PC, phone
E), so phone E draws exactly one relay (the PC); laptop, phone A, phone B and the dial-in node have no chip (they carry and
serve as gateways, they are never counted), the Notebook and the tethering phone are offline. What WAS a fault: the search
came back «No results from Bing» because Bing answers a cookieless desktop browser with its own «There are no results» page
about every fourth time and the gateway (phone B) passed that on; the gateway now fetches Bing's page once more when it is
that page (never a third time, `asked_twice`, an honest note when both are empty), and DuckDuckGo's challenge page is named
as a captcha. Found on the way: the desktop shell never wrote `listen` into the node config, so the PC node accepted no
neighbour on 8481 and sent no nearby beacon since its first install; the laptop reached it only over the p2p internet path
that dropped every few minutes. The node now adds the listener itself when the key is missing (byte-mesh `node.ensure_listen`,
`docs/INTERNET-P2P.md`). No app change, no money rule touched.

## 0.117 · a tidy-up of every screen: no head on the main pages, one place per function, one line per row (task 0b7f)

owner 25.12.2026 13:29, on the road: «The app is not tidy enough yet» (the Gateway-fee sheet mixed the own
surfing with relaying, «never a loss», the head), then «he may rearrange everything and do it differently». A walk through every
page and sheet at 360 dp (40 pictures before and after, light and dark). The five areas stay; what changed is where things
stand and how much they say. No money rule, no new function, nothing lost.

- **Relay page.** The chip line («No chip to verify here · fees per byte yes · round reward only with a verified chip») is
  one small row inside the earnings card, not a card of its own between the earnings and the switch. The sentences under
  «What runs through you» are one line each («Others also reach the internet through you · websites see your address»).
- **One place per function.** The @name row left the Wallet (it stood in the Wallet, on My profile and on My names); the
  short address `…id.byte` stands on My names only (it stood on My profile too); the second fee sentence on My names is
  gone; Ways to connect has no second entry to the Relay page (its place is the Home card); Settings › My devices opens the
  devices page itself (no stop with two rows); the Home card «Internet over BYTE» has the same arrow as the Relay card and
  says «On · websites see the gateway, never you» instead of repeating its chip.
- **Less text.** Staking: two short lines («Needs at least 1 B of secure balance», «Lock BYTE · you confirm payments and
  earn every round · unlocking takes 21 days»); Privacy: no badge repeating the chosen card, one line instead of the
  paragraph (the red «only 0 relays in reach» stays); friend requests: one exact value; Browse empty page: one line; My
  devices: one line; Updates: the first-start question in one line; «Choose your own name»: one line.
- **Rows that fit a phone.** Light / Dark and Battery saver: the chips stand under their label instead of squeezing a
  sentence into a 90 px column; Publish: «Build it → Drop it in → yourname / .byte» (the name no longer breaks mid-word),
  the site card stacks its three buttons over the text on a phone; the «switched off on the device» hint no longer appears
  under an unplugged cable.
- **No head on the main pages** (owner 14:04, Browse on phone E: «It is still just as tall, and is it needed
  at the top at all when we have the menu at the bottom?»). Home, Chat, Browse, Wallet and Settings start with their content (the Browse
  field is the first thing); the bar below names the page. Every other page keeps one slim row: the back glass and the title.
  The desktop's profile pill left the head too; the switcher is a row «Profiles» in Settings under «Me» (`Profiles.rowHtml`).
- **Browse = search and view only** (owner 14:05: «Get found is another example of things in the wrong place»). The
  chips «Publish» and «Get found» left the Browse page: «Get found» is a row on the Publish page under the name card
  (`#ho-found`, the same sheet), and Publish is reached from My profile («Your web site, program, live»), from My names («Add web
  site») and from Live; it lights the Settings tab now (`NAV_SUB.hosting = "settings"`).
- **One row per publication** in «New and popular» (phone E 14:04: «Phone B Kompost Garten 3437b9d4.share.byte» twice): a second
  key title + shown address next to the id (`FD.uniq`).
- `node tools/connect_test.js` 44 ok (one check turned around: no Relay link in Ways to connect), `earn_test`,
  `history_test`, `core_wallet_test` ok; Playwright walk of 40 pages and sheets at 360×740 without a page error.
## 0.116 · the guest page finds the app file without its manifest (task 5b74)

0.115 on phone B still said «No app on this device yet»: the node keeps only the newest signed manifest per publisher, so the
older APK could not be checked by manifest any more. The page now also offers the complete downloads in the node's update
folder (their final names exist only after the SHA check) and, on a phone, the APK the app itself runs (byte-mesh
`welcome.held_files`). Node side only. No money rule touched.

## 0.115 · the guest page offers the app this device holds (task 5b74)

Found while checking 0.114 on phone B: right after a release its welcome page said «No app on this device yet», although
byte-android-113.apk lay there, because the page offered only the file of the newest release the node knew of, which it had
not downloaded yet (a phone that has not installed the new release yet is in the same place). Now the page offers the
newest version the node really holds (byte-mesh `welcome.update_files`, docs/WELCOME.md). Node side only; the app files of
0.114 are unchanged. No money rule touched.

## 0.114 · the hotspot's password big, a rooted hotspot that stays, Fastest/Cheapest where the own internet is (task 5b74)

owner 25.12.2026 13:21, from phone E: the BYTE hotspot there is called «AndroidShare_8846», the password should be in the
name so guests get in, and whoever joins should land on the BYTE page with the app. 13:28, one screenshot: the Gateway-fee
sheet also held «Your own way to the internet · Fastest / Cheapest», «you mix two things, my way to the internet does not
belong there». Fix release, no new money rule.

- **Password big, the next step plain.** A phone without root cannot choose its hotspot's name or password (checked again,
  byte-mesh docs/HOTSPOT.md: every such API is a system API, the system hotspot would hand out the phone's internet). So
  «Others join here» (Settings › Ways to connect) and the Hotspot sheet on Home now show the same block: the Wi-Fi QR, the
  name, the **password in 34 px** (a tap selects it), one sentence why, and the one step a guest takes next: nothing where the
  BYTE page opens by itself (Linux hotspot, rooted phone), or «Then open on the joined phone» with the page's address big and
  its QR where the system keeps DNS (phone without root, Windows). `CNX.joinHtml`; `node tools/connect_test.js` 44 ok.
- **A rooted phone's hotspot stays.** Android closes an empty soft AP by itself after 10 minutes without a guest; the app
  kept saying «Open as BYTE-Mesh-6ABD · others join here» while nothing was on air (phone A, node log: the address went
  9-10 min after every start, five times on 24./25.12.). The app now notices the lost interface within 10 s, removes its
  firewall rules (also stale ones left by a killed app), tells the node, and opens the hotspot again at once
  (`HotspotManager.apGone`, `rootGone`, `dropStaleRules`; `python tools/hotspot_test.py` 45 checks).
- **Fastest / Cheapest** (the route of the own surfing) left the Gateway-fee sheet under «Relay for others» and sits in the
  sheet «Internet over BYTE» on Home (`WD.routeHtml`, `data-wd-prof`); the Gateway-fee sheet is only the fee.
- The captive portal of the Linux hotspot (phone B) was measured for real: DNS, the 302 for the probes, the APK on the
  page, no forwarding (byte-mesh docs/WELCOME.md).

## 0.113 · the wage line says who pays, a flat head (task edb5)

owner 25.12.2026 12:39, two screenshots from phone E: «what is this never a loss? Shouldn't one be able to set it?» and
«top menu is not nice and too tall». Fix release of the candidate 0.110, no new money rule.

- **The line under the wage slider.** It read «0.8 B for every byte through you · less than 1:1, never a loss» below 100 %;
  «never a loss» sounded like a hidden rule one should be able to set. There is none: the sender pays every relay its wage on
  top of the next hop, so a relay never pays anything itself, whatever the slider says (byte-mesh `test_relay_wage_floor`).
  The line now says that at every wage: «0.8 B for every byte through you · the sender pays it» (`CNX.wageLine`; the slider
  0 Free · 100 % = 1:1 · 500 % is the whole setting, owner 12.12.2026 10:57).
- **The head.** One flat row on every page: 40 px on a 360 px phone (62 px in 0.112, 72 px before), the back button and the
  account pill small round glasses of 34 px, the brand 26 px, the title 17 px. The Browse field follows (52 px instead of 58,
  the suggestions 8 px higher). Nothing else moved.
- **byte-mesh:** the Nuvoton TPM maker roots for the Notebook (branch surface-roots-a98e of 24.12.) are in this build; the
  Notebook still needs its AK enrolment on the device before it is a chip place.

## 0.112 · the phone finds the network by itself after a restart, words to back up every account, a stake that must stay alive, MIT (task 4616)

owner 24.12.2026 21:42 (three screenshots from phone E: «The menu at the top is too tall, isn't it? The internet does not work …»), 21:51
(«Yes, implement everything for BYTE» = yes to every open recommendation of the release check 803e). Still a fix release of the
candidate 0.110.

- **Internet on the phone after an app start.** Cause, from the logs: the phone had killed the node in the background at
  17:56; the app opened at 21:41:37, the node started within 3 s, the search at 21:42:28 found no link at all (the phone
  never dials anybody, the dial-in node's next try linked only at 21:43:45) and the page said «gateway: No destination for
  this request». Now the node dials back the internet neighbours that reached it last (byte-mesh `dialback.json`: the
  dial-in node's address as seen on the socket with the port it announces in the hello), from the first second after a
  restart, with the usual backoff; and while no device is linked the Browse page says «Looking for BYTE devices» with the
  node's own sentence («Not connected to any BYTE device yet …») instead of «No results from Bing», and repeats the same
  search once by itself after the first link.
- **Browse head.** The header is compact (8 px over the inset, 50 px high; 62 → 54 px on a 360 px phone, every page) and
  the search field stays at the top while the results scroll (sticky, on a ground band), instead of sliding half under
  the head.
- **Backup and Restore on every device.** Settings › Me › Backup shows the 24 words of this device's account (the account
  key itself, so every account has them at once; the desktop shell keeps its 12 words per profile), hidden until tapped,
  checked with three words back. Restore takes 12 words of a computer account or 24 of a phone, previews the account,
  says plainly that it replaces the present account, then the node restarts with it (`docs/BACKUP.md`; node: `GET
  /api/account/words`, `POST /api/account/restore`, owner only, never logged; byte-mesh `mesh/words.py`, `tests/test_words.py`).
- **Stake liveness.** New networks carry «stake:live» in the genesis name: a stake counts only while its device renews
  the statement (every 2 h, automatic), so a lost phone stops blocking certificates after 6 h; the node's status says
  when a stake does not count (byte-mesh `docs/NOTARY.md`, `docs/REWARD.md` §25; the rehearsal network is unchanged).
- **Licence:** MIT in all three repositories (`LICENSE`; the Cargo manifests and the third-party notices say so).

## 0.111 · release check: the offer keeps the wallet group and addresses to itself, the genesis command cuts the right rules (task 803e)

owner 24.12.2026 13:06 («Can you check everything else that could be problematic for the release»),
13:07 («he may build too»). Read-only review of 0.110 by four reviewers (consensus and money core, genesis procedure and
updates, chips and wallet and privacy, network reach and battery and licences), then only fixes (feature stop of 0.110):

- **Node (byte-mesh):** the offer every node gossips no longer carries `owner` (the own-devices group id, i.e. which devices
  share one wallet; owner 22.12. 17:49: no owner information anywhere) nor a `net` hash per link (sha256 of the neighbour's
  public address, reversible for IPv4); nobody read either since 0.100. `python -m mesh.fairnet new` cuts the three
  main-network rules by itself (`payout:whole`, `lot:place`, `seed:chip`) and prints the block name with a warning when one
  is missing: before, a forgotten `--payout whole` would have cut the 3 January block with the fold rule, not repairable
  without a new network id. `tests/test_link_robust.py` follows the 1-min dial cap of 0.108 (it still expected 10 min).
- **App:** `tools/connect_test.js` knows the third Home-card row of 0.110 («No round paid for N h») and tests it.
- **Browser (owner 24.12.2026 13:59, three screenshots from phone A: links did not open, the site's top menu was missing, the
  page sat in a small card):** 1) **Links open again.** Cause: after the first page the copy of the view kept `confirmed: true`,
  so a link skipped the relay question and asked the node with the full setting (3 relays) that the network could not meet
  → «Too few relays in reach» on every link (the screenshot bridge.example.org). Now the answer «Use N relays now» holds for the
  page and the links followed from it (`loadPage.session`, cleared when the browser view is left), the node is asked with that
  number (`/api/routes` and `/api/browser` take `relays`), and when the node itself says «too few» the app asks instead of
  showing a dead error page (`/api/browser` returns `privacy` with the error). The sheet says «for this page and the links you
  follow from it». 2) **(Almost) full screen:** with a page open the title row is hidden, the address bar and the one way line
  stay, the sealed frame takes the rest of the screen (`body.browsing`, `ui/finder.css`). 3) **«Desktop»:** a chip next to
  «Reader» lays the page out 800 px wide and shows it scaled down (CSS zoom on the frame), so a site's top menu, which phone
  layouts hide behind a script-driven burger button, is on the page; «Phone» goes back. No script runs in the frame on a phone
  (the Java bridge would be in it), so a burger menu can never open: that is why the desktop layout is the honest way.
- **No «since when» in a sentence for the user (owner 24.12.2026 13:59):** the relay sheet said «(23.12.2026, task 5f05)»,
  History rows said «(0.64)» and «off since 0.89»; dates, task ids and version numbers stay in the code comments and the CHANGELOG.
- **Docs:** byte-mesh `docs/MAINNET.md` (bundled block = Generalprobe 7, the full command, the two-thirds rule as in the
  code), `NOTARY.md`/`REWARD.md` honest limits brought to the code, `REWARD.md` §24 (what the consensus still lacks: stale
  stake without liveness, two certificates with three places and one faulty, island rollback, late commitment, checkpoint
  floor), `THIRD-PARTY-NOTICES.md` in both repositories, MPL notice on the CA bundle; byte `README.md` honest limits.
- **Found, not changed (the owner's call, see the report of task 803e):** no 12-word backup on Android (a lost phone is a lost
  wallet), the stake committee without a liveness rule (the everyday phone holds 87 % of the stake), `LICENSE` still «to be
  decided», a PC's TPM place only with a hand-enrolled key, updates of other platforms bought over paid relays, the diag
  folder on shared storage, the 2-s heartbeat on every link.

## 0.110 · release candidate for 3 January: a place away never blocks the rounds, Home says when none is paid (task b235)

owner 24.12.2026 12:10 («Can that happen again? We slowly need a version we can use for
3 January») and 12:15 («Rounds should not get stuck»). **From this version on only fixes until 3 January** (feature
stop); 0.110 is the release candidate.
- byte-mesh `mesh/rounds.py`: `stuck` = rounds since the newest certificate while rounds are open (status `rounds.stuck`,
  `stuck_warn` 4, `last_certified`); past four rounds one History line an hour «No round certified for N h (N rounds): the
  chip places are away or disagree; no relay or stake reward is paid until they certify again», and «Rounds certify again»
  when it is over. Lab `tests/test_place_outage.py` (4): three places with one away certify every round (2 of 3 inside the
  window of three rounds, 2 of 2 after it); two places with one away lose the two window rounds and go on alone from the
  third (1 of 1); the absent place takes the certificates when it is back; the dead rounds leave the queue (REWARD.md §23).
- `ui/connect.js` Home card «Relay for others»: a third row «No round paid for N h» in the warn colour while the node counts
  more than four rounds without a certificate (the node's number; `stake.js` reads the same number since 0.110, its own
  count stays for older nodes).
- The battery saver's second report to the node (power.js, 0.108 follow-up) was already in 0.109.

## 0.109 · rounds certify again: newest first, dead rounds dropped; stake dates with the month as a word (task 9c9d)

owner 24.12.2026 10:58, Wallet of the Phone A phone: «Staking does not work, I think. What is going on?» (Locked 1.28 ZB, 223.92 EB
earned, 6 lots, one «Unlocking · free on 01/12/2027»). Measured: the PC at round 234 held rounds 127-232 OPEN (106 rounds,
certified up to 126), nothing minted since 23.12. 17:30, no relay reward and no stake part anywhere; its log every quarter
round «Round 129: no certificate yet, 1 of 2 places can verify my inputs (lap 97)», the phone's log «Round 130: the
proposer's inputs do not verify here (a commitment not heard in time here), no prevote» and «Round 38: no certificate yet,
1 of 3 places (lap 194)» for rounds its own checkpoint covered since the day before.
- byte-mesh `mesh/rounds.py` `to_ask`: the node works on the NEWEST open rounds first (at most 4 per tick; a round open for
  6 laps is asked once per round). Before, `Node._round_round` took the four OLDEST open rounds: four rounds two places can
  never agree on (each misses a commitment the other heard in time; with two places both must sign) blocked every round
  behind them. `drop_dead`: open rounds a checkpoint covers (no certificate for them is taken any more) or whose beacon
  messages are gone leave the list with one History line «never certified, nothing minted»; `settle` never opens such a
  round. Tests `tests/test_round_liveness.py` (8). Real network 24.12. 11:17: round 233 certified four seconds after the
  PC's restart, rounds 127-232 (106, 5.3 ZB) stay unminted for good (the rule counter of the next checkpoint lies
  past them, REWARD.md §22).
- `ui/stake.js`: dates carry the month as a word («12 Jan 2027», «Jan 12, 2027», «12. Jan. 2027»): «free on 01/12/2027» read
  as 1 December and meant 12 January (21 days after the unlock of 22.12.). When the last round that paid the staker lies
  more than 4 rounds back, the calm line says «no round paid for 17 h» instead of «you confirm payments»
  (`tools/stake_test.js`).
- The 21-day unlock, the lots, the share and the earned number were checked against the node (`/api/stake`) and found
  consistent: 1.28 ZB locked = 1.15 ZB active (85 % of 1.36 ZB) + 133 EB unlocking.

## 0.108 · battery: the spinning welcome server, a saver, resting phones; the owner's yes to the open decisions (task 5194)

owner 24.12.2026: «Yes to all BYTE questions. And see whether the app can be made more power-efficient. My battery is
always empty.» Measured on phone B (0.107, app in front, charger on): the node's Python ran one core at 89-100 % since the
install 13 hours earlier, the WebView's RenderThread at 73 %, VizWebView 22 %.

- **The node's core burner** (byte-mesh `mesh/welcome.py`): the welcome page server of the own hotspot kept listening on
  the hotspot address after the hotspot had closed and the address was gone; the kernel reported the socket as readable
  with an error for ever and `accept()` failed with EINVAL 5'600 times a second (strace on the phone, thread started at the
  second the log says «Welcome page open at http://192.168.200.160:8480/»). Now a failed accept breathes, 20 in a row end
  the server, the hotspot tick reopens the page on an address that exists; the captive DNS alike. The phones that run as
  hotspot or join one (phone A too) had this; it is the first thing to look at when a BYTE phone is warm and empty.
- **Battery saver** (`ui/power.js`, Settings › Appearance «Battery saver» Auto / On / Off; Auto = Android's own battery
  saver on, or below 20 % off the charger): no endless animations (`:root[data-saver]`), the page asks the node every 10 s
  instead of 3, the node looks around less often (`POST /api/power`: beacons x3, scans x2, no sound search), Android scans
  Bluetooth LE in low-power mode and the Wi-Fi scan for BYTE hotspots runs every 30 s instead of 5 (`Saver.java`,
  `BYTEHost.power()`, `BYTEHost.setSaver()`). Nothing is switched off, nothing is removed.
- **A phone rests** (`ui/core.js` Rest): until now only a desktop without focus paused the decorative animations (the
  connect ring, pulses, the flow); a phone is always «focused», so they ran at 60 frames a second while the phone lay there
  with the app open. Now a touch device rests after 30 s without a touch, key or scroll; the first touch continues
  everything. The refresh round breathes (10 s) while resting.
- **Update variant B** (the owner's yes to the review of 21.12., `ui/update.js`): a version nobody you follow has rebuilt yet
  («check») shows the warning and «Install anyway» before anything installs, in the list and in the banner; a followed key
  that retired itself shows under «Following» with its successor and a «Follow the successor» tap (never by itself).
- Node 0.108 (byte-mesh): round seed from verified chip places only in new networks («seed:chip», `docs/REWARD.md` §21),
  the dial-in backoff of a fixed address caps at 1 min instead of 10, `GET /api/debug/threads`, the secure-element place
  prototype in main as a plan (no hardware bought), `tools/retire_key.py`.
- Tests: `node tools/power_test.js` (the saver's rule and lines), `python tools/update_ui_test.py` (adapted: the «check»
  version warns first), byte-mesh `tests/test_welcome.py` DeadAddress, `tests/test_seed_chip.py`, `tests/test_open_update.py`.

## 0.107 · one number per page: Relay and Staking tidied (task 44db)

owner 23.12.2026 19:33 on phone A: the Relay page and the Staking card were «chaotic, numbers everywhere». Rule now:
one clear main number per page, the rest calm under it or folded, nothing twice, nothing contradicting, Relay
(earnings, wage, switches) and Staking (Wallet only) apart.

- Relay page: ONE number = what the relay role earned today (relaying net + gateway + hosting + the chip place's round
  reward; `EARN.roleToday` = node `earn.total` minus `earn.stake`), one calm line «2.13 ZB in 7 days · 2.13 ZB in total»,
  then a fold «Details» (closed; opened once, it stays open on this device) with the sources Relay · Round reward ·
  Gateway (· Hosting while not 0) that add up to the number on top, and «Right now / Passed on in total». No Staking row
  on the Relay page any more (it read «Earned from … Staking 223.92 EB» next to «Relay 0 B today»); the stake earns in the
  Wallet. The Home card «Relay for others» shows the same number as the hero.
- Relay page, «Over these ways»: the wage pill of a way shows a number only when the way has an OWN wage; the same as
  your wage = the icon alone (tap = set an own one). Before, «101 %» stood on every row.
- Wallet › Staking: ONE number = what is locked, one calm line «612.25 EB earned by staking · 15 % of all stakes · you
  confirm payments», the lots folded into one line «4 lots · 1.33 EB unlocking · 990 PB free» (tap = the rows with
  Unlock; Collect stands beside the line while something is free), then 25/50/75/100 % chips + slider + live amount
  («0 B of 2.52 ZB · 0 %») + Lock; the −/+ pair went (the slider does one percent), the hint is one sentence.
- History: the opened round-reward group shows the byte form big and the exact BYTE small (fix of task 4c8f, in this
  build); nothing else changed there.
- Tests: `node tools/connect_test.js` (43), `tools/earnings_test.js` (8), `tools/earn_test.js`, `tools/history_test.js` (7),
  `python tools/all_pages_test.py` (no overflow at 360 px); pictures in assistant `reports/byte-0107/` (`vorher_*`, `nachher_*`).

## 0.107 · keyboard, Back, low and narrow screens (task 4c8f, layout and handling)

Second round of the start check, 23.12.2026 (findings of phone B, the laptop/phone B in landscape, the PC and the laptop
on 0.106).

- Android: the keyboard no longer covers the chat's message field (phone B, R1: `innerHeight` stayed 752 with the
  keyboard open, the field and Send lay under it). The insets (status bar, navigation bar, keyboard) now pad a
  FrameLayout around the WebView instead of the WebView itself (a WebView does not lay its page out by its padding), so
  the page shrinks with the keyboard and its fixed bars move up; in landscape the status bar no longer lies over the
  sidebar logo (R15). `MainActivity.java`; compiled against android-34 (`javac`), not yet run on a phone.
- Back closes an open sheet first (Devices, New chat, Send BYTE, Internet over BYTE, Explorer details, «Only 1 of 3
  relays», friend-request price), then the page; Android's back key asks the page (`window.androidBack`); a page change
  drops its sheet (R8: «New chat» stayed open over the next page and caught the first tap). `closeSheets` in `app.js`.
- Older page keys without a page (`contact`, `phonecontacts`, `chatsend`, `shares`, `sharenew`, `move`, `namenew`) land on
  Home instead of showing the Wallet under the title «undefined» (R14); the head never says «undefined».
- 360 px phone: Ways to connect and the Relay page let a row's line use four lines («BYTE devices in the same Wi-Fi are
  found by themselves», «Others reach BYTE through you …», R5), the chip card's sentence is not clamped any more («Fees per
  byte: yes · Round reward: only with a verified chip» was unreachable, R4), «This is switched off on the device itself» and
  «Get BYTE here · http://… » wrap (R5); the mobile data limit shows only the first, the chosen and the last mark (the seven
  marks ran into each other, R6); the Browse field says «Search with Bing» (G9); the Explorer head wraps so «All · Mine»
  stay in the picture (R9), a tile's number wraps instead of running over the tile («17 kB/s», P10).
- Tap targets: the sheet's × is 40 px (was 34), the chips Choose / Done / Details / gateway fee / wage carry an invisible
  40 px halo, the chat list's profile picture is 40 px (R11).
- Low landscape (800x360, the laptop/phone B): the Explorer scrolls like every other page (the Overview could not be
  scrolled at all, the lists showed 1½ rows, W1), the Map keeps a 220 px frame and its rows stand under it (they lay over
  each other, W2); the chat is one column under 480 px of height (two columns gave «BYTE-Broo…» and hard-broken bubbles,
  W10/T4); the Publish switch Web site | Program stays in the left column over the card (the active pill lay over the
  other word, W3); «No program engine for this device yet» instead of «runs on Windows and Linux computers» on a Linux
  phone (W4).
- Ways to connect: a way the device cannot offer right now (no cable plugged in, Bluetooth off at the device, no
  Bluetooth LE) shows its switch OFF and grey (M13: it stood ON next to «No network cable plugged in»); the saved wish
  stays. The hotspot row says «Locked by the owner on this device · tap for the reason», the owner's whole reason stands in
  the sheet and the toast (P9/M14: the long text was cut).
- Chat: the route dot under an own bubble carries its word, «direct» (red) / «3 relays» (green), so the red dot before
  «Delivered» no longer reads like a fault (P20/M17/R21); the contact's line in the head wraps («online · via BYTE-B…»).
- «BYTE app only» is the one name of the position on the Home card, in its sheet («Acting now · BYTE app only») and in the
  node's reason (byte-mesh `whole_device.py`: no more «position «Internet only in BYTE»», P16/M16).
- Browse: a publication is listed once in «New and popular» (`FD.uniq`, T6: the same share stood twice).
- Node (byte-mesh): «Only 1 relay matches your filter» (P13, `privacy.py`).
- Not changed here (other hands or not reproducible): History texts and amounts (`history.js`, Agent A); WebKitGTK
  tooltips on the laptop/phone B (W5, needs the GTK shell); the Devices sheet closes on a tap next to it in the test bed
  at 800x360 (T5: the tap at y = 20 dp on the phone most likely hit the status bar).
- Tests: `node tools/connect_test.js` (42 ok, the locked hotspot's short line and `why`), `python tools/all_pages_test.py`
  (38 pages at 360/390/900/1280 px, no overflow, no errors), byte-mesh `tests/test_privacy.py` + `tests/test_whole_device.py`
  (36 passed). Pictures before/after at 360x740 and 800x360 against a real node (UI test bed): assistant
  `reports/byte-gesamtpruefung-2027/fix-b/`.

## 0.107 · one source for «earned today», units once, no empty rows (task 4c8f)

Fix-Agent A of the overall check, 23.12.2026 (findings of round 2 on the PC, the laptop, phones B, D, E; no new version
name, branch `fix-zahlen-4c8f` in byte-app and byte-mesh).

- **One source for the earnings** (P1, M1, W7, R2, T1 · red): the Relay page hero (earned today / 7 days / in total),
  the Home card «Relay for others», Settings › Ways and the card «Earned from» read the node's `earn` block; the hero is
  `earn.total` (relaying net, gateway, hosting, round reward, staking together), so the rows of «Earned from» add up to
  it (the PC showed «24.16 MB earned today» over «Relay 8.91 kB today», the laptop «1.37 MB» over «0 B today»: two
  sources, one of them the app's own day list). Node (byte-mesh, same branch): relaying today / this week = what the net
  counter `earned − forwarded` grew by on that local day (`earnings.note_net`), minus the day's gateway and hosting parts,
  whichever path the money took; until 0.106 only `settle()`/`forwarded()` fed the bucket and the big receipts of an
  update copy never reached it. An older node without `earn` keeps the day list (`ui/home.js` EARN).
- **Units once** (P12, M2, R3, W7, G7): «25.36 MB earned net» on the Relay page (was «25.36 MB BYTE earned net»).
- **No empty round rows** (W8, M6, R19, G5): a round that paid this device nothing (no chip place) is no History row any
  more («Round reward +0 B · 89 rounds» said nothing); rows of 0 B stored by 0.106 are left out too.
- **History**: «Received · Offline payment · unconfirmed» with its separator (P4; it read «ReceivedOffline payment»);
  the opened row shows the amount in byte units with the exact value under it («+4.03 MB» / «= 4,031,604.41 BYTE»; R7,
  it read «−4,030,743.89 BYTE» alone).
- **Privacy › Speed and cost** (P18): «1 B for every byte of data … A chat message (about 2.5 kB of data) costs about
  7.5 kB more. A payment: about 3 B for 3 relays» (was «7,575 BYTE», «1 BYTE per relay»); the friend-request line
  «1 MB = 1,000,000.00 BYTE» in the same form as the value next to it (R7).
- **Event texts of the node** (P6, M9): «Invoice to Laptop Air: 1 kB», «Invoice from BYTE-Delta7A paid: 3.2 kB»,
  «Receipt from BYTE-Phone H accepted: +860.52 B for relaying» (byte-mesh `units.fmt_amount`; the `amount` field stays
  units). The Explorer and History show the node's text as it is, so events written before this version keep their raw
  number.
- **Explorer** (P14, G22): «your balance · incl. 209.55 EB locked for staking» on the Overview and «· incl. stake» on
  the own row of Accounts: the Explorer shows the account's whole balance, the Wallet what is free. «5.55 ZB» vs
  «5.6 ZB» (M18) is no rounding: both tabs use `fmtAmount` on the same field, the Accounts tab loads afresh and one
  round (50 EB) had passed in between.
- **Grammar** (P13, G13): the node says «Only 1 relay matches your filter, 3 needed» (byte-mesh `mesh/privacy.py`).
- **Advanced › This device** (P2): «Security chip · TPM 2.0 of this computer · verified place» from the node's place
  like the Relay page (it said «none» under «Verified device · TPM»); a phone's chip that is not a place says why.
- **Own devices as recipients** (G19, P7, M4, R16, M19): this device itself is never in Send, New chat, the chat list or
  Contacts (the PC listed «BYTE-Brook06 · online» = itself, so one could pay oneself); the node leaves an entry under the
  own id out of every list too (`contacts_status`). Own devices of the group stay (owner 14.12.2026 18:50: BYTE go to
  contacts and own devices) and read «own device · Wi-Fi» in New chat and «own device · …» in the chat list; their names
  are the ones only you see (`DN`), as before.
- **Updates** (P8, M12, G23): the publisher's key in short next to the name, «This build came with 1 name to follow (key
  f6c6ab12…)», «Publisher or builder you follow · key f6c6ab12…». The one-time question Keep / Follow nobody itself is
  unchanged (it waits for a tap by design; whether it should expire is the owner's call).
- Not touched here: P3/G11 (relay counts without the chip reason), P5 (History sums of reward vs staking), P9, P10, P11
  (7 days > total: with one source the week can no longer exceed the total on a node with `earn`), P15–P17, P19–P22.
- Tests: `node tools/earn_test.js` (the node's block is the source, fallback kept), `tools/connect_test.js` (unit once,
  hero = EARN), `tools/history_test.js` (0 B rounds, separator, byte form + exact), `tools/earnings_test.js`,
  `tools/units_test.js`, `python tools/settings_909d_test.py`; byte-mesh `tests/test_earn_sources.py` (days from the net
  counter, the file), `test_units.py` (`fmt_amount`), `test_privacy.py` (singular), `test_contacts.py` (never oneself),
  `test_relay_income_net.py`, `test_explorer.py`, `test_status_net.py`, `test_layers.py`. Pictures before/after from the
  UI test bed (real shell + node of this branch, PC-like numbers injected): assistant
  `reports/byte-gesamtpruefung-2027/fix-a/vorher_*.png`, `nachher_*.png`.

## 0.106 · nothing cut on a 360 px phone, the Devices sheet says something (task f4c1)

Phone A, 23.12.2026 12:46 (the owner: «cut off and when you click on it only garbage appears»): the Home pill read
«2 direct · 6 in the ne…», the Relay card «On · 21.09 kB BYTE earned today · with…», the build line «… · 2026-1…», and the
pill opened a sheet with one sentence, «2 BYTE devices linked · nobody is listed by name».

- Home: the pill wraps instead of an ellipsis (with the shorter «2 direct · 6 in BYTE» of 909d it fits in one row); the
  Relay card line stands in two rows, «On · 21.09 kB earned today» and «BYTE + Internet» / «BYTE only» (the words of the
  Relay page chips); the build line in two rows, «BYTE-Delta7A · v0.106» and «build eaab3c2/5553fdb · 2026-12-23».
- Devices sheet (tap on the pill): three round numbers, direct links · devices in BYTE · relays passing data on; «Linked
  over» = one chip per way (Wi-Fi, Hotspot, Bluetooth, Internet …) with a quality dot (green under 120 ms, yellow under
  500 ms, red above) and the ms of the best link; «Your devices» = the own devices of the group by name with online /
  offline and «this device» (node `/own`), or «Add your other devices»; the exits to the internet in reach; one line
  «Others stay nameless here · only your own devices are named» (owner 15.12.2026 01:26: no list of who is around).
- Node (byte-mesh 0.106): `/api/status` carries `net` (`nodes`, `relays`, `exits`), the explorer's arithmetic; an older
  node without it shows «—» for relays.
- Tests: `node tools/connect_test.js` (relayLines, buildRows, peerSummary, ownRows, the sheet HTML without a stranger's
  name), byte-mesh `tests/test_status_net.py`; UI test bed at 360×740 against a real node, pictures in assistant
  `reports/byte-schmal-f4c1/` (`nachher_home.png`, `nachher_devices.png`). Phone A itself: not yet (install needs a tap).

## 0.106 · overall check before the start on 3 January (task 909d)

### Home, Relay page and first start

- the owner's decision 21.12.2026 17:36 (Internet on from the factory) was broken by the app (task 909d, finding T1):
  the first-start question promised «also their way to the internet», but «Yes» sent the app's own default
  `shareInternet: false` to the node, so a fresh device started as «BYTE only» (node `exit.active false`). Switching the
  relay off and on again lost the gateway as well (off saved «BYTE only» for good). Now: «Yes» = relay + internet, exactly
  what the question says; the relay switches on Home and the Relay page only pause or resume relaying (node `pause_relay`),
  the node keeps the choice BYTE only / BYTE + Internet and serves it only while relaying is on (`Node.exit_on`); the two
  chips on the Relay page are the one place that sets it. `settings.shareInternet` has no default any more. `HM.on`
  reads the node's `relay.on` (the gateway flag is true on every fresh node now and would have said «relaying» while paused).
  Checked against a real node in the UI test bed: after «Yes» `exit.active true, on true`; relay off → `on false`, on again
  → `on true`; «BYTE only» → `active false` and it stays after off/on on Home.
- Home card «Relay for others»: «On · 0 B earned today» (it read «0 B BYTE earned today», T3, G7). The pill under the circle
  says «2 direct · 5 in BYTE» (was cut on a 360 px phone, G9).
- First start: Welcome fits a 360 x 740 phone with the arrow in view (the arrow lay under the fold, T6); «Relaying earns
  BYTE · encrypted data of others passes through your device» instead of «Sharing earns balance» (T5, byte-begriffe);
  «Updates you choose · nothing installs without your tap» with Keep / Nobody on their own line on a phone.
- Wage: «1 B for every byte through you» in byte units like every amount (was «1 BYTE», T7), also in the wage sheet.
- The wage sheet per way («Choose» › wage pill) is the SAME −/+ slider with the marks 0 Free and 100 % 1:1 (owner 12.12.
  10:57: one control); the pill grid 50 % · 1:1 · 101 % … 150 % of 0.13 is gone (T8). Title «Wage over Wi-Fi», «Same as
  your wage» drops a way's own wage; while a way is being switched on, «Start relaying over Wi-Fi» starts it.
- Relay page: «No chip here · fees per byte: yes · round reward: no» (the old sentence was cut on a phone, T11); the switch
  row line «Encrypted data of others runs through you» (was cut too).
- Connection check (phone B showed «Running over a fallback route · Tap Repair» for good on the Wallet, G5): the state
  comes from the desktop self-test (`setup.rs check`: neighbours seen, none reached this device inbound for 30 s, outbound
  works = «restricted»; Repair = the firewall rule, which is not the cause). The orange card shows only when something is
  missing that Repair can set up; Settings › Ways to connect says «Others cannot reach this device directly · BYTE fetches
  itself, it works».
- Tests: `tools/connect_test.js` (switches never send `exit`, BYTE only kept, card line, pill, wage sheet slider, byte
  units), `tools/phone_call_ui_test.py` follows the new sheet. Pictures before/after: assistant
  `reports/byte-overall-check-2027/` (before and after).

### Settings, updates and the node's links

- Start check 23.12.2026 (task 909d, package Settings): **a newer version is a card at the top** of the screen, the page
  under it stays usable; Install and Later as before, the check in one line, amounts in the app's units («costs about
  11.66 MB», not «11667623.02 BYTE») (`ui/update.js` `UP.paint`, `ui/update.css` `#up-banner`; G6). «Last check» in one
  fixed English form (T20). The Privacy line of the Settings overview shows the node's real number of relays, «…» until
  it answered (the laptop runs 0 relays and the line said «3 (recommended)»; G2). `set_sound` lands on Ways to connect
  instead of the wallet (T26). «Connection good» has no Repair button any more (G18). The Bluetooth LE line of a laptop
  without the library says so in plain words, the library name only in expert mode (G8). The chip line of the Relay page
  says «No round reward on this phone · The boot loader of this phone is unlocked …» and «Fees per byte: yes · Round
  reward: only with a verified chip», wraps on 360 px, the node's technical reason in expert mode (G9, T11). Home's relay
  line «0 B earned today» without a second «BYTE» (T3, G7). **Clock:** the node's `status.clock` (how far this clock is
  from its neighbours') shows as one card «Check this device's clock» in Ways to connect and on the wallet page and as a
  note in the overview line; a display, no rule (N7). Node (byte-mesh, same task): a dead fixed address is dialed with a
  doubling backoff up to 10 min and said once (G15), a reply over a closed link ends its thread quietly (N13).
- Test: `python tools/settings_909d_test.py OUT` (static page, 360 and 1280 px). Docs: `SETTINGS-HUB.md`, `UPDATE.md`,
  `APP-STRUCTURE.md`, `TESTING.md`.

### Wallet · audit merged (task eedf, 22.12.2026; merge task 909d) and the start check

- **Payments never «Sent» when the node refused them, and never twice.** The app judged a failed send by comparing the
  balance before and after as a double; above 2^53 units (every device that earned one round reward) that comparison is
  blind, so a refused payment showed «Sent as offline payment» and a slow answer led to a second payment. Now every send
  carries a reference (`ref`); the node (byte-mesh) pays once per reference and answers a repeat with the payment made
  before, the app shows the node's error and books nothing, retries only the same reference, and the Send button is off
  while a payment runs. «All» and 100 % stake are computed in exact digits.
- **Honest payment classes.** A payment without a recorded online check is «Not checked» (grey), no longer the green
  «Secure»; the fee of a friend request carries its class; an offline payment whose payer is not covered in the list this
  device holds says that it cannot be confirmed from here instead of «confirmed by itself while you are online»; the
  Receive page badges by the real class. The chat's coin button opens the real Send sheet (it sent nothing before).
- **My devices:** only the first device of the group adds and removes devices; every other device can leave (new
  `POST /api/own/leave`); no second «balance» number (it was the gross balance of another device's account); the node's
  reason is shown when a removal is refused (`docs/OWN-DEVICES.md`).
- **Backup on Android says the truth:** no backup exists on the phone yet, the account lives only there; the desktop app
  has the 12 words. (`docs/UPDATE.md` named the gap; the page did not.)
- Settings › Apps: an app's pay right without a limit reads «send ANY amount from your balance (no limit set)». Typed
  «1,5» is 1.50 BYTE (it was 15.00), «1,500» stays 1,500; a bad amount never blanks the History page.
- Android: a foreign `mesh_token` handed to the app always asks the owner (the first start took it without asking).
  Desktop on Linux/macOS: the 12 words rest encrypted in `words.bin` (device secret, like the node's keys), an old plain
  `words.txt` is moved over once; new `keys.json` files are written 0600.
- Node (byte-mesh, same branch): core API rights tightened (`docs/CORE-API.md`), an app reads only its own messages in
  `/api/events`, app budget booked in one step and given back when a payment fails; stolen member devices cannot throw
  the owner out of the group or make themselves unremovable (`tests/test_wallet_audit.py`).
- Merged kosten-e835 (task e835; merge task 909d) · Send sheet / toast: the fee is shown honestly when the recipient lacked the purse history (the node sends it in flat packets,
  one fee each, task 6246; real case about 7 BYTE instead of 1): the sheet says the first send can cost more, the toast after
  sending names the real fee and the number of history packets. App only, no node or money rule changed.
- overall check 23.12.2026 (task 909d, wallet package), findings fixed:
  - **T2** Send sheet on a 360x740 / 360x640 phone was taller than the screen; head «Send BYTE · to …» and the X sat above it, no
    way back. The card never grows past the screen now: head and X stay, the rest scrolls (`.sb-body`), keys compact below
    780 px of height; a key tap keeps the scroll position. Checked headless at 1120x800, 360x740, 360x640 (X on screen, closes).
  - **T4** Wallet, tap on the balance: the exact digits («0.00 BYTE», «1,849,…,999.00 BYTE») burst the disc on the desktop
    (layout.css forced 48 px). The exact form gets a size by its length (`.exact`, `.exact-long`).
  - **T18** Send sheet without a route said the node's raw «No destination for this request.» with «That is more than you have»
    under it. Now «<name> is not in reach right now · Nothing is sent until <name> is connected to you or to the network»; the
    balance line is shown only when a route exists.
  - **G1** History «Balance now · 0.02 B of it locked for staking» for a stake of 209.55 EB: a stake above 2^53 units arrives
    as a JSON float («2.0955e+22») and the sums card cut the text before the dot. `payout.js` reads the exact units via
    `toBigUnits`, and the node (byte-mesh 0.106) hands `stake.locked_text` / `amount_text` / lot `amount_text` as exact digits
    (used by the History sums and the Staking card). Before/after: `tools/units_test.js` 60 checks, headless probe.
  - **G12** Explorer «214 transactions in this network» vs status 218 and another number on each device: the node counts the
    receipts THIS device still keeps (the same number as status `receipts`); an adopted checkpoint folds older ones into sums.
    Tile reads «Transactions · kept on this device» («kept here since checkpoint N» once one is adopted), the Transactions tab
    «N transactions kept here · older ones summed up in checkpoint N». Node: `network.checkpoint` in `/api/explorer`.
  - Wallet card «Sent as offline payments»: **Check** now asks the recipient of every sent offline payment (it asked only the
    first one). Send to a contact without a device address says so («no device address yet») instead of «No route».
### Names, contacts, chat, profile · one page per action, old pages out

- Task 909d (23.12.2026, package «names» of the full check before the network start): **one page claims a name** («Choose a
  name», `ui/nick.js`); the second page «Claim a name» (`namenew`) is gone (T16). The price line reads «≈ what one relay
  place earns in 1 day / 1 month / 1 year», the fee «goes into the next round's reward (the relay pot), not to a person»
  (owner 15.12. 16:53, 16.12. 15:33), and while no relay wage is settled in the network the page says that the whole day's
  relay reward stands in for one place (T17: «5.76 ZB» on a one-device network is that case, byte-mesh `nameprice.day_wage`
  `known` false; the money rule is unchanged). With confirmers: «Not confirmed yet» until they sealed it.
- **Pages that left the bundle** (T15, no entry led to them): `chat` (old list), `contact` (QR with the address), `chatsend`,
  `move`, `phonecontacts` («three words or a QR code»), `shares` and `sharenew` (file publishing with a price to view and a
  private link; the maintainer chose Hosting, 11.12. 20:21). `mailletter` stays, its entry on a contact's profile only in
  expert mode and with an envelope instead of the relay waves (T25). `tools/all_pages_test.py`: 37 pages, no errors.
  `tools/price_test.py`, `tools/shares_test.py`, `tools/shares_live.py` retired with their pages (`docs/TESTING.md`).
- Add contact: «Not found: @name» with the sentence that device names like BYTE-Fern4A are no contact names and that only
  the exact @name finds someone; a typed device name gets its own sentence as before. «Invitation, QR code or @name» instead
  of «BYTE name». The row «Friend requests · … · Privacy» fits 360 px.
- My profile: the row «My names» is gone (the @name row above it opens the same page). Outside the desktop shell the rows
  Backup / Restore say «No 12 words on this device» / «Not possible on this device», and the pages say so too (the
  Android app has no 12-word function); before: «Comes with the account».
- Contact profile: the technical line «Phone way: … headset bridge» only in expert mode. Profiles: «wallet» and «address»
  instead of «purse» / «account» (one balance since 0.65), the profile page shows the one address.
- Docs: `docs/APP-STRUCTURE.md` (new rows, section «Pages that left the bundle»), `docs/PROFILES.md`, `docs/CONTACTS-PHONE.md`,
  `docs/TESTING.md`; tests `tools/nick_test.py`, `tools/free_name_test.py` follow the new wording.
### Browse, Publish, Live

- Browse (task 909d, overall check): Publish and Get found stand once, in the row under the field (the empty states
  repeated them, T13); the title fills the header so Me sits at the right like on every page (T12); the search pill keeps
  the name of the search on a phone (T28); the internet empty state says «offers a gateway» instead of «shares its
  internet». A site whose card came only from the feed (no file list) is asked from the neighbours (`/shares/resolve`)
  instead of «index.html is not part of this site» (seen on the Phone C, 0.105).
- Publish (T6/T24): the drop-in card says «Your web site» and wraps on a 360 px phone instead of «Your finis…»; the three
  steps of the Program tab break at `name.byte/app/…` instead of running over the card.
- Live (T14): «Go live · Publish sensors or camera, earn per viewer» and «Live from <device>» — Publish = into the network,
  never «Share» (byte-begriffe).
- Node (byte-mesh, same task): `/api/search/query` and `/api/search/submit` answer `cost` in units like every API field
  (before: whole BYTE cut down, and the app read it as units, showing 1/100 of the price).
- Tests: `tools/finder_test.py` (29 checks) and `tools/hosting_test.py` (39 checks) run again against 0.105; their lab
  nodes never open a hotspot or nearby radio on the PC (`docs/TESTING.md`).
- Real test on the Phone C (0.105, task 909d): Wikipedia «Byte» whole page over 2 relays through the Laptop gateway,
  335 kB in 12.8 s for 1.03 MB BYTE; the same page in reader mode 20 kB in 1.8 s for 84.16 kB BYTE over 3 relays; the
  balance moved by exactly these amounts.
### Where every BYTE you earned came from

- owner 23.12.2026 12:18 (task 909d): the Relay page gets «Earned from» under «passed on» (task 451b): Relay (the wage
  for passing on data of others), Round reward (the lot of your device's chip place), Gateway (pages fetched from the
  internet for others), Staking (your share of the stakers' 20 %); Hosting as a fifth row only once it earned. Each in
  total with today · 7 days. The same four stand on top of History as «Where your balance comes from», then Received /
  Paid to relays / Sent and the balance. Every History row wears a badge with its source (Relay · Gateway · Round reward
  · Staking · Payment · Relay cost · Wage ticket · Name · Search); the exit's part of a receipt and the stakers' part of
  a round are rows of their own. The hero numbers (earned today / 7 days / in total) stay net as in 0.97.
- An older node without `earn` shows the totals it has and says «older node · only totals». Income before this version
  cannot be split (all Relay), and an update download over BYTE is still a relay cost like any other (the node does not
  know what the relayed bytes were: it cannot read them).
- App: `ui/earnings.js` (new), `ui/history.js/.css`, one line in `ui/home.js`, `ui/index.html`; node (byte-mesh, same
  task): `mesh/earnings.py`, `earn` in `/api/status`, `rounds.paid_periods`. Tests: `tools/earnings_test.js` 7/7,
  `tools/history_test.js` 5/5.

## 0.105 (2026-12-23) · plain words: the Relay page shows what you passed on

- owner 23.12.2026 (task 451b): «Relay for others» now says how much was passed on in total (data, requests, what it
  brought in net) and what runs through you right now (rate of the last 10 seconds, running transfers). The earned
  numbers stay net (task e4bf); the new lines come from the node's `relay.live`.
- App: `ui/connect.js` `flowHtml`. Node (byte-mesh 0.105): `relay_live()` in `mesh/node.py`, `docs/PRICING.md`.

## 0.104 (2026-12-23) · plain words: pages and search for guests of your hotspot

- owner 23.12.2026 (task e3d3): whoever joins the phone's / PC's own hotspot should also get BYTE's pages and search, even
  without the app. The welcome page (the page a guest lands on) now shows a search field and «Pages on this device»; a
  guest opens the host's own BYTE site from there, by `word.byte` where the hotspot's DNS is BYTE's (Linux, phone with
  root), and finds it in the search. Nothing is fetched over BYTE or the internet for a guest without the app, so nobody
  pays and nobody gives anything away for free: only the host's **own** sites (or all while the host serves for free) are
  shown; everything else says «not on this device, with the BYTE app it comes over BYTE, paid per byte».
  A guest **with** the app reads everything over the mesh, paid byte-exactly as before.
- Node (byte-mesh 0.104): `mesh/guestweb.py`, routes in `mesh/welcome.py`, `docs/WELCOME.md`, `tests/test_guestweb.py`.
  No app change (the page is served by the node).

## 0.103 (2026-12-23) · plain words: why so few relays, who paid what

- owner 23.12.2026 00:08-00:10 (task 5f05), phone E on 4G: the search read «BYTE-PearlF9: Only 1 of 3 relays reachable ·
  BYTE-MothF5: No relay available, you set 3 · BYTE-Coral04: Only 1 of 3 · BYTE-Phone H: Only 2 of 3» and offered «Search
  with 1 relay». Cause, checked on the real network (PC `/api/routes`, phone E diag): the planner is right. The network
  holds **three verified chips** (PC TPM, phone A, phone E); a chain of 3 relays needs three chips that are none of them
  the sender, so a chip device can get at most 2 relays today and the PC's own gateway none (phone E reaches it only over
  the chipless laptop). Three relays exist only for a chipless sender (phone B got them at 22:27). A fourth chip device
  (the Notebook, TPM) linked to the laptop would lift that. Nothing in the rules changed (owner 22.12. 17:49-17:59).
- Node (byte-mesh 0.103): `privacy.too_few` says **why** when the network has fewer devices with a verified chip than
  relays set (`privacy.why` = «Only 2 devices with a verified chip can relay for you in this network right now; every
  relay needs its own chip»); `/api/routes` keeps the **best option over every gateway** (phone E was offered 1 relay
  although the route over phone B's gateway had 2); a web search whose only problem is the chain says ONE line (short +
  why) instead of a line per gateway. App: the relay sheet shows the why under the title (`ui/privacy.js`).
- **History: who paid what.** The node names the device behind an account in every «received» / «pending» event
  (`from_name`, «Payment received: 5 EB from BYTE-Brook06» instead of «from account e6232d16…»); a relay settlement whose
  certificate arrives late is no longer a «received» payment (event `relay_secure`; phone A showed five «Payment of … from
  account 1509967e…» at 00:00 that were phone B's relay fees of 22:05); the Explorer calls «relay:<round>:<hex>» receipts
  «relay» (it said «pay»). `POST /api/pay {note}`: up to 80 characters of the payer, **signed into the receipt**
  (reference «note:<text>»), shown on both sides' History row («Test payment by Assistant (task …)» as the title, the device
  under it) and in the Explorer; a note that looks like a system reference is refused. `tests/test_pay_note.py` (5).
- What the unexplained rows of 22./23.12. were (ledger of the real network, 211 receipts): round reward every 10 min to
  the three chip devices (16.67 EB each); 183 relay settlements phone E -> laptop of 199'605.29 BYTE each = the **update
  downloads over BYTE** (0.101 and 0.102 APK in 197 kB pieces through the laptop, 22.6 M BYTE per update); the relay fees
  of the agent's test browsing from phone B (22:05, 22:18-22:20, 22:27) to phone A, PC and laptop; one test payment of
  the agent, 5 EB PC -> phone B (22:18, so that phone B could pay); and the owner's own browsing at 00:09-00:10 (phone E
  paid the PC, the PC paid the laptop). Nothing else; no agent pays from the owner's devices without a note from now on.

## 0.102 (2026-12-22) · Generalprobe 7, relays over carriers

- Node only (byte-mesh 0.102, task 1999). After the reset the network had six devices and only three verified chips
  (PC TPM, two phones); the chain rule of 0.100 took only direct neighbours, so a chip phone whose only neighbour was the
  chipless laptop could never be drawn and the laptop's own browsing had no chain at all («Only 1 of 3 relays reachable»,
  «No relay available, you set 3»). Now the random draw runs over **carriers** (`mesh/privacy.py reach`): between two drawn
  relays (and before the first, and to the gateway) chipless relaying devices may carry the connection; a carrier is a hop
  like any other (forwards, opens its own onion layer, is paid at its own rate) but counts for nothing in the level, which
  stays the number of verified chips. Chip devices are stops, never carriers; every device at most once per chain; the
  destination never carries. A kept chain keeps its relays and finds its carriers afresh. Nothing in the money rules
  changed; the app shows what it showed (level by the number of relays).
- PC (real, 22.12. 21:35): the desktop app had paused the relay and the gateway of the PC node without a word because the
  profile «Earnings go to» pointed at a test profile (`profiles.json earnings`, `node_run.rs apply_earnings`); set back to
  the open profile. Limit stated in `docs/PRIVACY.md`: three chips in the whole network allow a chain of 3 only for a
  sender that is none of them and only when the three can be strung together without entering a device twice.

## 0.101 (2026-12-22) · Generalprobe 7, rounds get their turn

- Node only (byte-mesh 0.101, task 1999). Generalprobe 7 started with one chip place; it certified round 1 after 2.5 min
  and never rounds 0, 2 and 3 («Round 0: waiting for the chip places' certificate of its inputs», two laps long). Two
  causes in the proposer slots (`mesh/rounds.py`, `docs/REWARD.md` §19): the draw of a place's time was the same in every
  lap, so the place drawn last had the shortest slot for ever (round 0: 1.00 of the lap = a slot of 0 s; round 2: 0.88 =
  74 s), and the node asked for votes only every quarter round, so slots shorter than 150 s were mostly missed. Now every
  lap after the first draws the order anew, every slot lasts at least a quarter round, and a node acts the moment its slot
  begins. Certificates made with 0.100 (all in lap 0) verify unchanged; nothing in the money rules changed. The PC's TPM
  binding for the new network travels in `mesh/roots/tpm_purses.json` too (bind_purse 20:50, number 1113).

## 0.100 (2026-12-22) · Generalprobe 7

Version code scheme: from here on the code is major*1000+minor (0.100 -> 100, 1.0 -> 1000); up to 0.99 it was
major*100+minor, which would have given 0.100 and 1.0 the same number. «1.0» stays the maintainer's call. the owner's
decisions of 22.12.2026 17:12-17:58 (byte `docs/OWNER-ENTSCHEIDE.md`), task 1999, three agents (gp7-privacy, gp7-browse,
gp7-rounds).

- **Relays are drawn at random from the whole network** (node `mesh/privacy.py`, decision 17:54, HARD). Up to 0.99 the route
  choice counted relays by owner (an own-devices group = one owner) and never took two devices of one owner, so a home with
  six devices in one group never had 3 relays («Only 1 of 3 relays reachable right now», «No relay available, you set 3»).
  Now a chain is a random path through the link graph: at every position a uniform draw among the eligible neighbours not
  yet in the chain, with backtracking; each device at most once; no preference by distance, owner, way, price or speed
  (only the user's own speed filter and dead devices fall out). **Eligible relays are devices with a verified chip place**
  (TPM binding or Android key attestation, the same places as the round reward; one chip = one relay slot, the Sybil
  guard of the random draw). The chain is kept for a connection while its relays stay reachable; a relay that disappears
  is redrawn for its position alone. The level is only the number of relays (0 red, 1-2 yellow, 3+ green).
- **Nothing about owners anywhere** (decision 17:49/17:50, HARD): no «own device: direct, nothing to hide» level, no blue dot,
  no «N different owners», no own-gateway shortcut; an own device is a destination or a relay like any other and earns the
  same. The group keeps its wallet, checkpoint trust and chat sync; those are not route choice. App: `ui/privacy.js` colours
  only from the count; sentence under the slider «Relays are drawn at random from the whole network for every connection;
  each device at most once.»; expert line «N relays available right now.»
- **Web pages arrive whole** (decision 17:12; `ui/app.js`, `ui/finder.js`, node `mesh/internet_exit.py`). The app had turned every
  page into a reader card (it showed the first `<article>` only: example.org = title, subtitle, one paragraph); the gateway had
  sent the full page. Now the default is the whole page in a sealed frame (CSP none, pictures as data: URLs, inline CSS
  sealed, no scripts, no request leaves the WebView; links inside open as a new BYTE request), «Reader» / «Full page» is a
  button in the way line and stays chosen. A page above the limit comes first without pictures (`full_light`), then as
  reader mode; the card says so. Lab (user-relay-gateway): example.org 94 kB in 5-8 s with 6 articles and 2 pictures, Wikipedia
  «Computer network» 576 kB in 1.5-1.9 s (reader 46 kB in 1.0 s), Bing 10 hits in 3-5 s; WebView requests to the internet 0.
- **Rounds cannot get stuck any more** (node `mesh/rounds.py`, `mesh/notary.py`, `docs/REWARD.md` §19). Generalprobe 6 stood still
  from round 11: the proposer voted for its own body first and a voter never signed a second digest, so two places that
  disagreed were deadlocked for ever («1 of 2 places on my inputs»); from round 23 the threshold «> 2/3» demanded all 3 of 3
  places while phone E, cut off for a day, knew inputs nobody else had («a ticket unknown here») -> 134 open rounds. Now a
  place votes only after at least two thirds of the places signed that they can verify the body (prevote -> polka -> vote per
  proposer slot, Tendermint lock rule), the threshold is ⌈2n/3⌉ (2 of 3), and a stronger majority certificate replaces an
  island's own certificates, so a returning island adopts the majority. Money rules unchanged. Old 0.99 nodes cannot certify
  with new ones (intended: Generalprobe 7 is a new network).
- Generalprobe 7: new genesis block «BYTE | 2026-12-22T19:00:00Z | Generalprobe 7 …» (network a007144e…, payout:whole,
  lot:place), every device reset to zero (the owner's order 22.12. 17:11).

## 0.99 (2026-12-22)

- Node only (byte-mesh 0.99, task 5874): after a checkpoint is adopted, stake statements the list no longer covers go back
  to the waiting slot, so a fresh device sees the real committee (phone A showed a stale 44 % staker and no certificate
  could pass); an offline payment whose payer is not covered in the list this device holds is labelled «uncovered» (the
  wallet card and `pending_in` say so, one event per receipt) instead of waiting for ever. Nothing is dropped, nothing in
  the money rules changed. Found on the real devices: the laptop holds 50 «not confirmed» payments of phone E, which had
  derived rounds on its own while cut off and pays with money the network does not know (byte-mesh `docs/NOTARY.md`).

## 0.98 (2026-12-22)

- **One BYTE app again on Android** (the maintainer's decision 22.12.2026 15:21, variant A; task 5874). The split of
  0.93–0.97 into BYTE Core (`org.bytenet.app`, node and a small wallet) plus a separate BYTE App (`org.bytenet.byteapp`, the
  interface without a node, paired over the core API) confused the first real use: a phone that got the core update lost
  chat and browser until the second APK was installed and allowed, and a withdrawn pairing left the phone with no way back
  it could see. Now `platforms/android/build.sh` builds **one APK** by default (`BYTE_FLAVOR=full`): package
  `org.bytenet.app`, label «BYTE», node inside, the whole interface, nothing to pair. The core API and Settings › Apps stay
  inside and open, so foreign apps can dock on later (a store comes later). The flavors `core` and `app` remain as build
  options for other publishers (`Flavor.java` treats a `full` marker like `core`). The second APK is no longer built or put
  next to the release; phones that have `org.bytenet.byteapp` can uninstall it.
- **Withdrawing an app asks in plain words** (Settings › Apps, `ui/apps.js`): the trash button opens a short question under
  the row («… loses its key to this core at once … Nothing of your BYTE is touched. The app can ask again any time; the
  request then shows up here and you allow it again») with Withdraw / Keep, instead of «tap again». The link card of an
  app without a node says «Allow this app in BYTE» / «Open BYTE» (there is no «BYTE Core» on the phone any more).
- Node 0.98 (byte-mesh): a fresh device takes its first checkpoint from an own device and asks for one, a payer's TPM
  history counts as complete from the checkpoint, and TPM payments get a confirmers' certificate too: the three «Offline
  payments · not confirmed» that phone A held for 15 hours (two from the PC, one from the laptop) can now become secure
  (byte-mesh `docs/NOTARY.md`, `docs/TPM-PURSE.md`, `tests/test_fresh_node_checkpoint.py`). Nothing in the money rules
  changed: acceptance and sync only.

## 0.97 (2026-12-22)

- **«Relay for others» shows what you really earn** (task e4bf). The numbers earned today / in 7 days / in total came from the
  node's `earned` counter, which is gross: a relay in the middle receives the next hops' money together with its own (the
  sender promises each relay the next hop's price plus its wage), so with the default three relays the first relay saw
  three times its wage. The node now counts what it passes on (`forwarded`, byte-mesh `onward` book) and the app shows
  earned minus forwarded (`ui/home.js EARN.net`); the 7-day lines grow by the net counter. Lab: relay at 50 % over two
  relays, balance +557 BYTE, old display 1671 BYTE, new display 557 BYTE (`byte-mesh/tests/test_relay_income_net.py`).
  New `tools/earn_test.js`.
- **One short line under the wage slider** on the Relay page and in the first-start question: «1 BYTE for every byte
  through you», below 1:1 «0.5 BYTE for every byte through you · less than 1:1, never a loss», at 0 «Free · you ask
  nothing …» (`CNX.wageLine`, live with the slider). The longer sentence of 0.96 stays in the price sheet per way.
- **Browse never strands on a gateway without internet** (node, byte-mesh 0.97): a gateway's offer says whether its own
  internet works (TCP and name lookup), such a gateway is left out while another exists, and when a gateway answers
  «cannot reach» the page comes over the next gateway in the same call («Try again» no longer hits the same dead end).
  Found on the real devices: the laptop's cheapest route landed on a Linux phone with a route but no DNS.

## 0.96 (2026-12-22)

- **A relay wage below 1:1 cannot cost BYTE** (task 04fa, checked in the node, no code change there): the sender promises each
  relay the next hop's price plus the relay's own wage and the relay refuses a request whose margin is below its wage
  (`node._relay`), so a relay earns wage x bytes at any wage (0 % = nothing, never less). The own balance is already the
  floor: without BYTE for the next hop the relay answers «own balance does not cover the relaying» and stops. New test
  `byte-mesh/tests/test_relay_wage_floor.py` (two relays 50 %/100 %, a free relay in the middle, a relay without balance).
  The wage sentence under the slider now says it for wages below 1:1: «Below 1:1 you earn less, you never lose BYTE.»

## 0.95 (2026-12-22)

- **An unanswered pairing request expires for the app too** (byte-mesh `apps.collect`, task 45cd): the core forgets a request
  after 10 minutes without the owner's answer, but 0.92 still told the asking app «pending» (the owner's list hid it),
  so the BYTE App on phone A waited forever on an id the core had forgotten. Now the app learns «unknown or expired» and
  asks anew; the owner sees the fresh request. Test `test_core_api` store test.
- The Core Wallet shows no unread badge (its icon carried the «2» of the chats of the app before the split).

## 0.94 (2026-12-22)

- **BYTE Core stays alive behind the BYTE App** (`NodeService.java`, core flavor only; task 45cd). First real test of the
  two APKs on phone A (MIUI): the BYTE App came to the front, seven seconds later MIUI killed BYTE Core as a cached process
  (logcat `am_kill … PeriodicCleaner(pressure)`), the node died with it and the app had no core. Now the node's watchdog
  starts a foreground service with one quiet notification («BYTE Core is running», importance min, no badge) while the
  node runs, the usual Android way for an app that must keep working in the background. 0.93 was on the devices for a
  few minutes only; 0.94 is the same build plus this service.

## 0.93 (2026-12-22)

- **BYTE Core and the BYTE app: two products from one source** (`docs/CORE-WALLET.md`; plan byte `docs/CORE-SPLIT-PLAN.md`
  steps C3–C5, owner 16.12.2026 17:29 «Core Wallet and our proposal for an app on top», his yes 22.12. 08:11, task
  45cd). `ui/flavor.js`: the same interface runs as the **Core Wallet** (Home, Wallet, Settings; no chat, browser, names,
  hosting) or as the full **BYTE app**. Android builds two APKs (`build.sh BYTE_FLAVOR=core|app`, `Flavor.java`): **BYTE Core**
  = `org.bytenet.app` (the name the chip place counts for), node, ways, VPN, chip signer, Core Wallet; **BYTE App** =
  `org.bytenet.byteapp`, the full interface without a node (a few MB), pairs with the core next to it over the core API
  (`CoreLink.java`: asks once, the owner allows it under BYTE Core › Settings › Apps, then signs with its own token and
  `X-Byte-App`); until then Home shows one card what to do, with a button that opens BYTE Core. Desktop: `BYTE_CORE=1` shows
  the Core Wallet, the processes stay as they are. Nothing was removed for users: a phone that updates `org.bytenet.app` to
  0.93 gets BYTE Core and installs the BYTE App next to it for chat and the rest.
- **Settings › Apps** (`ui/apps.js`, both flavors, the owner's interface only): an app that asks to be paired stands on top
  with its name and the rights it wants in plain words (send BYTE up to … at once, … a day · send messages · take messages
  of kind … · change settings · chat, browser, files and the other services · read balance and state), ✓ allows, ✗ declines;
  allowed apps below with their rights and what they spent today, one tap + a confirming tap withdraws. A new request
  shows as a toast wherever the owner is. An interface that is itself an app on the core gets 403 there and hides the group.
- **byte-core only** (byte-mesh `node --core-only` / config `core_only`): the node answers the core API alone and refuses the
  service API with 404, the owner included; `mesh/layers.py` `core_modules()` / `service_modules()` / `is_core_file()` name
  the package cut (update modules belong to the core on purpose). Files are still not moved (LAYERS.md, on purpose).
- Tests: `tools/core_wallet_test.js` (5), byte-mesh `tests/test_core_api.py` 13 (CoreOnly new), `tests/test_layers.py` 6.
- Open (honest): the BYTE App has no update channel of its own yet (a new platform name in the manifest would break every
  node before 0.93), it is installed by hand; the app does not offer to install the core, it only says that it is missing.

## 0.92 (2026-12-22)

- **Core API v1 for foreign apps** (byte-mesh `mesh/apps.py`, `docs/CORE-API.md`; plan byte `docs/CORE-SPLIT-PLAN.md`,
  owner 16.12.2026 17:29 «Core Wallet and our proposal for an app on top», task a046). Until now every interface
  used the node's one token. Now a foreign app pairs without it (`POST /api/apps/pair`, the owner approves), gets its own
  token and only the rights the owner granted: read, pay per call and per day, send, message kinds, settings, service
  API. New calls: `GET /api/events` (running `seq`, long poll), `GET /api/receipts` (the own books), `POST /api/send` (a
  message of an own kind to the app on another device, paid by the one price rule), `GET /api/kinds`, `GET /api/apps/me`;
  owner: `GET /api/apps`, approve / decline / revoke / rights. The service API (chat, browser, …) stays the reference
  app's and may change; the core calls are frozen as v1. This app is unchanged: it keeps the owner's token and every
  right; an «Apps» card (approve, rights, revoke) comes with the Core Wallet step. byte-mesh `tests/test_core_api.py` 12.

## 0.91 (2026-12-21)

- **Android update: the one switch Android needs, then one tap** (`MainActivity.installUpdate`, `UpdateInstaller.allowed`,
  `ui/update.js`; owner 21.12.2026 23:06 «None of this works yet», task cb9a). Android hands an APK to its installer
  only after the owner allowed BYTE under «Install unknown apps»; phone A saw only «not allowed to install unknown apps from
  this source» and the page had greyed Install after its single hand-over, so the phone stayed on 0.87. Now: not allowed →
  the app opens exactly that setting, back in the app the update continues by itself; Install stays usable on Android while
  the file is loaded (every tap hands it over again); the installer's answer stays in the line under the version.
- **Own gateway next door answers direct** (byte-mesh `node._apply_privacy`): the phone on mobile data has one neighbour, the
  laptop (own, shares its internet), the PC behind it; the cheapest route ran over the laptop as a relay and the laptop, with
  everything staked, said «own balance does not cover the relaying». Among own gateways a direct neighbour goes direct.
- **Honest note when the only way has more relays than set** (byte-mesh `privacy.too_few`): «Reachable only over 2 relays right
  now, 1 of them independent.» instead of «Only 2 of 1 relays reachable right now.»; «Search with 2 relays» takes it.
- **Pairing link for own devices** (`/api/own/invite` `link` = `byte://own/…`, Android intent filter, `INV.open`): opened on the
  phone it joins My devices like the QR text, nothing typed (docs/OWN-DEVICES.md).

## 0.90 (2026-12-21)

- **The place lot holds only in a network made for it** (byte-mesh `fairnet.place_lot`, tag `lot:place` in the genesis name,
  like `payout:whole`; `lottery.derive(place_lot=…)`, `rounds._place_lot`). 0.89 applied the place lot to every network as
  soon as a node ran it, so an older network would have been minted differently by nodes of different versions (a device
  still on 0.88 derives the start share from the same certified body). A money rule never changes under a running
  network (owner 15.12.2026 18:23): generalprobe 6 keeps the start-share rule on every version, and every block made
  since 0.90 carries `lot:place` by default (`python -m mesh.fairnet new … [--lot none]`). Tests `tests/test_place_lot.py`
  (11), `tests/test_fairnet.py` (task a2db).

## 0.89 (2026-12-21)

- **Taking part is the lot: the place lot** (byte-mesh `lottery.PLACE_LOT`, `lottery.derive`; owner 21.12.2026 22:41, task
  a2db). Every device with a verified chip that takes part in a round (commit and reveal of the free control channel, Relay
  on) holds one free minimum lot of 1 B in the 80 % relay pot; drawn wage tickets add on top. So a device that starts
  with 0 earns from its first round without paying anything, and a quiet round with stake pays its relays (before, the
  stakers took the whole round or the relay pot stayed unminted). Control-channel bytes never count per byte (chatter is
  free to make), a key without a chip holds no lot, several accounts on one chip are one lot. Role «relay» for
  everybody; «start» stays for networks minted before 0.89. The money rule holds from the next network on (an older
  network keeps minting its certified bodies). Docs byte-mesh `docs/REWARD.md` §18, `docs/PLACE-LOT.md`; tests
  `tests/test_place_lot.py` (10).
- **The node's own wage ticket is off by default** (byte-mesh `rounds.ticket_amount`, setting `wage_ticket` 0; set ≥ 1 B it
  works as before). The History card «Wage tickets» therefore no longer appears on a fresh network; where an owner sets
  the ticket, the card says it is the owner's setting (`ui/history.js`). Explorer: role «start» named as the rule of
  networks before 0.89 (`ui/explorer-tabs.js`).

## 0.88 (2026-12-21)

- **Both sides name a link alike** (byte-mesh `link.handshake`): the dialer puts the kind it dialed (`wifi` / `internet`)
  into its hello and a TCP listener takes it for the link. Before, the laptop called its tunnel link to the phone on mobile
  data `internet` and the phone's listener called the same link `wifi`; the route choice drops a link the two offers name
  differently, so the phone saw the laptop's internet gateway and had «No route to this device right now» for every
  search (owner 21.12.2026 20:05 «None of them work»). The route choice also counts a link one side still calls `wifi`
  and the other `internet` (an older node) as an internet link; a `wifi` link over a tunnel gets the internet's silence
  time. Tests `tests/test_link_kind.py` (task ccd0).
- **Own gateway direct** (W10 for the web): to an internet gateway that is one of the own devices the connection runs
  direct, whatever the privacy slider says (relays in front of one's own device hide nothing from oneself); before, the
  slider's 3 relays made every search through the own gateway end in «No relay available, you set 3». Test
  `test_privacy.RealNodes.test_own_gateway_runs_direct`.

## 0.87 (2026-12-21)

- **Guest firewall uses the iptables that works** (byte-mesh `hotspot.iptables_bin`: `iptables-legacy` first): on phone B
  the nf_tables `iptables` of its 4.9 kernel fails («Could not fetch rule set generation id»), so 0.85/0.86 set no
  `FORWARD DROP` rule there (the device forwards nothing anyway: `ip_forward` 0, `-P FORWARD DROP`). Test
  `tests/test_hotspot.py` GuestFirewall (task f487).

## 0.86 (2026-12-21)

- **Mobile data is a full way, on from the start** (owner 21.12.2026 18:35: the phone on mobile data, own hotspot open,
  no Wi-Fi, showed «Connection restricted – Connect to Wi-Fi»; he does not want it forced into a Wi-Fi). Android
  `Connection.pathAllowed`, the desktop shell `paths.rs` and the node's `nearby.allowed` allow Mobile data and Internet
  from the first start (a saved choice of the owner always wins; the monthly limit guards the data plan). The Android
  self-test no longer calls a phone without Wi-Fi «restricted»: with mobile data on it says that the devices meet at a
  BYTE node that is reachable from the internet, and only without both ways it asks for Wi-Fi or mobile data. The Connect
  page lines of Internet and Mobile come from the node's internet way (`/api/status` `p2p`: no meeting point yet, meeting
  point known but silent, mobile network blocks direct links) instead of «Searching» forever (`CNX.inetWayLine`).
- **Tunnel links are internet links** (node): a link arriving over a VPN / tunnel interface (`tun0`, `wg*`, `utun*`) was
  classed as cable and a phone, which has no cable switch, reset it at once (the laptop dialled the phone over the owner's
  device net and saw «Connection reset by peer» every 4 s). Now it is the way `internet`, the Internet switch decides, the
  app shows it under Internet. Tests byte-mesh `tests/test_tunnel_way.py`, app `tools/connect_test.js` («Mobile data /
  Internet say what the node's internet way can do»). Docs byte-mesh `INTERNET-P2P.md`, `NEARBY.md` (task 75c8).

## 0.85 (2026-12-21)

- **Settings > Updates is one compact card** (owner 21.12.2026 18:28: the area was long, not responsive and hard to
  read). Two summary rows say what matters: **this version** with its state in one line («Up to date», or «0.85 by
  BYTE releases · checked by 2 you follow · loaded») plus the round «Check now» and the «Install» chip; and **whom you
  follow** («Following BYTE releases (first publisher)» / «Following nobody» / «Following 3»); at the first start the
  one-time choice **Keep / Follow nobody** sits right in that row. Everything else is folded under the chevron: the
  switch «Install recommended versions by itself», the follow list (Unfollow = round ×), «Rebuilt the version you run»
  (Follow = round +), «Other versions in your network» (Follow +, Install… arrow; the warning stays), «Give copies for
  free» as four chips, last check and build id. Round icon buttons carry their label as tooltip and for screen readers.
  On a narrow screen the buttons wrap under the text instead of squeezing it into a thin column (`ui/update.css`);
  checked at 360, 420 and 1280 px: nothing overflows, the folded card is 278 px high at 420 px (was about 900 px over
  five cards), the narrowest text column 186 px (was 140 px). Bug found on the way: the soft redraw (`morph`) reuses
  buttons by position and keeps their old `onclick`, so a button that was «Keep» a moment ago still carried that
  handler while it looked like the chevron; the card now has one delegated click handler and reads the DOM at click
  time. The security model is untouched (no release key, follow list, rebuild notes, nothing installs by itself);
  the proposals from the review are in byte `docs/OWNER-ENTSCHEIDE.md` and byte-mesh `docs/UPDATE-OPEN.md` §12.
  Test `tools/update_ui_test.py` (41 checks). Docs: `docs/UPDATE.md` (task 85ad).


- **Own hotspot: open where the device can, the password in the name where not, guests only through BYTE** (the owner
  21.12.2026 18:26, 18:35, 18:38, 18:39, task f487). *Root phone (phone A, Magisk):* the app opens an **open**
  `BYTE-Mesh-XXXX` soft AP (`cmd wifi start-softap … open`), the node serves the welcome page on the hotspot address and a
  captive DNS on port 8453, the app's iptables send the guests' DNS and HTTP there and forward nothing: whoever joins lands
  on the BYTE page (what BYTE is, the app, the internet only through BYTE). *Linux (phone B):* hostapd open as before, now
  with `FORWARD DROP` on the hotspot interface (`guest_firewall`), the MediaTek AP switched on per node config
  `hotspot_mtk_ap`, a hotspot left under an old name is reopened under the current one. *Windows:* a BYTE hotspot that
  must have a password is named `BYTE pw 48213977` (eight digits from the node id = the password), but the Mobile Hotspot
  is the system's NAT and is **never opened by BYTE any more**, whatever «Share internet» says (HART: guests never get
  the host's internet directly); the PC's own locked hotspot stays untouched. *Android without root (phone C, D, E):*
  Android gives a LocalOnlyHotspot a random name and password no app may set (the `SoftApConfiguration` overload is a
  system API on every Android), it has no upstream by itself (measured: `tetherctrl_FORWARD DROP`, no NAT); the app now
  tells the node its address so the welcome page runs there (`http://<address>:8480/`), and Settings › Ways to connect
  shows **«Others join here»**: one big Wi-Fi QR code (240 px) for the other phone's camera, the name with the password
  or «open», the reason in one sentence, and «Get BYTE here» with the page's QR (`CNX.hotspotJoin`). The system hotspot
  of the phone is not offered (it would hand out the phone's internet). The Android app joins open BYTE networks
  without a password and reads the password of a `BYTE pw` name. Node: `hotspot.digits_for/pw_name_for/pw_in_name`,
  `guest_firewall`, `Driver.hosting_ssid`, `offer(own, addr, open, captive, closed)`, `Welcome.sync(addr,
  captive_external)`, `DNS_FALLBACK_PORT`; welcome page point «Internet through BYTE». Tests: byte-mesh
  `tests/test_hotspot.py` (PasswordInName, StaleName, AppHost, GuestFirewall), `test_welcome.py`,
  `test_share_internet_off.py` (never hosts on a NAT hotspot); app `tools/connect_test.js` (hotspotJoin ×4),
  `tools/hotspot_test.py` (41 checks: QR order like the node, digits, firewall rules). Docs: byte-mesh HOTSPOT.md
  («Guests»), WELCOME.md, byte-app README/APP-STRUCTURE, byte OWNER-ENTSCHEIDE.md, STATUS.md.

## 0.84 (2026-12-21)

- **«Relay for others» › Internet is on from the factory** (owner 21.12.2026 17:36: «For Relay for others, make Internet
  on by default»). A new install, or a device whose owner never chose, shares its internet (gateway, 1:1 + 1 %, never
  free) as soon as relaying is on: the first-start «Yes», the Home card and the Relay switch send `exit.active` true unless
  the owner once tapped «BYTE only» (`settings.shareInternet` false, kept for good; `HM.inetDefault`). The node does the
  same without an app: a config without `exit` gets `pricing.gateway_default()` with `active` true
  (`pricing.GATEWAY_DEFAULT_ON`); a saved `exit.active` is never touched. The exit works only while the Relay switch is on
  (`Node.exit_on`: no exit in the offer, web requests refused, the BYTE hotspot hands out no system internet while
  `pause_relay` is set), a gateway is always a relay too. The first-start question says plainly that the internet is
  shared and that websites see this device's address. Replaces «gateway off from the factory» (12.12. 08:11, 09:20).
  Tests byte-mesh `tests/test_gateway_default_on.py` (4), `test_internet_transport` (`/api/status` exit `on`), app
  `tools/connect_test.js` («Internet is ON by default»). Docs: byte-app README/APP-STRUCTURE, byte-mesh README,
  PRICING.md, PRIVACY.md, byte `OWNER-ENTSCHEIDE.md` (task 7d9f).

## 0.83 (2026-12-21)

- **History: wage tickets of an earlier network are not summed in, and a ticket shows no minus.** After the network
  reset of dress rehearsal 6 the PC showed «Wage tickets · 96 rounds · −96 B» at 17:31 (the owner: «schon wieder minus 96
  bytes»): the node had bought 9 tickets in the new network, but the History store of the app (a cache of the node's
  events) still held the 87 tickets of dress rehearsal 5 from the same calendar day (00:05–14:25) and bundled them with
  the new ones into one row. Now every stored row carries the network; rows of another network, or older rows from
  before this network's start (`rounds.start`), leave the store the way the node deleted its own events. A ticket is
  money that goes around (1 B into the relay pot, back as round reward to the drawn relays), not a loss: the row shows the
  sum without a sign in a neutral colour and says how much ticket money came back the same day («9 rounds · 1 B a round
  into the relay pot · 14 B back as round reward», reward role `route`). Test `tools/history_test.js` (task e325).

## 0.82 (2026-12-21)

Dress rehearsal 6 (task 6042, owner 21.12.2026 14:04: «all corrections, check errors, restart the network, delete
everything»): the bundled genesis is a NEW block, «BYTE | 2026-12-21T14:45:00Z | Dress rehearsal 6 of the main network: restart from
zero, whole round paid out, name fees into the round reward (0.82) | payout:whole» (start 21.12.2026 14:45 UTC,
circulation 0, the «payout:whole» rule of 0.81 in force). Every node moves the files of the dress rehearsal 5 to
`networks/` by itself (keys, contacts, chats stay).
- **Name fees paid while no stake committee exists join the round reward** (networks with the tag only): the audit 4de8
  found them burning on the rule account because they carry no fee certificate; now a node counts them for the first
  round that opens after the epoch following the record's signed time (byte-mesh `names.pot_fees(older=True)`,
  `rounds._whole`, `tests/test_names_fee_older.py`, `docs/REWARD.md` §17). Older networks keep burning them bit for bit.
- **History says what a wage ticket is.** The PC showed «Wage ticket · 82 rounds · to drawn relays · −82 B» all day, which
  read like a relay fee that never changed (owner 21.12.2026 13:36). The row is the node's own wage tickets: one ticket
  of 1 B every 10-minute round into the relay pot of the round reward (byte-mesh `mesh/rounds.py`, setting `wage_ticket`,
  0 = off), bundled per day, one more every round. Now: title «Wage tickets», line «82 rounds · 1 B a round into the relay
  pot · back as round reward», and the opened row explains the draw (three chip relays get the ticket, their share of
  the 80 % relay pot follows it). No money moves differently (task 2ce8).
- Android: the reference app is signed with its own backed-up release key (RSA 4096, valid until 2056) instead of the
  build machine's debug keystore; the build tool verifies the signer and the release manifest carries the hash of the
  unsigned APK (`unsigned.android`). Same code as 0.81, new signature: every phone with the debug-signed build installs
  this build once by hand (`docs/UPDATE.md`, «The reference app's key»). Known gap: no 12-words backup / restore in the
  Android app yet.

## 0.81 (2026-12-20)

Re-check of the state before the main-network decision (task 9b08); no behaviour of an existing network changes:
- **The «payout:whole» rule is now in every build.** 0.80 and older refuse a genesis block with the tag «| payout:whole» in
  its name (name check), so the whole round could not have started on the devices. With 0.81 a network cut with
  `--payout whole` pays out every round's whole reward + fees (a side without weight gives its pot to the other, remainders
  unit by unit); every network made before keeps its rule bit for bit.
- Independent re-count of the issuance (`tests/test_supply_audit.py` in byte-mesh): the schedule sums to exactly 21 YB, no
  round of either rule mints more than reward + fees, a whole round mints exactly that.

## 0.80 (2026-12-20)

- **«Continue with 1 relay» really continues**: when the only relay to a contact is a device of the sender's or the
 receiver's own group, the app offers that route at its honest level (red); choosing it now sends the message or payment
 over it. Before, the node planned strictly again and the message stayed in the outbox for ever (real case: the Phone B
 reached the PC only over the Laptop, which is in one own-devices group with the PC; task 4de8).

## 0.79 (2026-12-20)

Security and economy audit plus the real test with 0.78 on PC, Laptop and Phone B (task 4de8):
- **Round bodies can no longer leave honest places out** (anti-fraud G1): a chip place now refuses to sign a round body
 that leaves out its own chip-signed, timely reveal. Before, a single chip that proposed first could drop every other
 place from the round and take the whole reward.
- **A late wage ticket no longer counts through the proposer** (G2): a ticket in a body must have reached the confirmer in
 time as well, the same rule as for its own settlement.
- **Proposer time per chip place, not per account** (G3): 200 accounts on one chip proposed first in 38 of 40 rounds;
 they now share the one time of their place.
- **A phone's place needs the chip's own word** (G4): «locked bootloader, verified boot» counts only from the
 hardware-enforced part of the attestation, not from the part the operating system writes.
- **Relay invoice paid once**: a receipt the relay holds as an offline payment now answers its invoice; the real Laptop
 billed the Phone B 902.94 BYTE a second time for a relay fee already paid.
- **Chat shows a yes that did not go out**: since 0.78 the node keeps my yes / no to a friend request in an outbox when it
 finds no way; the app now shows it under Chat › New chat › Requests and on the contact's card («Your yes is not there yet
 · reason» with «Try now» / «Send with X relays»), and after Accept it no longer says «Now a contact» while the yes waits.
- Tests: the test runner finds the `byte` and `byte-mesh` checkouts next to the main checkout also when it runs in a git
 worktree (programs_test was red there: no program examples); profiles_test waits for the header after the switch back
 instead of reading it while the page reloads.
- My devices: a device that was removed can be paired again; the newest certificate of a device counts, so a new
 pairing after the revocation belongs again on every device (byte-mesh `owndevices._check_members`, task a4bd).
- My devices: the wallet balance of the group is shown as an amount (fmtAmount, «3.87 ZB») instead of a raw number
 («3.86999999999997e+23»), seen on the Phone A Phone F (task a4bd).
- My devices: a QR invitation from a device without a listen address of its own (the PC app) was refused with «This
 is not a BYTE invitation»; the empty address list is allowed now (byte-mesh `own_join`, test_own_devices, task a4bd).
- Publish > Program: the address line is one short line («Opens at name.byte/app/…, your site stays»), so the Run
 button stays in view on a small window also with a long name (task 6246).

## 0.78 (2026-12-19)

Found by the real test on PC, Laptop, Phone B and Phone C with 0.77 (task 6246):
- **Rounds heal after a crash**: a node that lost its ledger journal in a power cut (PC 17.12. 14:58) still held the
 round certificates but never minted their rule receipts again: rounds 8-13 of the dress rehearsal 5 were missing on the
 PC only. At its next start a node now mints the rule receipts of every held certificate that its ledger lacks (never two
 versions of one round); after a fork choice the stronger certificate also counts after a restart.
- **Contact requests show what really happened**: a request whose fee the other side refused (e.g. paid in an earlier
 network) shows «failed» with the reason instead of «Delivered»; a yes or no that could not go out waits in an outbox and
 goes again; a delivered request can be sent again without paying the fee a second time.
- **A payment over a relay stays cheap when the recipient lacks history**: the missing TPM history went as one big message
 priced by size (14,992 BYTE for a payment of 1 BYTE over one relay); it now goes in small packets at the flat payment
 price each.

## 0.77 (2026-12-19)

The four open branches of task 96c3 and a test round over everything (task 6246):
- **Internet exit: page cache per proven requester** (`gateway-cache-96c3`): a gateway no longer answers one requester
 with a page another requester fetched; each proven requester has its own cache.
- **Beacon in time** (`beacon-zeit-96c3`): a lot commitment moves the seed of a round only where it arrived while the
 round before ran; a commitment sent afterwards can no longer steer the draw (seed grinding).
- **TPM purse bindings travel by gossip** (`tpm-gossip-96c3`): the binding, stamped by the TPM, and the AK record with the
 EK chain up to Intel's OnDie root reach every node; binding a purse no longer needs a new build.
- **Own-device contact removal** in the same second as the entry removes it (`tests-96c3`).
- **Empty reward rounds**: a node that catches up many rounds writes one line («Rounds 51-338 (288): … nothing to mint»)
 instead of one per round, which pushed every real event out of the history (also the app's history after a start).
- One runner for the app tests (`tools/run_app_tests.py`, `docs/TESTING.md`); red and flaky node tests fixed.

- **Publish > Program installs again** (task 6246): since «one name» (15.12.) the Program side still had a typed name; Run
 stayed disabled (the own names were never loaded there) and installing claimed the bare word and failed with «Not your
 name». Now it offers your own names like the web site side (the main name first, «Choose your name» when you have
 none); Run installs and starts the program and hangs it under the chosen name as a path, `name.byte/app/<program>`
 (decision 16.12.2026, 0.72: programs are paths under a name), the line shows that address. The name's own site, wallet
 and device stay; My programs shows each program's address.

## 0.76 (2026-12-17)

The open branches after the review of 17.12. (task 7bad):
- **Relay wage in percent, also below 1:1** (decision 12.12. 10:57, W27; until now only on the unmerged branch
 `wage-a72f`): the node takes the wage itself (`wage`, 0 % free, 50 % = half a BYTE per byte, 100 % = 1:1), the slider
 no longer snaps 1-99 % to 1:1, the price sheet per connection offers 50 % to 150 %; a new device starts at 1:1 (before
 1:1 + 1 %), every device keeps its price (markup m = wage 100 + m); the gateway stays 1:1 plus its fee (byte-mesh
 `docs/PRICING.md`).
- **Hotspot hub tells a client again after a reconnect** (Phone A Phone F 12.12.: the new link never heard of the hub; branch
 `hub-reannounce-fc1f`).
- **Network map bound**: fake keys can no longer fill the memory of every node (at most 20,000 live offers, 50,000 kept;
 the oldest go first). Memory only, the same for everyone.
- **TPM purse binding refuses while a BYTE node runs on the PC** (dress rehearsal 5: the binding was made beside the old
 network's node, which used the next counter number, and the PC could not pay); the PC purse of the rehearsal network
 is bound again with every node stopped and ships in this build.

## 0.75 (2026-12-17)

One build for all devices after the four-part review of 17.12. (tasks da90, 61b2, 1fe5, baf6):
- **Ledger split of dress rehearsal 4 fixed** (task da90): every round is certified by the verified chip places from round
 0 (one chip = one vote, more than 2/3), no node mints its own view any more; certificates carry their proofs, are always
 passed on once, wait when they cannot be checked yet and are archived, so a late node mints the whole history; a
 stronger certificate replaces a weaker one; a stake statement that arrives before its money waits instead of being
 dropped (byte-mesh `docs/REWARD.md` §13, `tests/test_round_places.py`).
- **Net security** (task 61b2): only the lowest certificate of an attestation chain may carry the attestation (a forged
 chain gave any number of places); a malformed offer can no longer stop the main loop of every node; «own device» only
 for members of the signed device group; negative relay prices and a declared size below the real one are refused; a
 reply above the promised size is cut (byte-mesh `docs/PRIVACY.md`, `docs/PRICING.md`, `tests/test_net_security.py`).
- **Names without a total** (task baf6): the network kept at most 4000 certified name records of all names together, so
 from the 4001st device on no free name would have been confirmed; gone (only the limit per name stays).
- Updates neutral (task b278) and the app review (task 1fe5) below are part of this version.

- App review (task 1fe5, 2026-12-17): Send BYTE now names the fee that was really paid in the toast after sending
 («Sent · 105 B to Phone · secure · fee 1.01 B»); a payment whose confirmers' certificate is too big for the flat
 price goes without it (byte-mesh: 12 votes over two relays cost 13,806 BYTE instead of 2, the certificate travels by
 gossip); «Choose a name» says «You have … · not enough for this name yet» and keeps Claim off when the price is more
 than the wallet holds (before: an active button and an error toast); switched-off round buttons and chips look off
 («Lock 0 B» and Claim looked active); CDP tools work with websocket-client 1.x (no Origin header); app tests follow
 the decisions since 0.51 (Devices sheet names nobody, no nearby list, updates install by themselves only when switched
 on, mobile limit under Mobile, byte units, fees into the next round's reward, staking share chips); three tests of
 removed pages say SKIP retired.

- Surfing (tasks f6a4, 10b2): the «Search with» list opens at once (node list 4.4 s -> 0.002 s, a switch 8.8 s -> 0.004 s:
 the node no longer asks the network for a name at every look) and a choice counts at once; Bing really answers (asked
 as a desktop browser: 10 hits, addresses decoded); the gateway sends only the hit list (form «hits», 2 kB instead of
 the page); Google and Mojeek are not offered any more (Google answers no client without JavaScript, Mojeek sends a
 captcha page), a saved one is dropped; pages through a gateway come 10x faster (reader mode Wikipedia 19.4 s -> 1.1 s,
 a news site 13.7 s -> 0.7 s, full page 14.2 s -> 1.6 s: only the form asked for is built, pictures 8 at once), a full page
 too big for the line comes as reader mode, the title stands once; the app shows a glass card while a page comes (host,
 gateway, seconds, running line), asks the price once per gateway, says errors in one icon and a few words with
 «Try again», and the way line shows gateway, price, time and relays with icons instead of words; a search switched
 while typing never shows «No results» for words that were not sent yet (byte-mesh `docs/SEARCH-SERVICE.md`,
 `tools/surf_test.py`).
- Updates neutral (task b278): the start list of whom a device follows is a data file of the build
 (`mesh/start_follow.json`), no key in any program; Welcome and Settings > Updates ask once «Keep» / «Follow nobody»;
 «Rebuilt the version you run» suggests builders with a «Follow» tap; the Android build is reproducible
 (`SOURCE_DATE_EPOCH`, unsigned APK next to the signed one, `tools/repro_build.py` / `repro_compare.py`, two
 independent builds with the same SHA-256), own app id / keystore / lineage per publisher in `build.sh`; desktop zips
 reproducible; `LEGACY_PUB` only reads old manifests (`docs/UPDATE.md`).

## 0.74 (2026-12-16)

The four critical gaps of the internal audit of the round reward, closed (byte-mesh `docs/REWARD.md` §12,
`tests/test_audit_gaps.py` red before / green after, `tests/sim_audit_gaps.py` before/after):
- **Round certificate.** With confirmers, every round is minted from the inputs their certificate fixes (> 2/3 of the
 stake): all nodes mint the same, a node that missed a message mints the certified round; without a certificate nothing
 is minted; the timing rule remains only while nobody has staked.
- **Wage tickets in time.** A ticket counts for a round only if the node held it during that round, so nobody can wait
 for the next round's seed and pay a ticket drawn onto his own places (before: 100 % of the relay pot, after: the fair share).
- **Start share** to verified chip places only (before: 999 free keys with a 0-stake statement took 99.9 %).
- **One phone = one place.** A phone's place is its chip's attestation certificate (every key of one chip = one place,
 whatever app, profile or clone made it; no app signing key decides), and the chip signs the node's beacon of every
 round (`PlaceSigner.java`, `/api/place/sign`): a key attested once and then gone is worth nothing. Google's revocation
 list of leaked key boxes is bundled as a snapshot. Relay page: «Verified device · chip signs every round».
- **Proposer per slot.** The confirmers of an epoch are drawn into an order per round; the proposer of the current slot
 (half a round) asks for votes on its view and the others verify it (commitments and reveals carried, tickets a subset
 of what they know, seed recomputed) and vote for it: views that differ at a round's edge converge instead of leaving
 the round open (the lab had six confirmers in three views, none above 2/3).
- **Phones with remote key provisioning** (Android 13+) give every app its own attestation key: only a key the chip
 made for the app named `org.bytenet.app` holds a place there (50 renamed apps = 0 places; one per user profile remains).
 The Relay page says «another app» when the chip made the key for another name.
- Names: a reservation the wallet cannot pay for is refused with «Not enough BYTE for this name …» instead of waiting for
 a confirmation that never comes.

## 0.73 (2026-12-16)

- Names: the price of a name of one's own choice comes from the node: relay days by
 length (6+ letters ≈ 1 day, 4-5 ≈ 1 month, 1-3 ≈ 1 year) x the daily wage of a verified relay place of the day before,
 shown before the purchase as a byte amount with «≈ 1 day of relay earnings»; a name is valid one year from its payment,
 «Renew 1 year · <today's price>» on My names, «never expires» for the free name; «Reserved · confirmed in a few
 minutes» while the commit-reveal runs (nobody can take a name they saw in a request); the «For how long?» chips and
 «Limit reached» are gone (no cap per wallet, no price ladder); names from one character (byte-mesh
 `mesh/nameprice.py`, byte `docs/NAMES.md` §14).

## 0.72 (2026-12-16)

One identity, like the web:
- **Paths under a name:** `name.byte/<folder>` another web site, `name.byte/app/<program>` a program, `name.byte/live/<channel>`
 a live channel. My names > **Web paths** > Add a path: where (an own name or the short address), what (a published
 site, an installed program, a live channel that is on), the folder word; one tap shows it. Browse opens such an address
 with the rest of the path (second site, program path, Live page watching the channel); `blog.name.byte` still works.
- **Short address for everyone:** `three-words.id.byte`, free, from the identity key, shown in My profile and My names
 with Copy and Share; paths below it work the same; nothing is public until a path is added.
- **Chat per identity:** a friend accepted on one of your devices is a friend of all of them (no second request), a
 message to a person reaches whichever of their devices is in reach, all your devices show the same chat (copies with
 the device they came in on, read ticks follow), one chat per person in the chat list.

## 0.71 (2026-12-16)

Dress rehearsal of the main-network start «as if it were the real start»:
- **Relay round reward only for devices with a verified chip**: TPM binding or Android key attestation with
 the maker's chain and a locked boot loader. Every device still relays and earns its fees; without a verified chip there
 is no relay reward and no start share any more, the shared place is gone (byte-mesh `mesh/lottery.py`,
 `docs/REWARD.md` §11b; attack simulation: 1000 sham accounts without a chip = 0 %). Relay page: «Relay earnings need a
 verified device chip» (`ui/place.js`); `/api/place` carries `reward` and `known`.
- **Fees are not burned any more**: a name fee (own name, change) or network fee paid to the rule account
 is paid out again by the first round that opens after the epoch of its certificate, on top of that round's reward and
 split like it (20 % stakers / 80 % relays with a verified chip); the 21 YB cap stays. The friend-request fee goes to
 the receiver, as before. Names pages: «goes into the next round's reward».
- **Explorer:** the rule account (mints from nothing) is no row in the account list any more; the lab showed it as an
 account with «-940 EB» (byte-mesh `mesh/explorer.py`).
- **Lab** (byte-mesh `tools/start_rehearsal.py`): six devices incl. a laptop gateway, 21 steps: internet over BYTE
 through three relays, update over BYTE, stake in several lots, 20/80 split really paid, offline payment confirmed
 later, one lot unlocked alone with the 21 days in time lapse, chip rule, explorer numbers and answer times.

## 0.69 (2026-12-16)

Found with 0.68 on the real devices (task b17c):
- **Attestation accepted on the phones.** The phone A's node refused its own good chain with «chain: ValueError»: the roots
 file held Google's new post-quantum (ML-DSA-87) root, which the phones' cryptography 42 cannot read, and one unreadable
 root made every chain fail. Roots are read one by one now (5 roots), the error names its cause. The phone A (TEE key,
 boot loader unlocked) lands in the shared place as designed, the Relay page says why.
- **Web search tries the next gateway.** The cheapest gateway (the phone E) answered «[Errno -3] Try again» (its
 Android node cannot resolve names); the search now goes on to the next gateway in reach (the PC) and names the failed
 ones in the note. The engine list carries Google's block, so «Search with …» never offers Google.

After the 0.69 build, in main for the next build (task b17c, 16.12. afternoon):
- **Browse cost line counted the relays wrong** («2 relays» for one): the route lists this device and the gateway too.
- **A whole CPU core for a ring.** On the phone A the app process burned 104 % CPU while another app was in front: the green
 ring around the Connect button pulsed endlessly (`outward`, 2.4 s infinite) and the WebView never learned it was hidden.
 Measured over CDP: RenderThread 83 % with the ring, 0 % without. The ring now pulses three times when BYTE goes live and
 rests; the page pauses every endless animation while hidden (`body.still`); the Android activity calls `WebView.onPause/
 onResume`, so a backgrounded app stops painting (timers keep running). Node answers on the phone A were 0.8–29 s while the
 core was busy (docs/PERFORMANCE.md).
- **Chat outbox** (node): a waiting message whose peer is present but keeps refusing it was tried every 5 s (an onion over
 three relays each time, with invoices, for days); now one try the moment the peer appears, then the growing pause.

## 0.68 (2026-12-16)

decision of 16.12.2026 «that all of this finally works now» (task b17c):
- **Relays: «Only 1 of 3 reachable» at home is gone.** The route never leaves a relay out because it shares a line or a
 device with the sender or the receiver, and never refuses two relays on one line: the place logic (one line, one chip)
 is ONLY for the round reward, never for reachability or the route (byte-mesh `mesh/privacy.py`; owner rule stays:
 never two relays of one owner, never a device of the sender's or receiver's owner; the honest level counts owners).
- **One place per phone: Android key attestation** (byte-mesh `mesh/attest.py`, app `PlaceKey.java`, `ui/place.js`,
 `docs/REWARD.md` §11). The app makes one attested key in the phone's chip for the account's challenge, the node checks
 the chain against Google's published roots itself and spreads the record; a phone with a locked boot loader and verified
 boot gets its own place. The rooted phone A (boot loader unlocked) stays in the shared place and the Relay page says why.
- **Browse: web searches through a gateway.** A search with DuckDuckGo or Bing is run by the node through an internet
 gateway (new form `source`: the result page without scripts and pictures), the hits appear like any search with the
 gateway, the bytes and the cost. Google is in the list but marked: since 2025 it answers plain browsers only with
 «Update your browser» (measured), so a Google search through a gateway was an empty page; the app says so and offers
 DuckDuckGo with one tap. Mojeek shows a captcha at times: said, not hidden.
- **Relay wage: fine control.** −/+ for one percent (hold to repeat), tap the number to type it, the slider stays for big
 moves (first-run question and Relay page).
- **Staking: several lots side by side** (Wallet only, decision 11:11). A slider 0-100 % of the available balance with
 25/50/75/100 % and −/+, the amount live in byte units, «Lock»; every lot in a list with its state (active · unlocking,
 free on a date · free), its own «Unlock» (21 days from that tap), «Collect» for free lots; lock more at any time, also
 while a lot is unlocking (before: «it can be locked again after that», and after one stake nothing more was possible).
 Node: statements carry the lots, other ledgers refuse a lot whose date shortens or whose amount changes
 (byte-mesh `mesh/notary.py`, `mesh/balance.py`, `tests/test_stake_lots.py`).
- **App slow everywhere:** measured on the PC: the node of the Genesis profile answered `/api/status` in
 15-27 s with no CPU load. Twelve chat messages without a route each started a thread every 5 s that wrote the whole
 chat file under the node lock. Now the chat file is written outside the lock, a message without a route is retried
 with a growing pause (and at once when its peer is back), the update listing and the popular list in the status are
 cached for a few seconds. Fewer idle requests from the app (`docs/PERFORMANCE.md`).

## 0.67 (2026-12-16)

BYTE like Bitcoin:
- The circulation starts at 0. The genesis block allocates nothing; every BYTE is minted by the round reward (20 % stakers,
 80 % relays), 50 EB per 10-minute round, halved every 210,000 rounds, never below one unit, until exactly 21 YB.
- Fees paid to the rule account (name fees) are burned: they leave the circulation, nothing pays them out again.
- Explorer: «In circulation» (grows with every round) and «Max supply» (21 YB) instead of «All BYTE»; the accounts list
 says «… in circulation». Name and nickname pages: «the fee is burned, it goes to nobody». History: a wage ticket goes
 «to drawn relays».
- New dress-rehearsal block «Dress rehearsal of the main network: issuance like Bitcoin»: every device moves the files of the
 0.64/0.65 block to `networks/` by itself and starts at 0.
- Relay page: the earned numbers say «earned today», no second «BYTE» under «0 B» (seen on the PC with 0.66, task 27a7).

## 0.66 (2026-12-16)

- **Secure stays secure after a restart** (node, task 27a7): after the update to 0.65 the phone A showed 50 of its round
 rewards (713 EB) as «offline payments» and a balance of 22 MB. The saved checkpoint was adopted before the saved receipts
 came back and cut the list of checked payments; now that list survives the start, and a round reward is secure by its
 origin (only the node's own derivation can hold one). Same app as 0.65.

## 0.65 (2026-12-16)

- **Amounts in byte units everywhere**: 1 BYTE pays 1 byte of traffic, so every amount
 reads like data: B, kB, MB, GB, TB, PB, EB, ZB, YB, decimal (1 MB = 1,000,000 BYTE), at most two decimals, cut, never
 rounded up (`ui/unit.js` `fmtAmount`; `fmtShort` and `fmtByte` use it). The exact value stays one tap or the title away
 (`fmtExact`: «20,000,000,000,000,000,000.00 BYTE»). A typed amount stays complete («1,234 B»). Long numbers no longer run
 over the card edge (Explorer showed «20,000,000,000,000,000,000.00» across the border).
- **Counts are whole numbers**: «6.93 transactions», «0.06 nodes», «0.05 relays» were counts sent through the amount format
 (÷ 100). `fmtCount` for devices, relays, transactions, accounts, tx per account.
- **Explorer Overview for people**: your balance, then four tiles with a plain name and one line saying what
 and where it counts (Devices · in the network now, Relays · passing data on, Transactions · in this network, Traffic ·
 your links, last minute, in B/s instead of kbit/s); two per row on a phone, no cut labels. Round rewards show as «Round
 reward · relaying / staking», wage tickets as «Wage ticket»; amounts use the node's exact text (`amount_text`,
 `balance_text`, `supply_text`), JSON numbers lost digits past 2^53 (the relay pot showed «…001,070,449,295.36»).
- **One balance in the Wallet**: no Purse and Account cards, no Move; an offline payment
 is a state of a payment, not a second wallet. A tap on the balance shows the exact digits.
- **Staking in the Wallet only**: one card «Staking»: locked, earned by staking, lock / unlock, one line
 how it works. Before, the card was meant to sit above «Nearby», which left the Wallet on 15.12., so staking was nowhere,
 and «Stake» on the Relay page led to an empty Wallet. The Relay page carries no staking and no round card any more.
- **History says where your money comes from**: on top «Where your balance comes from» (round reward ·
 relaying, round reward · staking, relay fees, received, paid to relays, sent, balance now); every row names its origin
 (Round reward, Wage ticket, Relay fees, Sent/Received, Name). Payments of the test network before 0.64 show as «Earlier
 test network · not in this one» instead of «Offline payment · unconfirmed» forever.
- **Offline payments explained**: «confirmed by itself while you are online · then in your balance».
- **Home: «2 direct · 6 in the network»** instead of «2 devices connected» when the node knows more devices than it links
 directly.
- **Fewer relays reachable**: the sheet offers «Use 1 relay now» (less anonymous, only for this one) or Wait.
- **Lighter Explorer**: its query keeps the shared node reads (it cleared them every 5 s) and asks 40 rows on the Overview
 instead of 200.
- Relay page: «earned today / 7 days» kept per network: after the switch to the main network the 7 days of the old test
 network stood there (task 06ed, seen on the PC after installing 0.64).
- Node (byte-mesh 0.65): offline payments that reached a device before the first stake are now certified (they stayed
 «not confirmed» for good: phone A, 10 MB from the phone B ); Explorer kinds reward/ticket with exact text; the
 round event and status name the reward by role.

## 0.64 (2026-12-16)

- **Main network by default**: every app starts on the BYTE main network: a fair
 block with the whole supply (21 YB) on the rule account that has no key, nothing to anyone; every device starts at 0.
 Test network 3 stays only as a developer option (`"network": "testnet"` in the node config). The bundled block is the
 dress rehearsal («Generalprobe»); the real one is cut on 3 January 2027 with the headline of the day.
- Old network data is moved, never deleted: ledger, names, payment history and counters of the test network go to
 `node/data/networks/<name>-<time>/` on the first start; keys, contacts, chats and settings stay.
- **The round reward is paid** (byte-mesh `mesh/rounds.py`): every relaying device takes part from round 0, one wage
 ticket of 1.00 BYTE per round, settlement two rounds later; Relay page «Round reward» shows the round, the next one and
 what the rule paid to this device (was «not paid out in this test network yet»).
- **One place per device**: the round reward counts devices by their security chip, not keys,
 wallets or IP addresses; devices without a checkable chip share one place (byte-mesh `docs/REWARD.md` §11).
- Links between networks stay (an old device still gets the update over BYTE), data only between devices of one network.
- Name prices say «BYTE, to the relay pot» instead of «test coins».

## 0.63 (2026-12-15)

- **Hotspot links stay up through the loss bursts of a phone hotspot** (task cab7, decision «eins, dann zwei, dann
 wieder eins»). The phone D hotspot closed its link to the phone A «no sign of life for 8 s» every ~5 min (0.62) and the phone A was back 1-3 s later: a living link cut in a burst of lost packets. A Wi-Fi link where one
 end is the access point of a hotspot now gets 15 s (like Bluetooth); a really dead way still ends after 15 s
 (byte-mesh `HOTSPOT_DEAD_S`). 0.62 already fixed the bigger cause: on the phone B (32-bit Linux) the send timeout never
 took, one dead link froze every other link of the node for ~15 min.

## 0.62 (2026-12-15)

Everything of 15.12. that still lay on branches, in one build (task 77bb, decision «hast du alles umgesetzt … sonst hol
alles nach»): byte-mesh branches `update-offen-f8fe`, `skalierung-ada7`, `ausschuettung-fe48`, `sndtimeo-cab7`, byte-app
branches `update-offen-f8fe`, `verdienst-fe48`, plus the free home country below.

- **Phone: you pick your home country, there is no factory one**. Until 0.61 the phone part had
 Switzerland fixed: the node saved and dialled only +41 numbers (`mesh/sms.py`), the app fell back to the United States.
 Now Settings > Calls opens the full country list (search, all dial codes) until you pick one; without a pick no call and
 no SMS. The node checks every number against the same country (byte-mesh `mesh/numberplan.py`: ordinary numbers only,
 premium/special/short/satellite/foreign blocked, per-country plans where listed, a length check for the rest). The call
 screen's own check really blocks now (it took the answer object as «allowed»), and the number field shows «+ country
 code and number». Tests: byte-mesh `test_sms.py` (CH, DE, US, IT, JM, IN, no home), `test_phone_way.py`; byte-app
 `tools/phone_test.js` 14 + 7 home cases.
- **Open updates: nobody holds a release key, every device decides** (task f8fe, written for 0.59 but only merged now). Anybody may publish a version and anybody may rebuild it and sign that the same file comes out;
 the old release key is one publisher among many. Out of the box the app follows the known publishers; a version of
 anybody else shows as «Not checked» under «Other versions in your network» and is never loaded or installed by itself,
 installing it needs a warning first. Nothing installs without your tap, unless you switch on «Install recommended
 versions by itself» (only versions somebody you follow rebuilt with the same files). No version can pause the network
 any more («Update needed» is gone). New in Settings > Updates: whom you follow, other versions, «Give copies for free»
 (everyone nearby / contacts / my devices / nobody). byte-mesh: `mesh/versions.py`, `mesh/update.py`, `docs/UPDATE.md`,
 `docs/UPDATE-OPEN.md`, tests `test_open_update.py` 12, `test_versions.py` 15, `test_update.py` 28.

- **Payments per second: the save no longer stalls the confirmers** (task ada7, decision «right from the start»,
 «find the next bottleneck»). byte-mesh: ledger journal instead of rewriting the whole ledger per receipt, votes in
 a pool with group commit, certificates/receipts to neighbours in 20 ms batches, events by one writer thread, a time window
 instead of a fixed ask limit (no cap); lab measurement 6.9 falling -> 187 confirmed payments/s steady over 3 min (last
 progress note of task ada7 on the PC lab, the task ran out of time; not measured again for 0.62). Also on board: the drawn confirmer groups prototype (`mesh/sortition.py`, task 62b3), not wired
 into the node: it would hold only a fifth of bad confirmers, the maintainer wants a third.
- **Round reward 20:80 with drawn wage relays** (task fe48, decision and ). 20 % of the round reward to the
 stakers by stake, 80 % to the relays by wage traffic; stake 0 allowed, everybody 0 = equal per account; a side without
 weight is not paid, its part stays on the rule account; no caps. Wage traffic buys a wage ticket to the rule account, the
 random value of the next round draws three relays from all places of the network (one place per attested line), each gets
 a third: traffic in a circle over own relays only costs (`tests/sim_circle.py`). Traffic over self-chosen relays earns the
 fee only. In the test network nothing is paid out yet (stage E2: the node buys no tickets yet). byte-mesh
 `mesh/reward.py`, `docs/REWARD.md` §9, `tests/test_payout_split.py`.
- **Update over relays: a balance too small says so** (task 605f, byte-mesh a0ec286). The phone E showed «Loading» for
 ever: one piece over relays costs 1.01 BYTE per byte (about 22 million BYTE for the 22 MB APK), the phone had 30,102 BYTE,
 and the refused payment vanished silently. Now Settings > Updates says what it would cost and that the file comes free
 from a directly connected device (that is how 0.61 reached the phone E ). Test `tests/test_transfer.py`
 `UpdateBalanceTooSmall`, docs/TRANSFER.md.
- **phone B no longer freezes behind a hung link** (task cab7, byte-mesh 163dfe2): the send timeout now also takes on 32-bit
 Linux (armv7 musl wanted timeval "qq"; "ll" failed silently), and a reader stuck behind a hung link no longer hides the
 silence (`BUSY_MAX_S` 60 s).

- **Relay page: where your BYTE come from, and the round reward** (task fe48). Below the earned
 numbers two glass cards: what this device counted since it started (relaying for others, paid to you, gifts and start
 money, minus paid for relaying and sent; only rows that are not 0), the balance and what is locked as a stake; then
 the round reward with its split **20 % stakers by stake · 80 % relays by drawn traffic** (byte-mesh branch
 `ausschuettung-fe48`), your stake and share, a «Stake» button to the Wallet, and honestly «not paid out in this test
 network yet». `ui/payout.js`, styles in `ui/areas.css`; `tools/payout_ui_test.py` 16/16 against a real node, (internal test notes).

## 0.61 (2026-12-15)

- **Hotspot: a cable or Bluetooth link between two hotspot clients stays** (task cab7, part 3 of the hotspot flicker).
 0.60 real test, PC 20:29: the moment the phone A also joined the phone D hotspot, the hub rule («fellow clients of a hotspot
 talk through the hotspot device») closed the USB cable link PC-phone A; the pair then went cable, Bluetooth, Wi-Fi, gone,
 again and again, and the phone A counter jumped 1-2-3-1. Now only a Wi-Fi link that really runs through the hub gives way
 (byte-mesh `mesh/hub.py` `through_hub`); a link over cable, Bluetooth or another Wi-Fi never passes the hotspot device.
 A send failure on an already closed link is no longer logged twice.

- **Friend request price: every receiver picks it, and it is felt** (task 0ea7). Settings › Privacy › Friend requests: presets **1 MB / 10 MB / 100 MB / 1 GB**
 (1 MB = 1,000,000 BYTE) plus a free field («5 MB», «2.5 GB», «2500», «free»), no upper limit; **default 10 MB** = what a
 device earns relaying 10 MB for others at 1:1: easy once for a real friend, 10 GB of relaying for a thousand spam
 requests. The fee still goes to the receiver and stays with it on decline; invitations (QR, link) stay free. Chat ›
 New chat and My profile show «Asking you costs 10 MB» in one row that leads there; the request sheet shows «10 MB» with
 the full amount below. byte-mesh (branch `anfragepreis-0ea7`): `contacts.DEFAULT_FEE` 10 MB, `PRESETS`, no `FEE_MAX`,
 prices past 2^53 as digit text (`fee_text`), `tests/test_contact_fee.py` 4/4; byte-app `tools/friends_ui_test.py` 39/39
 with three real nodes, (internal test notes).
 Replaces 14.12. «Free / 10 / 100 / 1000, default 100 BYTE»: a profile that never picked a price now asks 10 MB; one
 that picked one keeps it.
- **A newer release replaces a loaded file that waits for the install tap** (task f678). The phone D (0.57, broken
 screen, nobody taps Install) kept an older loaded APK as «downloaded» and never loaded 0.59/0.60, so it had nothing to
 hand on to the phone E behind its hotspot. Now a newer manifest makes the device load the new file (byte-mesh af8f02f
 `UpdateState.offer`, test `test_newer_release_is_wanted_while_an_older_one_waits_for_the_tap`).

## 0.60 (2026-12-15)

- **Update over relays when the Relays setting finds no chain** (task f678, the maintainer: «Loading over BYTE 0%»). The phone E
 stayed at 0.58: it hangs only on the hotspot of the phone D (0.57, hands no files on), the hub keeps it from a
 direct link to the PC, and the piece over relays followed the Relays setting (factory 3) that a network of a few devices
 never has, so it found no route and loaded nothing. Now the shortest route when no chain of that length exists: the piece
 is the same signed public file for everybody (byte-mesh `_upd_fetch_relay`, test `tests/test_transfer.py` with a hub that
 does not hand on and the phone at 3 relays: failed before, passes now).
- Below: the share-card fix of cab7 that was listed as «Next».

### Also in 0.60 (was «Next»)

- **Share cards no longer circle for ever between devices** (task cab7, part 2 of the hotspot flicker). After 0.59 the PC
 node still answered heartbeats 3-9 s late, even from the ByteSearch node on the same PC. py-spy: half of its time went
 to saving the shares list from `add_card`, because every known feed card counted as new, was saved and passed on again,
 so the cards circled for ever in every ring of links (PC, the laptop, phone A, ByteSearch node) and the phone D hotspot carried
 that storm too. A known, unchanged card is no longer new (byte-mesh `mesh/shares.py`). The round-trip silence limit is
 capped at 30 s; a link replaced by a new handshake or closed by a failed send is now logged as «disconnected» (before,
 links vanished without a word); `/api/status` links show `hb_rtt_ms` and `silence_limit_s`.

## 0.59 (2026-12-15)

- **0.58 hotfix** (task f678): share gossip that waited for a busy link started one thread per frame; behind one hung link
 ~3000 threads piled up and the PC node stopped answering after ~25 minutes Now one sender thread per link and a
 queue of the newest 32 frames (byte-mesh `Link.send_soon`, test `tests/test_update_slow.py`).
- **Hotspot stability** (task cab7, byte-mesh 67c6885): `/api/status` without the node lock, host lookup cached, the silence
 limit follows the round trip.
- Below: the chat wrap (a4bd) and the device counter (cab7) that were listed as «Next».

### Also in 0.59 (were «Next»)

- **Hotspot links stay up, the device counter stops jumping** (task cab7). Measured: the PC lost the phone B every 10-30 s over the phone D hotspot («no sign of life for
 4 s / 8 s»). Three causes, fixed in byte-mesh (`mesh/node.py`, `mesh/nearby.py`, `mesh/p2p.py`, `mesh/owndevices.py`,
 test `tests/test_hotspot_steady.py`): (1) `/api/status` held the node lock while it worked (3 s on the PC, 30 s on the
 phone B, py-spy: `_new_link` waited at the lock), so a new link sent nothing and the neighbour closed it after 4 s; now only
 the link snapshot runs under the lock. (2) The own host name lookup hung 5 s on the phone B (no name server) and the
 status asked it five times; it is cached now (status 30 s -> 0.03 s on the phone B). (3) The phone D hotspot had 1-3 s round
 trip and 40 % ping loss; the fixed 8 s silence limit cut living links. The limit now follows the measured round trip of
 the heartbeat (like TCP: mean + 4 x spread, times 4), still 8 s on a good Wi-Fi. In the app (`ui/connect.js`): with a
 node on the device only its links count; between two links the phone A counted the chat apps around (1, 3, 4, 1 within
 seconds).

- **Long words no longer run out of chat bubbles** (task a4bd). Cause: the bubble (`bubble` in `ui/app.js`) had no wrap rule, so a word without spaces (a name, a key, a
 link, «BBBB…») kept its full width past the 78 % limit and out of the pane. Now the bubble breaks such words anywhere
 (`overflow-wrap: anywhere`, with `word-break: break-word` for old Android WebViews) and keeps line breaks; normal text
 wraps between words as before. Checked in the UI test bed at the laptop, PC and phone width with long words, links, keys
 and emojis: no bubble leaves its pane.

## 0.58 (2026-12-15)

- **Updates over BYTE arrive over slow ways and are handed on like a torrent** (task f678, decision 17:33: phone E stood at
 «Loading over BYTE 0%» ). Cause (PC events, py-spy of the PC node): the phone E (0.54, mobile data)
 had only Bluetooth to the PC (~13 kB/s); the PC sent each 192 KB update piece from the reader thread of that link, read
 nothing for 15 s and closed the link as silent, every ~25 s. Now: pieces leave in their own thread, big frames count as
 a sign of life while they leave, the receiver waits as long as the piece is arriving, a short rest of the only source no
 longer ends the round, and every device loads a release file a neighbour asks for once (checked against the signed
 SHA-256) and serves it on, also files of other platforms (a computer between two phones carries the APK). byte-mesh
 `docs/TRANSFER.md` «Slow ways and handing on», test `tests/test_update_slow.py`. A 0.54 phone needs nothing: the fix
 works at the sender.

## 0.57 (2026-12-15)

One build for all devices (task c14c): 0.56 (ByteSearch as a service, free names, tasks 9c78/8723) ran only on the PC.

- **Wi-Fi links hold next to a busy Bluetooth link, part 2** (task c14c): 0.55 still dropped Wi-Fi links every 8 s (PC, ~100 per 10 min): reader threads also waited in `shares._broadcast`, `_send_head` and other passes to all
 links behind a Bluetooth link sending a ledger page. Now a reader busy with a message is no dead way for the heartbeat;
 the silence counts again once it reads. Test `tests/test_bt_slow_link.py` (8 tests). Details byte-mesh `docs/NEARBY.md`.

- **History, new look** (task 337c). Before: one narrow
 card in the left column of two, long messages and share links ran out of the card, received payments showed the account
 hash («From 077762a6…»), every row carried a «Secure · 1 confirmer» pill, no days, and the many small relay invoices and
 receipts were not there at all. Now (`ui/history.js`, `ui/history.css`): one column; on top «In · 30 days» and
 «Out · 30 days» as round 3D balls (tap: the full value); filter All · Payments · Messages · Network with icons (on a
 phone four even buttons, icon above the word); the entries grouped by day (Today, Yesterday, Mon, 14 Dec) in glass
 cards; each row a ball before the words: green arrow in, red arrow out, a small green shield (Secure) or amber clock
 (Offline payment · unconfirmed, with Check) on the ball, the amount short (7.77 M) in green / red. Bundled per day:
 the relay receipts as «Relay for others», the invoices of the relays that carried my data as «Relays for you», the
 messages of one chat («Genesis · 5 messages»), the searches. Names instead of hashes: a relay receipt names its
 device, and that account's other payments take the name too; else «Unknown sender». Messages in one line, links as
 «🔗 link», endless characters shortened. A tap opens the details: full amount, the class in words, the parts of a
 bundle, the exact time, Open chat. Names claimed and BYTE Search runs show up too (node events `paid`, `earned`,
 `name`, `search` kept in localStorage `byte.history.net`, like the payments in `byte.history.pay`).
## 0.56 (2026-12-15)

ByteSearch as a service in the network (task 9c78) together with the free names (task 8723).

- **ByteSearch is a service in the BYTE network, not a part of the app**: it runs on its own
 account that bought its name @bytesearch like everybody else and shows its site at bytesearch.byte. In Browse it is the
 search selected from the start, like Google in an ordinary browser: the pill at the left of the field shows it; tapping it
 picks another search, adds one from a list (searches found in the network; Google, DuckDuckGo, Bing, Mojeek through a
 gateway) or removes one. Anyone can run a search (Settings > Advanced > Run a search, expert); only a device that runs a
 search crawls now.
- **Every search goes over BYTE and is paid**. Cause: the app
 searched only the local index of its own node, nothing went over the network; the index held «Garden World» twice (the
 card of the site and its read front page). Now the words go to the selected search on Enter, its answer comes back over
 the relays and the bytes are paid; above the hits: «ByteSearch · 1.2 kB · 24.84 BYTE · 1 relay». Suggestions while typing
 stay on the device (free). Not in reach: said so, with what the device itself knows; too few relays: «Search with X relays».
 A read site is listed once.
- **Get found**: wait until the search finds your site, or submit it (Browse › Get found, or the button on
 bytesearch.byte): choose your site, see its size and the price, 1 BYTE per byte of the site; the search reads it at once
 and says how many pages it took in. byte-mesh `docs/SEARCH-SERVICE.md`.
- **Free name for everyone, own name for a fee that goes to nobody**: every wallet gets a random
 name for free (`@<word><6 digits>`, like the anonymous network name), the node takes it by itself. Choosing an own name
 (changing the name) costs the fee, and the fee goes to the relay pot: the rule account without a key that pays the round
 reward to the relays, not to a person and no longer to the Team fund. Names bought before (e.g. @jesus) stay valid.
 My names: «Your free name» with «Change name»; the choose page shows the price and «goes to the relay pot, not to a
 person». The free form is reserved: nobody can grab another wallet's free name or a look-alike. byte `docs/NAMES.md` §11,
 byte-mesh `docs/REWARD.md` §8.
- **Add contact finds only the exact name**: capitals, spaces and the @ do not matter, a part of a
 name finds nobody, nothing is suggested; nothing found says so («No one is called @…», or «… is a device name, not a
 contact name» for names like BYTE-Brook2E). byte `docs/NAMES.md` §12.

## 0.55 (2026-12-15)

- **Wi-Fi links hold again next to a busy Bluetooth link** (task c14c, found right after 0.54): every reader thread passed
 offers on to ALL links and waited behind a Bluetooth link that was sending a ledger page; it read nothing, and since 0.54
 the heartbeat no longer hangs, so it closed those Wi-Fi links after 8 s of silence, again and again (PC log :
 ~80 drops per hour each to phone A, phone B, phone D; py-spy showed the reader threads in `send` from `_send_offer` /
 `_take_offers`). Offers now go out without waiting (`Node._gossip`, `send(wait=False)`); a busy link gets the next round
 (every 5 s). Test `tests/test_bt_slow_link.py` `test_offers_do_not_wait_for_a_busy_link` (fails on 0.54).
- **Android: the system navigation bar takes the colour of the design**. It was fixed to the blue design #101633; with the design «Current» (ground #0B1E2D) a different
 coloured band stood under the tab bar. The page now hands its ground colour to the app (`BYTEHost.bars`), light grounds
 get dark navigation buttons.
- **«Devices connected» counts devices, not apps** (task d323): the
 chat app beacons carry no node id, so the phone A («BYTE-E68B» beside node «BYTE-Oak34»), the phone B («Ambio-4ae7» beside
 «BYTE-Coral7E»), both phone D and a test app on the PC itself each counted once more. While the node knows devices, a chat
 neighbour without a node id adds nobody (`ui/connect.js` `CNX.devices`, test `node tools/connect_test.js`).

## 0.54 (2026-12-15)

One build with all fixes of 15.12. afternoon (task c14c, decision 16:21: «today's BYTE corrections together as 0.54»).

- **Bluetooth links hold** (task 1a02): on connect each side sent the whole ledger (about 3 MB) in two huge messages; over
 Bluetooth that took up to a minute while the other side counted only finished messages as a sign of life and dropped the
 link after 15 s. Now pieces of a message count as a sign of life, slow ways sync in small pages (64 entries), the
 heartbeat never waits for a busy link, a quick return sends only new certificates. Real test: phone A and PC over Bluetooth
 only 331 s without a drop, the laptop 264 s. Details byte-mesh `docs/NEARBY.md`.
- **Internet way: meeting point in every node, relay fallback** (task d4bd): every reachable node acts as a free meeting
 point, both sides knock at the same time; where the carrier makes a direct way impossible (the mobile carrier mobile on both sides),
 BYTE goes over a relay at its set price (can be 0). Real test PC and phone E on mobile data only: chat both ways, a
 payment and a 22 MB update over the relay. Details byte-mesh `docs/INTERNET-P2P.md`.
- **Round reward against Sybil relays without stake** (task d7ce, the maintainer W25 15.12.: relays free, no stake): one real
 line is one place in the draw, and a payer's lot goes only to relays he really paid. Measured: 11 fake ids on one line
 52.9 % -> 8.3 %, a new small relay with one customer earns 2.0 % from round 1. In the node not wired yet (stage E2).
 Details byte-mesh `docs/REWARD.md` §7.
- **Sound off means silent, on every device** (task 0f0a). Cause: sound and ultrasound are two routes of the device but one way for BYTE; the Use switch in Settings >
 Connection only switched «sound», «ultrasound» stayed on (switched on by the big Connect button «all ways automatically»),
 and the sound search counted either one, so it kept calling in every band (phone A and phone B: `sound` off, `ultrasound` on,
 phone A «Heard 1 device by sound · High»). Now: the way is on only while every sound route of the device is on, off wins
 (`CNX.soundOn`), every Sound switch sets both routes (`Ways.toggle`), the big Connect button never turns Sound on (only its
 own switch), and the sound search plays nothing once the way is off, not even a delayed answer. Devices with the old mixed
 state go silent by themselves with this build. Test `node tools/sound_switch_test.js` (7 checks, 5 fail on 0.53).
- **Own hotspot next to the Wi-Fi only where the chip can, never at the cost of the Wi-Fi** (task 9399). The node reads what the Wi-Fi chip
 can (Linux `iw list`: AP next to a client in one interface combination, how many channels; Windows: tethering capability;
 macOS: says why not) and opens the own hotspot next to the Wi-Fi on the Wi-Fi's channel, never on a radar channel. The
 Android app asks Android (11+: `isStaApConcurrencySupported`) and never opens its hotspot on a Wi-Fi when the phone cannot
 do both. Where it cannot, the hotspot switch says why in one line («This device's Wi-Fi chip cannot stay on your Wi-Fi and
 open a hotspot at the same time, so BYTE keeps your Wi-Fi.») instead of «Opening …» forever. Uplink guard everywhere: if
 the Wi-Fi goes anyway, the hotspot closes at once, the Wi-Fi comes back, and the device never tries both again. Fix: a
 German `nmcli` («ja» instead of «yes») made a connected Linux device look off its Wi-Fi. Measured: the laptop's Broadcom
 its Broadcom Wi-Fi chip (driver `wl`) has no hotspot mode at all, so it stays a client (its lock stays); the PC runs its Wi-Fi and
 the PC's hotspot at once. Details byte-mesh `docs/HOTSPOT.md` «Client and hotspot at the same time».

## 0.53 (2026-12-15)

- **Browse: ONE address and search field like a normal browser** (task 61d8). The ByteSearch/Internet switch is gone.
 `name.byte` or `@name` opens the BYTE site, a normal address (`example.org`) goes to the internet through BYTE (gateway),
 words search ByteSearch, which now shows ONLY pages of the BYTE network (hosted sites, published content, `.byte` pages;
 internet pages the crawler read stay out). Under the results a quiet link «Search the internet for “…” · through BYTE»
 shows internet results apart below. «Scan network» is an icon; «Host a site» is «Publish». Title «Browse».

## 0.52 (2026-12-15)

- **New build, fixes from the first real run on the phone A** (task 61d8, 0.51 ): the small way icons on Home and the
 icons of the new rows stayed empty in the older Android WebView (it has no `color-mix`, so `stroke: var(--text2)`
 became «none»); they now draw with `currentColor`. When connected, the title next to the circle says «You are in BYTE»
 instead of a second «Connected».

## 0.51 (2026-12-15)

- **New build of the app, simpler** (task 61d8).
 Five areas in the bar: **Home · Chat · Browse · Wallet · Settings** (before seven: Home, Browse, Host, Chat, Earn, Wallet,
 Settings). Every function has one place (`docs/APP-STRUCTURE.md`):
 - **Home**: the round circle (in BYTE on/off), how many devices are connected, which ways are on; then two cards with one
 switch each: **Internet over BYTE** («Go online through another BYTE device · websites see the gateway, never you»; while
 on: *BYTE app only* / *Whole device*) and **Relay for others** («Pass on encrypted data of others and earn BYTE», what
 you earned today). No gear sheet any more.
 - **Relay page** (tap on the card): earned today / 7 days / in total, the switch, the wage slider, «What runs through you»
 (BYTE only / BYTE + Internet = gateway, gateway fee) and «Over these ways» with one relay switch per way (your hotspot
 shows its name to copy); wage per way behind «Wage per way». The old Earn tab is gone.
 - **Settings › Ways to connect**: **Wi-Fi** has no switch, it
 says «BYTE devices in the same Wi-Fi are found by themselves»; **Hotspot** is ONE switch «Open your own hotspot so others
 can connect to you · also without internet» (the lock on PC/the laptop stays and says why; joining BYTE hotspots of others
 sits in the hotspot sheet); Cable, Sound, Bluetooth, USB, Internet, Mobile one switch each. The Use/Relay table with two
 switches per row and its legend are gone; on the Relay page relaying runs «over every way», one switch per way only
 after «Choose». Overview: Me · Ways to connect, My
 devices · Privacy, Appearance · Updates, Advanced.
 - **Browse › Publish** replaces the Host tab (web site, program, go live).
 - One look for these pages (`ui/areas.css`): glass card, round 3D icon, name and one line, one switch.

## 0.50 (2026-12-15)

- (Built at first by mistake as a second «0.48» on top of 0.47 and installed only on the phone B; 0.50 = names 0.48/0.49
 of task 63db plus these changes.)
- **Sound only as the last way out**. The sound way now searches only when no other way had a
 link or found a BYTE device for 10 minutes, also right after the start.
- **Older phones get small update pieces over Bluetooth**: a phone before 0.47 starts its update at zero after any break;
 over Bluetooth a 192 KB piece held the link past its 15 s limit (phone E 0.44 at the PC died after ~75 KB every 25 s). Over
 slow ways it now gets 32 KB pieces.

## 0.49 (2026-12-15)

- **My names: the state shows the name, not a pending change** (task 63db, first real run of 0.48 on the phone A :
 after «Main name» the confirmed `@jesus` read «Not confirmed yet» while only the change waited for the confirmers). The
 name says «Confirmed · valid until …» as long as its ownership is certified; the waiting change stands apart under «Not
 confirmed yet» in plain words («@jesus · change», «renewal», «new name»).

## 0.48 (2026-12-15)

- **One name for everything** (task 63db). It is now: the name you buy is `@word`; friends send a contact request with it instead of the QR code,
 and the same word opens your web site at `word.byte`. Host no longer has a text field and never buys a second name: it
 offers your own names as chips, the main name first. Nobody else can take `word.byte` when you hold `@word` (one word, one
 owner, also look-alikes). Older domains bought before stay valid under «Older web names».
- **My names, one clear page** (Wallet card and Settings > Me): the main name big with `word.byte` under it, its state in plain
 words («Confirmed · valid until …», «Not confirmed yet · works on devices that already heard it», «Expired»), one sentence
 what it is for, round buttons **Share**, **Web site**, **Renew**. Other names below with **Main name** (contacts then see
 that one), **Web site**, **Renew**.
- **Never paid twice:** on the phone A «Renew · 1 BYTE» was tapped twice within 7 seconds and both renewals were charged. Now
 the button stays off until the node answered, and the node itself answers a repeated claim (10 minutes) or renewal (while
 one is unconfirmed, or 2 minutes) with «already on its way» and no fee.
- Add from «Find by @name» opens the friend request sheet with the price (the request to a stranger costs what that person
 set), instead of failing silently.
## 0.47 (2026-12-15)

- **Updates over BYTE survive breaks** (task 15cf). The phone sat behind the
 hotspot of the phone D, which (as a relay hub) closes the direct links between its clients again and again; the
 update started at byte 0 after every break and the 22 MB APK never arrived («[Errno 9] Bad file descriptor» in the window).
 Now every BYTE transfer bigger than one packet runs over one common layer (byte-mesh `mesh/transfer.py`,
 `docs/TRANSFER.md`): pieces with a checksum each, kept on disk, continued after a break or a restart, several sources in
 turn, the whole file checked against the signed release at the end. Used by updates and by files shared with a contact.
- **Updates also over relays**: when no neighbour holds the file (the hub had an older version), devices further away are
 asked over the relays (own devices and contacts first). An updated phone serves the APK it runs to the next one.
- **No device name in the update window**: «from one of your devices», «from your
 contact <name from your contact book>», otherwise no name.
- **Flapping links cost less**: a neighbour that comes back within 15 minutes gets only the new receipts of the list,
 not the whole list again (megabytes on every reconnect kept the old hotspot phone busy).

## 0.46 (2026-12-15)

- **A hung neighbour no longer freezes the node** (task 11c4, real run 15.12. on the phone A: the friend request showed
 «Underway» correctly, but its retries stood still, because a send to the phone D hotspot link that had hung blocked the
 node's clock: no offers, no retries of chat or friend requests). Every link send now gives up after 15 s and closes that
 link; the node goes on and tries again over the next way.

## 0.45 (2026-12-15)

- **A friend request over relays costs a few BYTE, not thousands** (task 11c4, found in the real run of 0.44 : the
 phone A's request to the laptop showed «Underway · Balance is not enough for this request: up to 6997.28 BYTE promised for
 3464 B», because the request carried the profile picture and was priced by size). Now it travels like a payment (one
 flat price per relay) and without the picture; the picture comes over a direct link or with the next profile message.
- The row of an own request: the state line uses the full width, the buttons sit below it (on the phone it was a narrow
 column).

## 0.44 (2026-12-15)

- **Friend request: the app shows the real state, never «sent» before it arrived** (task 11c4). The
 phone A showed its invitation QR, the phone E scanned it, the app said «Saved: the request goes out as soon as your
 friend is in reach», and nothing arrived: with the Relays setting 3 and only one relay between the phones there was no
 route, and the node retried silently. Now a request is kept until the other device confirms it (new message
 `contact_got`); the row under New chat / Add contact says **Underway, not delivered yet · reason** (e.g. «Only 1 of 3
 relays reachable right now», with a button **Send with 1 relay**), **Delivered · waiting for the answer**, **Not
 delivered: reason**, or «You are contacts now». The node tries again by itself (5 s, then 30 s, then 5 min, up to a
 week) with the same request, so a fee is never paid twice. Too little balance says the price and what you have.
- **No list of people nearby, anywhere**. The «Nearby» card on the wallet, the «Visible» switch and
 list under Add contact, the Nearby list under Add device and the device names in Advanced and Look around are gone: a
 list of who is around destroys the anonymity. Contacts come only by QR code / invitation or BYTE name. The invisible
 links nearby (Bluetooth, Wi-Fi, hotspot, sound) stay for the mesh and carry only the anonymous name and key.
- **Hotspot switch under Sharing**. On the PC and the laptop the hotspot stays locked as set
 (hotspot.json `lock`: the PC's hotspot on the PC, the laptop never joins a BYTE network); the row now says «Locked on this
 device: …» and a tap answers with that reason instead of doing nothing. On Android phones the switch opens the phone's
 own hotspot, also while it is on a Wi-Fi (before it only set «search», which was on already, and stayed off without a
 word); when the phone cannot, the row says why.

## 0.43 (2026-12-15)

- **Night shift: three gaps of the confirmers closed, witnesses per network attachment** (task 096e, byte-mesh only, the
 app is unchanged). (1) A forged checkpoint could smuggle in an uncovered stake: a stranger without money got more than
 2/3 of the confirmers' weight; now the certificate is checked first. (2) An unlock could shorten the 21 days; now only
 the full 21 days are valid. (3) Asking a confirmer for far epochs could get an honest confirmer slashed; now checkpoint
 votes only for this epoch and its neighbours. (4) F18: three devices on one hotspot count as one witness (the relays'
 rule). Tests byte-mesh `tests/test_notary.py` 13/13, `tests/test_security_gaps.py` 5/5; two random red tests fixed
 (test_address, test_calls); two of five known layer debts gone. Doku byte-mesh `docs/NOTARY.md`, byte
 `docs/SECURITY_REVIEW.md` (status 15.12.).

## 0.42 (2026-12-15)

- **Round reward: circular traffic, many accounts and friends gain nothing** (task 9699). Up to 0.41 a payer saw the draw
 before paying and paid only when its own relay was drawn, with the fee going to itself: 1 relay of 11 with 2000 free
 accounts took 80 % of the reward, two friends 89 %. Now every payer's first relaying receipt of a round is one ticket,
 and the closing seed of the round (`seed_{r+1}`, unknown while paying) draws for each ticket one of the relays paid in
 that round, whoever the payer paid: the attacker gets exactly his share of the list (9.0 % and 16.7 %). byte-mesh
 `mesh/lottery.py`, `tests/test_reward_attacks.py`, `docs/REWARD.md` §6. Stake weights against many relay ids are built
 as a hook, not switched on (decision W25). No change in the app screens.

## 0.41 (2026-12-15)

- Confirmed names: the fee paid with the certificate now uses the same price ladder as the price shown before the claim
 (0.40 showed 2.00 and charged 1.00 when the wallet held a name of the older form). byte-mesh `node._names_fee`, test
 `tests/test_names_confirm_nodes.py` test 3. Real devices with 0.40 (15.12.): the laptop cut off claims provisionally
 without fee, the PC confirms the same @name in 53 ms, after the merge the laptop's claim is lost without fee; the phone A
 app shows «not confirmed yet» and then confirmed (byte `docs/NAMES.md` §2a).

## 0.40 (2026-12-15)

- **Confirmed names: names and @names are certified by the confirmers with a stake, like online payments**. Every new record names the record it follows; one certified record per slot, so two parts of a
 split network can never both keep the same name. A record made offline (or while no confirmer is in reach) is
 **provisional**: it works on the devices that heard it and the app says **not confirmed yet** (Names and @name pages,
 card «Not confirmed yet» with the stage). When the confirmers are in reach again the node certifies it by itself. On a
 conflict the certified record wins; the provisional one shows «Someone else's confirmed name came first · nothing was
 charged»: **the fee is due only with the certificate** (first the slot is reserved without money, then the fee
 `namefee:<record id>` is certified; a refund would need the Team account's key in every node). A confirmed name works
 offline from the cache; a name from the cache asks the neighbours again every minute, so a neighbour cannot hold back a
 newer entry for long. Node: byte-mesh `mesh/names.py` (chain, slots, `vote_for`, `fee_vote_ok`, `pending`), `node.py`
 (`collect_name_cert`, `names_certify`, `name_certs` gossip, `/api/names` `pending`), tests `tests/test_names_confirm.py`
 (12) and `tests/test_names_confirm_nodes.py` (2, real nodes with a network split). App `ui/names.js`, `ui/nick.js`. Doku byte
 `docs/NAMES.md` §2a.

## 0.39 (2026-12-14)

- **Confirmers with a stake: an online payment is secure only when it is certified**. Anybody can lock BYTE of their secure balance as a **stake** (Wallet > «Confirmers» card, one tap on 10 / 100 /
 1000 / All; unlocking takes 21 days). From the next epoch (10 minutes) on that account **confirms**: the payer's node asks
 the confirmers over the mesh (free control messages, 4 hops), each signs the receipt's slot at most once, and votes of
 more than **2/3 of the stake** make a **certificate** that travels with the payment. The recipient shows **Secure · N
 confirmers** at once, even without witnesses; without a certificate the payment is an **offline payment** (as before)
 until one arrives. A confirmer that signs two versions of one slot loses its stake (proof spreads, weight 0). The
 confirmers vote on a **checkpoint** every epoch: with more than 2/3 on one state the receipts before it are deleted on
 every device (who paid whom disappears, balances stay). Confirmers earn 1 % of every round's reward by stake weight
 (byte-mesh `mesh/reward.py` NOTARY_PERMILLE); the round reward itself stays with the relays. Startup: until the first
 stake the network keeps the witness rule. Node: byte-mesh `mesh/notary.py`, `mesh/balance.py` (stakes, certs, checkpoint),
 `node.py` (`vote_ask`/`vote`/`cert`/`stake`/`checkpoint` messages, `POST /api/stake`, `GET /api/stake`, `/api/status`
 `stake`), `docs/NOTARY.md`; tests `tests/test_notary.py` (10), `tests/test_notary_nodes.py` (6, real nodes). Measured on PC,
 the laptop and phone A (0.39): 40 of 40 payments PC -> the laptop certified at 25 per second with three confirmers, the laptop -> PC 7.8/s,
 phone A -> PC 7.0/s, none stayed offline (byte-mesh `docs/NOTARY.md`).
- Four core layers (task 0ffc, byte `docs/LAYERS.md`, byte-mesh `mesh/layers.py` + `tests/test_layers.py`): the confirmers are
 part of layer 4 (ledger). The 4097-receipt wall is gone: the list goes out in pages of 4096 (`Ledger.pages`).

## 0.38 (2026-12-14)

- **Room for the numbers on Earn, short form everywhere**. The Earn head showed «2,2… 2,2… 87,…»: three numbers in three narrow columns, and an old one-row rule in
 `ui/mychat.css` with the same class name squeezed them further. Now **today** stands big on its own line, **7 days** and
 **in total** as two halves below it, nothing cut. `ui/unit.js` `fmtShort(units, max)`: the full text when it fits, else three
 significant digits with a unit letter (12.3 k · 1.23 M · G · T · P · E · Z · Y; the genesis 10^25 BYTE = «10 Y»), the full value
 as title (mouse) and on a tap (toast; `data-cn-full`). Used on Earn, the Wallet disc and Purse/Account, Send sheet («you have»),
 History, chat amounts, pending offline payments, Move. A typed amount stays complete and shrinks with its length
 (`amountSize`: 12+/17+/23+ characters). `tools/numbers_shots.py`: Earn, Wallet, Send, History, Move with 10^25-scale
 numbers at phone and desktop size, light and dark, checks for «…», overflow and titles.
- **Sheets nearly opaque**: the glass cards of Send BYTE,
 the asks (privacy), Profiles, Programs, Going live, the Home overlays and info windows have a 90 % ground background (light:
 94 %), the veil behind them is darker (`ui/style.css`).
- **Settings > Connection = ONE list «Connections»**. One row per way with two
 switches: **Use** = this device connects over it (the device way of `ui/paths.js`, saved on the device; for the hotspot
 «find BYTE hotspots and open one»), **Relay** = others route through you over it, you earn (the relay way of the node). A
 legend above the list, column labels Use / Relay, the status line says what the way does and, with the relay on, «others
 route through you · you earn»; the hotspot row «Your network · others join and route through you · you earn». Every way of the device is a row (USB, Internet too), so «Add connection» is gone from
 this page; the monthly mobile limit and «switched off on the device» sit under their row. «Internet over BYTE» (receive)
 stays its own card above, the choice BYTE only / BYTE + Internet sits below the list as «What the relay passes on». On Earn
 the card is called **Relay for others** (no «share» anywhere; `byte-begriffe`: Relay = pass on, Share = to a person).
- **No blinking dot in Settings > Connection**. Cause measured on the PC (CDP): the node reported the
 neighbour BYTE-E68B by turns over Wi-Fi and Bluetooth with every scan round (~20 s), and a way's colour came only from that;
 the real Wi-Fi links did not count. Now the node's open links count by their kind, and a way holds «connected» for 60 s after
 its last link (`CNX.holdWays`); the yellow «searching» ring no longer replaces green between two scans. `connect_test.js` 31/31.
- **Hang up works on every device and ends the call on both**. Cause: the call screen was rebuilt every 400 ms, so a normal tap (press on the old button,
 release on the new one) never became a click. Now the buttons stay until the call state changes, only the clock and
 the line update; a tap on Hang up / Decline shows «Call ended» and stops microphone and ringing at once, the node
 confirms in the background. Node (byte-mesh `mesh/call/calls.py`): a lost hangup no longer leaves the other side in
 the call for 20 s: the ended side answers late frames with hangup again, both sides ping while it rings (measured
 0.1 s in a call, under 1.5 s while ringing). Without any connection the 20 s timeout ends the call as before.

## 0.37 (2026-12-14)

- One build of 0.36 (units, task 9914) and the **fair launch** node modules of task 8181 (byte-mesh `mesh/reward.py`,
 `mesh/lottery.py`, `mesh/fairnet.py`: 21 YB rule account, 50 EB per 10-minute round, halving every 210,000 rounds, lots for
 drawn relays; unit level only, nothing in the app yet). Lottery and reward amounts are units like everything else; the
 real-network genesis amount (10 or 21 YB) is open for the maintainer (the internal decision log W24).

## 0.36 (2026-12-14)

- **Two decimals, one unit**. The node, every receipt and every API
 field count whole **units, 1 BYTE = 100 units**; the app divides by 100 and shows **two decimals** everywhere (`ui/unit.js`
 `fmtUnits`, exact also for the Genesis account's 10^25 BYTE via the node's `balance_text`). Send sheet: the keypad has a
 decimal point («12.50»), chips 10 / 100 / 1000 BYTE, «All» fits the relay fee. Prices, friend-request fee and name fees are
 units on the API; relay costs the node already states in BYTE are shown with `fmtByte`.
- **Smallest amount 1.00 BYTE** per receipt (dust guard): the node refuses less («The smallest amount is 1.00 BYTE»), relay
 invoices wait below 1 BYTE.
- **Genesis 10 yottabyte**: test network 3 (`BYTE-testnet-3 2026-12-14`) with 10^25 BYTE = 10^27 units on the Genesis account.
 Every device starts at 0 again (test coins only); the old network 2 is a different network id.
- **Fix** (W23): the hosting page price counted thousandths while the ledger paid whole BYTE, so a «0.10 BYTE» page charged
 100 BYTE. Now one unit everywhere; the price steps are Free / 1 / 5 / 10 BYTE (a receipt is at least 1.00 BYTE), own price
 from 1 BYTE in steps of 0.01.
- Node: byte-mesh 0.36 `mesh/units.py`, `docs/UNITS.md`, `tests/test_units.py`.

## 0.35 (2026-12-14)

- **Host > Program: hosting code that runs**. Next to a web
 site you can drop in a **program package** (program.json + a WebAssembly module + www/): it runs on your device in a
 sandbox (byte-mesh `mesh/programs/`, wasmtime), answers forms, JSON APIs and dynamic pages from the BYTE network under
 `yourname.byte` (paid per byte like a site), wakes up on a timer, reaches the internet only to the hosts you list and
 sends BYTE only within the limits you grant. The rights are shown in plain words with switches before installing;
 **My programs** shows status, one status line, Open, Start/Stop, Log (with «Simulate a transfer» in test mode) and
 Settings (rights, the program's own settings). The Browser shows a program's page like a site; links and forms inside
 are answered by the program (POST over BYTE). Examples: `hello-api` and `exchange-bot` (ERC-20/USDT payments to a
 merchant -> BYTE to the buyer; real run on a test chain, no real money). Phones have no engine yet (the page says so).
 Docs `docs/HOSTING.md` «Programs», byte-mesh `docs/PROGRAMS.md`, byte `docs/PROGRAMS-SECURITY.md`;
 tests `tools/programs_test.py` 24/24, byte-mesh `tests/test_programs.py` 16/16.

## 0.34 (2026-12-14)

- **Only friends, and asking costs**. Only contacts and own devices can write, call, share
 files or send BYTE; a stranger can only ask. **Wallet > Send** lists only contacts and own devices («own device»), no more
 «Nearby devices» with strangers (the devices around relay in the background as before), «Add contact» below.
- **Add contact > Nearby**: hidden from the factory; **Visible** shows you to people nearby for 5 minutes (countdown, Hide),
 like AirDrop. Only people who are visible are listed, with their name and price («100 BYTE to ask»).
- **Friend request sheet** (`FR.ask` in `ui/contacts.js`, also for @name and pasted codes when the node says «costs N BYTE»):
 «Asking the maintainer costs 100 BYTE · It stays with the maintainer, also if the answer is no», your balance, fingerprint / tap. The
 request shows **Paid you 100 BYTE** at the receiver, or «offline payment, not confirmed yet» until the online check (0.29).
 Declined and blocked people sit under New chat with **Allow again**; the sender sees «Declined your request».
- **My profile > Friend requests**: your price as chips Free / 10 / 100 / 1000 (default 100).
- Node (byte-mesh 0.34, `docs/CONTACTS.md`): fee in the signed request, declined stays declined, BYTE only between contacts,
 `/api/contacts/price`, `/api/contacts/visible`; device names to the outside always `BYTE-<word><2 hex>` (a PC profile called
 «Dana» showed up by that name on other devices).
- One build for everything on the devices: 0.34 = main + 0.29 (payment classes, cb43) + 0.30 (Live, af74) + 0.31/0.33 (Relays 3,
 every reachable number its own choice, 8449) + this; byte-mesh `APP_VERSION_NAME` = "0.34" (next "0.35"). 0.32 was this
 branch before 8449's 0.33 arrived; it was never built.
- Tests: `tools/friends_ui_test.py` 29/29 with three real nodes (internal test notes); `tools/files_ui_test.py`
 now with free ports and both contact books (a file goes only to a contact).

## 0.33 (2026-12-14)

- **Relays: default 3 = anonymous, set once for everything**. Settings > Privacy starts with the card
 **Relays** (`ui/privacy.js`): three plain choices **Direct** (red: the other side sees your address), **Hidden** (yellow,
 1-2 relays) and **Anonymous** (green, 3 or more, onion-encrypted) with «Recommended» on Anonymous, a slider 0-5 with a mark on
 3, one line of what it holds for (chat, calls, browser, files, payments, internet; online at least 2); «Speed and cost» and
 the expert card «Relay speed filter» (two handles, Prefer) are folded away for everyone. An installation that never chose
 runs with 3 (app and node: byte-mesh `privacy.DEFAULT_RELAYS`, `chosen`); whoever chose a number keeps it. The overview
 row says «Anonymous · 3 relays (recommended)».
- **Fewer relays reachable than set: never a silent block.** The node says what is possible (`privacy.fallback` «too_few»,
 `possible`, a short note «Only 1 of 3 relays reachable right now.») and the app shows ONE sheet with the colour of that
 level: **every reachable number of relays is its own choice** («2 relays · Hidden», «1 relay · Hidden», «Direct · no
 relay», best first, node `privacy.options`), picked = this connection only, the setting stays (the request goes once more
 with `relays: X`; a waiting message with `/chat/continue`), or **Wait**. The send sheet lists the same choices with the fee
 of each route («Send with 2 relays», «Send directly»). In the send sheet (`ui/sendbyte.js`), in chat (`ui/mychat.js`), in the
 browser (`ui/app.js` loadPage, `ui/core.js` browser(relays)) and for calls (`ui/call.js`).
- **A small coloured dot shows the level of every connection and payment**: send sheet fee row, under own chat bubbles (from
 the route the message took), the browser line «Internet via …», the file loading line, the call screen; blue = your own
 device (direct, nothing to hide; the node routes own devices directly, W10). `PV.dot`, `PV.dotN`, `PV.dotOf`.
- Tests: `tools/privacy_shots.py` 23 checks (default 3 without any choice, tap and drag post {relays}, folded cards, ask
 sheet Continue -> X / Wait -> null, dots) with (internal test notes); byte-mesh
 `tests/test_privacy.py` 18/18. Docs: `docs/SETTINGS-HUB.md`, byte-mesh `docs/PRIVACY.md` «Default 3», byte README.

## 0.29 (2026-12-14)
## 0.30 (2026-12-14, 0.29 is the branch build of task cb43)

- **Build with the two payment classes on top of 0.28** (task cb43): 0.27 (below) was overwritten on the devices by
 the 0.28 build of the app-icon badge a few minutes later, so the classes Secure / Offline payment ship as 0.29
 (byte-app main 5fc8f9b + byte-mesh secure-cb43 with main 0.28 merged in).

## 0.28 (2026-12-14)

- **Unread badge on the app icon**: the number of unread chats of the page (`navBadge` → `appBadge` in `ui/app.js`) goes to
 the host whenever it changes. **Android** (`Badge.java`, bridge `BYTEHost.badge(n)`): a silent notification on the channel
 «Unread messages» (badge allowed) with the count (`setNumber`, `BADGE_ICON_SMALL`) and the MIUI count
 (`extraNotification.setMessageCount` by reflection, no library): Pixel/AOSP launchers show the dot (number on long press),
 Phone G and MIUI the number; a tap opens the app; 0 removes it. **Desktop shell** (`/host/badge` → window title «(2) BYTE»,
 `UiEvent::Badge`): the taskbar button carries the number; «BYTE» again when nothing is unread. The page title follows too.
 Limit: the number updates while the app's page runs (open or in the background on a phone); a phone whose app was closed
 shows it after the next start.
- **Build**: byte-mesh `mesh/update.py` APP_VERSION_NAME = "0.28" (next "0.29").

## 0.27 (2026-12-14)

- **Two classes of a payment: Secure vs. Offline payment**. A payment is *Secure*
 (green shield) only when the recipient checked it online against the list (3 witnesses) or it came from a real chip;
 everything else is an *Offline payment · unconfirmed* (amber clock, dashed): shown apart on the Wallet page
 («Offline payments · not confirmed yet · not in your balance»), never counted in the balance, not spendable, and
 turned Secure by itself at the next online check. The send sheet warns before an offline payment, the toast after
 sending names the class, History and the chat bubble carry the badge, an offline row offers **Check** (`ui/sendbyte.js`
 `PayState`, `ui/mychat.js`, `ui/app.js`, `ui/sendbyte.css`). Node: byte-mesh `Ledger.available/pending_in/
 confirm_online`, `/api/status` `balance` = secure only + `pending_in` + `payments_out`, `/api/pay` `stat.state`,
 `pay_ok`, `/api/pay_check`. Tests: byte-mesh `tests/test_payment_state.py` 3/3, `tools/sendbyte_test.py` 42/42.

## 0.26 (2026-12-14)

- **Live: share sensors or camera, earn per viewer**.
 Host → **Go live** (`ui/live.js`, `ui/live.css`, `docs/LIVE.md`): Location, Battery, Motion, Camera and on a PC the Screen become
 named live channels (`hanspeter.byte/gps`) of this device; one switch each, Who (Anyone / Contacts only), one price slider
 «0 Free · 100 % 1:1 · 500 %». Whoever may watch fetches the channel from this device over BYTE and pays per byte: relays
 and the owner's price. Location, camera and screen are off and contacts-only from the factory and show a plain warning
 before they go on (viewers see where you are / what the camera sees, they can keep what they fetched, your choice).
 **Watch**: live channels of connected devices with price; values or the newest picture live, with relays, kbit/s, ms,
 pictures/s, bytes and what was paid. Pictures adapt to the slowest viewer's line (six steps 160-800 px, 1-5/s); a line
 too slow for pictures is said plainly. Android: camera permission (`CAMERA`, `LocationChrome`); desktop shell allows
 camera and location for the app page. Node: byte-mesh `mesh/livestream.py`, `docs/LIVE.md`, `tests/test_live.py` 5/5.
- Tests: `tools/all_pages_test.py` 43 pages × 4 widths without errors (360 px `relay` overflow unchanged).

## 0.25 (2026-12-14)

- **Clicked through every page, simpler app**:
 - **First start = two taps**: Welcome, then Home with the one question «Pass data on and earn BYTE?» using the same wage slider as
 Earn (100 % = 1:1 preselected, `CN.firstHtml`, told to the node as `CNX.wageBody`). Before: a third page «Calls for BYTE» (home
 country United States by default) and percent pills 0-10 % that set the wage to 101 % (Earn then said «101 %», «1.01 BYTE»).
 The call countries sit in Settings > Advanced (expert).
 - **No unlabelled status icons** in the header of any page (shield, globe, dot only showed a toast): the connection stands on Home in words, internet and protection in Settings > Connection and Privacy. The
 Wallet header lost its icon-only History and Chat buttons; History is a labelled action on the Wallet (Send, Receive, History);
 the Wallet action Search went (Browse is the tab).
 - **Settings in one glance**: Me (My profile: name, picture, @name, My names, Backup, Restore) · Connection · Devices (own devices,
 add one) · Appearance · Privacy · Updates · Advanced. Gone from the overview: the second profile entry «Profile & names», «Sound»
 (receipt sound), the page «Prices» (a copy of Earn, deleted), «Run as node», «Cellular allowed in», «Calls for BYTE», Nearby scan,
 Connection test, the full connection check list, the relay speed filter with Prefer, «Anonymous mode», «Anonymous statistics»:
 all in Settings > Advanced behind Expert mode (or on Privacy in expert mode). Settings > Connection: one status line («Searching for
 devices … · Open BYTE on another device nearby», Repair only when something is wrong), then «Internet over BYTE», «Share your
 connection» (0.24) and «This device connects over» (the ways, plain names Cable and USB stick (ESP32), port and firmware details
 only in expert mode); the row «Connect to the network» and the second hotspot switch are gone.
 - **Earn**: the wage is the slider with its marks, no explaining sentence under it; the Settings link under it wraps on a phone (the page was 4 px too wide).
 - **Chat list** without «Read a letter from e-mail» (letters by e-mail stay in the contact profile). The old pairing page and the
 expert chip «Wi-Fi Direct» are gone (no Wi-Fi Direct). Welcome row «Signed by your device · nobody can send in
 your name».
- **Unread badge**: a small number on the Chat entry of the navigation (bottom bar and sidebar) and at every
 chat in the list (messages not yet opened plus contact requests, `WA.unreadTotal`, `navBadge` in `ui/app.js`); it goes when the
 chat is opened (`WA.markSeen`) and survives a restart (`byte.chats` keeps every chat's «seen» mark). Not built: a number on the
 app icon (Android launcher badge, Windows taskbar) — the Android app has no notification channel yet, the desktop shell no
 taskbar overlay; see the report.
- **Evidence 14.12. (task 9158, headless)**: `tools/chat_invite_e2e.py` 30/30 with two real nodes (badge «1» on Home, after a reload
 of the page, at the chat in the list, gone once the chat is open), `node tools/connect_test.js` 29 ok, `tools/connect_shots.py`
 232/232, `tools/wholedevice_shots.py` all ok, `tools/all_pages_test.py` no overflow/no errors at 4 sizes, `nav_shield_test` 27 ok,
 `settings_hub_test` 46 ok, `privacy_shots`, `chat_shots`, `switches_test`, `update_ui_test`, `browse_back_test`,
 `owndevices_ui_test`, `files_ui_test`, `call_ui_test` all ok. `tools/phone_call_ui_test.py` ends with «Target page closed» after
 3 checks on main 0.24 as well (not from this change, open).
- **Build**: byte-mesh `mesh/update.py` APP_VERSION_NAME = "0.25" (next "0.26").
## Next build (after 0.24, not built yet)

- **How simple BYTE is, said plainly**. Host page: three icons on top «Build it
 anywhere → Drop it in → yourname.byte» with «No web host, no server, no domain»; the empty line under the pickers says
 «Your finished web site» and names only what the device can pick (Android has no folder button: «A ZIP or its files»).
 Settings > Connection: «BYTE + Internet» now says «websites see YOUR address, like an open Wi-Fi» (the gateway stays off
 from the factory), «BYTE only» says the relayed data is encrypted, and «Internet over BYTE» ends with «Like a VPN:
 websites see the gateway's address, never yours» (`ui/hosting.js`, `ui/hosting.css`, `ui/connect.js` two hint texts,
 `ui/wholedevice.js`, `ui/wholedevice.css`). Docs: README «BYTE in one minute», `docs/HOSTING.md` «In short»; byte
 README «What you can do with BYTE, in plain words» and new byte `docs/CURRENCY-SECURITY.md`.
- Tests: `tools/all_pages_test.py` 46 pages × 4 widths without errors (360 px `relay` overflow unchanged from main),
 `node tools/connect_test.js` 29/29, `tools/wholedevice_shots.py` ALL OK.

## 0.24 (2026-12-14)

- **Earn = earnings, ONE switch, ONE wage slider, nothing else**. «Internet over BYTE» (Off / BYTE app only /
 Whole device) is RECEIVING internet from a BYTE gateway, not sharing, so it left «Share your connection» and the tab Earn. It is now its
 own card **Settings > Connection > Internet over BYTE** (`ui/wholedevice.js` unchanged in function; the card is drawn by `ui/connect.js`
 `CN.settingsHtml`). The choice BYTE only / BYTE + Internet, the gateway fee and the connection cards (Hotspot, Wi-Fi, Phone call, Cable,
 Sound, Bluetooth, Add connection, expert things behind More) moved to the card **Settings > Connection > Share your connection**, clearly
 apart from receiving. Earn keeps one small line «BYTE + Internet · 6 connections · change in Settings › Connection»; the Settings
 overview row Connection says «Sharing BYTE only · Internet over BYTE: Off». The node's hint names the new place
 (byte-mesh `node.py` browse). The wrong line of 12.12. in the internal decision log (choice on Earn) is marked
 «korrigiert 14.12. durch the maintainer»; W18 closed.
- **Browse: an own site says «your own site · free»**. All three entries of the
 PC's Browse tab (Garden World, Gartenwelt, the page service) are hosted by this very device and account: nothing travels, no
 relay, nothing to pay, by design. The way line under the page now says so (`ui/hosting.js`, `ui/finder.js`). Found and left
 open: pages of OTHER people's hosted sites come through the Shares layer (byte-mesh `mesh/shares.py`:
 neighbours answer piece requests directly, cached copies, no onion route), so no relay wage and no online minimum of 2 relays
 apply to them; the paid onion path for sites (`node.browse` kind `site`, host rate + relay wages) exists in the node but the
 app does not use it for sites yet. Besides, the PC node counts as offline since 0.23 (witness rule: fewer than 3 distinct
 neighbours), so the online minimum would not bite today anyway.
- Tests: `node tools/connect_test.js` 29/29, `tools/connect_shots.py` 232/232, `tools/wholedevice_shots.py` 98 OK, `tools/all_pages_test.py` 46 pages × 3 widths no overflow, `update_ui_test.py`, `switches_test.py`, `nav_shield_test.py`, `browse_back_test.py` OK; byte-mesh suite 530 (2 timing retries green alone); (internal test notes).
- **Build**: byte-mesh `mesh/update.py` APP_VERSION_NAME = "0.24" (next "0.25")

## 0.23 (2026-12-14)

- **Byte app v0.23 for PC, the laptop, phone A**: fixes for the 7 critical issues:
 - A) Home tab: the "Connect" circle is now the switch only, "Internet gateway: ..." line shows the gateway name, ways line shows on/off status, roles show Host/Relay/Share internet with clear icons and lines
 - B) Device recognition: local nicknames and icons per own device (Settings > Devices > Names only you see), "This device" marked in the Devices sheet and chat list, chat head shows the nickname
 - C) Friend adding: invitation code `byte://add/<device>/<secret>` with QR, Copy, Share (system menu: WhatsApp, SMS, mail); paste or tap opens the app at Add contact
 - D) Sending bytes: balance check uses `S.state.balance` synced with node events, fee from node route choice, "Free when directly connected" hint shown, amount sent exactly
 - E) Enter key in chat: sends message, clears field, keeps focus; duplicate send within 1s suppressed (key repeat, Enter + click)
 - F) History empty on PC: messages and BYTE payments persist in localStorage (`byte.history.pay`), events from node's `/api/status` filtered by type/amount, sent/received both shown
 - G) Earn page redesign: today/week/total earnings, relay/gateway status with big switch, relay wage slider (0-500%), fixed connection cards (Hotspot, Wi-Fi, Cable, Bluetooth, Sound, Phone call) with switch and price in BYTE per byte

- **Documentation**: CHANGELOG updated, docs/PRICING.md clarified, docs/CONTACTS.md updated, docs/FILES.md updated
- **Security building blocks instead of a blockchain**: fraud proofs (`mesh/fraud.py`: a double spend between strangers becomes a self-contained proof, spreads like receipts, the key is blocked everywhere it arrives), online = fresh signed list heads of at least 3 distinct neighbours plus countersignatures of received receipts (`mesh/witness.py`; the 1.1.1.1 ping is display only now), keys encrypted at rest (`mesh/keystore.py`: `keys.json` v2, DPAPI / device secret / passphrase; the desktop shell reads the public ids, `profiles.rs`), audit preparation byte `docs/AUDIT-SCOPE.md` (no audit ordered). Tests: byte-mesh `tests/test_fraud.py` 11, `test_witness.py` 6, `test_keystore.py` 7, whole suite 530 green; `cargo test` desktop 12/12.
- **Evidence 14.12. (task 6cd7, headless, real nodes)**: `tools/chat_invite_e2e.py` 26/26 (invitation, delivered/read, Enter sends once and empties the field, Send 100 BYTE with balances A 100000 -> 99900 / B 5000 -> 5100, Relays 2 with none there -> «Send directly» 10 BYTE, History with messages and payments after a reload, nickname stays local), `tools/sendbyte_test.py` 16/16 (three real nodes, free ports now: 18780 was the laptop camera tunnel on the PC), `node tools/connect_test.js` all ok, `tools/connect_shots.py` 232/232, `tools/update_ui_test.py` ok; (internal test notes), `reports/byte-0.23-ui/`. Not yet checked: the same between the PC and a real phone.
- **Build**: byte-mesh `mesh/update.py` APP_VERSION_NAME = "0.23" (next "0.24")

## 0.22 (2026-12-14)

- **Messages between own devices arrive**: the Chat tab lists the contacts of the BYTE node, but Send went to the older nearby chat of the shell (`/host/chat/send`, its own X25519 keys): a contact's node id is no chat key there, the letter was sealed for a key nobody holds and waited «on its way» for ever. Now a chat with a contact goes through the node (`POST /api/chat`, end-to-end onion, stored on the way, `ui/mychat.js`). Two more node faults fixed: an error answered by the receiver (e.g. «only from contacts») counted as **delivered**; and the chat lived only in memory (gone after every restart, a message waiting in the outbox too). byte-mesh: message id `mid` (a retry never arrives twice), `chat.json` (last 500, outbox goes on after a restart), one try at a time, «read» note back to the sender (`/api/chat/read`), «failed» with the reason instead of waiting for ever (not a contact, or 7 days without a route).
- Under every own message in words: Sending … / Waiting: <reason> / Waiting on the way / Delivered / Read (two ticks), and **Not delivered: <reason>** in red with «Try again».
- **Invite a friend**: Add contact > Create invitation shows `byte://add/<device>/<secret>` as text and QR with **Copy** and **Share** (Android: the system share menu, WhatsApp, SMS, mail …). No server, no forwarding service, no address and no name in it; works once, 7 days. Paste it (or tap it: the Android app opens at Add contact by itself) and both are contacts, directly or over relays; if the friend's device is out of reach the request waits and goes out by itself. The old «My code» QR (it carried the device's IP addresses) is gone.
- **Names only you see**: Settings > Devices > «Names only you see»: a nickname and an icon (PC, laptop, phone, tablet, TV, router) per own device, kept on this device only, never sent; Chat, contacts and the Devices sheet show them, «This device» is marked. Outside, every device keeps its anonymous name.
- **Wallet in one column**: on a PC «My names» sat alone top right and squeezed the wallet into the middle; the wallet is one calm column now, @name, My names and Explorer are one card at the bottom.
- **Earn tidied** («Share your connection» was one crowded card): Earned today on top, then «Share your connection» = the one choice Off / BYTE only / BYTE + Internet with one line and «Your fee» (relay %, gateway %), then «Share over» = the connections («Internet over BYTE» stays right under the choice). The long pay sentence is in the fee buttons' hint.
- Tests: `tools/chat_invite_e2e.py` 15/15 (two real nodes, two headless app pages: invitation, delivered, read, answer back, not delivered, nickname), byte-mesh `tests/test_contacts.py` 12/12 (new: chat delivered/read/kept/failed, waits for a device that is off, invitation link direct and over a relay), `tools/connect_shots.py` Earn at 8 sizes.

## 0.21 (2026-12-14)

- **One BYTE window per device** (desktop shell, PC/the laptop/phone B; open point «check port 8470 + fix the double program window» of 10.12.): a second start of the app no longer opens a second window. It asks the app on the fixed port 48470 (`/_instance`); if BYTE runs already, that window comes back (restored, in front) and the second start ends; a quiet start (`BYTE_MINIMIZED`, after an update or from a script) ends without touching the window. Before, the second start took a random port and showed a second window whose interface settings (stored per address) were empty. `platforms/desktop/src/main.rs` (`other_instance`, `show_window`). Port 8470 (Rust core node) checked: nothing listens on PC or the laptop, the app rests 60 s after a refused call (`ui/core.js`), the old field-test debug page is gone from the laptop (no `debug.html`, no listener).
- ESP32 firmware: the settings page over its own hotspot (0.15 notes) is now in the repository (byte `esp32/src/portal.rs`, `portal.html`), the firmware builds with version 0.21.
- phone B (MediaTek Wi-Fi): hosting a BYTE hotspot through the driver's own AP (`/dev/wmtWifi` «A» -> `ap0`, hostapd there) is in the node, opt-in `BYTE_HOTSPOT_MTK_AP=1` (no second device has joined it yet); by default the phone B joins BYTE hotspots as before.
- Tests brought up to date with the app (no behaviour change): `update_ui_test.py` reads past the 0.9 s shared node reads of 0.16 (25/25), `switches_test.py` (9/9), `browse_back_test.py` uses the browser's own history (`ui/finder.js`, 4/4); byte-mesh `test_ways_off.py` counted a wait of 0.0 s as failure.

## 0.20 (2026-12-12)

- One build of the merged main for every device: the two 0.19 builds of 12.12. (task 1367 hotspot name + Devices sheet, built 1925d5e/5c74c80 and not installed; task 20fe internet through a gateway, built 36991b9/3fc8940 on PC and phone A) are now one stand. No code change beyond 0.19.

## 0.19 (2026-12-12)

- Internet through a gateway really flows (12.12. «the internet simply does not flow»): the node ships the Mozilla root bundle (`byte-mesh/mesh/cacert.pem`) and verifies https with it, so a phone as gateway serves https pages too (before: `CERTIFICATE_VERIFY_FAILED` on every https page through the phone E); the gateway picked in the browser is honoured (`target.node`; before, the node took the cheapest exit anyway); the «no credit» error names the amount promised and the balance; the Internet card says «Internet gateway: X · not usable right now: <reason>» when the Relays setting cannot be met (`gateway.usable`/`note`, `connect_test.js`). Task 20fe.
- **Hotspot name never cut**: the hotspot card on Earn showed «Open as BYTE-Mesh-C…» on a phone, half the Wi-Fi name. The name (SSID) now stands on its own line under the hint, wraps instead of «…», is selectable and one tap copies it («Copied BYTE-Mesh-C937»); the hint is short («Open · others join here»). The Host sheet name and the QR caption wrap too. `tools/connect_shots.py` checks the name complete at all 8 sizes, `node tools/connect_test.js`; before/after (internal test notes).
- **Devices sheet no longer flickers**: tapping «Connected · N peers» on Home opens the Devices sheet; every 3 s round redrew Home with `draw(true)`, which replaced the whole page card when anything changed (a delay in ms, «last seen»), so the open sheet re-mounted and replayed its slide-in animation = blink on PC and phone. `draw(true)` now patches the changed card in place (morph) like the same-page redraw already did; the sheet node stays, only the changed text moves. New `tools/sheet_stable_test.py`: 10 rounds, 0 animation restarts, same node (before: 10 restarts); video (internal test notes)and `flicker-nachher/`.
- Lite view: the one-shot rule (one repaint over 2.5 s) counts taps only; the first paint after a fresh install or update no longer switches a phone to the lite view (the phone A fell into it at every install on 12.12., `ui/core.js` LITE, `tools/lite_test.py`). Task 515a follow-up to «Lean and fast» (0.16).

## 0.18 (2026-12-12)

- **Phones never got the APK over BYTE, fixed** (task e578,, byte-mesh `mesh/update.py` `this_platform`): the Android app writes `"platform": "android"` into its node config (`NodeRunner.java`), but the node read only `update_platform` and guessed from the CPU, so the phone A loaded the `linux-armv7` zip and the phone E the `linux` zip: `/api/update` said `staged`, never `downloaded`, the window stayed at «loads over BYTE …» and the installer never came (found on the phone A over the WebView debug port: `platform: "linux-armv7"`, `staged: true`). Now the app's platform wins and an Android interpreter is always `android`. Phones on 0.15-0.17 carry the old node code: this one release goes on by hand (phone A adb, phone E one tap), from then on the APK comes over BYTE and «Update now» opens the installer. byte-mesh `tests/test_update.py` class `Platform`, 30/30.
- The update window itself was seen on the phone A (real phone, 0.15): «New version 0.17 available · You have version 0.15 · Update now · Later» (`reports/byte-update-e578/11_phone_c_window.png`); on the phone E the same page showed no window (Later tapped, or the window dismissed: not provable without a debug port).

## 0.17 (2026-12-12)

- **Nicknames `@name`**: a free-chosen handle like `@hanspeter` instead of the 64-character address. Wallet: «Choose your @name» right under the address, later the handle itself; My profile shows it too. Choose page: the word behind a fixed `@`, live check (free / taken / reserved / too similar), suggestions as chips, 1-3 years, the price (3 letters 64, 4 letters 16, 5 letters 4, longer 1 BYTE per year, paid to the Team fund, shown with the payee), one tap to claim. Add contact: **«Find by @name»** on top (type «Hans-Peter», the hit shows Online / Already a contact / Not in reach and the wallet start, **Add** sends the request, **Send** opens the Send BYTE sheet «to @hanspeter»); the invite code stays as the second way. A contact's profile shows the handle under the name. Anonymous: a small mask icon with «any word, not your real name», no explanation text. Node: nicknames ride on BYTE Names (own space, same records and fee, 3 per wallet, own reserved words, look-alike rule, search), contact requests now also reach devices behind relays. `tools/nick_test.py` 33/33 against three real nodes (PC, Relay, Phone).
## 0.16 (2026-12-12)

- **Lean and fast**:
 - **Sound search off the interface thread** (`ui/sound-worker.js`): the modem decoded 7 s of microphone audio on the main thread every 3 s; on the phone A that was 77 % of the thread (6.1 s busy in 8 s, every tap on Home waited 3 s), on the laptop 42 % CPU in WebKit. Now a worker decodes, and a quick look per band (`smBandActive`) skips bands with nothing in them. Same beacons, same bands, same answers (`tools/sound_modem_test.js` 15/15).
 - **Background veils without a live blur filter** (`ui/style.css`): the two soft colour spots were `filter: blur(70px)` layers of 70vmax that the compositor re-filtered on every frame of the small animations (ring, pulse): 11 % of a PC core at rest in the WebView, 40 % on the laptop. They are plain radial gradients now; the picture is the same (mean difference 1/255 per pixel, ` (internal test notes); every glass surface keeps its backdrop blur.
 - **One answer for everybody who asks** (`ui/core.js` `meshRaw`): Home, Earn, the call screen, the whole-device strip and the nearby list polled the node every 1.5-3 s and asked the same path twice within a second (5.3 requests/s on the PC at rest). A read in flight is shared and kept 0.9 s; a change (POST) forgets it; every caller gets its own copy. Also for the shell's `/host/node`, `/host/chat/nearby`, `/host/chat/state`, `/host/connection`, `/host/internet` (never the chat inbox).
 - **World map on demand** (`ui/explorer.js`, `index.html`): the country outlines (`world.js`, 1 MB) load when a map is first drawn, not at every start (they were 618 ms of the 700 ms to DOMContentLoaded on the PC, seconds on a phone).
 - **Decorative animations rest while nobody looks**: the connect ring and the pulse (two composited animations) cost ~8 % of a PC core at 60 frames per second even with GPU compositing, measured 12.12.; after 30 s without focus and without a pointer over the window they pause (`:root[data-rest]`), and continue the moment the window is focused, touched or hovered. A phone pauses them only in the background.
 - Quieter polling: the ways list is read once for everybody within 900 ms (9 → ~5 reads in 20 s), incoming-call check every 2 s at rest (was 1.5 s) and every 6 s while the app is hidden, Internet-over-BYTE state every 3 s on Home at rest (1.5 s only while it switches or its sheet is open), nearby list not while hidden.
## 0.15 (2026-12-12)

- **ESP32 firmware: settings page over its own hotspot**: join the open hotspot `BYTE-Mesh-<id4>` with a phone and the page opens by itself (captive portal: the ESP32 is the DNS server and redirects every connectivity check). Cards Wi-Fi (scan, pick, password only where needed, BYTE hotspots join without one), BYTE (pass data on and earn with the wage pills Free / 0-50 %, own hotspot on/off and open/password, join Wi-Fi, Bluetooth, chip to chip), device name, status, restart and factory reset; stored in flash. Never locked out: hotspot off and no Wi-Fi for 90 s brings the hotspot back by itself, the BOOT button too; changing is allowed 15 minutes after power-on or a BOOT press (anyone near an open hotspot can read the page). Hotspot now open by default, relay off by default with 1 %. Real phone A: Android offers the page, saves survive restart and reflash, scan keeps the phone connected, joined a phone hotspot from the page and served the page there, rescue after 105 s, factory reset from the page.
- **The update window comes for every newer version**: before, the big window came only below the minimum version; a merely newer version was one small line in Settings > Updates, and since the test release of 11.12. (0.4) no signed manifest had been published at all, every build went onto the devices by script, so the apps had nothing to announce and stayed silent on 0.9/0.12. Now: «New version 0.x available» on every page with **Update now** and **Later** (Later hides it until a newer version comes); below the minimum «Update needed» with the paused network and «Keep working offline» as before; the state under the title says what happens (loads over BYTE from <device> · n %, checked and ready, installs by itself and restarts, no file for this device yet). Android: Update now hands the checked APK to the Android installer (one tap; the installer's answer comes as a toast). Desktop shell (PC, the laptop, phone B): installs by itself as before, Update now with automatic updates off switches them on; after the restart a banner «Updated to version 0.x» shows once (the page keeps the version it saw last). Settings > Updates shows Update now next to the state. Test `tools/update_ui_test.py` 30/30 (desktop and Android stand-in, screenshots).
- Node (byte-mesh `mesh/node.py`, `tests/test_update.py` 26): «Check now» works without `update_url`: the release holder reads its `update_dir` again (a new release put into the folder is taken and told to the neighbours without a restart), the download over BYTE is asked again, and a device without any source says «no release known yet» instead of an error about `update_url`; a wanted update file is asked again from the neighbours every minute (a link that failed earlier); `/api/update` has `file` (the release names a file for this device).
- Release rule: every common build ends with the signed manifest and the files in the release holder's folder (PC profile Genesis, `update_dir` = `%LOCALAPPDATA%\BYTE\release`, serial = date and time), otherwise no device learns of the version (`docs/UPDATE.md` «Release rule»). The holder itself, when behind its own release, stages the file straight from the folder.
- Why 0.15 and not 0.14: task 515a («lean and fast») built its branch as 0.14 (efc97ed/83c9036) and put it on the PC before merging; this release from main takes the next name, so two different builds never share one version name.

## 0.14 (2026-12-12)

- Branch build of task 515a (app lean and fast: sound search in a worker, plain gradients, shared node reads, quieter polling), on the PC since 12.12.; its changelog entry comes with its merge.

## 0.13 (2026-12-12)

- **Sending BYTE costs about one BYTE per relay, free when directly connected**: a payment is a small packet and counts as one byte for every relay instead of its real size (before, a gift of 1000 cost 1302 BYTE over one relay and 3082 over two: the relays took 1:1 on the ~1.2 kB onion). The Send sheet shows the fee from the node's route choice («Fee 1.01 BYTE · 1 relay», «Free · directly connected») and always the hint «Free when directly connected». Behind relays the recipient learns no device id. `tools/sendbyte_test.py` 20/20.
- **Earn: one sentence under the wage**: under Off / BYTE only / BYTE + Internet, in the wage sheet and in the first-start question the app now says what the number means: «You get 1 BYTE for every byte that runs through you, plus 1 % on top. A payment passing through: 1 BYTE + 1 %.» (`CNX.paySentence`). What «1.01 BYTE» meant: 1 BYTE per relayed byte (1:1) plus the 1 % wage, the node's rule is unchanged. `tools/connect_test.js`, `tools/connect_shots.py`.
- **Chat like WhatsApp**: the tab Chat is one list of chats (round picture, name, last message, time, unread count, search, «New chat»); contact requests sit on top of the list, «New chat» shows the contacts and «Add contact». Desktop: the list on the left, the conversation on the right; phone: the list, a tap opens the conversation. Over the conversation the contact's head with Call, Send BYTE (task 4140's `SendByte.open`) and the profile; at the bottom only the paper clip (share a file with this contact, pull model, `ui/files.js`) and Send. Letters by e-mail moved into the contact's profile. Test `tools/chat_shots.py` 9/9 (phone, desktop, the laptop).
- **Updates never jump in front**: after a background update the desktop app starts again minimized and without focus (`BYTE_MINIMIZED`, `relaunch(…, quiet)`); only a profile the owner picks himself comes back visible. The build/rollout script on the PC starts the app the same way.
- **Earn: fixed connection cards**: Hotspot, Wi-Fi, Cable, Bluetooth, Sound and Phone call are always cards, one under the other, each with its switch and its relay wage in percent on top of 1 BYTE per byte (like task 0c2c; tap = choose, switching on asks it first). Phone call shows «Coming soon on this device» where the node has no phone way yet; a way the device cannot use is greyed with the reason (the laptop: no hotspot mode). «Add connection» stays small under the cards, only for special ways (USB/ESP32, radio). The first-start question and the relay/gateway pills also show percent.
- Earn: «Internet over BYTE» (Off / BYTE app only / Whole device) sits right under the choice and shows only with BYTE + Internet, not under a connection card; the choice spans the full card on wide screens.
- Earn: the line under Off / BYTE only / BYTE + Internet no longer runs 8 px wide on 360 px phones (`tools/all_pages_test.py` 44 pages at every width).

## 0.12 (2026-12-12)

- **Sidebar of a private network, not a wallet app**: on every device Home (only Connect), Browse (browser + ByteSearch), Host, Chat (chats, contacts, file shares), Earn, then apart at the bottom Wallet (the Explorer opens from it, no own tab any more) and Settings (`ui/app.js` `navList`).
- **Earn: Off / BYTE only / BYTE + Internet**: one choice what this device is a bridge for. BYTE only = relay (messages, files, calls and pages of others in the BYTE network), BYTE + Internet = relay and also gateway (the exit to the internet; a gateway is always a relay). Each with its price in BYTE (relay: default 1.01 BYTE per byte, tap = choose; gateway: its fee, default 1 %). Applies to every connection from Add connection. The first-start «Yes» is BYTE only; a gateway only when chosen. The separate «Share internet» switch is gone.
- **Words like Tor**: a relay is every device that passes data on in BYTE (also the one others join, e.g. the hotspot); a gateway is only the exit to the internet. Settings > Privacy «Relays» now says «Devices your data hops through».
- **Number of relays only in Settings > Privacy**: one value for every connection in and out (chat, calls, files, browser), over the internet at least 2; the «Relays» line left Home/Earn, no quick choice anywhere else.
- **Tab Earn**: «Share your connection» left Home and is its own tab (icon: a stack of coins) with Add connection (hotspot first), the connection cards with relay on/off and price (default 1 %), Share internet and the relay line; Home shows only the big Connect button with its state and the gear Advanced. The older price page is now called «Prices».

- **Add profile = a new wallet with its own address and its own 12 words**: before, «Add profile» promised 12 words but none were ever made (the account key was random), Backup said «Comes with the account», Restore was an empty page, the name was required and the new profile opened on the welcome page without any address. Now: Add profile > **Create a new profile** (name optional, anonymous like `BYTE-Fern4A` without one) > **12 words** to write on paper > **tap 3 of them back** (choice of six, no typing) > the profile opens at once on the wallet with **its address** under the two wallets (copy). Or **Restore with 12 words**: counted and checked while typing, the account address shown before anything is made, the same account cannot be added twice. BIP39 words, account key by SLIP-0010 (ed25519), words kept only in the profile folder (DPAPI on Windows), never logged. Backup shows the open profile's words, hidden until tapped; profiles from before have no words and Backup says so. A new profile does not ask the welcome, call and relay questions again. A fresh install gives the first profile its 12 words before its node starts; existing keys are never touched. Tests: `cargo test` 12/12, `tools/profile_add_test.py` 26/26, `tools/profiles_test.py` 20/20, `tools/all_pages_test.py` 43 pages x 4 sizes clean.
- **Send BYTE to a contact**: in the profile of a contact a round «Send BYTE» next to Call and Chat. A glass sheet: the contact is the recipient (no address to type), amount by chips (10, 100, 1,000, All) or keypad, the fee of the route in BYTE and the number of relays shown before sending (from the node's own route choice, unchanged), «more than you have» counts the fee, confirm sends from the open profile's wallet with the node's send; the receipt appears in the chat with that contact. Other pages call `SendByte.open({ name, node })` (the new chat header, task 916c). Test `tools/sendbyte_test.py` 18/18 against three real nodes (PC, Relay, Phone): Phone receives exactly the amount.
- **Files: nobody sends, the contact gets them**: the image button in a conversation (it sent a small picture straight along) is replaced by **Share file** (any kind of file). A sheet says «Only <contact> can get it, from this device, while it is online» and offers Available: Until I stop / 1 hour / 1 day / 1 week; Share hands the file to this device's node, which signs a card bound to that contact and sends only the card. The contact sees a card with icon, name and size and taps **Get**: the file comes from the owner's device over the BYTE channel with the privacy slider, end to end encrypted, the relays on the way paid by the one who gets it (shown in BYTE on the card), continued after a break. If the owner is offline the card says «Waiting until <name> is online» and loads by itself once the owner is back. Done: «On this device» + **Save**. The owner sees «The card waits until …» / «<name> can get it now» / «<name> got it» and can **Stop sharing** (the contact's card turns «No longer shared»). A Share forwarded by chat is no longer downloaded by itself either. Sending BYTE (balance) is unchanged. `tools/files_ui_test.py` 23/23 against three real nodes; real PC -> relay -> phone A test node over USB (8 MB, break and resume, sha256 equal). Not yet installed on the devices (next common build).

- (Built as 0.11 but never installed: it goes out with 0.12.) **Share your connection as cards, «Add connection»**: the hotspot comes first and is the suggested one; every other way (Bluetooth, Sound, Phone call, Wi-Fi, cable, USB, radio) hides behind one round button «Add connection», which lists the ways this device has. Pick one, it starts and becomes a card; add more one by one, several run at the same time. Each card: round icon (hotspot: tap = name and QR; call: tap = whom to call), its state, its relay price in BYTE (tap = choose: 1, 1.01, 1.02, 1.05, 1.1, 1.2, 1.5 BYTE per byte), the switch and remove. Prices only in BYTE, never cent or «free» (a free relay shows 0 BYTE). The word is «connection», never «device».
- **Relay price per way** (byte-mesh `docs/PRICING.md`): the node keeps a markup per way (`relay_way_markup`), announces `way_prices` and is paid by the way a request comes in over; routes count each relay at the price of the way they enter it.
- **Relaying off from the factory, one question at the first start**: the node no longer relays until its owner says so (`relayways.DEFAULT_ON = False`); Connect does not switch relaying on any more. At the first start the app asks once «Pass data on and earn BYTE?», Yes and 1 % (1.01 BYTE per byte) chosen, one tap on Continue takes it, No is one tap away; change it any time. Switching a card on or adding a connection asks its price in the same step. New default markup 1 % (was 0 %).
- **Hotspot where the Wi-Fi chip cannot open one**: measured on the laptop, its its Broadcom Wi-Fi chip with the `wl` driver offers only IBSS and managed mode, no access point and no interface combinations (`iw list`), so the node rightly says it cannot host. Before, the hotspot then simply vanished; now it stays in «Add connection», greyed with that reason.
- The Advanced sheet lists every way this device connects itself over again (Bluetooth and Sound were only on Home before).

- **Download page «Get BYTE» redesigned**: glass, round, slightly 3D, icons instead of text, mobile first. One big round button for the visitor's device (Android, Windows, Linux, Linux ARM), the other platforms small below it with version and size; only the newest file per platform is offered (welcome folder plus the node's checked release files), so an old version left in the folder disappears by itself. Three short points with icons: messages, calls, files and pages device to device over Wi-Fi, Bluetooth or cable; you decide (the line follows the code: once relaying is off from the factory); private. No internet talk, no money units, no device names; everything inline, works offline.

## 0.10 (2026-12-12)

- **Share your connection = relay per way**: the round switches on Home are Hotspot, Bluetooth, Sound and Call (phone call), each one = relay over this way on/off. On: the way runs (the hotspot opens, the phone call way switches on) and the node relays over it for others and earns (1:1 + markup or free); off: no relaying over that way (the hotspot closes; Bluetooth, Sound and Call stay usable for this device). Call has one small line «Phone call» under the switches that opens its sheet (dial, hang up). No Wi-Fi Direct.
- **The hotspot device earns** (byte-mesh `docs/HUB.md`): two BYTE devices on the hotspot of a third one no longer link past it; their data runs through the hotspot device as one relay, counted once and paid by the relay rules, while its Hotspot switch is on. Its own devices are exempt (no paying oneself). Off = plain Wi-Fi, free.
- **Way «Phone call»** in the app (from the 0.8 branch, now shipped): number per contact, dial, BYTE link over the call, hang up. Not tested over a real phone network yet.
- **Anonymous device names**: no computer name (DESKTOP-…), phone model or MAC goes to other devices any more. The default name is «BYTE-» + a short word and two characters from the node key (byte-mesh `mesh/anonname.py`), a nickname set by the owner stays. The PC showed up twice («Genesis» over the hotspot, «DESKTOP-…» over Wi-Fi): the second entry was the app's chat beacon, which sent the Windows computer name while the node carried the profile name; the chat now uses the node's name, so both are one device. The Android app sends neither the phone name nor its model.
- **Download page (Get BYTE)**: «paid in BYTE» instead of «free or for a few cents»; «How BYTE works» in three short points: Connect, You decide (internet sharing off until switched on; relaying runs while connected and can be switched off per way; price in BYTE), Private.
- **Relay slider on Home**: one line «Relays» 0-5 with the level (Direct / Hidden from peer / Anonymous); over the internet at least 2 relays, offline 0 = direct allowed. The full slider with speed filter stays in Settings > Privacy (now 0-5). Relays are never devices of the sender or the receiver, never two of one owner, device or internet connection (Sybil guard, byte-mesh `docs/PRIVACY.md`); too few is said, nothing is sent with fewer.

## 0.9 (2026-12-12)

- **Home reduced to the minimum**: (1) one big round **Connect to BYTE** button with its state and the number of peers, the round gear **Advanced** in its corner; (2) only once this device is in BYTE, **Share your connection**: round switches Hotspot (opens or closes the own hotspot at once, its name + QR in one line), Bluetooth, Sound (Call when the node has the phone way) and ONE switch **Share internet** (gateway) with the hint «Others without internet go online only through you», the «Internet over BYTE: Off / BYTE app only / Whole device» choice small under it. Everything else moved into the **Advanced** sheet, each once: the other ways (Wi-Fi with networks nearby, cable, USB, USB stick), all devices, With internet / Fully offline with the gateway line, Host and Relay with earnings and price, Gateway fee, This device, All settings. The Share internet sheet is now only the gateway fee (its switch is on Home); the hotspot QR left «This device». No scrolling on any size (`tools/connect_shots.py` 160/160). Menu-order test follows the Contacts tab.

## 0.8 (2026-12-12)

- **Way «Phone call» under Connect to devices**: connect to one BYTE device over a normal voice call, the call carries BYTE data as tones like the way Sound, an equal way that carries everything, only slowly (a few hundred bit/s). The round button is grey without a phone line, off/on like the others; its sheet has the switch, whom to call (a contact with its number, saved only on this device, or a typed number), «Call to connect», the status in the call (bit/s, data) and «Hang up». The node does the modem and the link (byte-mesh `mesh/phone/way.py`, `/api/phone*`). On Android the app places the call with the phone's dialer on the loudspeaker and moves the audio itself (rights asked when the way is switched on); a custom Linux phones use their modem directly; computers without a phone line say so. Real: `tools/phone_call_ui_test.py` 20/20 with two nodes over a simulated line; no call over a real phone network yet.
- **Diagnosis folder on Android** (`docs/DIAGNOSE.md`): the app writes what it knows into its own folder on the shared storage, `Android/data/org.bytenet.app/files/diag/`: when it was opened, the state of the node inside the app with the last lines of its log, the last ByteSearch (query, hits, way) and the last page, and on request (file `shot.request`) a picture of its own screen with the visible text. The owner's tools read it over the phone's own shell, no USB debugging and no screenshot by hand. When the search fails, the Browser now says what the node inside the app is doing (unpacking, starting, failed with the last log lines) instead of a guess. If a phone refuses to run the node out of the app's library folder, the app starts it through the system's linker as a second way.
- **Home simplified, every function once**: four parts in a fixed order, (1) the big round Connect button with its status (the circle is the switch; the second switch «Connect · all ways automatically» next to it is gone), (2) one «Internet» card: With internet / Fully offline + «Internet gateway: <name> over <way>» / «No internet gateway in reach», this device's own internet small in its head (the old internet bar with «Share my internet» is gone: sharing is the role Share internet), (3) Connect to devices without the Internet ball, (4) the roles Host / Relay / Share internet. No shield / globe / dot icons in the header on Home (other pages keep them). `tools/connect_shots.py` 128/128 without scrolling, `connect_test.js` 27/27.
- **Bluetooth carries everything on phones too**: the phone's own node links over classic Bluetooth with computers and other phones like over Wi-Fi (`BtLinkBridge.java`), so chat, calls, Browser, hosting, files and internet through a gateway run over Bluetooth, also over several hops. Bluetooth is allowed from the first start. Real on the phone A: Wi-Fi off, linked to the PC over Bluetooth by itself, gartenwelt.byte found and opened with its picture.
- **Whole device over BYTE**, set per device: ONE slider in the «Internet» card of Home, **Off / BYTE app only / Whole device** (default BYTE app only, as before: only the Browser gets internet from a gateway). «Whole device» gives the internet of a BYTE gateway to every app of the device over a virtual network adapter like a VPN; in its details «Automatic» = whole device only over a fast way (Wi-Fi, hotspot, cable), over a slow way (sound, phone, weak Bluetooth) BYTE app only. Under the slider one line says what acts now and why. While the whole device runs over BYTE a strip on every page shows gateway, way, speed, price per byte, cost so far and data, with a big «Switch off»; right after switching on «Keep? Switches back in 60 s». Windows (Wintun) and Linux (tun) through a small helper set up once; Android through the app's own VPN (`platforms/android/WHOLE-DEVICE-ANDROID.md`), tested for real on the phone A. How it works and the real test results: byte-mesh `docs/WHOLE-DEVICE.md`.

## 0.7 (2026-12-11)

- **The BYTE node runs inside the Android app**: opening the app starts the phone's own node, no Termux, no PC, no commands. The phone is then a node like the computers: every way it has (Wi-Fi, BYTE hotspot, cable incl. USB tethering) carries everything (chat, calls, Browser, ByteSearch, hosting, internet through a gateway), over several hops. New phones start with Connect on, Wi-Fi and cable allowed. Real 11.12. on the phone A (fresh install): node up after about 10 s, linked to the PC over the USB cable, ByteSearch shows gartenwelt.byte and the Browser opens it over the BYTE network. The APK is about 21 MB now (Python for Android inside, both phone kinds). Bluetooth between a phone and a computer still goes through the Bluetooth LE bridge (search, names, public sites, chat), not yet as a full node link.
- Privacy slider: choose how many relays a connection runs over, 0 to 10. Next to it a clear colour and text: 0 red «Direct: peer sees your address», 1-2 yellow «Hidden from peer, relay knows both ends», 3 and more green «Anonymous (onion-encrypted)». It shows how much slower each relay makes it (estimated from the measured links, plus what was really measured) and that you pay each relay its fee on top. A second slider with two handles keeps only relays within a measured speed (lowest and highest Mbit/s, highest open by default) and says how many relays match; too few is said clearly, connections then do not start instead of breaking the rule. Relays are picked at random for every connection, the least busy first, from different owners (the same owner twice counts once). Holds for chat, calls, browser, files and internet over a gateway, over every way; with 0 relays and no direct way (NAT) one relay is used and the colour is yellow. The node does the choice (byte-mesh `docs/PRIVACY.md`); «What others saw» lists the address the other side saw for incoming connections.
- Browser on phones over Bluetooth: a phone without its own node searches and opens BYTE sites through a BYTE computer nearby; the computer's Bluetooth bridge now carries ByteSearch, names and public sites, not only chat. The results say «through Genesis over Bluetooth». Without a computer in reach the Browser says so and offers Connect, instead of «start the node».
- Progressive loading: by the measured line the Browser shows a site at once (fast), text, then styles, then pictures (slow), or text and styles with pictures on a tap (very slow, e.g. Bluetooth); the stage is shown under the address.
- Browser without the «My sites» column: results over the whole width; «My sites» is under Hosting. Sites on Android now use the full height (older WebView without `dvh`).
- The sample site `gartenwelt.byte` is English («Garden World»), like all BYTE sample content.
- Share internet is the gateway: tapping the role opens its sheet with the switch, a fee slider (default **1 % on top**, never free, never taken off: the gateway asks 1:1 + 1 %) and the choice **Fastest / Cheapest** for the own route. Who surfs pays everything, the gateway and every relay in between. An exit still free from the old default becomes 1:1 + 1 % the next time sharing is switched on in the app (byte-mesh `docs/PRICING.md`).
- Calls are easy to find again: the Contacts tab is in the app (it was finished in a branch but never shipped); every online contact has a **Call** button right at its picture, the profile has Call and Chat. Under each contact and each connected device the app says the way in words: Hotspot, Bluetooth, Wi-Fi, «via PC» over relays; the profile shows the route hop by hop («Route: Me → PC (Hotspot) → phone D (Hotspot)»), the call screen «Hotspot · 2 hops · 89 ms delay».
- Bluetooth between PC and the laptop without any script: the node connects by itself over classic Bluetooth when Wi-Fi is off (byte-mesh `docs/NEARBY.md`). Real 11.12.: chat and calls both ways.

- Hosting tab: put ONE web site into the BYTE network under its own name `yourname.byte`, as a ZIP, a folder or several files (HTML, CSS, JS, pictures …, `index.html` = start page), up to 25 MB and 500 files per site for now (size rules follow later). The name is proposed from the page title, checked while typing and claimed in the same step; «My sites» lists your sites. «Publish on BYTE» for any file is gone: no general upload any more; older publications are still found and opened (docs/HOSTING.md).
- Browser tab (was «Search»): **ByteSearch** finds hosted sites and BYTE pages by their words, a hit shows `yourname.byte`; address bar takes `yourname.byte/page.html`. Sites open in a sandboxed frame with their own origin: pictures, styles, scripts and links between the pages work, but the site can read nothing of the app (wallet, storage, node) and reach no network; on Android site scripts stay off.
- Internet in the Browser only through ANOTHER BYTE device that shares its internet (gateway), never this device's own internet, inside the BYTE app only (no system-wide adapter yet). A switch next to the search field chooses ByteSearch or the internet; the line under the address says how a page came: «BYTE network» or «Internet via <gateway> · N relays · free». Without a gateway: «No gateway in reach», nothing is loaded. The setting «Show internet results» is replaced by this switch.
- Real test PC -> the laptop (Wi-Fi): hosted on the PC, found and opened on the laptop; installed on PC, the laptop and the phone E (app only on PC and the laptop, their nodes unchanged).
- Price for relaying and sharing internet: a relay earns 1:1, as many BYTE as it passes on bytes, plus its own markup in percent (default 0 %); a switch «Free» relays without pay (e.g. an open hotspot). Internet sharing: 1:1 plus a markup ( never free, default 1 %). Earn shows «Your price: 1:1 + 10 %» or «Free»; the Connect page shows «price 1:1». Fixed: the app sent its percent as a price per byte, so 10 % became ten times the data; app and node now use the same unit (byte-mesh docs/PRICING.md). Route choice prefers cheap relays nearby.

## 0.6 (2026-12-11)

- Exactly three roles on the Connect page, each with an icon and one sentence: Host = offer your own web sites and files, like a web host (e.g. gartenwelt.byte; tap = Hosting); Relay = data of others runs on through you, to the next device or a site; Share internet = pass your internet on as a gateway. The hotspot is only a way to connect, no role: tapping the hotspot way opens its sheet (name, open, QR, «Get BYTE here»).
- Contacts (new tab between Search and Wallet; on phones the six round tabs are 50 px): your profile (name, picture) on top, friend requests (Accept / Decline / Block, Withdraw), the confirmed contacts as round pictures with an online dot. Add a contact with one tap on a device nearby, or with your QR code / short code; nobody types an id. Tap a contact: profile with online/offline, the ways it is reachable over, Call and Chat. Calls and chat work only between contacts who both said yes; the node refuses all others itself (byte-mesh `docs/CONTACTS.md`). Own devices are contacts by themselves («own device»). The profile also says whether the Phone way is on (it needs a headset bridge on the laptop/PC).
- Way colours on the Connect page only from the real state: green = a live link over that way, with the number of devices; yellow = switched on and looking («On · no BYTE device over this way yet», Bluetooth LE from the node: «Looking for BYTE devices over Bluetooth · none found yet»); grey = off; red = fault. A switch that is merely on is never green.
- Explorer new, on one screen without scrolling: search (address, transaction or name) and tabs Overview, Transactions, Events, Accounts, Map. Transactions show from, to, amount, time, status and kind (payment, relay earning, name fee); lists page instead of scrolling, a tap opens the details. Data from the node's own ledger (`/api/explorer`).
- Faster: the app no longer waits for a core that does not run (on Windows 2 s per question, 3 questions every 3 s: one refresh took 6.2 s, now 4 ms; start to first data 3.2 s → 1.2 s on the PC), asks its questions at once and never twice at the same time, asks rarely while hidden; the desktop answers the ways at once from the last detection instead of waiting for PowerShell (up to 5.3 s).
- Sound search on every device, also Android: the app listens in every band with the desktop sound protocol and calls now and then (quietly every 10 min while connected); quick band choice Auto, Ultrasound, High, Medium, Audible; says plainly when a microphone filters ultrasound (docs/SOUND-SEARCH.md)
- Build id in Settings: «Version 0.6 · build <byte-app commit>/<byte-mesh commit> · <date>» in the Settings list (Updates) and on Settings > Updates, made at build time (`tools/build_id.py`, Android `build.sh`, desktop `build.rs`); the node's own build is named there when it differs, and the node reports it in `/api/status` and `/api/update`.
- Update over BYTE without internet and without a server: a trusted own device holds the signed release (node config `update_dir`) and hands it to neighbours over the BYTE link; every device checks signature, size and SHA-256 as before and passes a checked file on. Settings > Updates shows «loading over BYTE from <device> · N %».
- Calls (button moves to confirmed contacts, not on the Connect page): the other device rings (Accept / Decline), in a call the screen shows time, way, delay, Mute and Hang up. Voice runs device to device over the way that links them (Wi-Fi, hotspot, Bluetooth, several hops), end-to-end encrypted, Opus at a bit rate that fits the way (lower over Bluetooth). Measured 11.12.: PC <-> the laptop Wi-Fi about 47 ms, Bluetooth about 217 ms, PC <-> phone B Wi-Fi about 105 ms one way.

- Connect page, evening: the normal internet only as a small line on top («Internet: via Wi-Fi / cable» or «No internet») with the switch «Share my internet» next to it: in BYTE your own internet is never used for yourself, only passed on to others. A clear choice «With internet / Fully offline» (the internet is one way to reach the network among many) with «Gateway: <name> over <way>» / «No gateway in reach»; «Internet» is also one more small way switch under the ways. The relay part became «Roles»: Host (your own hotspot: «Create hotspot» with a name, open without password because BYTE encrypts itself, or the system password with its note on Windows, a QR code to join and «Get BYTE here»), Relay («Relay data for others and earn from it: calls, messages, internet») and Share internet. Tapping Wi-Fi opens the Wi-Fi networks nearby (BYTE hotspots first, tap = join, password only for a secured non-BYTE network; on Android not yet, said so) with the Wi-Fi switch on top. Unselected way icons are clearly visible in the light theme. Android: the grey box in the top left of «Connect to devices» is gone (no backdrop blur on the cards of this page in the WebView). Still one screen without scrolling on every size.
- Connect page in two parts: «Connect to devices» (BYTE network, free, direct: Wi-Fi/LAN, hotspot, Bluetooth, sound, USB, stick, with the really connected devices) and «Relay», ONE switch: «Relay data for others and earn from it: calls, messages, internet». The hotspot is only a way to connect; the relay-way buttons are gone from the page (node `relay_ways` stays in the API, default every way). Fits the phone B in landscape (800×360) too.
- One big switch on top of the Connect page: «Connect · all ways automatically», on by default: BYTE switches every way of the device on, looks around now and again by itself until it is connected and takes the way that reaches the other side. Off: no searching by itself, only the ways switched on below. The single ways (Wi-Fi, cable, hotspot, Bluetooth, sound, USB, stick) stay on the page as small switches with their status.
- The hotspot button is this device's OWN hotspot: on/off with its own status («Open as BYTE-Mesh-XXXX · others join here», «Closed · tap to open your own hotspot for others»); the Wi-Fi the device is on (e.g. a phone's hotspot) belongs to Wi-Fi. A hotspot under another name (the owner's Windows Mobile Hotspot) is shown, never switched. While it is open the node serves a local welcome page «Get BYTE» with the app to download from this device; the «You» sheet shows its address and QR code (byte-mesh docs/WELCOME.md). Nothing online.
- The heading over the devices follows the real state: «Connected with» only while a link stands; with closed links only it says «Last seen» (no more «Connect» next to «Connected with»). The build id under the own device wraps inside its card in phone B landscape.
- «Connected with» shows only real links (connected now or last seen); devices only found are behind «+N nearby»; a sound beacon or placeholder name («BYTE 0000») is never shown as a peer until a real link stands.
- Connect page on one screen without scrolling (phone, phone B, desktop), two stages: «Connect over» with one round icon button per way and the devices as small chips (way, real status; no call button: a connected device is no contact), and «Relay» once connected: pick the ways you relay over for others (apart from the ways you connect over, e.g. connected over Bluetooth, relaying over the hotspot), see for whom you relay right now and what you earned; price stays 0 by default (the Relay/Earn switch no longer sets 50). Details in a sheet over the page; the build id is shown under your device name.
- Relay ways in the node (byte-mesh `relay_ways`): a relay request over another way is refused, the offer tells senders which ways the node relays over, `/api/status` `relay` lists for whom it relays.
- Home and Connect are one page and one tab: exactly one Connect button (joins as a node if relaying was off, then tries every allowed way and links the best devices), one status line, the own device in one line, the devices with their current way or «last seen X ago». The ways and «This device» (relaying, earnings, internet, self-test, hotspot QR, Advanced) are folded until tapped; a device row unfolds to signal, delay and Disconnect / «Link this one». The separate Connect tab, the old Home button «Connect & Relay», the Home card «Connect to the network» and the per-device Connect chips are gone. Same page on Windows, Linux, Android (shared `ui/`).
- Hotspot on Linux without NetworkManager (Ambio OS on the phone B): scan and join through wpa_supplicant; where the device cannot open a hotspot, the Connect page says "Cannot open a hotspot here · joins a BYTE hotspot nearby instead".

## 0.5 (2026-12-11)
- Hotspot without a router (BYTE-Mesh-XXXX), find each other on every way; Connect page with Bluetooth link PC <-> the laptop.
- Lite view on weak devices (switches itself on after a slow repaint); settings reachable in low landscape (800 x 360).
- Same Linux build on the laptop (x86_64) and phone B (armv7), built on the PC.
- Versions are shown as «0.5» everywhere (before: «Version 5»).

## 0.4 (2026-12-11)
- First update installed by a program with the fixed restart after a self-update.

## 0.3 (2026-12-11)
- Carries the fixed restart after a self-update.

## 0.2 (2026-12-11)
- First update rolled out through the signed update channel.

## 0.1 (2026-12-10)
- Signed updates and minimum version in the network (manifest, handshake version, «Update needed» screen, installer).
