"""The way «Phone call» in the real UI with two real BYTE nodes (byte-mesh) on 127.0.0.1, headless pages, sound off.
The two nodes have the simulated phone line (phone_line kind sim: the call audio runs through a simulated voice line in the
same process, no modem, no speaker, no microphone). Checks on the Connect page: the round button «Phone call» under
«Connect to devices» (grey/off/on by the node's state), its sheet (switch, whom to call, number, Call to connect), a call
from the PC page to the Ultrabook's number, the BYTE link over the call (both nodes, kind call), a chat message through it,
the «Connected with» chip with the way «Phone call», hang up. Screenshots of every step.
Usage: python tools/phone_call_ui_test.py OUT_DIR [BYTE_MESH_DIR]"""
import functools
import http.server
import json
import os
import pathlib
import socket
import sys
import tempfile
import threading
import time
import urllib.request

from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1])
out.mkdir(parents=True, exist_ok=True)
mesh_dir = pathlib.Path(sys.argv[2] if len(sys.argv) > 2 else ui.parent.parent.parent / "byte-mesh")
sys.path.insert(0, str(mesh_dir))
from mesh.node import Node, app_server  # noqa: E402
from mesh.phone import way as phoneway  # noqa: E402

srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ui.parent)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
fail = 0


def check(ok, text):
    global fail
    fail += (not ok)
    print(("ok   " if ok else "FAIL ") + text, flush=True)


def free_port():
    s = socket.socket()
    s.bind(("127.0.0.1", 0))
    p = s.getsockname()[1]
    s.close()
    return p


folder = tempfile.mkdtemp(prefix="byte-phone-ui-")


def node(name, number):
    c = {"name": name, "data_dir": os.path.join(folder, name), "join_key": "55" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": free_port(),
         "price": 0, "phone_line": {"kind": "sim"}, "nearby": {"interval": 1, "allowed": ["wifi"]}, "contacts_only": False}
    p = os.path.join(folder, name + ".json")
    with open(p, "w", encoding="utf-8") as f:
        json.dump(c, f)
    n = Node(p)
    n.online = True
    n.start()
    n.phone.my_number = number
    phoneway.SIM_BOOK[number] = n.phone
    s = app_server(n)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return n


pc = node("PC", "+41790000001")
mac = node("Ultrabook", "+41790000002")
check(pc.phone.present() and not pc.phone.on, "both nodes have a (simulated) phone line, the way is off at the start")


