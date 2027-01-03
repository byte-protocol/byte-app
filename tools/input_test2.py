"""Named text fields: type, paste (insert_text) and Enter work, also after the periodic refresh. Phone size, sound muted.
Usage: python input_test2.py OUT_DIR"""
import sys, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
CASES = [("mesh", "", "#su-q"), ("conversation", "{adr:'a1',name:'Lea',noHistory:true}", "#c-text"),   # «phonecontacts» left the bundle (task 909d)
         ("mailletter", "", "#ml-in"), ("cellular", "", "#c-search"), ("calls", "", "#call-search")]
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2, is_mobile=True, has_touch=True)
    c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};"); c.add_init_script(stub)
    pg = c.new_page(); pg.on("pageerror", lambda e: print("PAGEERROR", e))
    pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
    for case in CASES:
        view, opt, sel = case[:3]; pre = case[3] if len(case) > 3 else None
        pg.evaluate(f"""(()=>{{ if ('{view}'==='conversation') {{ S.chats=S.chats||{{}}; S.chats['a1']=S.chats['a1']||{{adr:'a1',name:'Lea',messages:[],last:0}}; }}
          if ('{view}'==='phonecontacts') {{ try {{ NrApp.d.z.on=true; }} catch(e) {{}} }} go('{view}',{opt or '{noHistory:true}'}); }})()"""); pg.wait_for_timeout(700)
        if pre: pg.evaluate("(()=>{const h=document.querySelector('#nr-hand'); h.style.display='block'; h.focus();})()"); pg.wait_for_timeout(300)
        if not pg.query_selector(sel):
            print("FEHLT", view, sel); bad += 1; continue
        el = pg.locator(sel); el.scroll_into_view_if_needed(); el.tap() if False else el.click()
        pg.keyboard.type("hi 7", delay=20); pg.keyboard.insert_text(" PASTE")      # typed + pasted-style text
        pg.wait_for_timeout(7000)                                                      # one periodic refresh passes
        pg.keyboard.press("Enter"); pg.wait_for_timeout(300)
        v = el.input_value() if pg.query_selector(sel) else "<weg nach Enter>"
        ok = "hi 7 PASTE" in v or v in ("", "<weg nach Enter>")   # a chat field is emptied by Enter (sent)
        if view != "conversation": ok = "hi 7 PASTE" in v
        bad += not ok; print("OK  " if ok else "FAIL", view, sel, repr(v))
        pg.screenshot(path=str(out / f"eingabe_{view}_{sel.strip('#')}.png"))
    b.close()
print("FEHLER" if bad else "ALLES OK", bad); sys.exit(1 if bad else 0)
