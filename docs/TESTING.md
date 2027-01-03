# Testing the app

The app's UI is tested headless against **real mesh nodes** that the test starts itself: `tools/*_test.py` (Playwright, Chromium)
and `tools/*_test.js` (Node, units). The Rust and Java parts have their own build checks (`platforms/`). The mesh node's own
unit suite lives in the byte-mesh repository (`python -m unittest discover tests`).

## One runner

```
python tools/run_app_tests.py                 # every test that needs nothing but this PC
python tools/run_app_tests.py --list          # what runs, what is skipped and why
python tools/run_app_tests.py --only finder_test,names_test
python tools/run_app_tests.py --exe PATH      # also profiles_test and profile_add_test (a Windows build of this version)
python tools/run_app_tests.py --online        # also surf_test (real web search and pages through a gateway)
```

The runner needs `playwright` with Chromium, Node for the `.js` tests, the byte-mesh checkout (`--mesh DIR` or
`BYTE_MESH_DIR`, default the sibling `byte-mesh`) and the `byte` repository for the program examples (`--byte DIR` or `BYTE_DIR`,
default the sibling `byte`; in a git worktree, e.g. `_zweige/x`, the sibling of the main checkout). It runs the tests one after the other (they use real nodes on fixed ports), writes each test's output to
`OUT/<test>/output.txt` and a `result.json`, prints green / red / skipped and exits with 1 when anything is red.

