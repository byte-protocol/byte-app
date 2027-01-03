"""Settings package of the start check (task 909d): the findings T26, G2, G6, G8, G9, G18, N7, T3/G7, T20 stay fixed.
Static page with a stubbed Android host, no node (the node's answers are put into S.mesh / UP.s / PV.z by hand), at
360x740 and 1280x800. Pictures into OUT_DIR. Usage: python settings_909d_test.py OUT_DIR"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
PATHS = {"paths": [
    {"id": "wifi", "title": "Wi-Fi", "icon": "wifi", "present": True, "device_on": True, "allowed": True},
    {"id": "bluetooth", "title": "Bluetooth", "icon": "bluetooth", "present": True, "device_on": True, "allowed": True},
    {"id": "mobile", "title": "Mobile data", "icon": "signal", "present": True, "device_on": True, "allowed": True, "cost": True, "limit_mb": 1000}]}
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:true,points:[{ok:true,text:'Reachable'}],missing:[]}),repair:()=>'{}',
paths:()=>JSON.stringify(%s),setPath:()=>{},permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};""" % json.dumps(PATHS)
# what the node would answer (/api/status), only the fields these pages read
MESH = {"name": "T-909d", "id": "ab12", "links": [], "gone": [], "events": [], "counters": {}, "balance": 0, "balance_text": "0.00",
        "exit": {"active": True, "on": True, "price": 101, "markup": 1, "free": False}, "relay": {"on": True, "income": 0, "live": {}},
        "internet": {"up": False, "via": None}, "p2p": {"on": False}, "update": {}, "hotspot": {"present": False}, "mesh": [], "targets": {},
        "clock": {"drift_s": 4320, "n": 3, "warn": True},
        "place": {"have": True, "own_place": False, "kind": "android", "reward": False,
                  "why": "boot loader unlocked (orange): a changed system could make any number of places, so this phone gets none"}}
UPS = {"app": 105, "app_name": "0.105", "available": True, "latest": 106, "latest_name": "0.106", "target": 106, "trust": "check",
       "publisher_label": "BYTE releases (first publisher)", "same_known_n": 0, "may_install": False, "downloaded": False, "file": True,
       "follow": [{"id": "x", "label": "BYTE releases (first publisher)"}], "follow_source": "file", "versions": [],
       "error": "the update over relays costs about 11667623.02 BYTE, more than the balance here: it comes free from a device that is directly connected"}
bad = 0


def check(c, what):
    global bad
    if not c:
        bad += 1
    print("OK  " if c else "FAIL", what)


def until(pg, js, ms=10000):
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception:
        return False


