"""Layout check: every main view at phone, tablet, desktop and wide sizes (sound muted, pointer lock stubbed, no overflow sideways).
Usage: python layout_shots.py OUT_DIR"""
import sys, json, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
SIZES = [(390, 844), (900, 700), (1280, 800), (1920, 1080)]
VIEWS = sys.argv[2].split(",") if len(sys.argv) > 2 else ["home", "mesh", "start", "settings", "relay", "explorer", "history", "shares", "chat"]
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for w, h in SIZES:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); pg.on("pageerror", lambda e: print("PAGEERROR", e))
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
        for v in VIEWS:
            pg.evaluate(f"go('{v}',{{noHistory:true}})"); pg.wait_for_timeout(600)
            m = pg.evaluate("""()=>{const c=document.querySelector('#content');const wide=[...document.querySelectorAll('#content *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('svg,canvas,[data-pan]')}).length;
              return {doc:document.documentElement.scrollWidth,cont:c.scrollWidth,vw:innerWidth,wide}}""")
            ok = m["doc"] <= m["vw"] and m["cont"] <= m["vw"] and not m["wide"]
            bad += not ok
            print("OK  " if ok else "WIDE", w, v, json.dumps(m))
            pg.screenshot(path=str(out / f"{w}_{v}.png"))
        pg.evaluate("go('start',{noHistory:true})"); pg.wait_for_timeout(400)
        pg.click("#profile-switch"); pg.wait_for_timeout(500)
        pg.screenshot(path=str(out / f"{w}_kontomenue.png"))
        c.close()
    b.close()
sys.exit(1 if bad else 0)

