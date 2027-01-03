"""Every page of the app (all tabs and sub pages) at phone and desktop size: script errors and sideways overflow of the page itself.
Usage: python all_pages_test.py"""
import sys, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
stub = "window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android',chip:{one_shot:false,attested:false},fingerprint:false}),cellular:()=>'{\"cellular\":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',permissions:()=>JSON.stringify({missing:[]}),fetch:()=>null,mesh:()=>null};"
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for w, h in [(360, 740), (390, 844), (900, 700), (1280, 800)]:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true}')"); c.add_init_script(stub)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1200)
        names = pg.evaluate("Object.keys(PAGES).filter(k=>!['setup','firstcalls','conversation','device','namedetail','sharedetail','profile','profileadd'].includes(k))")
        over = []
        for n in names:
            pg.evaluate(f"go('{n}',{{noHistory:true}})"); pg.wait_for_timeout(250)
            m = pg.evaluate("({doc:document.documentElement.scrollWidth,vw:innerWidth,c:document.querySelector('#content').scrollWidth})")
            if m["doc"] > m["vw"] or m["c"] > m["vw"]: over.append((n, m))
        print(w, len(names), "pages; overflow:", over or "none", "; errors:", errs[:3] or "none"); bad += bool(over or errs)
        c.close()
    b.close()
sys.exit(1 if bad else 0)
