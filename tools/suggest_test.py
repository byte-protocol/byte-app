"""Browse start page suggestions: Starter while there are no numbers, popular only from real numbers, recently visited
only on the device and clearable, no sideways scroll on a phone. Usage: python suggest_test.py OUT_DIR (offline, sound muted)"""
import sys as _sys
print("SKIP retired (task 1fe5): the Browse start page suggestions (#su-results) were replaced by the finder in 0.51/0.73 (tasks 61d8, f6a4); surfing is tools/surf_test.py"); _sys.exit(0)

import sys, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
bad = []
def check(name, ok, info=""):
    print(("OK   " if ok else "FAIL ") + name, info)
    if not ok: bad.append(name)
def width(pg):
    return pg.evaluate("({doc:document.documentElement.scrollWidth,cont:document.querySelector('#content').scrollWidth,vw:innerWidth})")
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for label, vp, mobile in (("desktop", {"width": 1280, "height": 800}, False), ("phone", {"width": 360, "height": 780}, True)):
        c = b.new_context(viewport=vp, device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); pg.on("pageerror", lambda e: bad.append("pageerror " + str(e)))
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
        pg.evaluate("go('mesh',{noHistory:true})"); pg.wait_for_timeout(600)
        txt = pg.inner_text("#su-results")
        check(f"{label}: starter shown, marked", "Wikipedia" in txt and "not a ranking" in txt)
        check(f"{label}: popular empty state, no invented numbers", "No numbers yet" in txt and "×" not in txt)
        check(f"{label}: nothing recent at first", "Only on this device" not in txt)
        w = width(pg); check(f"{label}: no sideways scroll", w["doc"] <= w["vw"] and w["cont"] <= w["vw"], str(w))
        pg.screenshot(path=str(out / f"browse_leer_{label}.png"))
        # popular from real numbers (as the node delivers them) replaces the starter
        pg.evaluate("S.mesh={popular:[{domain:'wikipedia.org',calls:42},{domain:'example.org',calls:7}]};draw()"); pg.wait_for_timeout(500)
        txt = pg.inner_text("#su-results")
        check(f"{label}: popular with numbers, no starter", "wikipedia.org" in txt and "42×" in txt and "Starter" not in txt)
        pg.evaluate("S.mesh={popular:[{domain:'x.org',calls:3}]};draw()"); pg.wait_for_timeout(300)
        check(f"{label}: below threshold is not shown", "x.org" not in pg.inner_text("#su-results"))
        pg.evaluate("S.mesh=null;draw()"); pg.wait_for_timeout(300)
        # recently visited: stored locally, no time, clearable
        pg.evaluate("SG.remember('https://www.example.org/a');SG.remember('https://html.duckduckgo.com/html/?q=x');draw()"); pg.wait_for_timeout(400)
        stored = pg.evaluate("localStorage.getItem('byte.recent')")
        check(f"{label}: recent kept locally without time", "example.org" in stored and "duckduckgo" not in stored and "time" not in stored.lower(), stored)
        txt = pg.inner_text("#su-results"); check(f"{label}: recent shown", "Recent" in txt and "example.org" in txt and "Only on this device" in txt)
        w = width(pg); check(f"{label}: no sideways scroll with recent", w["doc"] <= w["vw"] and w["cont"] <= w["vw"], str(w))
        pg.screenshot(path=str(out / f"browse_zuletzt_{label}.png"))
        pg.click("#sg-clear"); pg.wait_for_timeout(300)
        check(f"{label}: clear works", pg.evaluate("localStorage.getItem('byte.recent')") is None and "Only on this device" not in pg.inner_text("#su-results"))
        # typing hides the suggestions, emptying brings them back
        pg.fill("#su-q", "wiki"); pg.wait_for_timeout(200)
        check(f"{label}: typing hides suggestions", pg.evaluate("document.querySelector('#su-results').hidden"))
        pg.fill("#su-q", ""); pg.wait_for_timeout(200)
        check(f"{label}: empty field shows them again", not pg.evaluate("document.querySelector('#su-results').hidden"))
        c.close()
    b.close()
print("FAILED:", bad) if bad else print("ALL OK")
sys.exit(1 if bad else 0)
