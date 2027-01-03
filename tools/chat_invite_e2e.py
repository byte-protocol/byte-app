"""Chat and invitation end to end (owner 14.12.2026: «messages do not arrive», «add friends easily»).

Two real byte-mesh nodes on 127.0.0.1 (no hotspot, nearby off, own ports and data) and the real app interface twice
(Playwright headless, sound muted, pointer lock stubbed), each page talking to its own node through a small proxy
(the Android bridge BYTEHost.meshAsync). Steps, each with a screenshot:
1. A: Add contact -> Create invitation; the link has no address and no name. B: paste it, Add -> both are contacts.
2. A writes to B: the bubble says «Delivered»; B sees the message in Chat; B opens it -> A's bubble says «Read».
3. B answers, A gets it (back direction).
4. B blocks A; A writes again -> «Not delivered» with the reason and «Try again».
5. A gives B a nickname only A sees («Mein Ultrabook»): Chat list and head show it, B's node never hears of it.
Usage: python tools/chat_invite_e2e.py OUT_DIR   (byte-mesh next to byte-app)
"""
import http.server
import json
import os
import pathlib
import shutil
import socket
import sys
import tempfile
import threading
import time
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
MESH = pathlib.Path(os.environ.get("BYTE_MESH", ROOT.parent / "byte-mesh"))
sys.path.insert(0, str(MESH))
from mesh import nearby  # noqa: E402
from mesh.balance import create_genesis  # noqa: E402
from mesh.node import Node, app_server  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "chat_e2e"); out.mkdir(parents=True, exist_ok=True)
folder = tempfile.mkdtemp(prefix="byte-chat-e2e-")
results = []


def check(name, ok, extra=""):
    results.append((name, bool(ok)))
    print(("OK   " if ok else "FAIL ") + name + (f"  ({extra})" if extra else ""), flush=True)


def free_port():
    s = socket.socket(); s.bind(("127.0.0.1", 0)); p = s.getsockname()[1]; s.close(); return p


def make(name, listen=None, connect=None):
    d = os.path.join(folder, name)
    os.makedirs(d, exist_ok=True)
    with open(os.path.join(d, "hotspot.json"), "w") as f:          # HART: test nodes never touch the PC hotspot
        json.dump({"enabled": False, "share": False}, f)
    c = {"name": name, "data_dir": d, "join_key": "46" * 32, "token": "t", "app_port": free_port(), "price": 0,
         "privacy": {"relays": 0},   # two nodes: chat as such, the Relays default is 3 since 14.12. (tools/privacy_shots.py tests the ask sheet)
         "listen": listen or [], "connect": connect or [], "nearby": {"interval": 1, "allowed": ["wifi", "lan"], "on": False}}
    p = os.path.join(folder, name + ".json")
    json.dump(c, open(p, "w"))
    n = Node(p)
    n.nearby.drivers = {w: nearby.ExternalDriver(w) for w in ["wifi", "lan", "bluetooth", "call", "mobile"]}
    return n


port = free_port()
A = make("PC", connect=[{"host": "127.0.0.1", "port": port, "kind": "wifi"}])
B = make("Ultrabook", listen=[{"host": "127.0.0.1", "port": port, "kind": "wifi"}])
g = create_genesis("BYTE-chat-e2e", [[A.account.id, 100_000], [B.account.id, 5_000]])
servers = []
for n in (A, B):
    n.set_genesis(g)
    n.online = True
    n.start()
    servers.append(app_server(n))
    threading.Thread(target=servers[-1].serve_forever, daemon=True).start()
t0 = time.time()
while time.time() - t0 < 20 and not (B.signing_key.id in A.links and A.links[B.signing_key.id].open and A.signing_key.id in B.topo):
    time.sleep(0.2)
check("nodes connected", B.signing_key.id in A.links)
NODES = {"a": A, "b": B}


class Proxy(http.server.BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def _go(self):
        who, path = self.path.split("/", 2)[1], "/" + self.path.split("/", 2)[2]
        n = NODES[who]
        body = self.rfile.read(int(self.headers.get("Content-Length") or 0)) if self.command == "POST" else None
        req = urllib.request.Request(f"http://127.0.0.1:{n.cfg['app_port']}{path}", data=body,
                                     headers={"X-Byte-Token": "t", "Content-Type": "application/json"})
        try:
            r = urllib.request.urlopen(req, timeout=60); code, data = r.status, r.read()
        except urllib.error.HTTPError as e:
            code, data = e.code, e.read()
        except Exception as e:   # noqa: BLE001
            code, data = 502, json.dumps({"error": str(e)}).encode()
        self.send_response(200)   # the app reads errors from the body like the Android bridge does
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Content-Type", "application/json")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        self._go()

    def do_POST(self):
        self._go()

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Headers", "*")
        self.end_headers()


px = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Proxy)
threading.Thread(target=px.serve_forever, daemon=True).start()
PX = px.server_address[1]

