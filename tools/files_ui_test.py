"""Files in the chat (ui/files.js) against three REAL English mesh nodes, headless, silent, no mouse capture.
Nobody sends a file, the contact gets it (owner 12.12.2026 08:36, byte-mesh docs/FILES.md):

PC (owner) -Wi-Fi- Relay -Wi-Fi- Phone (contact). In the PC's conversation with Phone the old image button is gone,
«Share a file» opens a sheet (only Phone can get it, Available: Until I stop / 1 hour / 1 day / 1 week), Share hands the
file to the PC's node in pieces. Phone sees a card (icon, name, size, Get); while the PC is out of reach the card says
«Waiting until PC is online» and loads by itself once it is back; at the end «On this device», Save gives the same bytes,
the relays cost is shown in BYTE. The PC sees «Phone got it» and can stop sharing.

python tools/files_ui_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, os, pathlib, re, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server
from mesh.balance import create_genesis

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()
OFF = {"on": False, "allowed": ["wifi", "lan"]}


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "57" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": port,
         "price": 0, "pause_relay": False, "settings": {"profile": "cheapest"}, "nearby": OFF, "contacts_only": False, "crawler": {"first_s": 3600}}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))   # never touch the PC hotspot
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


# free ports (fixed 18770-18774 collided with other programs on the PC, 14.12.)
import socket as _socket
def free_port():
    with _socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]
PA, PL_A, PR, PL_R, PB = (free_port() for _ in range(5))
A = Node(cfg("PC", PA, listen=[{"host": "127.0.0.1", "port": PL_A, "kind": "wifi"}]))
R = Node(cfg("Relay", PR, markup=0, connect=[{"host": "127.0.0.1", "port": PL_A, "kind": "wifi"}],
             listen=[{"host": "127.0.0.1", "port": PL_R, "kind": "wifi"}]))
B = Node(cfg("Phone", PB, connect=[{"host": "127.0.0.1", "port": PL_R, "kind": "wifi"}]))
nodes = [A, R, B]
g = create_genesis("BYTE-Files-UI", [[x.account.id, 5_000_000_000] for x in nodes])   # units (0.36): a 700 kB file over a relay costs about 700k BYTE
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
srv = {}
for n in nodes:
    s = app_server(n); threading.Thread(target=s.serve_forever, daemon=True).start(); srv[n.name] = s
t0 = time.time()
while time.time() - t0 < 40 and not (A.signing_key.id in B.topo and B.signing_key.id in A.topo):
    time.sleep(0.3)

# PC and Phone are contacts (a file goes only to a contact; the network itself shows only anonymous names, 14.12.)
A.contact_book._set(B.signing_key.id, "accepted", name="Phone"); B.contact_book._set(A.signing_key.id, "accepted", name="PC")

data = os.urandom(700_000)
fpath = os.path.join(tmp, "holiday-video.mp4"); open(fpath, "wb").write(data)


def bridge(name):
    port = srv[name].server_address[1]

    def mesh(path, body):
        req = urllib.request.Request(f"http://127.0.0.1:{port}/api{path}", data=(body or "").encode() if body else None,
                                     headers={"X-Byte-Token": "t", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=60) as r:
                return r.read().decode()
        except urllib.error.HTTPError as e:
            return e.read().decode()
    return mesh


stub = """if (window.top === window) window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',chatSend:()=>'{"delivered":true}',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null,
meshAsync:(id,path,body)=>{window.pyMesh(path,body).then((t)=>window.__mesh[id](t));}};"""
bad = 0


def check(name, cond, info=""):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name, info if not cond else "")


def wait(pg, js, ms=30000):
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception:
        return False


try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])

        def page(name, peer, peer_name):
            c = b.new_context(viewport={"width": 390, "height": 800}, device_scale_factor=2, is_mobile=True, has_touch=True,
                              accept_downloads=True)
            c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
            c.add_init_script(stub)
            pg = c.new_page(); pg.errors = []
            pg.on("pageerror", lambda e: pg.errors.append(str(e)))
            pg.expose_function("pyMesh", bridge(name))
            pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
            pg.evaluate("""([id, n]) => { S.settings.setUp = true; S.chats[id] = { adr: id, name: n, node: id, chip: false,
              messages: [{ me: false, text: 'Can you share the holiday video?', time: now() }], last: now() };
              S.back = ['chat']; go('conversation', { adr: id, name: n, noHistory: true }); }""", [peer, peer_name])
            pg.wait_for_timeout(900)
            return pg

        a = page("PC", B.signing_key.id, "Phone")
        check("old image button is gone", a.locator("#c-image").count() == 0)
        check("Share a file button in the chat", a.locator("#c-share-file").count() == 1)
        check("file input takes every kind of file", a.evaluate("!document.querySelector('#c-file').accept"))
        with a.expect_file_chooser() as fc:
            a.click("#c-share-file")
        fc.value.set_files(fpath)
        a.wait_for_selector("#fl-sheet .fl-sheet")
        check("sheet: only Phone can get it", "Only Phone can get it" in a.inner_text("#fl-sheet"), a.inner_text("#fl-sheet"))
        check("sheet: expiry is a choice", a.locator("[data-fl-exp]").count() == 4)
        a.click("[data-fl-exp=day]")
        a.screenshot(path=str(out / "1-pc-share-sheet.png"))
        a.click("#fl-go")
        check("owner card appears", wait(a, "document.querySelector('#fl-cards .fl-mine')"))
        check("card delivered to Phone", wait(a, "document.querySelector('#fl-cards').innerText.includes('Phone can get it now')"),
              a.inner_text("#fl-cards") if a.locator("#fl-cards").count() else "")
        a.screenshot(path=str(out / "2-pc-card-shared.png"))
        gid = A.files.view()["files"][0]["gid"]
        check("nothing downloaded before Phone asks", not os.path.exists(B.files._part_path(gid)) and B.files.inc[gid]["state"] == "offered")

        # the owner goes out of reach (the Phone sees no route to it): the card says so, Get queues the download
        real_route, real_online = B.files._owner_route, B.files._online
        B.files._owner_route = lambda owner: (None, {"note": "No route to this device"})
        B.files._online = lambda dev: False
        bp = page("Phone", A.signing_key.id, "PC")
        check("contact card with Get", wait(bp, "document.querySelector('[data-fl-get]')"))
        check("card shows PC is offline", "PC is offline" in bp.inner_text("#fl-cards"), bp.inner_text("#fl-cards"))
        bp.screenshot(path=str(out / "3-phone-card-owner-offline.png"))
        bp.click("[data-fl-get]")
        check("waiting until PC is online", wait(bp, "document.querySelector('#fl-cards').innerText.includes('Waiting until PC is online')"))
        bp.screenshot(path=str(out / "4-phone-waiting.png"))
        time.sleep(4)
        check("still nothing loaded while offline", B.files.card_in(gid)["pct"] == 0 and B.files.inc[gid]["state"] == "queued")
        # back in reach: it loads by itself
        B.files._owner_route, B.files._online = real_route, real_online
        check("loads by itself once PC is back", wait(bp, "document.querySelector('[data-fl-save]')", 60000), B.files.card_in(gid))
        bp.wait_for_timeout(300)
        txt = bp.inner_text("#fl-cards")
        check("on this device + relay cost in byte units (0.65: «Relays 710.12 kB»)", "On this device" in txt and re.search(r"Relays [0-9.,]+ (B|kB|MB)", txt), txt)
        check("no money words", not any(w in txt for w in ("USD", "$", "€", "cent", "free")), txt)
        bp.screenshot(path=str(out / "5-phone-done.png"))
        with bp.expect_download() as dl:
            bp.click("[data-fl-save]")
        saved = dl.value.path()
        check("Save gives the same bytes", open(saved, "rb").read() == data)
        check("name kept", dl.value.suggested_filename == "holiday-video.mp4", dl.value.suggested_filename)
        c = B.files.card_in(gid)
        check("over one relay, Phone paid it", c["relays"] == 1 and c["cost"] > 0, c)
        check("owner earned nothing for the file", A.counters.get("earned", 0) == 0, A.counters.get("earned"))

        check("owner sees Phone got it", wait(a, "document.querySelector('#fl-cards').innerText.includes('Phone got it')"), a.inner_text("#fl-cards"))
        a.screenshot(path=str(out / "6-pc-card-fetched.png"))
        a.click("[data-fl-stop]")
        check("stop sharing", wait(a, "document.querySelector('#fl-cards').innerText.includes('You stopped sharing it')"))
        a.screenshot(path=str(out / "7-pc-stopped.png"))
        for pg, n in ((a, "PC"), (bp, "Phone")):
            check(f"no script errors ({n})", not pg.errors, pg.errors)
        b.close()
finally:
    for x in nodes:
        x.running = False
        x.files.running = False
print("FAILED" if bad else "ALL OK", bad)
sys.exit(1 if bad else 0)