The arguments each test needs are in the runner (`SPECIAL`): `release_trace_test` none (a path would inspect a real exe),
`profiles_test` and `profile_add_test` the exe.
`english_only_test` needs nothing: it scans every tracked text file of this repository for German words and umlauts (the
pattern of the export scan's category `deutsch`) and ends red on the first one outside its named exceptions (release checklist R37).
`orientation_test` needs nothing: it checks that the Android app asks for portrait only below 600 dp smallest width (phones) and that the manifest fixes no orientation, so tablets rotate.

### Rules every browser test follows

- Muted and headless: `chromium.launch(args=["--mute-audio"])`; nothing is played, no microphone is opened.
- Before `goto`: `Element.prototype.requestPointerLock = function () { return Promise.resolve(); }` (the real pointer lock would
  take the mouse of whoever sits at the PC).
- Nodes of a test on a PC keep off the real hotspot: `hotspot.json` `{"enabled": false, "share": false}` in the node's data
  folder and `nearby` off. For the nodes the app's exe starts itself, `testenv.quiet_env()` puts `tools/testsite/sitecustomize.py`
  on `PYTHONPATH`, which writes that file before the node starts (the node's default is «hotspot enabled»).
- Free ports (`testenv.free_ports`) wherever a test starts the exe: Windows reserves port ranges, and a fixed port can
  fall into one (`WSAEACCES` 10013).
- A bought name costs the relay days times the wage of a relay place (task 003e); a lab network has no reward rounds, so a test
  that buys a name gives its node a test wage: `testenv.lab_name_price(node)`.
- Close the browser with `testenv.quiet_close(browser)`: the pages poll the node through `expose_function`, and a reply that
  arrives after the page is gone printed «Task exception was never retrieved».
- Wait for a state, not for a fixed time: `page.wait_for_function(...)` on what the step changes (`S.page`, the redrawn element,
  the end of `start()`: `S.sourceMesh !== undefined && !refresh.busy`). Fixed pauses made a test depend on the load of the PC
  (`settings_hub_test` was red in full runs only, task 6246).
- An open fault of the app that a test finds is printed as `KNOWN-BUG ...` (not `FAIL`): it does not turn the run red, the runner
  lists it apart, and the line becomes `OK` by itself once the app is fixed.

### Not run by default

| Test | Why |
| --- | --- |
| `connection_test`, `chat_test`, `contacts_devices_test`, `chat_android_test` | need the Linux laptop over SSH or a real Android phone (`BYTE_TEST_*`, see `tools/testenv.py`) |
| `service_test` | starts `byte-app.exe` on its default ports (the real app's 8480/8481) with a default node: run it by hand on a spare machine |
| `ble_test`, `hotspot_test` | compile `ChatService.java`: need `ANDROID_TOOLS` (JDK + `android.jar`) and `BYTE_JSON_JAR` |
| `areas_test` | needs a running app at a URL |
| `phone_call_ui_test` | stale (`--stale` runs it, red): it drives the «Phone call» card of the old Earn tab, which the Home/Advanced layout replaced |
| `profiles_test`, `profile_add_test` | need `--exe` |
| `surf_test` | needs the internet (`--online`) |

`nearby_ui_test`, `relay_price_ui_test` and `suggest_test` are retired (task 1fe5): they print `SKIP retired ...` and exit 0; the runner
lists them as retired, not as green.

`search_test` is gone: its page (the old Browse tab search with `#su-results`, on the earlier `netz` package) no longer exists;
`finder_test` tests the search page of today. `price_test` and `shares_test` are gone too (task 909d): their pages «Publish on
BYTE» (files with a price to view) and «Published» left the bundle; `hosting_test` covers Publish, `finder_test` a publication's page.

## Which test covers what

| Test | What it checks |
| --- | --- |
| `finder_test` | Browse page: search field, suggestions, hits with icon and type, Share sheet, a song plays, a page and a web site open, typo repair, no-result state (Publish/Get found once, in the row under the field), layout. 23.12.2026 (task 909d): runs again against 0.105 (29 checks green); its lab nodes write `hotspot.json enabled:false` and `nearby.on:false` like `programs_test`, so a run on the PC never touches the radios |
| `hosting_test` | Host a web site (ZIP) under the own name, find it on a second device, open it in the sandboxed site view, slow-line loading, no gateway. 23.12.2026 (task 909d): runs again against 0.105 (39 checks green), lab nodes without hotspot/nearby |
| `names_test` | My names: choose (a taken word is refused with suggestions), claim, renew once, second name, main name, Host uses the own names |
| `programs_test` | Host > Program through the UI (WASM package, rights, own name, Run): the program hangs at `name.byte/app/<prog>`, the name's site stays; the program's page and forms on a second device, My programs |
| `nick_test`, `free_name_test` | `@name` as a contact address and as a payment recipient, the free random name; the price line «≈ what one relay place earns in 1 day» and, without a settled wage, the note «No relay wage settled in this network yet» (task 909d) |
| `all_pages_test` | every page of `PAGES` draws without an error (the removed pages of task 909d are not in `PAGES` any more) |
| `profiles_test`, `profile_add_test` | profiles of the real exe: own 12 words, own purse and node per profile, switching |
| `surf_test` | surfing through a gateway: engines, search, a page, the short error with «Try again» |
| `units_test.js`, `numbers_test.js`, ... | amounts in byte units, number formats, sound modem and switches; `units_test.js` 60 checks incl. a JSON float above 2^53 (a stake of 209.55 EB arrives as `2.0955e+22`: its size holds, the exact digits come from the node's `locked_text`, task 909d G1) |
| `settings_909d_test` | Settings package of the start check (task 909d), static page at 360 and 1280 px: `set_sound` lands on Ways to connect, Privacy overview line «…» then the node's value, clock card (Ways to connect, wallet, overview line) and its absence, Bluetooth LE line in plain words (library name in expert mode), Repair only with a problem, chip line in plain words that wraps (technical reason in expert mode), Home relay line with one unit, the update banner (no window, 11.66 MB, a tap on the navigation under it works, Later removes it), last check format, no horizontal overflow |
| `earnings_test.js` | Where the earnings come from (task 909d, node only, stubbed page): the four sources from the node's `earn` block exact beyond 2^53, the card «Earned from» (Hosting only when not 0, today · 7 days, exact value on the button), an older node without `earn`, the History card «Where your balance comes from», the gateway's part of a receipt and the stakers' part of a round as rows of their own with badges, the hook under the «passed on» block |
| `history_test.js` | History rows for wage tickets (node only, stubbed page): 82 tickets of a day = one row «Wage tickets · 82 rounds · 1 B a round into the relay pot · 14 B back as round reward», sum without a sign, 87 tickets of an earlier network leave the store, singular row, explanation in the opened row (tasks 2ce8, e325); task 4c8f: a round of 0 B is no row, «Received · Offline payment» with its separator, the opened row shows the byte form with the exact value under it |

## Open faults found by the tests

None at the moment. Fixed (task 6246): Host > Program had a typed name since «one name» and could not install; it now hangs the
program under an own name at `name.byte/app/<prog>`, and `programs_test` installs through the UI.

## Contrast check (tasks 9ee0, 2b39)

Text, numbers and icons must keep WCAG AA (4.5:1 text, 3:1 icons and large text) on the glass in light and dark. Colour tokens in `ui/style.css`: `--text2`, `--text3`, `--pos` (green words), `--vat` (accent text/icons), `--vaf`/`--vbf` (filled-glass gradient, white text on it), `--warn` (amber words and icons: waiting, offline, not paid) and `--warn-fill` (amber under a white icon). Never put `--current`, `--va` or the status-dot amber `--st-wait` on a light card as text: `--st-wait` reads 1.7:1 there (found 30.12.2026 on the Wallet's «Offline payments» row, the History «offline» badge and the Relay card's «No round paid» lines).

Emojis in the chat: `node tools/emoji_test.js` (the groups, code points, emoji-only messages, insertion at the cursor, the recently used list) and `python tools/emoji_test.py OUT_DIR` (no node: a sample chat, the panel on the phone at 360 dp, the desktop and the phone with `?oldwebview=all`; picking at the cursor, sending, the large bubble, the word for a message over 2000 code points, Escape and a tap outside). The contrast audit has the step `contacts-emoji` (the conversation with the panel open).

Old WebViews: `python tools/oldwebview_test.py [--pages home,start,settings,mesh,history]` serves `ui/` like the audit, renders every page at 360 px twice (a current engine, and with `?oldwebview=all`, which forces every shim of `ui/oldwebview.js` on) and checks that the patched stylesheet copies hold no `color-mix` / `inset` (apart from element-level variables, printed), every element with an `aspect-ratio` has its height, every flex gap is spaced, the bottom bar and every glass card are opaque without a backdrop filter, and that the two renderings differ in less than 20 % of the pixels (above 1.5 % the two pictures are named: live numbers may change between them). Pictures: `test_output/oldwebview/<page>-{now,old}.png`. The real engines: phone B (WebView 81) and phone C (WebView 97) by screenshot after an install.

Check: `python tools/contrast_audit.py [--dark] [--android] [--pages a,b]` renders every page headless (Playwright, `--mute-audio`, no window), collects each visible word and icon with its computed colour, hides all text and samples the rendered glass behind it (median pixel), computes the ratio and ends with exit 1 for any place below its ratio, exit 2 when a page drew nothing (an empty page is never a pass) or the node/token/Playwright is missing. It needs the local node (token from the data folder's `node/config.json`, or `--token`, or `--fake STATUS.json`); places under an open sheet are skipped. Output: `test_output/contrast/<prefix>-<page>.png` and `<prefix>-audit.json`. Pure parts (colour parsing, WCAG ratio, verdict): `python tools/contrast_audit_test.py` (7 tests). Last full run 30.12.2026 (0.144): light 835 places, dark 837, Android width 817, all 0 below.

## Error texts (release run 18, task b5c1)

Every error a person reads is a sentence with a next step, never a raw exception. `python tools/error_text_test.py`
(part of the runner, needs no node and no browser) scans `ui/*.js` for a caught error that reaches a toast or a card
without `errText(e, fallback)` (`ui/core.js`) and runs `errText` itself with Node.js on the texts the app really met:
«TypeError: Failed to fetch», «no node» and an empty answer → «The BYTE node on this device does not answer · open the
app again; History shows what was booked»; «TimeoutError» → «took too long to answer · try again in a moment»;
«HTTP 500» → «The node answered with an error (HTTP 500) · try again; if it stays, restart BYTE»; «HTTP 404» → «update
the app and the node to the same version»; a bare quoted word (a field the node missed before 0.160) → «missing field
'to'»; the node's own sentences pass through; «[object Object]», «undefined» and a bare class name fall back to the
caller's sentence. The node's side of the same rule is byte-mesh `tests/test_api_errors.py` (`node.api_error_text`:
a measured list of requests and a sweep over the POST paths with empty and wrong-typed bodies, nothing that reads like
a Python internal comes back).

Rule for new code: a `catch (e)` that shows something shows `errText(e, "<what did not work>")`; a `catch` that only
records a diagnosis (`Core.diag`) may keep the raw text.
