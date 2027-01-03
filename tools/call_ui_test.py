"""Calls in the real UI with two real BYTE nodes (byte-mesh) on 127.0.0.1, two headless browser pages, sound off.
The microphone is Chromium's fake device (a beep), nothing is played on a loudspeaker (--mute-audio).
Calls only between contacts (byte-mesh docs/CONTACTS.md): first the core refuses a call to the not yet confirmed Ultrabook,
then the two become contacts through the Ultrabook's invitation link, the PC opens the Ultrabook's profile and calls from there.
Checks: call button in the contact's profile, caller sees "Calling/Ringing", callee sees the ringing screen with
Accept/Decline, accepting starts voice both ways (bytes through both nodes, PCM played in the page), mute shows on the
other side, a human-speed tap on hang up (held ~180 ms) ends the call on both pages and both nodes. Screenshots of every step.
Usage: python tools/call_ui_test.py OUT_DIR [BYTE_MESH_DIR]"""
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
from mesh import nearby  # noqa: E402
from mesh.node import Node, app_server  # noqa: E402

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


folder = tempfile.mkdtemp(prefix="byte-call-ui-")
WAYS = [w for w in nearby.WAYS if w != "laser"]


def node(name, listen=None, connect=None):
    c = {"name": name, "data_dir": os.path.join(folder, name), "join_key": "44" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": free_port(),
         "price": 0, "listen": [listen] if listen else [], "connect": [connect] if connect else [], "nearby": {"interval": 1, "allowed": WAYS}}
    p = os.path.join(folder, name + ".json")
    with open(p, "w", encoding="utf-8") as f:
        json.dump(c, f)
    n = Node(p)
    n.online = True
    n.start()
    s = app_server(n)
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return n


port = free_port()
mac = node("Ultrabook", listen={"host": "127.0.0.1", "port": port, "kind": "wifi"})
pc = node("PC", connect={"host": "127.0.0.1", "port": port, "kind": "wifi"})
t0 = time.time()
while time.time() - t0 < 20 and not (mac.signing_key.id in pc.topo and pc.calls.route_to(mac.signing_key.id)):
    time.sleep(0.2)
check(mac.signing_key.id in pc.topo, "the two nodes are linked")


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


