"""Own devices and the connection test in the real UI, with a stand-in for the shell (nothing is paired for real).
Checks: the test lists only paired devices, unreachable ones are grey with a clear message and cannot be tested, the old fixed
list appears only with the developer option. Usage: python owndevices_ui_test.py OUT_DIR"""
import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright
ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ui.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
ME = "aa" * 32
state = {"mac_online": True}
def own():
    return {"group": "g", "wallet": "ab" * 32, "wallet_balance": 1200, "id": ME, "name": "PC", "near": [{"id": "cc" * 32, "name": "Tablet"}], "requests": [], "waiting": [],
            "devices": [{"id": ME, "name": "PC", "os": "windows", "self": True, "online": True, "address": None},
                        {"id": "bb" * 32, "name": "Ultrabook", "os": "linux", "self": False, "online": state["mac_online"], "address": "192.168.1.5"}]}
routes = {"routes": [{"id": "wifi", "name": "Wi-Fi", "hint": "Data over the local network", "sound": False}],
          "devices": [{"id": "pc", "name": "PC"}, {"id": "ultrabook", "name": "Ultrabook"}, {"id": "phone_a", "name": "Phone A"}]}
started = []
joined = []
fail = 0
def check(ok, text):
    global fail; fail += (not ok); print(("ok   " if ok else "FAIL ") + text)
def handler(route):
    u = route.request.url
    if u.endswith("/host/routetest/list"): return route.fulfill(json=routes)
    if u.endswith("/host/routetest/start"):
        started.append(json.loads(route.request.post_data)); return route.fulfill(json={"id": "x"})
    if u.endswith("/host/routetest/state"): return route.fulfill(json={"running": False, "ok": True, "bps": 5000000, "ms": 900, "text": "ok"})
    if u.endswith("/mesh/own/invite"):
        q = json.loads(route.request.post_data)["qr"]
        return route.fulfill(json={"qr": q, "expires_in": 300, **({"text": "byte-own:1:" + ME + ":192.168.1.4:18681:ABCDEFGH" * 1 + "JKLMNPQRSTUVWXYZ23456789"} if q else {"code": "K7MP-2XQA"})})
    if u.endswith("/mesh/own/preview"): return route.fulfill(json={"kind": "code", "neighbors": 2})   # audit 6373 D5: the question before the join
    if u.endswith("/mesh/own/join"): joined.append(json.loads(route.request.post_data)); return route.fulfill(json=own())
    if u.endswith("/mesh/own"): return route.fulfill(json=own())
    return route.fulfill(json={}, status=404)
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 420, "height": 800})
    c.add_init_script("window.BYTE_SHELL=true;Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true}');")
    c.route("**/host/**", handler); c.route("**/mesh/**", handler)
    pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html?page=routetest"); pg.wait_for_timeout(500)
    pg.evaluate("go('routetest')"); pg.wait_for_timeout(2500)
    t = pg.inner_text("#content")
    check("Ultrabook" in t and "PC (this device)" in t and "Ultrabook" not in t and "Phone A" not in t, "only paired devices are listed (no fixed list)")
    pg.screenshot(path=str(out / "test_beide_erreichbar.png"))
    pg.click("[data-rt-route=wifi]"); pg.wait_for_timeout(3500)
    check(started and started[-1]["from"] == "pc" and started[-1]["to"] == "ultrabook", f"test starts for the paired pair: {started[-1:] }")
    state["mac_online"] = False; pg.wait_for_timeout(3600)
    t = pg.inner_text("#content")
    check("Ultrabook is not reachable right now" in t, "unreachable device: clear message")
    n = len(started); pg.click("[data-rt-route=wifi]"); pg.wait_for_timeout(1000)
    check(len(started) == n, "unreachable device is not tested")
    pg.screenshot(path=str(out / "test_mac_nicht_erreichbar.png"))
    pg.evaluate("localStorage.setItem('byte.dev.fallbackDevices','1')"); pg.evaluate("go('start')"); pg.evaluate("go('routetest')"); pg.wait_for_timeout(800)
    t = pg.inner_text("#content")
    check("Ultrabook" in t and "Phone A" in t, "developer option shows the old fixed list")
    pg.evaluate("localStorage.removeItem('byte.dev.fallbackDevices')"); pg.evaluate("go('owndevices')"); pg.wait_for_timeout(2500)
    check(pg.locator('#od-add').count() == 1, 'Add device button is always visible')
    pg.click('#od-add'); pg.wait_for_timeout(1500)
    # owner 15.12. 01:24: no list of nearby devices or people any more; adding a device = Pair with code (QR / short code)
    check('Pair with code' in pg.inner_text('#content') and 'Tablet' not in pg.inner_text('#content'), 'Add device shows Pair with code and lists nobody nearby')
    pg.evaluate("go('owndevices')"); pg.wait_for_timeout(2300)
    t = pg.inner_text("#content")
    check("not reachable right now" in t.lower() and "Link a device" in t, "Linked devices: offline device grey text, Link a device button")   # like a messenger (1.1.2027)
    pg.screenshot(path=str(out / "meine_geraete.png"))
    check("keeps its own BYTE" in t, "the wallet line: every device keeps its own BYTE")
    pg.evaluate("go('adddevice')"); pg.wait_for_timeout(1500)   # since 11.12. the codes are on Add device
    pg.on("console", lambda m: print("CONSOLE", m.text)); pg.click("[data-od-inv='1']"); pg.wait_for_timeout(800); print("HTML", pg.evaluate("PAGES.owndevices().slice(-900)"), pg.evaluate("document.getElementById('content').innerHTML.slice(-300)"))
    check(pg.locator("#od-qr svg, #od-qr img").count() == 1, "QR code is drawn")
    pg.screenshot(path=str(out / "meine_geraete_qr.png"))
    print(pg.inner_text("#content")[-400:]); pg.click("[data-od-inv='0']"); pg.wait_for_timeout(800)
    check("K7MP-2XQA" in pg.inner_text("#content"), "short code shown")
    pg.fill("#od-code", "k7mp-2xqa"); pg.wait_for_timeout(2600)
    check(pg.input_value("#od-code") == "k7mp-2xqa", "typed code survives the 2 s refresh")
    pg.click("[data-od-join]"); pg.wait_for_timeout(600)
    check(not joined and "Join the devices of" in pg.inner_text("#content"), "Join asks first and names who gets the device (audit 6373 D5)")
    pg.click("[data-od-join-yes]"); pg.wait_for_timeout(600)
    check(joined and joined[-1]["text"] == "k7mp-2xqa", f"join sends the typed code after the confirmation {joined[-1:]}")
    pg.screenshot(path=str(out / "meine_geraete_code.png"))
    check(not errs, f"no page errors {errs}")
    b.close()
print("FAILED" if fail else "ALL OK"); sys.exit(1 if fail else 0)




