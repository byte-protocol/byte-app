"""Settings > Updates and the top card in the real UI with a stand-in for the shell and the node (no radio, no real node).
0.168 (task 8e40, owner 31.12.2026 16:38 «either the app can install an update or it cannot, as simple as that»):
- the main line says ONE of two things: «New version 0.x available» with a plain «Install», or «You are up to date (0.y)»;
- a trusted version (the node's `plain`: the build's publisher, an own device, anybody followed; nobody known found a
  different file) installs on one tap, no warning, no «details»;
- a stranger's version is not on the main line («up to date … see Advanced»), under Advanced it keeps the warning and
  «Install anyway»; a disputed version («different») the same;
- Advanced holds: install by itself (mode «trusted»), whom you trust (unfollow, trust again, follow nobody), rebuilt-by
  suggestions, other versions, the sources BYTE and GitHub (switch, off), free copies, last check and build;
- the «no release known yet» note of a quiet device is NOT on the main line;
- Android: the checked APK goes to the installer only after the tap, one tap, no warning for a trusted version;
- Welcome: no Keep / Nobody chips any more;
- after an update a banner «Updated to version 0.x» once; 360 / 420 / 1280 px: nothing overflows, the card is compact.
Usage: python update_ui_test.py OUT_DIR"""
import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ui.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
FIRST, ANNA, EVE = "f6c6ab" + "0" * 56 + "2a", "a" * 64, "e" * 64
GH = {"on": False, "repo": "byte-protocol/byte-app", "checked": None, "release": None, "error": None}
st = {"app": 167, "app_name": "0.167", "available": True, "latest": 168, "latest_name": "0.168", "staged": False, "downloaded": False,
      "file": True, "error": None, "peer": None, "build": None, "target": "v168", "trust": "check", "plain": True, "publisher": FIRST,
      "publisher_label": "BYTE releases (first publisher)", "same_named": [], "same_known_n": 0, "may_install": False,
      "auto": "off", "gift": "everyone", "github": dict(GH), "muted": [], "follow": [{"id": FIRST, "label": "BYTE releases (first publisher)"}],
      "follow_source": "start", "start": [{"id": FIRST, "label": "BYTE releases (first publisher)"}], "up_to_date": False, "newer": None,
      "beta": False, "beta_newer": None,
      "suggested": [{"id": ANNA, "label": "key aaaaaa…aa", "reviewed": True}],
      "versions": [{"id": "v168", "target": True, "name": "0.168", "state": "check", "plain": True, "publisher": FIRST, "followed": True,
                    "publisher_label": "BYTE releases (first publisher)", "latest": 168},
                   {"id": "eve169", "target": False, "name": "0.169", "state": "other", "plain": False, "publisher": EVE, "followed": False,
                    "publisher_label": "key eeeeee…ee", "latest": 169, "same_known_n": 0, "different_named": []}]}
posts = []
fail = 0
def check(ok, text):
    global fail; fail += (not ok); print(("ok   " if ok else "FAIL ") + text)
def upd(): return dict(st, platform="windows", proto=1, required=False, blocked=False)
def handler(route):
    u = route.request.url
    if u.endswith("/mesh/update"): return route.fulfill(json=upd())
    for what in ("check", "install", "follow", "auto", "gift", "choose", "keep", "nobody", "github", "beta"):
        if u.endswith("/mesh/update/" + what):
            posts.append((what, json.loads(route.request.post_data or "{}")))
            if what == "install": st.update(may_install=True)
            if what == "nobody": st.update(follow_source="own", follow=[], muted=[FIRST])
            if what == "auto": st.update(auto=posts[-1][1]["mode"])
            if what == "gift": st.update(gift=posts[-1][1]["gift"])
            if what == "github": st.update(github=dict(GH, on=posts[-1][1]["on"]))
            if what == "beta": st.update(beta=posts[-1][1]["on"])
            return route.fulfill(json=upd())
    if u.endswith("/host/update"): return route.fulfill(json={"installed": True, "version": st["app"], "ready": st["latest"] if st["staged"] else None, "auto": True, "folder": "x"})
    if u.endswith("/host/update/auto"): return route.fulfill(json={"installed": True, "auto": True})
    if u.endswith("/mesh/status"): return route.fulfill(json={"name": "PC", "id": "aa", "links": [], "exit": {"active": False}, "price": 50, "settings": {}, "counters": {}, "events": [], "targets": {}})
    return route.fulfill(json={}, status=404)
