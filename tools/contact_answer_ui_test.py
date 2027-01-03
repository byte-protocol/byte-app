"""My yes that did not go out (the node's answer outbox since 0.78, task 6246) is shown in the app (task 4de8), against two REAL
mesh nodes, headless, silent, no mouse capture.

Anna -Wi-Fi- the owner. Anna asks the owner (paid request). the owner's node can send nothing to Anna for a while (its `_contact_send`
raises «No way to Anna right now», as on the real devices 19.12. with Relays 3): The owner taps Accept, his yes stays in the
outbox. Contacts › Requests shows «Your yes is not there yet · No way to Anna right now» with «Try now», the contact's card
shows the same line. The way is back, the owner taps «Try now»: the yes goes out, Anna's node has the owner as a contact, the row is
gone. Before this the app showed nothing: The owner saw Anna as a contact, Anna waited for ever.

python tools/contact_answer_ui_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, os, pathlib, socket, sys, tempfile, threading, time, urllib.error, urllib.request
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
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "5a" * 32, "token": "t", "app_port": port,
         "price": 0, "pause_relay": False, "relay_free": True, "settings": {"profile": "cheapest"}, "nearby": OFF,
         "crawler": {"first_s": 3600}, "lab_names": False}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))   # never touch the PC hotspot
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]


PA, PM, PL_M = (free_port() for _ in range(3))
M = Node(cfg("Alice", PM, listen=[{"host": "127.0.0.1", "port": PL_M, "kind": "wifi"}]))
A = Node(cfg("Anna", PA, connect=[{"host": "127.0.0.1", "port": PL_M, "kind": "wifi"}]))
nodes = [A, M]
FEE = 10 ** 9   # units: the default price 10 MB
g = create_genesis("BYTE-Answer-UI", [[x.account.id, 10 * FEE] for x in nodes])
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
srv = {}
for n in nodes:
    s = app_server(n); threading.Thread(target=s.serve_forever, daemon=True).start(); srv[n.name] = s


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
    print("OK  " if cond else "FAIL", name, info if not cond else "", flush=True)


def wait(pg, js, ms=30000):
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception:
        return False


def until(cond, secs=20):
    t = time.time() + secs
    while time.time() < t:
        if cond():
            return True
        time.sleep(0.3)
    return False


real_send = M._contact_send


def no_way(dev, type_, **kw):
    raise ValueError("No way to Anna right now")


try:
    aid, mid = A.signing_key.id, M.signing_key.id
    check("nodes see each other", until(lambda: aid in M.topo and mid in A.topo, 40))
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 390, "height": 820}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        m = c.new_page(); m.errors = []
        m.on("pageerror", lambda e: m.errors.append(str(e)))
        m.expose_function("pyMesh", bridge("Alice"))
        m.goto(ui.as_uri())
        wait(m, "typeof S !== 'undefined' && typeof CT !== 'undefined'")
        m.evaluate("() => { S.settings.setUp = true; localStorage.setItem('byte.cn.relayAsked', '1'); }")
        # 1. Anna asks the owner (paid), the request arrives
        r = json.loads(bridge("Anna")("/contacts/request", json.dumps({"id": mid, "pay": FEE})))
        check("Anna's request sent", not r.get("error"), r)
        check("the owner has the request", until(lambda: M.contact_book.state(aid) == "pending_in"))
        # 2. no way back to Anna: the owner's yes stays in the outbox
        M._contact_send = no_way
        m.evaluate("CT.load().then(() => { WA.sheet = true; go('contacts'); })")
        check("Accept button", wait(m, f"document.querySelector(\"[data-ct-accept='{aid}']\")"), m.inner_text("#content")[:300])
        m.click(f"[data-ct-accept='{aid}']")
        check("the owner's node keeps the yes (underway)", until(lambda: ((M.contact_book.items.get(aid) or {}).get("answer") or {}).get("state") == "underway"),
              M.contact_book.items.get(aid))
        check("Anna is not a contact yet", not A.contact_book.is_accepted(mid))
        check("the toast says the yes is not out (not «Now a contact»)", wait(m, "/Not sent yet: No way to Anna right now/.test((document.querySelector('#toast') || {}).innerText || '')", 10000),
              m.evaluate("(document.querySelector('#toast') || {}).innerText || ''"))
        m.evaluate("CT.load().then(() => { WA.sheet = true; go('contacts'); })")
        check("Requests: «Your yes is not there yet» with the reason",
              wait(m, "/Your yes is not there yet · No way to Anna right now/.test(document.querySelector('#content').innerText)"), m.inner_text("#content")[:500])
        check("Requests: «Try now» on that row", wait(m, f"document.querySelector(\".ct-ans-row [data-ct-retry='{aid}']\")"))
        m.wait_for_timeout(700)   # animations settle
        m.screenshot(path=str(out / "1-yes-not-there.png"))
        # 3. the contact's card shows the same line
        m.evaluate(f"WA.sheet = false; go('cprofile', {{ id: '{aid}' }})")
        check("contact card: the line and «Try now»", wait(m, f"document.querySelector(\".ct-prof-ans [data-ct-retry='{aid}']\") && /Your yes is not there yet/.test(document.querySelector('#content').innerText)"),
              m.inner_text("#content")[:400])
        m.wait_for_timeout(700)
        m.screenshot(path=str(out / "2-contact-card.png"))
        # 4. the way is back: «Try now» sends the yes, the row goes away
        M._contact_send = real_send
        m.click(f".ct-prof-ans [data-ct-retry='{aid}']")
        check("Anna's node has the owner as a contact", until(lambda: A.contact_book.is_accepted(mid)), A.contact_book.items.get(mid))
        check("the owner's outbox is empty", until(lambda: "answer" not in (M.contact_book.items.get(aid) or {})), M.contact_book.items.get(aid))
        m.evaluate("CT.load().then(() => { WA.sheet = true; go('contacts'); })")
        check("the row is gone", wait(m, "!document.querySelector('.ct-ans-row') && /Contacts[\\s\\S]*Anna/.test(document.querySelector('#content').innerText)"), m.inner_text("#content")[:400])
        m.wait_for_timeout(700)
        m.screenshot(path=str(out / "3-sent.png"))
        check("no script errors", not m.errors, m.errors)
        b.close()
finally:
    M._contact_send = real_send
    for x in nodes:
        x.running = False
print("FAILED" if bad else "ALL OK", bad)
sys.exit(1 if bad else 0)
