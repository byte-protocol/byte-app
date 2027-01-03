"""Main menu, the five tabs of 1.1.2027 (variant A, owner 18:35): Home · Chat · Browse · Earn · Wallet on a phone, Settings as
the last sidebar entry on a tablet/desktop (the gear on Home on a phone); the Explorer opens from the Network card on Home
(no own tab). Usage: python nav_shield_test.py OUT_DIR"""
import sys, json, pathlib
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = open(pathlib.Path(__file__).with_name("settings_hub_test.py"), encoding="utf-8").read().split('stub = """')[1].split('""" %')[0]
bad = 0
def check(c, what):
    global bad
    bad += not c; print("OK  " if c else "FAIL", what)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for w, h in [(390, 844), (900, 700), (1280, 800)]:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true}')")
        c.add_init_script(stub.replace("%s", "{}") if False else "window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android',chip:{one_shot:false,attested:false},fingerprint:false}),cellular:()=>'{\"cellular\":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',permissions:()=>JSON.stringify({missing:[]}),fetch:()=>null,mesh:()=>null};")
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
        pg.evaluate("go('home',{noHistory:true})"); pg.wait_for_timeout(600)
        names = pg.evaluate("[...document.querySelectorAll('%s')].map(b=>b.dataset.go)" % ("#nav button" if w < 700 else "#sidebar button"))
        five = ["home", "contacts", "mesh", "earn", "start"]
        check(names == (five if w < 700 else five + ["settings"]), f"{w}: menu order {names}")   # five tabs (variant A, 1.1.2027)
        labels = pg.evaluate("[...document.querySelectorAll('#sidebar button')].map(b=>b.textContent.trim())")
        check(labels == ["Home", "Chat", "Browse", "Earn", "Wallet", "Settings"], f"{w}: names {labels}")
        bar = "#nav" if w < 700 else "#sidebar"
        check(pg.locator(f"{bar} .nav-gap").count() == 0, f"{w}: no gap in the bar any more (five even entries)")
        check(pg.evaluate("(()=>{const r=document.querySelector('%s').getBoundingClientRect();return [...document.querySelectorAll('%s button')].every(b=>{const q=b.getBoundingClientRect();return q.right<=r.right+1&&q.bottom<=r.bottom+1})})()" % (bar, bar)), f"{w}: every entry inside the bar")
        check(pg.locator("#net-shield, #net-globe, #net-dot").count() == 0, f"{w}: Home: no unlabelled status icons in the header (owner 12.12. 00:11)")
        pg.screenshot(path=str(out / f"{w}_home.png"))
        pg.click("[data-push=explorer]"); pg.wait_for_timeout(900)
        check(pg.evaluate("S.page") == "explorer" and "Explorer" in pg.inner_text("#header"), f"{w}: Explorer opens from the Network card on Home")
        check(pg.locator("#net-shield, #net-globe, #net-dot").count() == 0, f"{w}: no unlabelled status icons in the header on other pages either (0.24, task 9158)")
        pg.screenshot(path=str(out / f"{w}_explorer.png"))
        pg.evaluate("go('start',{noHistory:true})"); pg.wait_for_timeout(500)
        check("no security chip" not in pg.inner_text("#content"), f"{w}: no chip text on Wallet page")
        check(not errs, f"{w}: no page errors {errs[:2]}")
        c.close()
    b.close()
sys.exit(1 if bad else 0)
