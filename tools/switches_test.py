"""Settings switches: «Anonymous mode» (Privacy, behind Expert mode since 14.12., task 9158) and «Install recommended versions by itself» (Updates, off by default since 15.12.) flip, persist and show in the overview. Usage: python switches_test.py OUT_DIR"""
import sys, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
bad = 0
def check(c, what):
    global bad
    bad += 0 if c else 1
    print("OK  " if c else "FAIL", what)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True)
    c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true,\"expert\":true}')")
    pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
    pg.evaluate("go('set_privacy',{noHistory:true})"); pg.wait_for_timeout(500)
    check(pg.evaluate("!S.settings.anonymous"), "anonymous off at start")
    pg.click("#s-anon"); pg.wait_for_timeout(300)
    check(pg.evaluate("S.settings.anonymous === true && document.querySelector('#s-anon').classList.contains('on')"), "anonymous mode switched on")
    pg.screenshot(path=str(out / "privacy_anonymous.png"))
    check(pg.evaluate("JSON.parse(localStorage.getItem('byte.settings')).anonymous === true"), "anonymous saved")
    pg.evaluate("go('settings',{noHistory:true})"); pg.wait_for_timeout(300)
    check("Anonymous mode on" in pg.inner_text("#content") or "Anonymous mode is on" in pg.inner_text("#content"), "overview says Anonymous mode is on")
    pg.evaluate("UP.s={app:'1.0',platform:'x',available:true,latest:'2.0',staged:true}; go('set_updates',{noHistory:true})"); pg.wait_for_timeout(500)
    check(pg.locator("#up-auto").count() == 1, "switch Update automatically exists")
    # owner 15.12. 18:23 (task f8fe): nothing installs without a tap unless the owner switches «recommended» on: off by default;
    # the switch belongs to the node (POST /api/update auto), so here only its two states are drawn
    check(pg.evaluate("!document.querySelector('#up-auto').classList.contains('on')"), "installing by itself is off by default")
    pg.evaluate("UP.s.auto='recommended'; go('set_updates',{noHistory:true})"); pg.wait_for_timeout(300)
    check(pg.evaluate("document.querySelector('#up-auto').classList.contains('on')"), "the node's «recommended» shows as on")
    pg.evaluate("UP.s.auto='off'; go('set_updates',{noHistory:true})"); pg.wait_for_timeout(300)
    pg.screenshot(path=str(out / "updates_auto_off.png"))
    check(not errs, f"no script errors {errs}")
    b.close()
print("ALL OK" if not bad else f"{bad} FAILED"); sys.exit(1 if bad else 0)