def forward(n):
    def handler(route):
        u = route.request.url
        path = u.split("/mesh", 1)[1].split("?")[0] if "/mesh/" in u else ""
        if "/host/" in u:   # stand-in for the desktop shell: one way (Wi-Fi), no chat neighbours
            if u.endswith("/host/paths"):
                return route.fulfill(json={"paths": [{"id": "wifi", "title": "Wi-Fi", "icon": "wifi", "present": True, "device_on": True, "allowed": True}]})
            return route.fulfill(json=[] if "/chat/nearby" in u else {})
        data = route.request.post_data if route.request.method == "POST" else None
        rq = urllib.request.Request(f"http://127.0.0.1:{n.cfg['app_port']}/api{path}", data=data.encode() if data else None,
                                    method=route.request.method, headers={"X-Byte-Token": "t", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(rq, timeout=10) as r:
                return route.fulfill(status=r.status, body=r.read(), headers={"Content-Type": "application/json"})
        except urllib.error.HTTPError as e:
            return route.fulfill(status=e.code, body=e.read(), headers={"Content-Type": "application/json"})
        except OSError:
            return route.fulfill(status=502, json={"error": "mesh not reachable"})
    return handler


VIEW = {"width": 390, "height": 844}


def shot(pg, name):
    pg.screenshot(path=str(out / name))


def tile(pg):
    return pg.evaluate("(() => { const t = CN.tiles().find((x) => x.id === 'call'); return t ? { state: t.state, line: t.line } : null; })()")


with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                                "--autoplay-policy=no-user-gesture-required"])
    pages = {}
    for name, n in (("PC", pc), ("Ultrabook", mac)):
        c = b.new_context(viewport=VIEW)
        c.add_init_script("window.BYTE_SHELL=true;Element.prototype.requestPointerLock=function(){return Promise.resolve()};"
                          "localStorage.setItem('byte.settings','{\"setUp\":true,\"share\":false}');localStorage.setItem('byte.cn.relayAsked','1');")
        c.route("**/mesh/**", forward(n))
        c.route("**/host/**", forward(n))
        pg = c.new_page()
        errs = []
        pg.on("pageerror", lambda e, errs=errs: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html?page=home")
        pg.wait_for_timeout(1500); pg.evaluate("S.back=[];go('relay',{noHistory:true})")   # the tab Earn: Share your connection (owner 12.12. 08:58)
        pages[name] = (pg, errs)
    a, ea = pages["PC"]
    m, em = pages["Ultrabook"]
    a.wait_for_timeout(4000)
    t = tile(a)
    check(t is not None, f"Home shows the round button «Phone call» under Connect to devices ({t})")
    check(t and t["state"] == "off" and t["line"].startswith("Off"), "way off at the start: grey button with «Off · tap to let BYTE use phone calls»")
    shot(a, "01-home-phone-off.png")
    # the fixed card Phone call > its relay wage (owner 12.12. 08:31/10:27/10:29) = relay over phone calls: switches the way on
    a.click(".cn-card[data-cn-card='call'] [data-cn-share='call']"); a.wait_for_timeout(600)   # Phone call is a fixed card (owner 10:29)
    check(a.locator(".cn-sheet [data-cn-wage='way']").count() == 1 and a.locator(".cn-sheet [data-cn-wstart]").count() == 1, "switching on asks the relay wage first (one slider + Start, task 909d)")
    a.click("[data-cn-wstart]")
    a.wait_for_timeout(1500)
    check(pc.phone.on and "call" in pc.nearby.allowed, "switch on: the node's way is on and «call» is among the allowed ways")
    rw = pc.cfg.get("relay_ways")
    check(not pc.cfg.get("pause_relay") and (rw is None or "call" in rw), f"and the node relays over phone calls (relay_ways {rw})")
    check(a.locator(".cn-card [data-cn-share='call'][aria-checked='true']").count() == 1, "the Phone call card shows on")
    # the round icon of the card opens the sheet (dial, hang up)
    a.click(".cn-card[data-cn-card='call'] [data-cn-sheet='call']")
    a.wait_for_timeout(1200)
    check(a.locator(".cn-sheet").count() == 1 and "Phone call" in a.locator(".cn-sheet-head").inner_text(), "the line opens the Phone call sheet")
    check(a.locator("#pc-sw").count() == 1, "the sheet has the switch «Use phone calls for BYTE»")
    shot(a, "02-sheet-on.png")
    check(a.locator("#pc-number").count() == 1 and a.locator("[data-pc-dial]").count() == 1, "sheet on: number field and «Call to connect»")
    t = tile(a)
    check(t and t["state"] == "wait" and "tap to call" in t["line"], f"button on and idle: yellow, says what to do ({t})")
    shot(a, "03-sheet-on.png")
    m.click(".cn-card[data-cn-card='call'] [data-cn-share='call']"); m.wait_for_timeout(600)
    m.click("[data-cn-wstart]"); m.wait_for_timeout(1500)
    check(mac.phone.on, "Ultrabook: way switched on with its round switch")
    # the PC dials the Ultrabook's number
    a.fill("#pc-number", "079 000 00 02")
    a.click("[data-pc-dial]")
    t0 = time.time()
    end = time.time() + 120
    while time.time() < end and not (mac.signing_key.id in pc.links and pc.links[mac.signing_key.id].open):
        time.sleep(0.3)
    linked_s = time.time() - t0
    check(mac.signing_key.id in pc.links and pc.links[mac.signing_key.id].kind == "call", f"BYTE link over the call, kind call, after {linked_s:.1f} s")
    for _ in range(20):   # the page reads the node's call state every round (modem syncing -> linked)
        a.wait_for_timeout(1000)
        t = tile(a)
        if t and t["state"] == "on":
            break
    check(t and t["state"] == "on" and "Connected with Ultrabook" in t["line"], f"button green: {t}")
    check("Hang up" in a.locator(".cn-sheet").inner_text(), "sheet in the call: status line and «Hang up»")
    shot(a, "04-sheet-linked.png")
    a.click("[data-cn-close]")
    a.wait_for_timeout(3500)
    a.evaluate("S.back=[];go('home',{noHistory:true})"); a.wait_for_timeout(600)   # the gear Advanced is on Home
    a.click("[data-cn-sheet='adv']")   # since 0.9 the device chips are in Advanced
    a.wait_for_timeout(800)
    chips = a.evaluate("CN.devices().filter((d) => d.connected).map((d) => [d.name, d.way, CNX.WAY_TITLE[d.way]])")
    titles = a.locator(".cn-peer").evaluate_all("l => l.map((e) => e.title)")
    check(any(c[0] == "Ultrabook" and c[1] == "call" and c[2] == "Phone call" for c in chips) and any("Ultrabook" in t for t in titles),
          f"«Connected with» shows Ultrabook over the way Phone call: {chips} · chip titles {titles}")
    shot(a, "05-advanced-linked.png")
    a.click(".cn-sheet .cn-x")
    a.wait_for_timeout(800)
    m.wait_for_timeout(1000)
    tm = tile(m)
    check(tm and tm["state"] == "on" and "PC" in tm["line"], f"Ultrabook side green too: {tm}")
    shot(m, "06-laptop-linked.png")
    # chat through the call
    end = time.time() + 60
    while time.time() < end and mac.signing_key.id not in pc.topo:
        time.sleep(0.3)
    pc.send_chat(mac.signing_key.id, "Hello over the phone call")
    end = time.time() + 120
    while time.time() < end and not any(c.get("text") == "Hello over the phone call" and c["direction"] == "in" for c in mac.chat):
        time.sleep(0.3)
    check(any(c.get("text") == "Hello over the phone call" for c in mac.chat), "a chat message went through the phone call link")
    st = pc.phone.state()["call"]
    print(f"     call: {st.get('bps')} bit/s counted, {st.get('bytes_in')} B in, {st.get('bytes_out')} B out")
    # hang up from the PC sheet (the Phone call card on the tab Earn)
    a.evaluate("S.back=[];go('relay',{noHistory:true})"); a.wait_for_timeout(800)
    a.click(".cn-card[data-cn-card='call'] [data-cn-sheet='call']")
    a.wait_for_timeout(1200)
    a.click("[data-pc-hangup]")
    a.wait_for_timeout(2500)
    check(pc.phone.state()["call"]["state"] == "ended", "hang up: the node's call is ended")
    end = time.time() + 20
    while time.time() < end and mac.signing_key.id in pc.links and pc.links[mac.signing_key.id].open:
        time.sleep(0.3)
    check(not (mac.signing_key.id in pc.links and pc.links[mac.signing_key.id].open), "the BYTE link over the call is closed")
    shot(a, "07-sheet-ended.png")
    check(not ea, f"no page errors on the PC page ({ea[:2]})")
    check(not em, f"no page errors on the Ultrabook page ({em[:2]})")
    b.close()

print(f"\n{'ALL OK' if not fail else f'{fail} FAILED'} · screenshots in {out}")
sys.exit(1 if fail else 0)
