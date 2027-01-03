"""Nearby (surroundings scan) in the real UI with a stand-in for the shell and the node (no radio, no real node).
Checks: the one Connect button on Home starts the scan and links the best nodes, only allowed routes are handed to the node, the list shows way / bars / tick, tap shows details,
Connect and Disconnect work, the empty state is friendly and offers the internet start node.
Usage: python nearby_ui_test.py OUT_DIR"""
import sys as _sys
print("SKIP retired (task 1fe5): owner 15.12.2026 01:24: no list of nearby devices/people any more (Home lists nobody); linking stays invisible in the node"); _sys.exit(0)

import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ui.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)

WAYS = [{"id": w, "title": t, "allowed": a, "present": p, "state": "ready" if p else "absent", "planned": w == "laser"} for w, t, a, p in
        [("wifi", "Wi-Fi", True, True), ("lan", "Cable (LAN)", False, True), ("bluetooth", "Bluetooth", False, True), ("sound", "Sound", False, True),
         ("radio", "Radio module", False, False), ("esp32", "ESP32", False, False), ("mobile", "Mobile data", False, True), ("laser", "Laser / light (planned)", False, False)]]
st = {"on": False, "nodes": [], "bootstrap_allowed": False, "ways_posted": [], "links": []}
paths = {"paths": [{"id": "wifi", "title": "Wi-Fi", "icon": "wifi", "present": True, "device_on": True, "allowed": True, "needs": "", "cost": False, "limit_mb": 0},
                   {"id": "bluetooth", "title": "Bluetooth", "icon": "bluetooth", "present": True, "device_on": True, "allowed": False, "needs": "", "cost": False, "limit_mb": 0},
                   {"id": "mobile", "title": "Mobile data", "icon": "signal", "present": True, "device_on": True, "allowed": False, "needs": "", "cost": True, "limit_mb": 0}]}
MAC = {"key": "k1", "id": "bb" * 32, "name": "Ultrabook", "connected": False, "way": "wifi", "way_title": "Wi-Fi", "signal": 82, "bars": 4,
       "ways": [{"way": "wifi", "title": "Wi-Fi", "signal": 82, "bars": 4, "rtt_ms": 6.0, "kbit": None}, {"way": "bluetooth", "title": "Bluetooth", "signal": 45, "bars": 2, "rtt_ms": 90.0, "kbit": None}],
       "rtt_ms": 6.0, "kbit": 48000, "since": None, "cost": "free", "score": 0.8, "pinned": False, "auto": False, "muted": False}
TAB = {**MAC, "key": "k2", "id": "cc" * 32, "name": "Tablet", "way": "bluetooth", "way_title": "Bluetooth", "signal": 40, "bars": 2, "ways": [MAC["ways"][1]], "rtt_ms": 90.0, "kbit": None, "score": 0.4}
fail = 0
def check(ok, text):
    global fail; fail += (not ok); print(("ok   " if ok else "FAIL ") + text)
def nearby():
    return {"on": st["on"], "scanning": False, "background": False, "target": 3, "scans": 1, "last_scan": 2, "next_scan": 8, "ways": [{**w, "allowed": w["id"] in st["allowed"]} for w in WAYS],
            "nodes": st["nodes"] if st["on"] else [], "links": sum(1 for n in st["nodes"] if n["connected"]), "empty": None, "bootstrap": True, "bootstrap_allowed": "mobile" in st["allowed"]}
