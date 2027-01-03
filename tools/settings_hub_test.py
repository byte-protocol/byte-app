"""Settings check: short overview, one sub page per group, Back goes one level up, nothing wider than the screen.
Pictures of every page at phone (390x844) and desktop (1280x800). Usage: python settings_hub_test.py OUT_DIR"""
import sys, json, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
PATHS = {"paths": [
    {"id": "wifi", "title": "Wi-Fi", "icon": "wifi", "present": True, "device_on": True, "allowed": True},
    {"id": "lan", "title": "Cable (LAN)", "icon": "network", "present": True, "device_on": False, "allowed": False},
    {"id": "bluetooth", "title": "Bluetooth", "icon": "bluetooth", "present": True, "device_on": True, "allowed": True},
    {"id": "sound", "title": "Sound", "icon": "mic", "present": True, "device_on": True, "allowed": False},
    {"id": "mobile", "title": "Mobile data", "icon": "signal", "present": True, "device_on": True, "allowed": True, "cost": True, "limit_mb": 1000}]}
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'Reachable'},{ok:true,text:'Permissions set'}],missing:[]}),repair:()=>'{}',
paths:()=>JSON.stringify(%s),setPath:()=>{},permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};""" % json.dumps(PATHS)
GROUPS = ["connection", "devices", "apps", "appearance", "privacy", "updates", "advanced"]   # 0.24: Me carries account rows, sound is expert (task 9158); 0.93: Apps (the owner's interface sees it)
bad = 0
def check(c, what):
    global bad
    if not c: bad += 1
    print("OK  " if c else "FAIL", what)
def until(pg, js, ms=10000):
    """Waits for a state of the page instead of a fixed pause (task 6246: fixed pauses made the test depend on the load of the
    machine); False after ms."""
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception:
        return False
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for w, h in [(390, 844), (1280, 800)]:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true}')")
        c.add_init_script(stub)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(ui.as_uri())
        until(pg, "typeof S !== 'undefined' && S.sourceMesh !== undefined && !refresh.busy", 15000)   # start() drew the page with its first data
        pg.evaluate("go('settings',{noHistory:true})")
        until(pg, "document.querySelector('#content').dataset.page === 'settings' && document.querySelectorAll('#content .hub-row').length === %d" % len(GROUPS))
        pg.wait_for_timeout(300)
        rows = pg.evaluate("document.querySelectorAll('#content .hub-row').length")
        check(rows == len(GROUPS), f"{w}: overview has {rows} group rows")
        check(pg.evaluate("document.querySelector('#content').scrollHeight <= document.querySelector('#content').clientHeight + (innerWidth<700?260:0)"), f"{w}: overview short")
        pg.screenshot(path=str(out / f"{w}_settings.png"))
        for gid in GROUPS:
            pg.click(f"[data-push=set_{gid}]")
            until(pg, f"S.page === 'set_{gid}' && document.querySelector('#content').dataset.page === 'set_{gid}'")
            pg.wait_for_timeout(300)
            check(pg.evaluate("S.page") == "set_" + gid, f"{w}: opened {gid}")
            m = pg.evaluate("""()=>{const c=document.querySelector('#content');const wide=[...c.querySelectorAll('*')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('svg,canvas')}).length;
              return {cards:c.querySelectorAll('.card').length,wide,doc:document.documentElement.scrollWidth,vw:innerWidth,title:document.querySelector('#header h1').textContent}}""")
            check(m["cards"] >= 1 and not m["wide"] and m["doc"] <= m["vw"], f"{w}: {gid} {json.dumps(m)}")
            pg.screenshot(path=str(out / f"{w}_set_{gid}.png"))
            pg.click("#back-button")
            until(pg, "S.page === 'settings' && document.querySelector('#content').dataset.page === 'settings'")
            check(pg.evaluate("S.page") == "settings", f"{w}: Back from {gid} -> overview")
        # switches: expert shows more in Advanced; Back stack stays clean
        pg.click("[data-push=set_advanced]"); until(pg, "S.page === 'set_advanced' && !!document.querySelector('#s-expert')")
        pg.click("#s-expert")
        check(until(pg, "document.querySelectorAll('#content .card').length >= 3"), f"{w}: expert mode adds cards")
        pg.wait_for_timeout(300)
        pg.screenshot(path=str(out / f"{w}_set_advanced_expert.png"))
        # scroll keeps its place when a switch is tapped (Run as node sits in Advanced, expert mode, since 0.24)
        pg.click("#back-button"); until(pg, "S.page === 'settings'")
        pg.click("[data-push=set_advanced]"); until(pg, "S.page === 'set_advanced' && !!document.querySelector('#s-node')")
        pg.wait_for_timeout(300)
        pg.evaluate("document.querySelector('#content').scrollTo({top: 120, behavior: 'instant'})")
        until(pg, "document.querySelector('#content').scrollTop === 120", 3000); pg.wait_for_timeout(300)
        before = pg.evaluate("document.querySelector('#content').scrollTop")
        hb = pg.evaluate("document.querySelector('#content').scrollHeight"); cb = pg.evaluate("document.querySelectorAll('#content .card').length")
        node_on = pg.evaluate("document.querySelector('#s-node').classList.contains('on')")
        pg.evaluate("document.querySelector('#s-node').click()")
        # the switch redraws the page only after the node answered (NodeRun.set, MeshNode.status): wait for that redraw
        until(pg, "document.querySelector('#s-node') && document.querySelector('#s-node').classList.contains('on') === %s" % ("false" if node_on else "true"))
        pg.wait_for_timeout(300)
        print("   height/cards", hb, cb, pg.evaluate("document.querySelector('#content').scrollHeight"), pg.evaluate("document.querySelectorAll('#content .card').length"))
        after = pg.evaluate("document.querySelector('#content').scrollTop")
        check(before == after, f"{w}: no jump on switch ({before}->{after})")
        pg.evaluate("document.querySelector('#content').scrollTo({top: 0, behavior: 'instant'})"); pg.click("#s-expert")
        until(pg, "!S.settings.expert"); pg.wait_for_timeout(300)
        check(not errs, f"{w}: no page errors {errs[:2]}")
        c.close()
    b.close()
sys.exit(1 if bad else 0)
