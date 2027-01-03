"""Relay price in the real UI against a real byte-mesh node (owner 11.12.2026 21:41: 1:1 plus own markup in percent,
or free; one unit in app and node). The page Earn (expert view) talks to the node like the shell does (/mesh/status,
/mesh/settings), here handed straight to a byte-mesh Node object (BYTE_MESH_DIR, no network, no sound).
Checks: default «1:1» = rate 100; markup 10 % -> the node announces 110 (1.1 times, not 10 times); «Free» -> 0;
internet sharing free by default, then 1:1 + 25 % = 125; an older app body `price: 10` also gives 110.
Usage: python tools/relay_price_ui_test.py OUT_DIR"""
import sys as _sys
print("SKIP retired (task 1fe5): the Earn page and its .price-slider are gone since 0.51 (task 61d8); the wage control lives on the Relay page (ui/connect.js CNX.wageHtml), covered by tools/connect_test.js"); _sys.exit(0)

import functools, http.server, json, os, pathlib, sys, tempfile, threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from testenv import MESH_DIR  # noqa: E402
sys.path.insert(0, str(MESH_DIR))
from mesh.node import Node  # noqa: E402

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ui.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)

folder = tempfile.mkdtemp(prefix="byte-price-ui-")
cfg = os.path.join(folder, "config.json")
json.dump({"name": "PC", "data_dir": os.path.join(folder, "data"), "join_key": "55" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": 0,
           "settings": {"profile": "cheapest"}, "exit": {"active": True}}, open(cfg, "w"))
node = Node(cfg)   # a new device: no price set anywhere
posts = []
fail = 0


def check(ok, text):
    global fail; fail += (not ok); print(("ok   " if ok else "FAIL ") + text)


def handler(route):
    u, req = route.request.url, route.request
    if u.endswith("/mesh/status"):
        return route.fulfill(json=node.status())
    if u.endswith("/mesh/settings") and req.method == "POST":
        body = json.loads(req.post_data or "{}"); posts.append(body)
        return route.fulfill(json=node.settings(body))
    return route.fulfill(json={}, status=404)


with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 390, "height": 844})
    c.add_init_script("window.BYTE_SHELL=true;Element.prototype.requestPointerLock=function(){return Promise.resolve()};"
                      "localStorage.setItem('byte.settings','{\"setUp\":true,\"expert\":true}');")
    c.route("**/host/**", handler); c.route("**/mesh/**", handler)
    pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html"); pg.wait_for_timeout(2500)
    pg.evaluate("go('earn',{noHistory:true})"); pg.wait_for_timeout(1200)

    def price_text(kind):
        return pg.inner_text(f".price-slider[data-kind={kind}] .price-text b")

    def set_field(kind, v):
        pg.fill(f"[data-field-{kind}]", str(v)); pg.dispatch_event(f"[data-field-{kind}]", "change"); pg.wait_for_timeout(900)

    # a new device: 1:1 + 1 % (owner 12.12. 08:34, byte-mesh pricing.RELAY_MARKUP); relaying itself starts off
    check(node.offer()["price"] == 101 and price_text("relay") == "1:1 + 1 %", f"default relay 1:1 + 1 %: offer {node.offer()['price']}, page {price_text('relay')!r}")
    check(price_text("internet") == "Free" and (node.offer()["exit"] or {}).get("price") == 0, "internet sharing free by default")
    pg.screenshot(path=str(out / "1_default_one_to_one.png"), full_page=True)

    set_field("relay", 10)
    check(posts[-1] == {"markup": 10}, f"app sends the markup in percent: {posts[-1]}")
    check(node.offer()["price"] == 110 and node.cfg["markup"] == 10, f"node announces 1:1 + 10 % = 110 (not 10 x): {node.offer()['price']}")
    check(price_text("relay") == "1:1 + 10 %", f"page shows {price_text('relay')!r}")
    pg.screenshot(path=str(out / "2_markup_10.png"), full_page=True)

    pg.click("#s-free-relay"); pg.wait_for_timeout(900)
    check(posts[-1] == {"relay_free": True}, f"free switch sends only the switch: {posts[-1]}")
    check(node.offer()["price"] == 0 and price_text("relay") == "Free", f"free relay: offer {node.offer()['price']}")
    check(pg.locator("[data-price-relay]").count() == 0, "no markup slider while free")
    pg.screenshot(path=str(out / "3_relay_free.png"), full_page=True)
    pg.click("#s-free-relay"); pg.wait_for_timeout(900)
    check(node.offer()["price"] == 110 and price_text("relay") == "1:1 + 10 %", "free off: the markup is back")

    pg.click("#s-free-internet"); pg.wait_for_timeout(900)
    check((node.offer()["exit"] or {}).get("price") == 100 and price_text("internet") == "1:1", "internet: free off -> 1:1")
    set_field("internet", 25)
    check(posts[-1] == {"exit": {"active": True, "markup": 25}}, f"internet markup body: {posts[-1]}")
    check((node.offer()["exit"] or {}).get("price") == 125 and price_text("internet") == "1:1 + 25 %", "internet 1:1 + 25 % = 125")
    pg.screenshot(path=str(out / "4_internet_25.png"), full_page=True)

    node.settings({"price": 0}); node.settings({"price": 10})   # an older app build that still sends percent as `price`
    check(node.offer()["price"] == 110, "older app body price: 10 -> 110")
    check(not errs, f"no script errors {errs}")
    b.close()
print(f"offer after the test: relay {node.offer()['price']}, exit {(node.offer()['exit'] or {}).get('price')}")
print("ALL OK" if not fail else f"{fail} FAILED"); sys.exit(1 if fail else 0)