with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                                "--autoplay-policy=no-user-gesture-required"])
    pages = {}
    for name, n in (("PC", pc), ("Ultrabook", mac)):
        c = b.new_context(viewport=VIEW, permissions=["microphone"])
        c.add_init_script("window.BYTE_SHELL=true;Element.prototype.requestPointerLock=function(){return Promise.resolve()};"
                          "localStorage.setItem('byte.settings','{\"setUp\":true,\"share\":false}');")
        c.route("**/mesh/**", forward(n))
        c.route("**/host/**", forward(n))
        pg = c.new_page()
        errs = []
        pg.on("pageerror", lambda e, errs=errs: errs.append(str(e)))
        pg.goto(f"http://127.0.0.1:{srv.server_address[1]}/index.html?page=contacts")
        pages[name] = (pg, errs)
    a, ea = pages["PC"]
    m, em = pages["Ultrabook"]
    a.wait_for_timeout(3500)
    check(a.evaluate("CALL.ok") is True, "the PC page knows its node can call")
    # not a contact yet: the core refuses, out and in
    try:
        pc.calls.start(mac.signing_key.id)
        check(False, "core refuses a call to a non-contact")
    except ValueError as e:
        check("contacts" in str(e), f"core refuses a call to a non-contact ({e})")
    pc.cfg["contacts_only"] = False          # a caller without the gate: the Ultrabook's core drops the invitation
    pc.calls.start(mac.signing_key.id)
    time.sleep(1.5)
    check(mac.calls.refused >= 1 and mac.calls.call is None, "Ultrabook core drops the invitation of a non-contact, nothing rings")
    check(m.locator("#call").count() == 0, "no ringing screen on the Ultrabook page")
    pc.calls.hangup()
    pc.calls.last = None                     # no «Call ended» card over the next screenshots
    pc.cfg["contacts_only"] = True
    a.wait_for_timeout(2500)
    check(a.locator("#call").count() == 0, "no call screen left on the PC page")
    # own profile: the PC sets its name
    a.evaluate("go('myprofile')")
    a.wait_for_timeout(800)
    a.fill("#ct-name", "the owner PC")
    shot(a, "c4_my_profile.png")
    a.click("#ct-save")
    a.wait_for_timeout(800)
    check(pc.contact_book.my_profile()["name"] == "the owner PC", "own profile name saved in the node")
    # contacts: since 0.34 nearby devices are hidden and a stranger's request costs its price (friends_ui_test.py tests that
    # flow); here the Ultrabook's invitation link (its yes in advance, free) makes the two contacts
    inv = mac.contacts_invite(qr=False, link=True)
    pc.contacts_request(inv["text"])
    a.evaluate("go('contacts')")
    a.wait_for_timeout(3500)
    check(pc.contact_book.is_accepted(mac.signing_key.id) and mac.contact_book.is_accepted(pc.signing_key.id), "both nodes: accepted contacts")
    a.evaluate("WA.sheet = true; draw(true)")   # since 0.13 the contacts are in the Chat tab's «New chat» sheet
    a.wait_for_timeout(600)
    tile = a.locator(".wa-sheet [data-wa-open]")
    check(tile.count() == 1 and "Ultrabook" in tile.first.inner_text(), "Ultrabook in the PC's contact list")
    shot(a, "c1_contacts_list.png")
    dims = a.evaluate("({sh: document.scrollingElement.scrollHeight, ih: innerHeight, csh: document.querySelector('#content').scrollHeight, cch: document.querySelector('#content').clientHeight})")
    print("phone contacts page:", json.dumps(dims), flush=True)
    check(dims["sh"] <= dims["ih"] and dims["csh"] <= dims["cch"], f"contacts page without scrolling at {VIEW}")
    a.evaluate("WA.sheet = false; go('cprofile', {id: '%s'})" % mac.signing_key.id)   # the profile (the sheet opens the chat)
    a.wait_for_timeout(1000)
    check("Online" in a.inner_text("#content") and "Wi-Fi" in a.inner_text("#content"), "profile: online, reachable over Wi-Fi")
    shot(a, "c5_contact_profile.png")
    btn = a.locator("#content [data-call-name=Ultrabook]")
    check(btn.count() == 1, "Call button in the Ultrabook's profile")
    btn.first.click()
    a.wait_for_timeout(1200)
    check(a.locator("#call .cl-line").inner_text() in ("Calling …", "Ringing …"), f"caller screen: {a.locator('#call .cl-line').inner_text()!r}")
    shot(a, "2_pc_calling.png")
    m.wait_for_timeout(1500)
    check(m.locator("#call.cl-screen").count() == 1 and "Incoming call" in m.inner_text("#call"), "Ultrabook shows the ringing screen")
    check(m.locator("[data-call-act=accept]").count() == 1 and m.locator("[data-call-act=decline]").count() == 1, "Accept and Decline on the ringing screen")
    shot(m, "3_laptop_incoming.png")
    m.click("[data-call-act=accept]")
    a.wait_for_timeout(4000)
    sa, sm = pc.calls.call, mac.calls.call
    check(bool(sa and sm and sa.state == "active" and sm.state == "active"), "both nodes in the call")
    check(a.evaluate("!!CallAudio.stream") and m.evaluate("!!CallAudio.stream"), "both pages record (fake microphone)")
    check(bool(sm and sm.jitter.received > 50 and sa and sa.jitter.received > 50), f"voice both ways: PC->Mac {sm.jitter.received if sm else 0} packets, Mac->PC {sa.jitter.received if sa else 0}")
    check(a.evaluate("CallAudio.next > 0") and m.evaluate("CallAudio.next > 0"), "both pages play what arrives")
    pk = (a.evaluate("CallAudio.peak"), m.evaluate("CallAudio.peak"))
    check(min(pk) > 0.01, f"what arrives is the other side's microphone, not silence (peak PC {pk[0]:.3f}, Ultrabook {pk[1]:.3f})")
    check(":" in a.locator("#call .cl-line").inner_text(), f"call timer on the PC: {a.locator('#call .cl-line').inner_text()!r}")
    shot(a, "4_pc_in_call.png")
    shot(m, "5_laptop_in_call.png")
    a.click("[data-call-act=mute]")
    m.wait_for_timeout(1500)
    check("muted on their side" in m.inner_text("#call"), "Ultrabook sees that the PC muted")
    check(a.locator("[data-call-act=mute]").inner_text().strip() == "Unmute", "PC shows Unmute")
    shot(a, "6_pc_muted.png")
    # hang up like a person: press, hold ~180 ms, release. Before 0.38 the screen was rebuilt every 400 ms and such a click
    # got lost (owner 14.12.: «Hang up» did nothing on the PC)
    bb = m.locator("[data-call-act=hangup]").bounding_box()
    m.mouse.move(bb["x"] + bb["width"] / 2, bb["y"] + bb["height"] / 2)
    m.mouse.down()
    m.wait_for_timeout(180)
    m.mouse.up()
    check("Call ended" in m.inner_text("#call") and not m.evaluate("!!CallAudio.stream"), "Ultrabook: «Call ended» and the microphone off right after the tap")
    a.wait_for_timeout(1500)
    check(pc.calls.call is None and mac.calls.call is None, "both nodes ended the call")
    check("Call ended" in a.inner_text("#call"), "PC sees the call ended")
    shot(a, "7_pc_ended.png")
    a.wait_for_timeout(9000)
    check(a.locator("#call").count() == 0 and m.locator("#call").count() == 0, "call screen gone after the end")
    # desktop size: the same pages wide
    a.set_viewport_size({"width": 1280, "height": 800})
    for pg_name, fn in (("contacts", "d1_contacts_desktop.png"), ("cprofile", "d2_profile_desktop.png"), ("myprofile", "d3_my_profile_desktop.png")):
        a.evaluate(f"go('{pg_name}', {{id: '{mac.signing_key.id}'}})")
        a.wait_for_timeout(900)
        shot(a, fn)
    check(not ea and not em, f"no script errors ({ea + em})")
    b.close()
print("FAILED" if fail else "ALL OK", fail)
sys.exit(1 if fail else 0)