def did(what): return [b for w, b in posts if w == what]
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 420, "height": 820})
    c.add_init_script("window.freshPoll=()=>{try{meshShared.live.clear()}catch(e){}return UP.poll()};window.BYTE_SHELL=true;Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true,\"share\":false,\"updateSeen\":167}');")
    c.route("**/host/**", handler); c.route("**/mesh/**", handler)
    pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    # 1. a trusted newer version: the top card says so in one line, «Install» is the tap, no warning
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html?page=home"); pg.wait_for_selector("#up-banner", timeout=8000)
    pg.wait_for_timeout(1500)
    t = pg.inner_text("#up-banner")
    check("New version 0.168 available" in t and "You have 0.167" in t, "top card: «New version 0.168 available», what you have: " + t.split("\n")[0])
    check("followed" not in t and "checked it" not in t and "details" not in t and "rebuilt" not in t.lower(), "no «followed / checked it / details / rebuilt» words on the top card")
    check(pg.inner_text("#up-go") == "Install" and not did("install"), "button «Install», nothing installed without the tap")
    pg.screenshot(path=str(out / "1_new_version.png"))
    pg.click("#up-go"); pg.wait_for_timeout(1200)
    check(did("install") == [{"version": "v168"}] and "anyway" not in pg.inner_text("#up-banner"), "ONE tap on «Install» tells the node the decision, no warning for a trusted version")
    st.update(downloaded=True); pg.evaluate("freshPoll()"); pg.wait_for_timeout(500)
    check("Checked and installing now" in pg.inner_text("#up-state"), "loaded after the decision: «Checked and installing now»: " + pg.inner_text("#up-state"))
    st.update(staged=True); pg.evaluate("freshPoll()"); pg.wait_for_timeout(400)
    check(pg.locator("#up-banner").count() == 0, "staged after the decision: the card goes, the shell swaps")
    # 2. a stranger's or disputed version never comes up on the top card
    st.update(staged=False, downloaded=False, may_install=False, trust="other", plain=False, target="eve169", publisher=EVE, publisher_label="key eeeeee…ee", latest=169, latest_name="0.169")
    pg.evaluate("UP.later=null;freshPoll()"); pg.wait_for_timeout(500)
    check(pg.locator("#up-banner").count() == 0, "a not-trusted version: no top card")
    st.update(trust="check", plain=True, target="v168", publisher=FIRST, publisher_label="BYTE releases (first publisher)", latest=168, latest_name="0.168")
    pg.evaluate("freshPoll()"); pg.wait_for_timeout(500)
    pg.click("#up-skip"); pg.wait_for_timeout(300)
    check(pg.locator("#up-banner").count() == 0, "«Later» hides the top card")
    # 3. Settings > Updates: one line + Advanced
    pg.evaluate("go('set_updates')"); pg.wait_for_timeout(900)
    t = pg.inner_text("#content")
    card_h = pg.evaluate("document.querySelector('#up-card').getBoundingClientRect().height")
    check("New version 0.168 available" in t and pg.inner_text("#up-go2") == "Install", "main line: «New version 0.168 available» + «Install»")
    check("Advanced" in t and pg.locator("#up-more").count() == 0 and "Also check GitHub releases" not in t and "Give copies" not in t and "Other versions" not in t, "everything else folded under «Advanced»")
    check("followed" not in t and "checked it" not in t and "Following" not in t and "Keep" not in t, "no «followed / checked it / Following / Keep» on the first look")
    check(card_h < 240, f"the folded card is compact: {card_h:.0f} px at 420 px width")
    pg.screenshot(path=str(out / "3_settings_folded.png"), full_page=True)
    pg.click("#up-go2"); pg.wait_for_timeout(1000)
    check(did("install")[-1] == {} and len(did("install")) == 2, "«Install» in Settings is the same one tap (POST /update/install)")
    st.update(may_install=False)
    # 3b. up to date: one line, the quiet device's note stays off the main line
    st.update(available=False, target=None, trust=None, plain=False, latest=167, latest_name="0.167", versions=[st["versions"][1]], up_to_date=True, error="no release known yet: it comes from one of your devices over BYTE")
    pg.evaluate("freshPoll()"); pg.wait_for_timeout(600); pg.evaluate("draw()"); pg.wait_for_timeout(400)
    t = pg.inner_text("#up-card")
    check("You are up to date (0.167)" in t and "no release known yet" not in t and "nobody you follow" not in t, "no newer trusted version: «You are up to date (0.167)», the node's quiet note not on the main line: " + t.split("\n")[1])
    check(pg.locator("#up-check").count() == 1 and pg.locator("#up-go2").count() == 0, "up to date: the round «Check now», no Install button")
    pg.screenshot(path=str(out / "3b_up_to_date.png"), full_page=True)
    # 3c. the phone's case: a newer version known, publisher not followed (follows nobody): still one line, hint to Advanced
    st.update(newer={"id": "eve169", "latest": 169, "name": "0.169", "publisher_label": "key eeeeee…ee", "followed": False}, up_to_date=False)
    pg.evaluate("freshPoll()"); pg.wait_for_timeout(500)
    t2 = pg.inner_text("#up-note")
    check("You are up to date (0.167)" in pg.inner_text("#up-title") and "0.169 from a publisher you do not follow" in t2 and "see Advanced" in t2, "stranger's version known: the main line stays simple, Advanced is named: " + t2)
    pg.screenshot(path=str(out / "3c_stranger_known.png"), full_page=True)
    st.update(newer=None, up_to_date=False); pg.evaluate("freshPoll()"); pg.wait_for_timeout(500)
    check("no release heard of yet" in pg.inner_text("#up-note") and "You are up to date" in pg.inner_text("#up-title"), "nothing heard at all: still one calm line, the small print says why")
    st.update(error=None, up_to_date=True)
    # 4. Advanced
    pg.click("#up-toggle"); pg.wait_for_timeout(600)
    t = pg.inner_text("#content")
    check(pg.locator("#up-more").count() == 1 and "Install new versions by itself" in t and "Whom you trust for updates" in t and "Other versions in your network" in t and "Also check GitHub releases" in t and "Give copies for free" in t, "Advanced opens: switch, whom you trust, other versions, GitHub, free copies")
    check("Installing on Android" not in t and "App scan recommended" not in t, "desktop: no Android note under Advanced")
    check("0.169 by key eeeeee…ee" in t and "Not checked: a publisher you do not follow" in t, "a stranger's version: «Not checked», a key, no name")
    check("byte-protocol/byte-app" in t and "GitHub sees this device's address" in t and "Off until" not in t and pg.locator("#up-github.on").count() == 0, "GitHub source: named, off, says what GitHub sees")
    check("Rebuilt the version you run" in t and pg.locator(f"[data-follow='{ANNA}']").count() == 1, "who rebuilt the running version is suggested with a «Follow» tap")
    pg.screenshot(path=str(out / "4_advanced.png"), full_page=True)
    pg.click("#up-github"); pg.wait_for_timeout(800)
    check(did("github") == [{"on": True}] and pg.locator("#up-github.on").count() == 1, "the GitHub switch posts /update/github {on: true} and shows on")
    pg.click("#up-github"); pg.wait_for_timeout(800)
    check(did("github")[-1] == {"on": False}, "and off again")
    pg.click("#up-auto"); pg.wait_for_timeout(800)
    check(did("auto") == [{"mode": "trusted"}], "the switch «install by itself» sets mode «trusted» in the node")
    pg.click("[data-pick=eve169]"); pg.wait_for_timeout(500)
    t = pg.inner_text("#content")
    check("Not checked" in t and "could contain anything" in t and pg.locator("[data-really=eve169]").count() == 1 and len(did("install")) == 2, "«Install…» on a stranger's version shows the warning first, installs nothing")
    pg.screenshot(path=str(out / "4b_warning.png"), full_page=True)
    pg.click("[data-cancel]"); pg.wait_for_timeout(400)
    check(pg.locator("[data-really=eve169]").count() == 0, "«Cancel» closes the warning")
    pg.click("[data-pick=eve169]"); pg.wait_for_timeout(300); pg.click("[data-really=eve169]"); pg.wait_for_timeout(1000)
    check(did("install")[-1] == {"version": "eve169"}, "«Install anyway» after the warning: the node gets the user's pick")
    pg.click(f"[data-follow='{ANNA}']"); pg.wait_for_timeout(600)
    check(did("follow")[-1] == {"id": ANNA, "on": True}, "«Follow» on a suggested builder follows that builder")
    pg.click(f"[data-unfollow='{FIRST}']"); pg.wait_for_timeout(600)
    check(did("follow")[-1] == {"id": FIRST, "on": False}, "«Unfollow» works for the first publisher like for anybody")
    pg.click("[data-gift=contacts]"); pg.wait_for_timeout(600)
    check(did("gift")[-1] == {"gift": "contacts"}, "«Give copies»: contacts only")
    pg.click("#up-nobody"); pg.wait_for_timeout(800)
    t = pg.inner_text("#content")
    check(did("nobody") == [{}] and "Nobody: every version is «not checked»" in t and "Trust again" in pg.inner_html("#up-card"), "«Follow nobody»: the node gets it, the list is empty, the shipped key offers «Trust again»")
    pg.click(f"[data-follow='{FIRST}']"); pg.wait_for_timeout(600)
    check(did("follow")[-1] == {"id": FIRST, "on": True}, "«Trust again» follows the shipped key again")
    check(pg.evaluate("document.documentElement.scrollWidth <= innerWidth"), "nothing wider than the screen")
    pg.click("#up-toggle"); pg.wait_for_timeout(400)
    check(pg.locator("#up-more").count() == 0, "the chevron folds Advanced again")
    # 5. widths: a small phone (360) and a desktop window (1280)
    for w, h, name in ((360, 740, "5_narrow360"), (1280, 800, "5_wide1280")):
        pg.set_viewport_size({"width": w, "height": h}); pg.wait_for_timeout(300)
        pg.evaluate("UP.open=true;draw()"); pg.wait_for_timeout(500)
        ok_w = pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
        cw = pg.evaluate("document.querySelector('#up-card').getBoundingClientRect().width")
        tmin = pg.evaluate("Math.min(...[...document.querySelectorAll('#up-card .row .t')].map((e) => e.getBoundingClientRect().width))")
        check(ok_w and tmin >= (130 if w < 400 else 150) and (w < 700 or cw <= 680), f"{w} px: no overflow, card {cw:.0f} px wide, narrowest text column {tmin:.0f} px")
        pg.screenshot(path=str(out / f"{name}.png"), full_page=True)
        pg.evaluate("UP.open=false;draw()"); pg.wait_for_timeout(300)
        pg.screenshot(path=str(out / f"{name}_folded.png"), full_page=False)
    pg.set_viewport_size({"width": 420, "height": 820}); pg.wait_for_timeout(300)
    # 6. after an update: banner once
    st.update(app=168, app_name="0.168", available=False, versions=[]); pg.evaluate("freshPoll()"); pg.wait_for_timeout(500)
    check(pg.locator("#up-done").count() == 1 and "Updated to version 0.168" in pg.inner_text("#up-done"), "after the update a banner says «Updated to version 0.168»")
    check(not errs, f"no script errors {errs}")
    c.close()
    # 7. Android: the checked APK goes to the installer only after the tap, one tap
    c2 = b.new_context(viewport={"width": 360, "height": 740})
    st.update(app=167, app_name="0.167", available=True, latest=168, latest_name="0.168", target="v168", trust="check", plain=True, downloaded=True, may_install=False, staged=False,
              versions=[{"id": "v168", "target": True, "name": "0.168", "state": "check", "plain": True, "publisher": FIRST, "followed": True, "publisher_label": "BYTE releases (first publisher)", "latest": 168}])
    c2.add_init_script("window.freshPoll=()=>{try{meshShared.live.clear()}catch(e){}return UP.poll()};window.BYTE_SHELL=undefined;window.__inst=0;window.BYTEHost={call:(p,b)=>'',mesh:(p,b)=>{if(p==='/update')return JSON.stringify(window.__upd||{});if(p==='/update/install'){window.__upd.may_install=true;return JSON.stringify(window.__upd);}if(p==='/update/check')return JSON.stringify(window.__upd||{});return '';},installUpdate:()=>{window.__inst++;},signingSha256:()=>'77ace7cd82b682b91713e1b6a7fad38520aa2eb84223617e40ed1c3ef5261528'};Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true,\"share\":false,\"updateSeen\":167}');")
    pg2 = c2.new_page(); errs2 = []; pg2.on("pageerror", lambda e: errs2.append(str(e)))
    pg2.add_init_script("window.__upd=" + json.dumps(dict(upd(), platform="android")))
    pg2.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html?page=home"); pg2.wait_for_selector("#up-banner", timeout=8000)
    pg2.wait_for_timeout(2000)
    check(pg2.evaluate("window.__inst") == 0, "Android: a loaded APK is NOT handed to the installer by itself")
    check(pg2.inner_text("#up-go") == "Install", "Android: the button says «Install»")
    pg2.screenshot(path=str(out / "7_android_waits.png"))
    pg2.click("#up-go"); pg2.wait_for_timeout(1200)
    check(pg2.evaluate("window.__inst") == 1 and "anyway" not in pg2.inner_text("body"), "ONE tap: the checked APK goes to the installer once, no warning")
    # 7b. Android, Settings > Updates > Advanced: Google's «App scan recommended» in one sentence + the signing certificate (task 6c93)
    pg2.evaluate("go('set_updates')"); pg2.wait_for_timeout(900)
    pg2.click("#up-toggle"); pg2.wait_for_timeout(600)
    t = pg2.inner_text("#up-more")
    check("Installing on Android" in t and "App scan recommended" in t and "«Scan app» is safe" in t and "77ace7cd 82b682b9 1713e1b6 a7fad385 20aa2eb8 4223617e 40ed1c3e f5261528" in t,
          "Android Advanced: Google's «App scan recommended» explained in one calm sentence, the signing certificate's SHA-256 in groups of eight")
    check(not any(w in t.lower() for w in ("danger", "malware", "virus", "harmful", "attack")), "the note uses no alarm words")
    check(pg2.evaluate("document.documentElement.scrollWidth <= window.innerWidth"), "360 px: the fingerprint wraps, nothing overflows")
    pg2.locator("#up-more h3", has_text="Installing on Android").scroll_into_view_if_needed(); pg2.wait_for_timeout(300)
    pg2.screenshot(path=str(out / "7b_android_advanced.png"))
    check(not errs2, f"no script errors (Android) {errs2}")
    # 8. Welcome (first start): no Keep / Nobody chips, Go takes the user Home
    c3 = b.new_context(viewport={"width": 420, "height": 820})
    c3.add_init_script("window.BYTE_SHELL=true;Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":false,\"share\":false}');")
    c3.route("**/host/**", handler); c3.route("**/mesh/**", handler)
    pg3 = c3.new_page(); errs3 = []; pg3.on("pageerror", lambda e: errs3.append(str(e)))
    pg3.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html"); pg3.wait_for_selector("#go-button", timeout=8000); pg3.wait_for_timeout(500)
    t = pg3.inner_text("#content")
    check("Updates you choose" in t and "installs only on your tap" in t and pg3.locator("#up-first-keep").count() == 0 and pg3.locator("#up-first-nobody").count() == 0, "Welcome names updates in one line, no Keep / Nobody chips")
    pg3.screenshot(path=str(out / "8_welcome.png"))
    pg3.click("#go-button"); pg3.wait_for_timeout(800)
    check(pg3.evaluate("S.page") == "home", "Go still takes the user Home in one tap")
    check(not errs3, f"no script errors (Welcome) {errs3}")
    # 9. «Receive beta versions» (0.181, task de75): off ignores a beta version (soft note, Other versions), on takes it
    TV = {"id": "b181", "target": False, "name": "0.181", "state": "check", "plain": True, "publisher": FIRST, "followed": True,
          "publisher_label": "BYTE releases (first publisher)", "latest": 181, "beta": True, "allowed": False, "same_known_n": 0}
    st.update(app=180, app_name="0.180", available=False, target=None, trust=None, plain=False, latest=None, latest_name=None, downloaded=False,
              staged=False, may_install=False, up_to_date=True, newer=None, error=None, beta=False,
              beta_newer={"id": "b181", "latest": 181, "name": "0.181", "followed": True}, versions=[TV], github=dict(GH))
    c4 = b.new_context(viewport={"width": 420, "height": 820})
    c4.add_init_script("window.freshPoll=()=>{try{meshShared.live.clear()}catch(e){}return UP.poll()};window.BYTE_SHELL=true;Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true,\"share\":false,\"updateSeen\":180}');")
    c4.route("**/host/**", handler); c4.route("**/mesh/**", handler)
    pg = c4.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html?page=home"); pg.wait_for_timeout(2000)
    pg.evaluate("go('set_updates')"); pg.wait_for_timeout(900)
    t = pg.inner_text("#content")
    check("You are up to date (0.180)" in t and "beta version 0.181 is out · «Receive beta versions» under Advanced" in t, "beta off: up to date, the beta version is only a note: " + t.split("\n")[1][:90] if "\n" in t else t[:90])
    check(pg.locator("#up-banner").count() == 0 and pg.locator("#up-go2").count() == 0, "beta off: no Install for a beta version on the main line or the top card")
    pg.click("#up-toggle"); pg.wait_for_timeout(700)
    t = pg.inner_text("#up-more")
    check("Receive beta versions" in t and "Off: finished releases only" in t and pg.locator("#up-beta.switch").count() == 1 and pg.locator("#up-beta.on").count() == 0, "Advanced > Sources: ONE switch «Receive beta versions», off")
    check("Update channel" not in t and "Stable" not in t and pg.locator("[data-channel]").count() == 0, "no channel chips, no «Test», no «Stable» any more")
    check("0.181 by BYTE releases" in t and "Beta version · only with «Receive beta versions» on" in t, "the beta version sits under Other versions with the soft note")
    pg.click("[data-pick=b181]"); pg.wait_for_timeout(600)
    t = pg.inner_text("#up-more")
    check("This is a beta version (pre-release)" in t and "Install anyway" in t and "could contain anything" not in t, "picking it with beta off: the beta note, not the stranger warning")
    pg.click("[data-cancel]"); pg.wait_for_timeout(400)
    n_inst = len(did("install"))
    pg.click("#up-beta"); pg.wait_for_timeout(900)
    check(did("beta") == [{"on": True}], "tap the switch: POST /update/beta {on: true}")
    st.update(available=True, target="b181", trust="check", plain=True, latest=181, latest_name="0.181", up_to_date=False, beta_newer=None,
              versions=[dict(TV, target=True, allowed=True)])
    pg.evaluate("freshPoll()"); pg.wait_for_timeout(600); pg.evaluate("draw()"); pg.wait_for_timeout(500)
    t = pg.inner_text("#content")
    check("New version 0.181 available" in t and pg.inner_text("#up-go2") == "Install" and len(did("install")) == n_inst, "beta on: the beta version is the main line with a plain «Install», nothing installed by itself")
    check(pg.locator("#up-beta.on").count() == 1 and "Switched off again, the next stable version replaces the beta version" in t and "Android never goes back" in t, "the switch shows on; the note about switching off (Android downgrade, wallet stays)")
    check("test version" not in t.lower() and "Test channel" not in t, "the word «test» is gone from the Updates page")
    pg.screenshot(path=str(out / "9_beta_on.png"), full_page=True)
    pg.click("#up-beta"); pg.wait_for_timeout(600)
    check(did("beta")[-1] == {"on": False}, "tap again: POST /update/beta {on: false}")
    pg.screenshot(path=str(out / "9_beta_off.png"), full_page=True)
    check(not errs, f"no script errors (beta) {errs}")
    b.close()
print("ALL OK" if not fail else f"FAILED: {fail}"); sys.exit(1 if fail else 0)
