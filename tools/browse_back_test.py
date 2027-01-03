"""Browser view: a clearly visible round Back button, and Back/Esc step page -> previous page -> search -> start; never out of the app.
Usage: python browse_back_test.py OUT_DIR"""
import sys, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
bad = 0
def check(name, cond):
    global bad; bad += not cond; print("OK  " if cond else "FAIL", name)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2, is_mobile=True, has_touch=True)
    c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};"); c.add_init_script(stub)
    pg = c.new_page(); pg.on("pageerror", lambda e: print("PAGEERROR", e))
    pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
    st = "[S.page, browseOpen(), (S.opt||{}).target||'']"
    pg.evaluate("S.back=[]; go('mesh',{noHistory:true})"); pg.wait_for_timeout(500)
    # the browser keeps its own history (ui/finder.js FD.push/step, 0.12); pages come from a stand-in for loadPage (no node here)
    pg.evaluate("window.PAGES_T={'http://a.test/':'<h2>Page A</h2><p>first page</p>','http://b.test/':'<h2>Page B</h2><p>second page</p>'};"
                "window.loadPage=(t)=>{FD.push(t);S.opt={target:t,html:PAGES_T[t]};draw();}")
    pg.evaluate("loadPage('http://a.test/')"); pg.wait_for_timeout(500)
    pg.evaluate("loadPage('http://b.test/')"); pg.wait_for_timeout(500)
    check("Back button visible in header", pg.is_visible("#back-button")); pg.screenshot(path=str(out / "browse_seite_offen_zurueck_knopf.png"))
    pg.click("#back-button"); pg.wait_for_timeout(400); r = pg.evaluate(st)
    check("1. Back: previous page A " + str(r), r == ["mesh", True, "http://a.test/"]); 
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400); r = pg.evaluate(st)
    check("Esc: search view", r == ["mesh", False, ""] and pg.is_visible("#fd-q")); pg.screenshot(path=str(out / "browse_suche_nach_zurueck.png"))
    pg.keyboard.press("Escape"); pg.wait_for_timeout(400)
    check("Esc again: app start view (Home)", pg.evaluate("S.page") == "home")
    b.close()
print("FEHLER" if bad else "ALLES OK", bad); sys.exit(1 if bad else 0)
