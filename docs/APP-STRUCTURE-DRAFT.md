# Five tabs, Earn, one History, the Explorer from scratch (draft of 1.1.2027, branch `ia-five-tabs`; variant A shipped in 0.197)

The owner (1.1.2027 14:07-15:03): relaying and staking need a tab of their own, the Explorer maybe too, the whole order of the
app should be thought over for a beginner. The owner chose variant A with «Your fee +1 %» on 1.1.2027 18:35; it went into main and 0.197 (task fc2d), together with
main's later Send (pay any @name, task 0b79), Seller mode, Visitors get paid and the Browse start page. [`APP-STRUCTURE.md`](APP-STRUCTURE.md) describes the app as it ships (0.18x).

## The bar: five tabs

| Tab | What is there | Was (0.187) |
|---|---|---|
| **Home** | the circle (in BYTE on/off), the pill, the ways strip, **Internet over BYTE**, **Network** (round, devices; a tap = the Explorer), the gear (Settings) at the top right | Home + the Relay card; Explorer inside the Wallet; Settings a tab |
| **Chat** | as before; a contact request may carry a short first message (draft, `localStorage byte.proto.request=1`) | same |
| **Browse** | unchanged | same |
| **Earn** (`ui/earn.js`) | three segments: **Earnings** (earned today big, 7 days · total, the four sources, «Recent earnings» + See all), **Relay** (the Relay page: switch, the fee card, what runs through you, ways under Advanced; relay facts; recent relay rows), **Staking** (the stake card, «Paid to you per round», recent staking rows) | Relay page behind its Home card; Staking a card in the Wallet |
| **Wallet** | balance, Send, Receive, History, one quiet staking row → Earn › Staking | + Staking card + Explorer row |
| Settings | the gear on Home (a phone); the last entry of the sidebar on a tablet/desktop (`NAV_BAR_HIDE`) | a tab |

`app.js`: `NAV_ORDER = home, contacts, mesh, earn, start, settings`; `NAV_SUB = { explorer: "home", relay: "earn", settings: "home" }`;
`go("relay")` lands on Earn › Relay. The Core Wallet flavor keeps Home · Wallet · Settings in its bar.

## One history, «Recent» everywhere (owner 14:53)

`ui/history.js`: Wallet › History with the tabs **All · Payments · Staking · Relay · Fees · Stats**. Stats = four single-hue bar charts
per day of the last 14 days (earned, paid, staking reward, relay wage + reward; from the rows, a day without rows is empty) and the
node's counters (stake share now, passed on, sent/received). `HSUI.recent(tab, n, title)` renders the last n rows of a tab in the
same row style with «See all» (opens History on that tab): used on Earn › Earnings, Earn › Relay, Earn › Staking and Publish
(fees). No second store: every row comes from `entries()`.

## The Explorer from scratch (`ui/draft-explorer.js`, owner 14:36)

Search by @name, round number, payment id or account; a hero «Round N · the network is in · a round closes every X minutes · last
certified»; four tiles (Devices, Relays, Stakers, In circulation); segments **Rounds · Payments · Accounts**. The Live location map
left the Explorer (reachable from Publish › Go live). Data, details and paging stay those of `explorer-tabs.js`.

## The fee card (`CNX.feeCardHtml`, owner 14:09 / 14:10)

One number = the part on top of 1:1 («Your fee +1 %», − / +), an example with a real amount («For every 1 GB you relay you earn
≈ 1.01 GB»), the ratio small («1:1 + 1 % · 101 % of the bytes · the sender pays it»). The same card for the hosting price with a
direction («Visitors pay you ≈ 200 kB per visit» / «You pay visitors …» / «Free», 1,000 visits as the example). A minus hosting
price is shown only: the node refuses it until the rule exists (`CNX.hostBody`).

## Send, Receive, Linked devices, Ways to connect (`ui/draft-flows.js`, owner 14:28-15:03)

- **Send**: three equal ways, Scan QR · @name · Contact; own devices apart («To my other device»). Since the merge the ways
  are main's (`ui/nick.js`: the @name search and hit rows, the camera, byte://pay codes, a seller's signed request): BYTE go
  to anyone with a @name.
- **Receive**: «Scan to pay me», the QR of `byte://pay/@name` (an amount in a code = Seller mode's payment request), Copy, Print (a print sheet, `@media
  print`), Share / Save image (a PNG of the sheet; Android bridges `BYTEHost.print` / `shareImage` are still to come).
- **Linked devices**: one line what it is, «Link a device», the list with the kind, an own name (kept on the device,
  `byte.devnames`), «Active now», «Log out». The node gives no model and no last-active time (two fields of `/api/own` to add).
- **Ways to connect**: two parts, «How I connect» (the ways this device uses) and «Share with others» (hotspot, share my internet).

## Tests and checks

`node tools/connect_test.js`, `earn_test.js`, `history_test.js`, `earnings_test.js`, `stake_test.js`, `units_test.js`,
`explorer_rounds_test.js`; `python tools/all_pages_test.py`, `english_only_test.py`, `contrast_audit.py` (light, dark, Android:
0 places below AA on the draft's pages); `tools/ia_shots.py` makes the review pictures (normal and with `?oldwebview=all`).

## Two variants in one code (owner 14:36 «I do not know where it belongs, maybe the Wallet»)

| | Variant A (default) | Variant B (`?variant=b` or `localStorage byte.ia.variant = "b"`) |
|---|---|---|
| Bar | Home · Chat · Browse · **Earn** · Wallet | Home · Chat · Browse · **Wallet** · **Explorer** |
| Earnings, Relay, Staking | segments of the Earn tab | segments of the Wallet tab, after «Balance» |
| Explorer | the Network card on Home | a tab of its own |
| Fee card | «Your fee +1 %» (the part on top of 1:1) | `byte.ia.fee = "b"`: «Your wage 101 %» (the whole wage as the number) |

`app.js` (`IA_B`, `NAV_ORDER`, `NAV_SUB`), `ui/earn.js` (the «Balance» segment renders the wallet page), `connect.js` (`feeB`).
Pictures: `reports/byte-ia-five-tabs/variante-a-vs-b.png`. Recommendation: A (money and earning apart, the Wallet stays short).
