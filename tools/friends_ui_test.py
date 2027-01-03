"""Friend request with a price, no list of people nearby, Send only to contacts, anonymous names (owner 14.12.2026 18:50,
15.12.2026 01:24/01:26) against three REAL mesh nodes, headless, silent, no mouse capture.

Anna -Wi-Fi- the owner -Wi-Fi- Ultrabook (the owner's own device), Anna -Wi-Fi- Ultrabook. the owner's Send page lists only his own
Ultrabook, never the stranger Anna next to him. Neither the wallet nor Add contact lists anybody nearby (no «Visible» any
more). Anna asks the owner by his BYTE name: the request dialog shows the price, the request lands at the owner marked «Paid you
10 MB» (the default price since owner 15.12. 19:24, 10,000,000 BYTE), the fee is in his balance, and Anna's row says «Delivered · waiting for the answer» (never «sent» before it
arrived). The owner declines: Anna sees «Declined your request», her node refuses a second one. The owner allows again,
Anna asks again, the owner accepts: now Anna is on his Send page. The neighbours and the topology only ever see the anonymous
BYTE-<word><2 hex>, never «the owner». The price card in Settings › Privacy (presets 1 MB / 10 MB / 100 MB / 1 GB plus a
free field, no upper limit) changes what a request costs; Contacts shows it in one row.

python tools/friends_ui_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, os, pathlib, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server
from mesh.balance import create_genesis
from mesh import anonname

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()
OFF = {"on": False, "allowed": ["wifi", "lan"]}


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "59" * 32, "token": "t", "app_port": port,
         "price": 0, "pause_relay": False, "relay_free": True, "settings": {"profile": "cheapest"}, "nearby": OFF,
         "crawler": {"first_s": 3600}, "lab_names": False}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))   # never touch the PC hotspot
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


import socket as _socket
def free_port():
    with _socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]
PA, PM, PL_M, PB, PL_B = (free_port() for _ in range(5))
M = Node(cfg("Alice", PM, listen=[{"host": "127.0.0.1", "port": PL_M, "kind": "wifi"}]))
B = Node(cfg("Ultrabook", PB, connect=[{"host": "127.0.0.1", "port": PL_M, "kind": "wifi"}],
             listen=[{"host": "127.0.0.1", "port": PL_B, "kind": "wifi"}]))
A = Node(cfg("Anna", PA, connect=[{"host": "127.0.0.1", "port": PL_M, "kind": "wifi"}, {"host": "127.0.0.1", "port": PL_B, "kind": "wifi"}]))
nodes = [A, M, B]
FEE = 10 ** 9   # units: the default price 10 MB = 10,000,000 BYTE (owner 15.12. 19:24)
g = create_genesis("BYTE-Friends-UI", [[x.account.id, 10 * FEE] for x in nodes])
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
srv = {}
for n in nodes:
    s = app_server(n); threading.Thread(target=s.serve_forever, daemon=True).start(); srv[n.name] = s
t0 = time.time()
while time.time() - t0 < 40 and not all({y.signing_key.id for y in nodes} - {x.signing_key.id} <= set(x.topo) for x in nodes):
    time.sleep(0.3)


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


def page(c, name):
    pg = c.new_page(); pg.errors = []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    pg.expose_function("pyMesh", bridge(name))
    pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
    pg.evaluate("() => { S.settings.setUp = true; localStorage.setItem('byte.cn.relayAsked', '1'); }")
    return pg


try:
    aid, mid, bid = A.signing_key.id, M.signing_key.id, B.signing_key.id
    # the Ultrabook is the owner's own device
    M.own_ask(bid)
    until(lambda: B.own_status()["requests"])
    B.own_accept(mid)
    check("Ultrabook is the owner's own device", until(lambda: bid in M.own.members() and mid in B.own.members()))
    # anonymous names: neighbours and the topology never see «the owner»
    check("Anna's link sees the owner only as " + anonname.anon(mid), A.links[mid].peer["name"] == anonname.anon(mid), A.links[mid].peer)
    check("«the owner» nowhere in Anna's or the Ultrabook's topology", "Alice" not in json.dumps(A.topo) + json.dumps(B.topo))
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 390, "height": 820}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        m, a = page(c, "Alice"), page(c, "Anna")
        # 1. Send: only contacts and own devices, no «Nearby devices» with strangers
        m.evaluate("go('send')")
        check("Send lists the own Ultrabook", wait(m, "document.querySelector('[data-sb-contact]')"), m.inner_text("#content")[:300])
        txt = m.inner_text("#content")
        ids = m.eval_on_selector_all("[data-sb-contact]", "e => e.map(x => x.dataset.sbContact)")
        check("Send: exactly the own device, not the stranger next to it", ids == [bid], ids)
        check("no «Nearby devices» on Send", "Nearby devices" not in txt and "Who?" not in txt, txt)
        m.wait_for_timeout(700)   # animations settle
        m.screenshot(path=str(out / "1-send-only-contacts.png"))
        # 2. no list of people nearby: not on the wallet, not under Add contact, no «Visible» switch (owner 15.12. 01:26)
        a.evaluate("go('start')")
        a.wait_for_timeout(900)
        wt = a.inner_text("#content")
        check("wallet: no «Nearby» list", "Nearby" not in wt and "No devices nearby" not in wt, wt[:300])
        a.evaluate("CT.load().then(() => go('addcontact'))")
        check("Add contact drawn", wait(a, "/Invite a friend|My code/.test(document.querySelector('#content').innerText)"), a.inner_text("#content")[:300])
        at = a.inner_text("#content")
        check("Add contact: nobody nearby, no Visible switch", "Nearby" not in at and "Visible" not in at and not a.query_selector("[data-ct-vis]"), at[:400])
        a.wait_for_timeout(700)   # animations settle
        a.screenshot(path=str(out / "2-add-contact-no-nearby.png"))
        check("Anna's node lists nobody nearby", "near" not in A.contacts_status())
        # 3. Anna asks the owner (by his device, as a BYTE name lookup would give it): the dialog with the price
        a0, m0 = A.ledger.balance(), M.ledger.balance()
        a.evaluate(f"FR.ask({{ id: '{mid}' }})")
        check("request dialog opens", wait(a, "document.querySelector('#fr-sheet .fr-card')"))
        d = a.inner_text("#fr-sheet")
        an = anonname.anon(mid)   # a stranger sees only the anonymous name, never «the owner» (no profile data to strangers)
        check("dialog: price, receiver (anonymous), fee stays", "10 MB" in d and "10,000,000.00 BYTE" in a.evaluate("document.querySelector('#fr-sheet .large-amount').title") and f"to {an}" in d and f"stays with {an}" in d and "also if the answer is no" in d and "Alice" not in d, d)
        a.wait_for_timeout(700)   # animations settle
        a.screenshot(path=str(out / "5-request-dialog.png"))
        check("nothing paid before the tap", A.ledger.balance() == a0)
        a.click("[data-fr-go]")
        check("dialog closes", wait(a, "!document.querySelector('#fr-sheet')"))
        check("the owner has the request", until(lambda: M.contact_book.state(aid) == "pending_in"))
        check("Anna's node: delivered (the owner confirmed it)", until(lambda: ((A.contact_book.items.get(mid) or {}).get("send") or {}).get("state") == "delivered"),
              A.contact_book.items.get(mid))
        a.evaluate("CT.load().then(() => { WA.sheet = true; go('contacts'); })")
        check("Anna's row: «Delivered · waiting for the answer»", wait(a, "/Delivered · waiting for the answer/.test(document.querySelector('#content').innerText)"), a.inner_text("#content")[:400])
        a.wait_for_timeout(700)   # animations settle
        a.screenshot(path=str(out / "5b-request-delivered.png"))
        check("fee moved: Anna -10 MB, the owner +10 MB", until(lambda: A.ledger.balance() == a0 - FEE and M.ledger.balance() == m0 + FEE), (A.ledger.balance(), M.ledger.balance()))
        m.evaluate("CT.load().then(() => { WA.sheet = true; go('contacts'); })")   # Chat > New chat: the requests
        check("request marked «Paid you 10 MB»", wait(m, "/Paid you 10 MB/.test(document.querySelector('#content').innerText)"), m.inner_text("#content")[:400])
        m.wait_for_timeout(700)   # animations settle
        m.screenshot(path=str(out / "6-request-paid.png"))
        # 5. decline: the fee stays, Anna sees it, a second request does not get through
        m.click(f"[data-ct-decline='{aid}']")
        check("Anna: declined", until(lambda: A.contact_book.state(mid) == "declined"))
        a.evaluate("CT.load().then(() => { WA.sheet = true; go('contacts'); })")
        check("Anna sees «Declined your request»", wait(a, "/Declined your request/.test(document.querySelector('#content').innerText)"), a.inner_text("#content")[:300])
        a.wait_for_timeout(700)   # animations settle
        a.screenshot(path=str(out / "7-declined.png"))
        check("fee stays with the owner", M.ledger.balance() == m0 + FEE)
        r = json.loads(bridge("Anna")("/contacts/request", json.dumps({"id": mid, "pay": FEE})))
        check("second request refused", "declined" in (r.get("error") or ""), r)
        # 6. The owner allows again, Anna asks again (pays again), the owner accepts: Anna is on his Send page
        wait(m, f"document.querySelector(\"[data-ct-unblock='{aid}']\")")
        m.wait_for_timeout(700)   # animations settle
        m.screenshot(path=str(out / "7b-daniel-declined-allow-again.png"))
        m.click(f"[data-ct-unblock='{aid}']"); A.contacts_action("unblock", mid)
        a.evaluate(f"FR.ask({{ id: '{mid}' }})"); wait(a, "document.querySelector('#fr-sheet [data-fr-go]')"); a.click("[data-fr-go]")
        check("new request arrives", until(lambda: M.contact_book.state(aid) == "pending_in"))
        m.evaluate("CT.load().then(() => { WA.sheet = true; go('contacts'); })"); wait(m, f"document.querySelector(\"[data-ct-accept='{aid}']\")")
        m.click(f"[data-ct-accept='{aid}']")
        check("contacts now", until(lambda: A.contact_book.is_accepted(mid) and M.contact_book.is_accepted(aid)))
        m.evaluate("WA.sheet = false; CT.load().then(() => go('send'))")
        check("Send lists Anna now too", wait(m, f"document.querySelectorAll('[data-sb-contact]').length === 2"), m.inner_text("#content")[:300])
        m.wait_for_timeout(700)   # animations settle
        m.screenshot(path=str(out / "8-send-after-accept.png"))
        # 7. the price (owner 15.12. 19:24): Settings › Privacy, presets 1 MB / 10 MB / 100 MB / 1 GB, default 10 MB, free field
        m.evaluate("CT.load().then(() => { WA.sheet = true; go('contacts'); })")   # Chat > New chat: the contacts
        check("New chat sheet: one row with my price", wait(m, "/Asking you costs 10 MB/.test(document.querySelector('#content').innerText)"), m.inner_text("#content")[-300:])
        m.wait_for_timeout(700)   # animations settle
        m.screenshot(path=str(out / "9a-contacts-price-row.png"), full_page=True)
        m.evaluate("WA.sheet = false; go('set_privacy')")
        check("Privacy: price card", wait(m, "document.querySelector('.fr-price [data-fr-fee]')"), m.inner_text("#content")[:300])
        chips = m.evaluate("[...document.querySelectorAll('.fr-price [data-fr-fee]')].map((b) => b.innerText + (b.classList.contains('on') ? '*' : ''))")
        check("presets 1 MB / 10 MB* / 100 MB / 1 GB", chips == ["1 MB", "10 MB*", "100 MB", "1 GB"], chips)
        m.wait_for_timeout(700)   # animations settle
        m.screenshot(path=str(out / "9-price-privacy.png"), full_page=True)
        m.click("[data-fr-fee='100000000000']")   # 1 GB = 10^9 BYTE = 10^11 units
        check("1 GB saved", until(lambda: M.contact_book.fee() == 10 ** 11), M.contact_book.fee())
        wait(m, "document.querySelector('#fr-own')")
        m.fill("#fr-own", "2.5 MB")
        check("free field explains the amount", wait(m, "/2\.5 MB = 2,500,000\.00 BYTE/.test(document.querySelector('#fr-now').innerText)"), m.inner_text(".fr-price"))
        m.press("#fr-own", "Enter")
        check("free field: 2.5 MB saved", until(lambda: M.contact_book.fee() == 25 * 10 ** 7), M.contact_book.fee())
        check("own price as an extra chip, on", wait(m, "(document.querySelector('.fr-price .chip.on') || {}).innerText === '2.5 MB'"), m.inner_text(".fr-price"))
        m.fill("#fr-own", "100000 YB")      # no upper limit: far beyond the whole genesis, the node takes it as text
        m.press("#fr-own", "Enter")
        check("no upper limit: 100,000 YB saved exactly", until(lambda: M.contact_book.fee() == 10 ** 31), M.contact_book.fee())
        m.click("[data-fr-fee='1000000000']")   # back to 10 MB
        check("back to 10 MB", until(lambda: M.contact_book.fee() == FEE))
        m.fill("#fr-own", "2.5 MB"); m.press("#fr-own", "Enter")
        check("2.5 MB again", until(lambda: M.contact_book.fee() == 25 * 10 ** 7))
        m.wait_for_timeout(700)   # animations settle
        m.locator(".fr-price").scroll_into_view_if_needed(); m.wait_for_timeout(2500)   # toast gone
        m.screenshot(path=str(out / "9b-price-own.png"))
        m.locator(".fr-price").screenshot(path=str(out / "9c-price-card.png"))
        check("a contact and an own device ask nothing", A.contact_price(mid) == 0 and B.contact_price(mid) == 0)
        check("offer carries the new price", until(lambda: (A.topo.get(mid) or {}).get("contact_fee") == 25 * 10 ** 7, 20), (A.topo.get(mid) or {}).get("contact_fee"))
        check("no script errors", not m.errors and not a.errors, m.errors + a.errors)
        b.close()
finally:
    for x in nodes:
        x.running = False
print("FAILED" if bad else "ALL OK", bad)
sys.exit(1 if bad else 0)