with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for w, h in [(360, 740), (1280, 800)]:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true}');localStorage.setItem('byte.cn.relayAsked','1')")   # the first question was answered
        c.add_init_script(stub)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(ui.as_uri())
        until(pg, "typeof S !== 'undefined' && S.sourceMesh !== undefined && !refresh.busy", 15000)
        # the node's answers by hand; the live refresh must not overwrite them while the test looks
        pg.evaluate("refresh = async () => {}; S.mesh = %s; PV.z = null;" % json.dumps(MESH))
        # the Bluetooth LE bridge line comes with the nearby state of the node (ui/nearby.js NB.z.ble)
        pg.evaluate("NB.z = Object.assign({}, NB.z || {}, {ble: {running: false, line: 'Bluetooth LE is not running here (no bleak on this device)', phones: []}})")
        text = lambda: pg.evaluate("document.querySelector('#content').innerText")   # noqa: E731
        goto = lambda page: (pg.evaluate("go('%s',{noHistory:true})" % page), until(pg, "document.querySelector('#content').dataset.page === '%s'" % page), pg.wait_for_timeout(250))   # noqa: E731
        shot = lambda name: pg.screenshot(path=str(out / f"{w}_{name}.png"))   # noqa: E731
        # T26: set_sound is no wallet any more, it lands on Ways to connect
        goto("set_sound")
        check(pg.evaluate("document.querySelector('#header h1').textContent") == "Ways to connect" and not pg.evaluate("!!document.querySelector('#wallet-sum')"), f"{w}: set_sound lands on Ways to connect, not the wallet")
        # G2: the Privacy line of the overview: «…» until the node answered, then the node's value (the laptop: 0)
        goto("settings"); shot("settings_loading")
        check("Relays · …" in text(), f"{w}: Privacy line says «…» before the node answered")
        pg.evaluate("PV.z = {settings: {relays: 0}, default: 3}; draw()"); pg.wait_for_timeout(200)
        check("Direct · 0 relays" in text() and "(recommended)" not in text().split("Privacy")[1].split("\n")[1], f"{w}: Privacy line shows the node's 0 relays")
        shot("settings_relays0")
        # N7: the clock warning: Settings overview line, Ways to connect card, wallet banner; gone when the node says fine
        check("check this device's clock" in text(), f"{w}: overview line names the clock")
        goto("set_connection"); shot("ways_clock")
        t = text()
        check("Check this device's clock" in t and "72 min" in t and "behind" in t, f"{w}: Ways to connect shows the clock card (72 min behind)")
        # G8: the laptop's Bluetooth LE line without the library name, the technical note in expert mode only
        check("bleak" not in t and "no Bluetooth LE support" in t, f"{w}: Bluetooth line in plain words")
        # G18: «Connection good» has no Repair button; a problem has one
        check(not pg.evaluate("!!document.querySelector('#content [data-repair]')"), f"{w}: no Repair button while the connection is good")
        pg.evaluate("Connection.z = {status: 'problem', repair: true, points: [], missing: ['Firewall rule missing']}; draw()"); pg.wait_for_timeout(200)
        check(pg.evaluate("!!document.querySelector('#content [data-repair]')"), f"{w}: Repair button with a problem")
        pg.evaluate("Connection.z = {status: 'good', repair: true, points: [], missing: []}")
        goto("start"); shot("wallet_clock")
        check("Check this device's clock" in text(), f"{w}: wallet page carries the clock card")
        pg.evaluate("S.mesh.clock = {drift_s: 0.4, n: 3, warn: false}"); goto("set_connection")
        check("Check this device's clock" not in text(), f"{w}: no clock card when the clocks agree")
        goto("settings"); check("clock" not in text(), f"{w}: overview line without the clock when fine")
        # G9 / T11: the chip line of a phone with an open boot loader, plain words; the technical text in expert mode
        goto("relay"); shot("relay_chip")
        t = pg.evaluate("document.querySelector('.pl-sec') ? document.querySelector('.pl-sec').innerText : ''")
        check("No round reward on this phone" in t and "boot loader of this phone is unlocked" in t and "Round reward: only with a verified chip" in t, f"{w}: chip line in plain words")
        check("any number of places" not in t and not pg.evaluate("!!document.querySelector('.pl-tech')"), f"{w}: technical reason hidden without expert mode")
        wrap = pg.evaluate("(()=>{const e=document.querySelector('.pl-sec .t small'); return e && e.scrollWidth <= e.clientWidth + 1 && getComputedStyle(e).whiteSpace === 'normal'})()")
        check(wrap, f"{w}: chip line wraps, nothing cut")
        pg.evaluate("S.settings.expert = true; save(); draw()"); pg.wait_for_timeout(200)
        check(pg.evaluate("!!document.querySelector('.pl-tech')") and "any number of places" in pg.evaluate("document.querySelector('.pl-sec').innerText"), f"{w}: technical reason in expert mode")
        pg.evaluate("NB.z = Object.assign({}, NB.z || {}, {ble: {running: false, line: 'Bluetooth LE is not running here (no bleak on this device)', phones: []}})")   # NB polls every 3 s
        check("no bleak" in pg.evaluate("CNX.plainBle('Bluetooth LE is not running here (no bleak on this device)')"), f"{w}: Bluetooth library name kept in expert mode")
        pg.evaluate("S.settings.expert = false; save()")
        # T3 / G7: the relay line on Home: one unit, never «B BYTE»
        goto("home"); t = text()
        check("earned today" in t and "B BYTE" not in t, f"{w}: Home relay line without a doubled unit ({[l for l in t.split(chr(10)) if 'earned today' in l]})")
        # G6: a newer version: a banner at the top, the page stays usable, amounts in the app's units
        pg.evaluate("UP.s = %s; UP.later = null; UP.paint()" % json.dumps(UPS)); pg.wait_for_timeout(200); shot("home_update_banner")
        check(pg.evaluate("!!document.querySelector('#up-banner') && !document.querySelector('#up-screen')"), f"{w}: update shows as a banner, no window over everything")
        bt = pg.evaluate("document.querySelector('#up-banner').innerText")
        check("11.66 MB" in bt and "11667623.02" not in bt, f"{w}: the cost in the banner reads 11.66 MB")
        check("Not rebuilt yet" in bt and "installs only on your tap" in bt and "Install" in bt and "Later" in bt, f"{w}: banner says the check, Install and Later")
        pg.click("[data-go='settings']:visible", timeout=3000)   # a real tap on the navigation while the banner shows
        until(pg, "document.querySelector('#content').dataset.page === 'settings'")
        check(pg.evaluate("S.page") == "settings" and pg.evaluate("!!document.querySelector('#up-banner')"), f"{w}: the page under the banner is usable (Settings opened)")
        r = pg.evaluate("(()=>{const r=document.querySelector('#up-banner .up-box').getBoundingClientRect(); return {w:r.width, r:r.right, vw:innerWidth}})()")
        check(r["r"] <= r["vw"] and r["w"] > 200, f"{w}: banner fits the screen {r}")
        pg.click("#up-skip"); pg.wait_for_timeout(200)
        check(not pg.evaluate("!!document.querySelector('#up-banner')"), f"{w}: Later removes the banner")
        goto("set_updates")
        check("11.66 MB" in text() and "11667623.02" not in text(), f"{w}: the card's line reads 11.66 MB too")
        # T20: last check in one fixed English form
        pg.evaluate("S.settings.updateChecked = Date.UTC(2026, 11, 23, 11, 0)")
        lc = pg.evaluate("UP.lastCheck()")
        check(lc.startswith("Last check: 23 Dec 2026, ") and "Dez" not in lc, f"{w}: last check «{lc}»")
        pg.evaluate("UP.s = null; UP.paint()")
        # nothing wider than the screen on the pages touched
        for page in ["settings", "set_connection", "set_privacy", "set_updates", "set_advanced", "relay", "home"]:
            goto(page)
            m = pg.evaluate("({doc: document.documentElement.scrollWidth, vw: innerWidth})")
            check(m["doc"] <= m["vw"], f"{w}: {page} no horizontal overflow {m}")
        check(not errs, f"{w}: no page errors {errs[:3]}")
        c.close()
    b.close()
print("FAILED", bad) if bad else print("ALL OK")
sys.exit(1 if bad else 0)
