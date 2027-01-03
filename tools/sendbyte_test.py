"""Send BYTE to a contact (ui/sendbyte.js, owner 12.12.2026 09:49) against three REAL mesh nodes, headless, silent, no mouse capture.

PC -Wi-Fi- Relay (1 % on top) -Wi-Fi- Phone. PC and Phone are contacts in both books. In the PC's
profile of the contact Phone there is a round «Send BYTE» next to Call and Chat; it opens a sheet: recipient is Phone (no
address to type), amount by chips and keypad, the fee of the route is shown before sending, «more than you have» stops it,
confirm sends with the node's own send. Phone's balance grows by exactly the amount, the receipt is in the PC's chat with
Phone, no words like pay or gift on the screen.

python tools/sendbyte_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, math, os, pathlib, re, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server
from mesh.balance import create_genesis
from mesh import pricing

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()
OFF = {"on": False, "allowed": ["wifi", "lan"]}


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "58" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": port,
         "price": 0, "pause_relay": False, "settings": {"profile": "cheapest"}, "nearby": OFF, "contacts_only": False, "crawler": {"first_s": 3600}}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))   # never touch the PC hotspot
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


# Free ports instead of fixed 18780-18784 (14.12.: 18780 is the Laptop camera tunnel of assistant tools/kamera_mac.py on the PC)
import socket as _socket
def free_port():
    with _socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]
PA, PL_A, PR, PL_R, PB = (free_port() for _ in range(5))
A = Node(cfg("PC", PA, listen=[{"host": "127.0.0.1", "port": PL_A, "kind": "wifi"}]))
R = Node(cfg("Relay", PR, markup=1, connect=[{"host": "127.0.0.1", "port": PL_A, "kind": "wifi"}],
             listen=[{"host": "127.0.0.1", "port": PL_R, "kind": "wifi"}]))
B = Node(cfg("Phone", PB, connect=[{"host": "127.0.0.1", "port": PL_R, "kind": "wifi"}]))
nodes = [A, R, B]
g = create_genesis("BYTE-SendByte-UI", [[x.account.id, 5_000_000] for x in nodes])
for x in nodes:
    x.set_genesis(g); pricing.sync(x.cfg); x.online = True; x.start()   # offer prices in the unit of this genesis (task 44bc; without it a relay «holds too little BYTE», can_pay of 1.1.2027)
srv = {}
for n in nodes:
    s = app_server(n); threading.Thread(target=s.serve_forever, daemon=True).start(); srv[n.name] = s
t0 = time.time()
while time.time() - t0 < 40 and not (A.signing_key.id in B.topo and B.signing_key.id in A.topo):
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
    print("OK  " if cond else "FAIL", name, info if not cond else "")


def wait(pg, js, ms=30000):
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception:
        return False


try:
    # PC and Phone become contacts through their nodes
    # contact requests go only to a device on a direct link; here the contacts are set in both books (the request flow
    # itself is tested in byte-mesh tests/test_contacts.py)
    A.contact_book._set(B.signing_key.id, "accepted", name="Phone"); B.contact_book._set(A.signing_key.id, "accepted", name="PC")
    check("PC and Phone are contacts", A.contact_book.is_accepted(B.signing_key.id) and B.contact_book.is_accepted(A.signing_key.id))
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 390, "height": 820}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        a = c.new_page(); a.errors = []
        a.on("pageerror", lambda e: a.errors.append(str(e)))
        a.expose_function("pyMesh", bridge("PC"))
        a.goto(ui.as_uri()); a.wait_for_timeout(1500)
        a.evaluate("() => { S.settings.setUp = true; localStorage.setItem('byte.cn.relayAsked', '1'); }")
        check("PC sees its balance", wait(a, "(S.state||{}).balance > 0"))
        a.evaluate(f"go('cprofile', {{ id: '{B.signing_key.id}' }})")
        check("Send BYTE next to Call and Chat", wait(a, "document.querySelector('[data-sendbyte]')"), a.inner_text("#content")[:300])
        acts = a.locator(".ct-prof .action").all_inner_texts()
        check("actions: Call, Chat, Send BYTE", [x.strip() for x in acts] == ["Call", "Chat", "Send BYTE"], acts)
        a.screenshot(path=str(out / "1-contact-send-byte.png"))
        a.click("[data-sendbyte]")
        check("sheet opens for Phone", wait(a, "document.querySelector('#sb-sheet .sb-card')") and "to Phone" in a.inner_text("#sb-sheet"))
        check("no address field to type", a.locator("#sb-sheet input, #sb-sheet textarea").count() == 0)
        check("fee shown before sending", wait(a, "/Fee (up to )?[0-9.,]+ B · 1 relay/.test(document.querySelector('#sb-sheet').innerText)"), a.inner_text("#sb-sheet"))
        check("fee is the flat payment price (one byte per relay, 1 % on top = 1.01 BYTE), not 1:1 on the packet",
              re.search(r"Fee (up to )?1\.01 B · 1 relay", a.inner_text("#sb-sheet")) is not None, a.inner_text("#sb-sheet"))
        check("the sheet offers the relays to pick and says the fee is a maximum (task c7cd)", "Direct\nfree" in a.inner_text(".sb-relays") and "At most 1.01" in a.inner_text("#sb-sheet") and a.locator("[data-sb-rel]").count() >= 2, a.inner_text("#sb-sheet"))
        a.click("[data-sb-b='10000']"); a.wait_for_timeout(200)   # chip 100 BYTE = 10000 units (0.36)
        for t in ("5", "0"):
            a.click(f"[data-sb-t='{t}']")
        check("keypad adds digits (100 -> 10050)", "10,050 B" in a.inner_text("#sb-amount"), a.inner_text("#sb-amount"))
        a.click("[data-sb-t='⌫']"); a.click("[data-sb-t='⌫']"); a.click("[data-sb-t='⌫']")
        a.click("[data-sb-t='5']"); a.wait_for_timeout(200)
        check("amount 105", a.inner_text("#sb-amount").startswith("105"), a.inner_text("#sb-amount"))
        a.screenshot(path=str(out / "2-sheet-amount-fee.png"))
        txt = a.inner_text("#sb-sheet")
        check("words: send, never pay or gift", "Send" in txt and not any(w in txt.lower() for w in ("pay", "gift", "chf", "cent")), txt)
        before = B.ledger.balance()
        a.click("#sb-go")
        check("sheet closes after sending", wait(a, "!document.querySelector('#sb-sheet')", 60000))
        # task 1fe5: the toast names the fee that was really paid (the node's own count), the same 1.01 B as the preview
        check("toast names the fee really paid", wait(a, "/fee 1\.01 B/.test(document.querySelector('#toast').textContent)", 5000), a.inner_text("#toast"))
        t0 = time.time()
        while time.time() - t0 < 30 and B.ledger.balance() != before + 10500:
            time.sleep(0.5)
        check("Phone received exactly 105", B.ledger.balance() == before + 10500, (before, B.ledger.balance()))   # units
        chat = a.evaluate(f"JSON.stringify((S.chats['{B.signing_key.id}']||{{}}).messages||[])")
        check("receipt in the chat with Phone", any(str(m.get("amount")) == "10500" and m.get("me") for m in json.loads(chat)), chat)
        a.evaluate(f"go('conversation', {{ adr: '{B.signing_key.id}', name: 'Phone' }})"); a.wait_for_timeout(800)
        a.screenshot(path=str(out / "3-chat-receipt.png"))
        # more than you have: stopped before anything goes out
        a.evaluate(f"SendByte.open({{ name: 'Phone', node: '{B.signing_key.id}' }})")
        wait(a, "document.querySelector('#sb-sheet .sb-card')")
        wait(a, "/Fee (up to )?[0-9]/.test(document.querySelector('#sb-sheet').innerText)")
        a.click("[data-sb-b='all']"); a.wait_for_timeout(300)
        fee = float(re.search(r"Fee (?:up to )?([0-9.,]+) B", a.inner_text("#sb-sheet")).group(1).replace(",", ""))   # 1.01 B (byte units, 0.65)
        allv = float(a.inner_text("#sb-amount").splitlines()[0].replace(",", "").replace(" BYTE", "").replace(" B", ""))   # typed: exact «1,234.5 B»
        have = float(a.evaluate("document.querySelector('#sb-amount small').title").replace(",", "").replace(" BYTE", ""))   # exact in the title
        check("All leaves room for the fee", allv + fee <= have + 0.005 and allv > 0, (allv, fee, have))
        a.click("[data-sb-t='9']"); a.wait_for_timeout(300)
        check("more than you have is said", "more than you have" in a.inner_text("#sb-sheet"))
        bb = B.ledger.balance(); a.click("#sb-go"); a.wait_for_timeout(1500)
        check("and nothing is sent", B.ledger.balance() == bb and a.locator("#sb-sheet").count() == 1)
        a.keyboard.press("Escape"); a.wait_for_timeout(200)
        check("Escape closes the sheet", a.locator("#sb-sheet").count() == 0)
        check("no script errors so far", not a.errors, a.errors)

        # ---- Two classes of a payment (owner 14.12. 18:14): Secure vs. Offline payment (unconfirmed) ----
        def wait_py(cond, secs=20):
            t1 = time.time()
            while time.time() - t1 < secs and not cond():
                time.sleep(0.2)
            return cond()
        a.evaluate("go('history', { filter: 'pay' })"); a.wait_for_timeout(800)
        h = a.inner_text("#content")
        check("history: the first payment is Secure (green shield)", wait(a, "/Secure/.test(document.querySelector('#content').innerText)"), h[:300])
        check("history: no offline badge yet", "Offline payment" not in a.inner_text("#content"), a.inner_text("#content")[:300])
        # Phone and PC lose their online check (no witnesses): the sheet warns, the payment arrives as an offline payment
        B.online = False; A.online = False
        a.evaluate("refresh()")
        check("PC sees itself offline for the ledger", wait(a, "S.mesh && S.mesh.online === false"))
        a.evaluate(f"SendByte.open({{ name: 'Phone', node: '{B.signing_key.id}' }})")
        wait(a, "document.querySelector('#sb-sheet .sb-card')")
        wait(a, "/Fee (up to )?[0-9]/.test(document.querySelector('#sb-sheet').innerText)")
        txt = a.inner_text("#sb-sheet")
        check("sheet warns: Offline payment, not usable until checked online", "Offline payment" in txt and "not usable until it is checked online" in txt, txt)
        a.click("[data-sb-b='1000']"); a.wait_for_timeout(200)   # chip 10 BYTE = 1000 units
        a.screenshot(path=str(out / "4-sheet-offline-warning.png"))
        avail_b, pend_b = B.ledger.available(), B.ledger.pending_total()
        a.click("#sb-go")
        check("sheet closes after the offline payment", wait(a, "!document.querySelector('#sb-sheet')", 60000))
        check("Phone holds it as an offline payment: pending +10, available unchanged",
              wait_py(lambda: B.ledger.pending_total() == pend_b + 1000) and B.ledger.available() == avail_b, (B.ledger.available(), B.ledger.pending_total()))
        stb = B.status()
        check("Phone status: balance = secure only, pending_in 10", stb["balance"] == avail_b and stb["pending_in"]["total"] == 1000
              and stb["pending_in"]["items"][0]["state"] == "offline", (stb["balance"], stb["pending_in"]))
        po = A.status()["payments_out"][0]
        check("PC record of the payment: offline", po["state"] == "offline" and po["amount"] == 1000, po)
        chat = json.loads(a.evaluate(f"JSON.stringify((S.chats['{B.signing_key.id}']||{{}}).messages||[])"))
        check("chat receipt carries state offline", any(str(m.get("amount")) == "1000" and m.get("state") == "offline" and m.get("rid") == po["id"] for m in chat), chat)
        a.evaluate(f"go('conversation', {{ adr: '{B.signing_key.id}', name: 'Phone' }})"); a.wait_for_timeout(800)
        cv = a.inner_text("#content")
        check("bubble: Offline payment · unconfirmed next to the amount, Secure on the first", "Offline payment · unconfirmed" in cv and "Secure" in cv, cv[-400:])
        a.screenshot(path=str(out / "5-chat-offline-receipt.png"))
        a.evaluate("go('history', { filter: 'pay' })"); a.wait_for_timeout(800)
        h = a.inner_text("#content")
        check("history: both classes visible, Check offered for the offline one", "Secure" in h and "Offline payment · unconfirmed" in h and "Check" in h, h[:500])
        check("history: one row per receipt (the offline one once, the chat copy folded in)", h.count("Offline payment · unconfirmed") == 1, h[:500])
        a.screenshot(path=str(out / "6-history-secure-vs-offline.png"))
        # the Phone's own Wallet: offline payments apart from the balance (own browser context: own storage)
        c2 = b.new_context(viewport={"width": 390, "height": 820}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c2.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c2.add_init_script(stub)
        pb = c2.new_page(); pb.errors = []
        pb.on("pageerror", lambda e: pb.errors.append(str(e)))
        pb.expose_function("pyMesh", bridge("Phone"))
        pb.goto(ui.as_uri()); pb.wait_for_timeout(1500)
        pb.evaluate("() => { S.settings.setUp = true; localStorage.setItem('byte.cn.relayAsked', '1'); }")
        check("Phone app knows the pending total", wait(pb, "(S.state||{}).pending && S.state.pending.total === 1000"), pb.evaluate("JSON.stringify((S.state||{}).pending)"))
        pb.evaluate("go('start')"); pb.wait_for_timeout(700)
        t = pb.inner_text("#content")
        check("Phone wallet: «Offline payments · not confirmed yet» +10 B, confirmed by itself, «then in your balance»",
              "Offline payments · not confirmed yet" in t and "then in your balance" in t and "+10 B" in t, t[:400])
        pb.screenshot(path=str(out / "7-phone-wallet-pending.png"))
        pb.evaluate("go('history', { filter: 'pay' })"); pb.wait_for_timeout(700)
        check("Phone history: received 10 as Offline payment · unconfirmed", "Offline payment · unconfirmed" in pb.inner_text("#content"), pb.inner_text("#content")[:400])
        # the Phone gets its online check back: the payment is secure, its balance grows; the PC asks (Check) and flips
        B.online = True; B._waiting_accepted(B.ledger.check_waiting(True))
        check("Phone: secure now, available +10, nothing pending", B.ledger.available() == avail_b + 1000 and B.ledger.pending_total() == 0, (B.ledger.available(), B.ledger.pending_total()))
        pb.evaluate("refresh()")
        check("Phone wallet: pending card gone", wait(pb, "(S.state||{}).pending && S.state.pending.total === 0 && (S.state.balance === " + str(avail_b + 1000) + ")"), pb.evaluate("JSON.stringify([S.state.pending, S.state.balance])"))
        pb.evaluate("go('history', { filter: 'pay' })"); pb.wait_for_timeout(700)
        check("Phone history: flipped to Secure by itself", "Offline payment · unconfirmed" not in pb.inner_text("#content") and "Secure" in pb.inner_text("#content"), pb.inner_text("#content")[:400])
        a.click("[data-paycheck]")
        check("PC: Check asks the Phone over the relay, row flips to Secure", wait(a, "!/Offline payment · unconfirmed/.test(document.querySelector('#content').innerText)", 30000), a.inner_text("#content")[:400])
        check("PC record of the payment: secure", wait_py(lambda: A.status()["payments_out"][0]["state"] == "secure"), A.status()["payments_out"][0])
        a.screenshot(path=str(out / "8-history-after-check.png"))
        check("no script errors (PC)", not a.errors, a.errors)
        check("no script errors (Phone)", not pb.errors, pb.errors)
        b.close()
finally:
    for x in nodes:
        x.running = False
print("FAILED" if bad else "ALL OK", bad)
sys.exit(1 if bad else 0)