st["allowed"] = ["wifi"]
def handler(route):
    u = route.request.url; body = json.loads(route.request.post_data or "{}") if route.request.method == "POST" else {}
    def status(): return {"name": "PC", "id": "aa", "links": [{"name": "x"}] if any(n["connected"] for n in st["nodes"]) else [], "exit": {"active": st.get("relay", False)}, "price": 50, "settings": {}, "counters": {}, "events": [], "targets": {}}
    if u.endswith("/mesh/status"): return route.fulfill(json=status())
    if u.endswith("/mesh/settings"): st["relay"] = body["exit"]["active"]; return route.fulfill(json=status())
    if u.endswith("/mesh/nearby"): return route.fulfill(json=nearby())
    if u.endswith("/mesh/nearby/on"): st["on"] = body["on"]; return route.fulfill(json=nearby())
    if u.endswith("/mesh/nearby/ways"): st["ways_posted"].append(body["allowed"]); st["allowed"] = body["allowed"]; return route.fulfill(json=nearby())
    if u.endswith("/mesh/nearby/background"): return route.fulfill(json=nearby())
    if u.endswith("/mesh/nearby/scan"): return route.fulfill(json=nearby())
    if u.endswith("/mesh/nearby/link"):
        st["links"].append(body)
        for n in st["nodes"]:
            if n["key"] == body["key"]: n["connected"] = body["on"]; n["since"] = 5 if body["on"] else None
        return route.fulfill(json=nearby())
    if u.endswith("/host/paths"): return route.fulfill(json={"paths": [{**p, "allowed": p["id"] in st["allowed"]} for p in paths["paths"]]})
    if u.endswith("/host/paths/set"):
        if body["on"] and body["id"] not in st["allowed"]: st["allowed"].append(body["id"])
        return route.fulfill(json={"state": {"paths": [{**p, "allowed": p["id"] in st["allowed"]} for p in paths["paths"]]}, "text": ""})
    return route.fulfill(json={}, status=404)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 420, "height": 820})
    c.add_init_script("window.BYTE_SHELL=true;Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true,\"share\":false}');")
    c.route("**/host/**", handler); c.route("**/mesh/**", handler)
    pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html?page=home"); pg.wait_for_timeout(1500)
    pg.screenshot(path=str(out / "1_home_aus.png"))
    st["nodes"] = [dict(MAC), dict(TAB)]
    check(pg.locator("#cn-go").count() == 1 and pg.locator("#hm-connect").count() == 0, "Home has exactly one Connect button")
    pg.click("#cn-go"); pg.wait_for_timeout(4000)
    check(st["on"], "Connect on Home switched the scan on")
    check(st["ways_posted"] and st["ways_posted"][-1] == ["wifi"], f"only the allowed route went to the node: {st['ways_posted'][-1:]}")
    t = pg.inner_text("#content")
    print("   state:", pg.evaluate("JSON.stringify([HM.on(), !!NB.z, NB.z&&NB.z.on, S.page, !!S.mesh, S.settings.share])"), repr(t[:120]))
    check("Ultrabook" in t and "Tablet" in t, "Home lists the devices nearby")
    check(any(x.get("on") for x in st["links"]) and pg.locator('[data-cn-dev][title*="Connected over Wi-Fi"]').count() >= 1, f"Connect linked the best found nodes by itself: {st['links']}")
    pg.screenshot(path=str(out / "2_home_an.png"))
    for n in st["nodes"]: n["connected"] = False; n["since"] = None   # back to nothing connected for the manual steps on Nearby
    st["links"] = []
    pg.evaluate("go('nearby')"); pg.wait_for_timeout(3500)
    t = pg.inner_text("#content")
    check("Ultrabook" in t and "Tablet" in t and "Wi-Fi" in t and "Bluetooth" in t, "list shows both nodes with their way")
    ticks = pg.locator(".nb-tick").count(); dbg = pg.evaluate("JSON.stringify([S.page, NB.z.nodes.map(n => n.connected)])")
    check(ticks == 0, f"no tick before anything is connected ({ticks} {dbg})")
    pg.screenshot(path=str(out / "3_liste.png"))
    pg.click("[data-nb-open=k1]"); pg.wait_for_timeout(400)
    check("48.0 Mbit/s" in pg.inner_text("#content") and pg.locator("[data-nb-link=k1]").inner_text() == "Connect", "details: both ways, speed, Connect button")
    pg.screenshot(path=str(out / "4_details.png"))
    pg.click("[data-nb-link=k1]"); pg.wait_for_timeout(2500)
    check(st["links"] and st["links"][-1] == {"key": "k1", "on": True}, f"manual connect sent: {st['links'][-1:]}")
    check(pg.locator(".nb-tick").count() == 1, "tick appears on the connected node")
    pg.screenshot(path=str(out / "5_verbunden.png"))
    pg.click("[data-nb-link=k1]"); pg.wait_for_timeout(2500)
    check(st["links"][-1] == {"key": "k1", "on": False} and pg.locator(".nb-tick").count() == 0, "Disconnect works")
    st["nodes"] = []; pg.wait_for_timeout(3500)
    t = pg.inner_text("#content")
    check("Nobody nearby yet" in t and "Find nodes over the internet" in t, "empty state: friendly text and internet start node")
    pg.screenshot(path=str(out / "6_leer.png"))
    pg.click("#nb-bootstrap"); pg.wait_for_timeout(2500)
    check("mobile" in st["allowed"] and st["ways_posted"][-1] == ["mobile", "wifi"], f"internet start node switches on Mobile data in Ways to connect: {st['ways_posted'][-1:]}")
    pg.click("#nb-switch"); pg.wait_for_timeout(800)
    check(not st["on"], "switch turns the scan off")
    check(not errs, f"no script errors {errs}")
    b.close()
print("FAILED" if fail else "ALL OK"); sys.exit(1 if fail else 0)