STUB = """(who) => { window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null,
share:(t)=>{window.__shared=t;},
meshAsync:(id,p,b)=>{fetch('http://127.0.0.1:PX/'+who+'/api'+p,{method:b?'POST':'GET',body:b||undefined}).then(r=>r.text()).then(t=>{const f=window.__mesh&&window.__mesh[id]; if(f) f(t);}).catch(()=>{const f=window.__mesh&&window.__mesh[id]; if(f) f(null);});}};
localStorage.setItem('byte.settings', JSON.stringify({setUp:true, theme:'dark'}));
Element.prototype.requestPointerLock=function(){return Promise.resolve()}; }""".replace("PX", str(PX))
ui = (ROOT / "ui" / "index.html").as_uri()


def wait_for(page, js, sec=30):
    t = time.time()
    while time.time() - t < sec:
        try:
            if page.evaluate(js):
                return True
        except Exception:   # noqa: BLE001
            pass
        time.sleep(0.4)
    return False


try:
    with sync_playwright() as p:
        br = p.chromium.launch(args=["--mute-audio"])
        pages = {}
        for who in ("a", "b"):
            ctx = br.new_context(viewport={"width": 412, "height": 860}, permissions=["clipboard-read", "clipboard-write"])
            pg = ctx.new_page()
            pg.add_init_script(f"({STUB})('{who}')")
            pg.goto(ui)
            pg.wait_for_timeout(2500)
            pages[who] = pg
        pa, pb = pages["a"], pages["b"]
        # 1. invitation
        pa.evaluate("go('addcontact')")
        if not wait_for(pa, "!!document.querySelector('[data-inv-make]')"):
            pa.screenshot(path=str(out / "0-debug-A.png"), full_page=True)
            print("page:", pa.evaluate("S.page"), pa.evaluate("fetch('http://127.0.0.1:%d/a/api/contacts').then(r=>r.status+' '+r.headers.get('content-type')).catch(e=>'ERR '+e)" % PX))
            print("direct:", urllib.request.urlopen(f"http://127.0.0.1:{PX}/a/api/contacts").read()[:200])
        pa.click("[data-inv-make]")
        wait_for(pa, "!!document.querySelector('#inv-text')")
        link = pa.input_value("#inv-text")
        pa.screenshot(path=str(out / "1-invitation-A.png"), full_page=True)
        check("invitation link byte://add/<id>/<secret>", link.startswith("byte://add/" + A.signing_key.id + "/"), link[:40] + "…")
        check("invitation without address or name", "127.0.0.1" not in link and "PC" not in link.split("/", 3)[-1])
        check("QR shown", pa.evaluate("!!document.querySelector('#inv-qr svg')"))
        pa.click("[data-inv-share]")
        check("Share opens the system share menu (Android bridge) with the link", link in (pa.evaluate("window.__shared") or ""))
        pb.evaluate("go('addcontact')")
        wait_for(pb, "!!document.querySelector('#ct-code')")
        pb.fill("#ct-code", "Hi! " + link)
        pb.click("[data-ct-join]")
        ok = wait_for(pb, "1", 1) and (lambda: None)
        t = time.time()
        while time.time() - t < 20 and not (A.contact_book.is_accepted(B.signing_key.id) and B.contact_book.is_accepted(A.signing_key.id)):
            time.sleep(0.3)
        check("pasted invitation: both are contacts", A.contact_book.is_accepted(B.signing_key.id) and B.contact_book.is_accepted(A.signing_key.id))
        pb.screenshot(path=str(out / "2-invitation-pasted-B.png"), full_page=True)
        # 2. A writes to B
        bid, aid = B.signing_key.id, A.signing_key.id
        pa.evaluate(f"CT.load().then(()=>ctOpenChat('{bid}'))")
        wait_for(pa, "!!document.querySelector('#c-text')")
        pa.fill("#c-text", "Hallo Ultrabook, kommt das an?")
        pa.click("#c-go")
        check("A: «Delivered» under the bubble", wait_for(pa, "document.body.innerText.includes('Delivered')", 30))
        pa.screenshot(path=str(out / "3-sent-delivered-A.png"), full_page=True)
        check("B's node has the message", any(c["direction"] == "in" and c["text"] == "Hallo Ultrabook, kommt das an?" for c in B.chat))
        # unread badge (owner 14.12. 18:15): «1» on the Chat entry of the navigation while B is elsewhere, survives a restart,
        # «1» at the chat in the list, gone once the chat is opened
        BADGE = "[...document.querySelectorAll('#nav .nav-badge, #sidebar .nav-badge')].map(i=>i.textContent)"
        pb.evaluate("go('home',{noHistory:true})")
        check("B: badge «1» on the Chat entry (on Home)", wait_for(pb, BADGE + ".includes('1')", 30), pb.evaluate(BADGE))
        check("B: the app badge: page title «(1) BYTE» (the host gets the same number, 0.28)", wait_for(pb, "document.title === '(1) BYTE'", 10), pb.evaluate("document.title"))
        pb.screenshot(path=str(out / "4a-badge-home-B.png"), full_page=True)
        pb.reload(); pb.wait_for_timeout(2500)
        check("B: badge «1» after a restart of the app", wait_for(pb, BADGE + ".includes('1')", 30), pb.evaluate(BADGE))
        pb.evaluate("go('contacts')")
        check("B: message in the Chat list", wait_for(pb, "document.body.innerText.includes('Hallo Ultrabook, kommt das an?')", 30))
        check("B: «1» at the chat in the list", pb.evaluate("[...document.querySelectorAll('.wa-item .wa-unread')].map(i=>i.textContent)") == ["1"])
        pb.screenshot(path=str(out / "4-chatlist-B.png"), full_page=True)
        pb.evaluate(f"WA.open('{aid}','PC')")
        wait_for(pb, "!!document.querySelector('#c-text')")
        check("B: badge gone once the chat is open", wait_for(pb, "!document.querySelector('#nav .nav-badge, #sidebar .nav-badge') && !document.querySelector('.wa-item .wa-unread')", 10), pb.evaluate(BADGE))
        pb.screenshot(path=str(out / "4b-badge-gone-B.png"), full_page=True)
        check("A: «Read» after B opened the chat", wait_for(pa, "document.body.innerText.includes('Read')", 30))
        pa.screenshot(path=str(out / "5-read-A.png"), full_page=True)
        # 3. back
        pb.fill("#c-text", "Ja, angekommen. Gruss vom Ultrabook")
        pb.click("#c-go")
        check("B: «Delivered»", wait_for(pb, "document.body.innerText.includes('Delivered')", 30))
        check("A: the answer arrives", wait_for(pa, "document.body.innerText.includes('Gruss vom Ultrabook')", 30))
        pb.screenshot(path=str(out / "6-answer-B.png"), full_page=True)
        pa.screenshot(path=str(out / "7-answer-arrived-A.png"), full_page=True)
        # 3b. Enter = the Send button: sent once, the field empty, the focus stays in the field (owner 10:47)
        n0 = len([c for c in B.chat if c["direction"] == "in"])
        pa.fill("#c-text", "Mit Enter gesendet")
        pa.press("#c-text", "Enter")
        pa.wait_for_timeout(300)
        pa.press("#c-text", "Enter")   # a second Enter on the empty field sends nothing
        wait_for(pa, "document.body.innerText.includes('Mit Enter gesendet')", 10)
        pa.wait_for_timeout(2500)
        check("Enter: field empty afterwards", pa.input_value("#c-text") == "")
        check("Enter: focus stays in the field", pa.evaluate("document.activeElement && document.activeElement.id === 'c-text'"))
        got = [c for c in B.chat if c["direction"] == "in" and c["text"] == "Mit Enter gesendet"]
        check("Enter: arrives exactly once", len(got) == 1, f"{len(got)}x")
        pa.screenshot(path=str(out / "7b-enter-A.png"), full_page=True)
        # 3c. Wallet > Send: the contact is the recipient, amount, send, balances before and after
        ba, bb = A.ledger.balance(), B.ledger.balance()
        pa.evaluate("go('send')")
        check("Wallet Send lists the contact", wait_for(pa, f"!!document.querySelector('[data-sb-contact=\"{bid}\"]')", 15))
        pa.screenshot(path=str(out / "7c-send-contacts-A.png"), full_page=True)
        pa.click(f"[data-sb-contact='{bid}']")
        wait_for(pa, "!!document.querySelector('#sb-go')", 10)
        pa.click("[data-sb-b='10000']")   # 100 BYTE = 10000 units (1 BYTE = 100, since 0.36)
        wait_for(pa, "document.querySelector('.sb-fee') && !/Checking/.test(document.querySelector('.sb-fee').innerText)", 15)
        pa.screenshot(path=str(out / "7d-send-sheet-A.png"), full_page=True)
        pa.click("#sb-go")
        ok = wait_for(pa, "document.body.innerText.includes('Sent')", 30)
        t = time.time()
        while time.time() - t < 15 and B.ledger.balance() - bb < 10000:
            time.sleep(0.3)
        check("Send 100 BYTE: status «Sent» shown", ok)
        check("Send 100 BYTE: balances", A.ledger.balance() == ba - 10000 and B.ledger.balance() == bb + 10000,
              f"A {ba} -> {A.ledger.balance()}, B {bb} -> {B.ledger.balance()}")
        # 3d. Relays setting higher than there are relays (owner 10:49): plain words + «Send directly», no «not enough balance»
        A.settings({"privacy": {"relays": 2}})
        ba, bb = A.ledger.balance(), B.ledger.balance()
        pa.evaluate("go('send')"); wait_for(pa, f"!!document.querySelector('[data-sb-contact=\"{bid}\"]')", 15)
        pa.click(f"[data-sb-contact='{bid}']"); wait_for(pa, "!!document.querySelector('#sb-go')", 10)
        pa.click("[data-sb-b='1000']")
        check("Relays 2 set, none there: says so in plain words", wait_for(pa, "document.body.innerText.includes('No relay available, you set 2')", 15))
        check("... and offers «Send directly»", pa.evaluate("!!document.querySelector('#sb-alt')") and "Send directly" in pa.inner_text("#sb-alt"))
        pa.screenshot(path=str(out / "7e-relays-too-high-A.png"), full_page=True)
        pa.click("#sb-alt"); pa.wait_for_timeout(300); pa.click("#sb-go")
        t = time.time()
        while time.time() - t < 20 and B.ledger.balance() - bb < 1000:
            time.sleep(0.3)
        check("... sent directly: balances", A.ledger.balance() == ba - 1000 and B.ledger.balance() == bb + 1000, f"A {ba} -> {A.ledger.balance()}, B {bb} -> {B.ledger.balance()}")
        A.settings({"privacy": {"relays": 0}})
        # 3e. History: messages and payments, also after a restart of the app (reload)
        pa.wait_for_timeout(3500)
        pa.evaluate("go('history')")
        hist = lambda: pa.inner_text("#content")
        check("History: messages and payments", wait_for(pa, "document.body.innerText.includes('Mit Enter gesendet') && document.body.innerText.includes('Ja, angekommen') && /−100/.test(document.body.innerText)", 15), hist()[:200])
        pa.screenshot(path=str(out / "7f-history-A.png"), full_page=True)
        pa.reload(); pa.wait_for_timeout(3000); pa.evaluate("go('history')")
        check("History after a restart of the app", wait_for(pa, "document.body.innerText.includes('Mit Enter gesendet') && /−100/.test(document.body.innerText)", 15))
        pa.evaluate(f"CT.load().then(()=>ctOpenChat('{bid}'))"); wait_for(pa, "!!document.querySelector('#c-text')")
        # 4. not deliverable
        B.contact_book.block(aid, "PC")
        pa.fill("#c-text", "Bist du noch da?")
        pa.click("#c-go")
        check("A: «Not delivered» with reason and «Try again»", wait_for(pa, "document.body.innerText.includes('Not delivered') && !!document.querySelector('[data-mc-retry]')", 30))
        pa.screenshot(path=str(out / "8-not-delivered-A.png"), full_page=True)
        # 5. nickname only A sees
        pa.evaluate(f"DN.set('{bid}','Mein Ultrabook','ultrabook'); CT.load().then(()=>go('contacts'))")
        check("A: nickname in the chat list", wait_for(pa, "document.body.innerText.includes('Mein Ultrabook')", 15))
        pa.screenshot(path=str(out / "9-nickname-A.png"), full_page=True)
        check("B's node never hears of the nickname", "Mein Ultrabook" not in json.dumps(B.contacts_status()) + json.dumps(B.chat_list()))
        br.close()
finally:
    for n in (A, B):
        n.running = False
        for l in list(n.links.values()):
            l.close()
    px.shutdown()
    for sv in servers:
        sv.shutdown()
    time.sleep(0.5)
    shutil.rmtree(folder, ignore_errors=True)
bad = [n for n, ok in results if not ok]
print(f"{len(results) - len(bad)}/{len(results)} ok" + (f"; failed: {bad}" if bad else ""))
sys.exit(1 if bad else 0)
