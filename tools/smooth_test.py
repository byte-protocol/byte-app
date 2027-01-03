"""Phone-size check (360x780 CSS px = 1080x2340 at 3x): every view fits the width, and a click keeps the scroll position.
Usage: python smooth_test.py OUT_DIR   (runs against ../ui, sound muted, pointer lock stubbed)"""
import sys, os, json, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10 · VOG-L29',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null,
paths:()=>JSON.stringify({paths:[{id:'wifi',present:true,device_on:true,allowed:true},{id:'bluetooth',present:true,device_on:true,allowed:false},{id:'lan',present:true,device_on:true,allowed:false},{id:'sound',present:true,device_on:true,allowed:false}]}),setPath:()=>{}};"""   # 0.51: Ways to connect lists the ways (one switch each)
VIEWS = ["start", "mesh", "explorer", "live", "relay", "hosting", "settings", "contacts", "history", "send", "receive", "cellular", "calls", "backup", "addcontact", "mailletter"]   # shares/sharenew/move/contact/chatsend left the bundle (task 909d)
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2, is_mobile=True, has_touch=True)
    c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
    c.add_init_script(stub)
    pg = c.new_page(); pg.on("pageerror", lambda e: print("PAGEERROR", e))
    pg.goto(ui.as_uri()); pg.wait_for_timeout(2000)
    for v in VIEWS:
        pg.evaluate(f"go('{v}',{{noHistory:true}})"); pg.wait_for_timeout(700)
        m = pg.evaluate("""()=>{const c=document.querySelector('#content'),d=document.documentElement;
          const wide=[...document.querySelectorAll('#content *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('svg,canvas,[data-pan]')}).slice(0,4).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().right));
          return {doc:d.scrollWidth,cont:c.scrollWidth,vw:innerWidth,wide}}""")
        ok = m["doc"] <= m["vw"] and m["cont"] <= m["vw"] and not m["wide"]
        bad += not ok
        print(("OK  " if ok else "WIDE"), v, json.dumps(m))
        pg.screenshot(path=str(out / f"{v}.png"))
    # click keeps scroll + switch animates in place
    pg.evaluate("go('set_connection',{noHistory:true})"); pg.wait_for_timeout(600)
    pg.evaluate("document.querySelector('#content').scrollTo({top:100,behavior:'instant'})"); pg.wait_for_timeout(200)
    before = pg.evaluate("document.querySelector('#content').scrollTop")
    pg.screenshot(path=str(out / "settings_vor_klick.png"))
    sw = pg.query_selector("#content [data-s2], #content .switch")
    node_before = pg.evaluate("(()=>{const e=document.querySelector('#content .switch'); window.__sw=e; return e? e.className:null})()")
    pg.evaluate("document.querySelector('#content [data-s2], #content .switch').click()"); pg.wait_for_timeout(450)
    after = pg.evaluate("document.querySelector('#content').scrollTop")
    same = pg.evaluate("window.__sw===document.querySelector('#content .switch')")
    cls_after = pg.evaluate("window.__sw.className")
    pg.screenshot(path=str(out / "settings_nach_klick.png"))
    print("scroll vorher", before, "nachher", after, "Schalter gleicher Knoten:", same, node_before, "->", cls_after)
    if after != before or not same: bad += 1
    b.close()
print("FEHLER" if bad else "ALLES OK", bad); sys.exit(1 if bad else 0)
