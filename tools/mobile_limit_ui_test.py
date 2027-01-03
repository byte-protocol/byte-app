"""Mobile data limit slider (Settings > Ways to connect) in the real UI with a stand-in for the shell and the node.
Checks: slider with 7 steps (100 MB .. 10 GB, No limit), value + used amount next to it, the limit goes to the shell (limit_mb) and to the node,
the pause notice shows when the node reports the limit as reached, raising the limit or No limit (0) lifts it, no sideways scroll at 360 px.
Usage: python mobile_limit_ui_test.py OUT_DIR"""
import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ui.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)

# Shell: the route list with the stored limit. Node: counts "used_mb" (set by the test) and pauses at the limit like mesh/nearby.py does.
st = {"limit_mb": 0, "used_mb": 1228.8, "node_posts": [], "shell_sets": []}
fail = 0
def check(ok, text):
    global fail; fail += (not ok); print(("ok   " if ok else "FAIL ") + text)
def paths():
    return {"paths": [{"id": "wifi", "title": "Wi-Fi", "icon": "wifi", "present": True, "device_on": True, "allowed": True, "needs": "", "cost": False, "limit_mb": 0},
                      {"id": "mobile", "title": "Mobile data", "icon": "signal", "present": True, "device_on": True, "allowed": True, "needs": "", "cost": True, "limit_mb": st["limit_mb"]}]}
def nearby():
    paused = st["limit_mb"] > 0 and st["used_mb"] >= st["limit_mb"]
    return {"on": False, "scanning": False, "background": False, "target": 3, "scans": 0, "last_scan": None, "next_scan": 0, "ways": [], "nodes": [], "links": 0, "empty": None,
            "bootstrap": True, "bootstrap_allowed": True,
            "mobile": {"limit_mb": st["limit_mb"], "used_mb": st["used_mb"], "month": "2026-12", "paused": paused, "until": "2027-01-01" if paused else None}}
def handler(route):
    u = route.request.url; body = json.loads(route.request.post_data or "{}") if route.request.method == "POST" else {}
    if u.endswith("/mesh/status"): return route.fulfill(json={"name": "PC", "id": "aa", "links": [], "exit": {"active": False}, "price": 50, "settings": {}, "counters": {}, "events": [], "targets": {}})
    if u.endswith("/mesh/nearby"): return route.fulfill(json=nearby())
    if u.endswith("/mesh/nearby/ways"):
        st["node_posts"].append(body)
        if "limit_mb" in body: st["limit_mb"] = body["limit_mb"]
        return route.fulfill(json=nearby())
    if u.endswith("/host/paths"): return route.fulfill(json=paths())
    if u.endswith("/host/paths/set"):
        st["shell_sets"].append(body)
        if body.get("limit_mb") is not None: st["limit_mb"] = body["limit_mb"]
        return route.fulfill(json={"state": paths(), "text": ""})
    return route.fulfill(json={}, status=404)

def step(pg, n):   # keyboard like a user: Home, then n times Right (fires input + change)
    pg.focus("#wp-slider"); pg.keyboard.press("Home")
    for _ in range(n): pg.keyboard.press("ArrowRight")
    pg.wait_for_timeout(1500)
    pg.evaluate("document.activeElement.blur()"); pg.wait_for_timeout(700)

with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 360, "height": 800})
    c.add_init_script("window.BYTE_SHELL=true;Element.prototype.requestPointerLock=function(){return Promise.resolve()};localStorage.setItem('byte.settings','{\"setUp\":true,\"share\":false}');")
    c.route("**/host/**", handler); c.route("**/mesh/**", handler)
    pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html?page=set_connection"); pg.wait_for_timeout(2000)
    def card(): return pg.inner_text("#content")   # 0.37: the limit sits under Mobile in the one list «Connections», no #ways-card
    def noscroll(): return pg.evaluate("document.documentElement.scrollWidth <= window.innerWidth && document.body.scrollWidth <= window.innerWidth")
    check(pg.locator("#wp-slider").count() == 1 and pg.get_attribute("#wp-slider", "max") == "6", "slider with 7 steps instead of the number field")
    marks = pg.locator(".wp-marks span").all_inner_texts()
    check(marks == ["100 MB", "500 MB", "1 GB", "2 GB", "5 GB", "10 GB", "No limit"], f"steps: {marks}")
    check(pg.inner_text("#wp-val") == "No limit" and pg.get_attribute("#wp-slider", "value") == "6", "default is No limit (0)")
    check("1.2 GB used this month" in card(), f"used amount without limit: {card()[-120:]!r}")
    check(noscroll(), "no sideways scroll at 360 px")
    pg.screenshot(path=str(out / "1_no_limit.png"))
    step(pg, 3)   # 2 GB
    check(st["shell_sets"] and st["shell_sets"][-1] == {"id": "mobile", "on": True, "limit_mb": 2000}, f"shell got the limit: {st['shell_sets'][-1:]}")
    check(st["node_posts"] and st["node_posts"][-1]["limit_mb"] == 2000 and "mobile" in st["node_posts"][-1]["allowed"], f"node got the limit: {st['node_posts'][-1:]}")
    check(pg.inner_text("#wp-val") == "2 GB" and "1.2 GB of 2 GB this month" in card(), f"value + used amount: {card()[-90:]!r}")
    check("limit reached" not in card(), "no pause notice below the limit")
    pg.screenshot(path=str(out / "2_two_gb.png"))
    step(pg, 0)   # 100 MB: used 1.2 GB > limit -> node pauses
    check(st["limit_mb"] == 100, "100 MB stored")
    t = card()
    check("Mobile data limit reached \u2013 paused until 1 Jan 2027 or you raise the limit." in t, f"pause notice: {t[-120:]!r}")
    check(noscroll(), "no sideways scroll with the notice")
    pg.screenshot(path=str(out / "3_paused.png"))
    step(pg, 5)   # 10 GB raises the limit
    check("limit reached" not in card() and "1.2 GB of 10 GB this month" in card(), "raising the limit lifts the pause")
    step(pg, 0); check("limit reached" in card(), "paused again at 100 MB")
    step(pg, 6)   # No limit
    check(st["shell_sets"][-1]["limit_mb"] == 0 and st["node_posts"][-1]["limit_mb"] == 0, "No limit stored as 0 in shell and node")
    st["used_mb"] = 99999; pg.wait_for_timeout(9500)
    check("limit reached" not in card() and pg.inner_text("#wp-val") == "No limit", "No limit: never a notice, however much was used")
    pg.screenshot(path=str(out / "4_no_limit_again.png"))
    pg.set_viewport_size({"width": 420, "height": 800}); pg.wait_for_timeout(500)
    pg.screenshot(path=str(out / "5_wider.png"))
    check(not errs, f"no script errors {errs}")
    b.close()
print("FAILED" if fail else "ALL OK"); sys.exit(1 if fail else 0)
