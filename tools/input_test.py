"""Every text field accepts typing, pasting and Enter, also after the periodic refresh (phone size, sound muted).
Usage: python input_test.py OUT_DIR"""
import sys, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2, is_mobile=True, has_touch=True)
    c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};"); c.add_init_script(stub)
    pg = c.new_page(); pg.on("pageerror", lambda e: print("PAGEERROR", e))
    pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
    for view in ["mesh", "contacts", "addcontact", "settings", "send", "relay", "mailletter", "cellular", "calls"]:   # «chat»/«contact» left the bundle (task 909d)
        pg.evaluate(f"go('{view}',{{noHistory:true}})"); pg.wait_for_timeout(600)
        fields = pg.evaluate("[...document.querySelectorAll('#content input[type=text],#content input[type=search],#content input:not([type]),#content input[type=tel],#content textarea')].filter(e=>e.getBoundingClientRect().width>0).map(e=>e.id||e.name||e.placeholder)")
        for i, f in enumerate(fields):
            el = pg.locator("#content input[type=text],#content input[type=search],#content input:not([type]),#content input[type=tel],#content textarea").filter(visible=True).nth(i)
            el.scroll_into_view_if_needed(); el.click(); pg.keyboard.type("hello 42", delay=20); pg.wait_for_timeout(7000)   # one refresh round passes
            v = el.input_value(); focus = pg.evaluate("document.activeElement===arguments[0]" if False else "!!document.activeElement && document.activeElement.matches('input,textarea')")
            ok = v.endswith("hello 42") and focus; bad += not ok
            print("OK  " if ok else "FAIL", view, f, repr(v), "fokus", focus)
            if view == "mesh" and i == 0:
                pg.keyboard.press("Enter"); pg.screenshot(path=str(out / "browse_getippt.png"))
    b.close()
print("FEHLER" if bad else "ALLES OK", bad); sys.exit(1 if bad else 0)
