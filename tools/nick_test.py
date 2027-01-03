"""Nicknames @name (ui/nick.js, owner 12.12.2026) against three REAL mesh nodes, headless, silent, no mouse capture.

PC -Wi-Fi- Relay -Wi-Fi- Phone (PC and Phone are no neighbours). On the PC the Wallet page offers «Choose your @name»;
the PC types hanspeter, sees the price the node computed (relay days by length x the daily wage of a relay place, here 1 BYTE
a day: «≈ 1 day of relay earnings», 3 letters ≈ 1 year; owner 16.12.2026 15:33) and «goes into the next round's reward»,
claims it (no confirmers in this network: the older form, paid at once); the Wallet and My profile show @hanspeter; the fee left the PC's balance to the rule
account without a key. The free random name is switched off here (BYTE_FREE_NAME=0, tools/free_name_test.py tests it). On the Phone, Add contact has
«Find by @name»: typing «Hans-Peter» finds @hanspeter (two hops away), Add sends a contact request through the Relay, the PC
accepts, the Phone's contact profile shows the handle, and Send from the hit sends BYTE to the handle: the PC's balance grows
by exactly the amount. The anonymity hint (mask icon, «any word, not your real name») is on the choose page.

python tools/nick_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, os, pathlib, re, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import testenv
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
os.environ["BYTE_FREE_NAME"] = "0"     # this test walks the paid path from «no name yet»
from mesh.node import Node, app_server
from mesh.balance import create_genesis
from mesh import names as N

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()
OFF = {"on": False, "allowed": ["wifi", "lan"]}


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "59" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": port,
         "price": 0, "pause_relay": False, "settings": {"profile": "cheapest"}, "nearby": OFF, "contacts_only": True, "crawler": {"first_s": 3600}}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))   # never touch the PC hotspot
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


A = Node(cfg("PC", 18880, listen=[{"host": "127.0.0.1", "port": 18881, "kind": "wifi"}]))
R = Node(cfg("Relay", 18882, markup=1, connect=[{"host": "127.0.0.1", "port": 18881, "kind": "wifi"}],
             listen=[{"host": "127.0.0.1", "port": 18883, "kind": "wifi"}]))
B = Node(cfg("Phone", 18884, connect=[{"host": "127.0.0.1", "port": 18883, "kind": "wifi"}]))
nodes = [A, R, B]
g = create_genesis("BYTE-Nick-UI", [[x.account.id, 10 ** 11] for x in nodes])   # units: 1 GB of BYTE each, a request costs 10 MB (15.12. 19:24)
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
    # no reward rounds in this test network: the test wage of a relay place is 1 BYTE a day (mesh/nameprice.py reads the
    # node's reward receipts otherwise)
    x.names.wage_fn, x.names.round_fn = (lambda r0, r1: (100 * (r1 - r0) // 144, 1)), (lambda t: 10_000)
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


def page(c, who):
    pg = c.new_page(); pg.errors = []
    pg.on("pageerror", lambda e: pg.errors.append(str(e)))
    pg.expose_function("pyMesh", bridge(who))
    pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
    pg.evaluate("() => { S.settings.setUp = true; localStorage.setItem('byte.cn.relayAsked', '1'); }")
    return pg


try:
    check("PC and Phone are two hops apart (no direct link)", A.signing_key.id not in B.links and B.signing_key.id in A.topo)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 390, "height": 820}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pc = page(c, "PC")
        check("PC sees its balance", wait(pc, "(S.state||{}).balance > 0"))
        # ---- Choose your @name (since task 909d one page per action: the wallet tile is gone, the page is opened directly)
        pc.evaluate("go('nicknew')")
        check("page «Choose a name» with the @ input and the mask hint", wait(pc, "document.querySelector('#nk-in')") and pc.inner_text(".nk-at") == "@"
              and pc.locator(".nk-anon svg").count() >= 1)
        pc.fill("#nk-in", "team"); pc.wait_for_timeout(700)
        check("reserved words are refused (@team)", "reserved" in pc.inner_text("#content"), pc.inner_text("#content")[:300])
        pc.fill("#nk-in", "abc"); pc.wait_for_timeout(700)
        check("3 letters cost 10^7 s of one relay place's earnings (≈ 4 months; 115.74 BYTE here)", re.search(r"115\.74\s(BYTE|B\b).*one relay place earns in ≈ 4 months", pc.inner_text("#content")), pc.inner_text("#content")[:400])
        pc.fill("#nk-in", "hanspeter"); pc.wait_for_timeout(700)
        txt = pc.inner_text("#content")
        check("@hanspeter and hanspeter.byte are free, price 1.15 B = what one relay place earns in ≈ 1 day (100,000 s), valid one year, fee into the relay pot (task 909d wording)",
              "@hanspeter and hanspeter.byte are free" in txt and re.search(r"\b1\.15\s(BYTE|B\b)", txt) and "one relay place earns in ≈ 1 day" in txt
              and "Valid one year" in txt and "shared with everyone who runs BYTE" in txt and "Team fund" not in txt, txt[:500])
        check("a settled test wage: no «No relay wage settled» note", "No relay wage settled" not in txt)
        check("hint: any word, not your real name", "not your real name" in txt)
        check("no «for how long» chips: one year from the payment, always", pc.locator("[data-nk-years]").count() == 0 and "For how long" not in txt)
        pc.screenshot(path=str(out / "2-choose-name-price.png"))
        before = A.ledger.balance()
        pc.click("#nk-go")
        check("claimed: page My names shows @hanspeter", wait(pc, "S.page === 'nick' && /@hanspeter/.test(document.querySelector('#content').innerText)"), pc.inner_text("#content")[:400])
        txt = pc.inner_text("#content")
        check("one @name per device (1.1.2027): the free name was given up, My names shows one handle and «Change your name»",
              A.names.state(A.names_free_name() if A.names_free_name().startswith("@") else "@x")["status"] != "active" and len(A.names_info()["nicks"]) == 1
              and "Change your name" in txt and "Add a web name" in txt, txt[:500])
        # ---- web names (word.byte): any number next to the one @name, the same price (owner 1.1.2027 16:38)
        pc.click("[data-nk-webnew]")
        check("page «Add a web name» with the .byte input", wait(pc, "document.querySelector('#nk-web-in')") and ".byte" in pc.inner_text(".nk-at"))
        pc.fill("#nk-web-in", "shop"); pc.wait_for_timeout(900)
        wtxt = pc.inner_text("#content")
        check("shop.byte is free, 4 letters cost 10^6 s (11.57 B here), same price as a @name", "shop.byte is free" in wtxt and re.search(r"11\.57\s(BYTE|B\b)", wtxt)
              and "one relay place earns in ≈ 12 days" in wtxt and "Same price as a @name" in wtxt, wtxt[:500])
        pc.screenshot(path=str(out / "2b-web-name-price.png"))
        before_web = A.ledger.balance()
        pc.click("#nk-web-go")
        check("web name claimed: My names lists shop.byte under Web names, the @name stays", wait(pc, "S.page === 'nick' && /shop\.byte/.test(document.querySelector('#content').innerText)")
              and A.names.state("shop")["owner"] == A.account.id and [m["name"] for m in A.names_info()["nicks"]] == ["@hanspeter"], pc.inner_text("#content")[:500])
        check("fee of the web name 11.57 BYTE (1,157 units) left the wallet", A.ledger.balance() == before_web - 1157, (before_web, A.ledger.balance()))
        pc.screenshot(path=str(out / "2c-my-names-with-web-name.png"))
        check("fees of the @name (1.15 BYTE = 115 units, 100,000 s of a 1-BYTE-a-day wage) and the web name (1,157 units) left the PC's wallet", A.ledger.balance() == before - 115 - 1157, (before, A.ledger.balance()))
        rec = A.names.proof("@hanspeter")[0]
        check("fee receipt is signed to the relay pot (rule account, no key)", rec["fee"]["to"] == N.FEE_TO == N.reward.RULE_ACCOUNT and rec["fee"]["amount"] == 115, rec.get("fee"))
        check("node fee log counts both", A.names.fee_log()["count"] == 2 and {x["name"] for x in A.names.fee_log()["latest"]} >= {"@hanspeter", "shop"}, A.names.fee_log())
        check("handle points to the PC's wallet and device", [t["kind"] for t in A.names.resolve("@hanspeter")["targets"]] == ["wallet", "node"], A.names.resolve("@hanspeter")["targets"])
        pc.screenshot(path=str(out / "3-my-name.png"))
        pc.evaluate("go('myprofile')"); pc.wait_for_timeout(1200)
        check("My profile shows @hanspeter", wait(pc, "/@hanspeter/.test(document.querySelector('#content').innerText)"), pc.inner_text("#content")[:400])
        pc.screenshot(path=str(out / "4-my-profile.png"))
        # ---- Phone: Find by @name
        ph = page(c, "Phone")
        check("Phone sees its balance", wait(ph, "(S.state||{}).balance > 0"))
        t0 = time.time()
        while time.time() - t0 < 20 and B.names.state("@hanspeter")["status"] != "active":
            time.sleep(0.3)
        ph.evaluate("go('addcontact')")
        check("Add contact has «Find by @name»", wait(ph, "document.querySelector('#nk-q')") and "Find by @name" in ph.inner_text("#content"), ph.inner_text("#content")[:300])
        ph.fill("#nk-q", "Hans-Peter"); ph.click("[data-nk-search]")
        check("«Hans-Peter» finds @hanspeter", wait(ph, "document.querySelector('[data-nk-add=\"@hanspeter\"]')"), ph.inner_text("#content")[:500])
        hit = ph.inner_text(".nk-hit")
        check("hit says Online and shows the wallet start", "Online" in hit and A.account.id[:6] in hit, hit)
        check("hit has Add and Send", ph.locator("[data-nk-add]").count() == 1 and ph.locator("[data-nk-send]").count() == 1)
        ph.screenshot(path=str(out / "5-find-by-name.png"))
        ph.fill("#nk-q", "nobody-here"); ph.click("[data-nk-search]"); ph.wait_for_timeout(2500)
        check("unknown handle: clear «Not found: @nobody-here», device names are no contact names (wording 909d)", "Not found: @nobody-here" in ph.inner_text("#content")
              and "Only the exact @name finds someone" in ph.inner_text("#content") and "device names like BYTE-Fern4A are no contact names" in ph.inner_text("#content"), ph.inner_text("#content")[:300])
        # only the exact name (owner 15.12.2026 17:08): spaces and capitals do not matter, a part of the name finds nobody
        ph.fill("#nk-q", "  HANS peter "); ph.click("[data-nk-search]")
        check("«  HANS peter » finds @hanspeter (spaces, capitals tolerated)", wait(ph, "document.querySelector('[data-nk-add=\"@hanspeter\"]')"), ph.inner_text("#content")[:300])
        ph.fill("#nk-q", "hans"); ph.click("[data-nk-search]"); ph.wait_for_timeout(2500)
        check("«hans» finds nobody: no suggestions from a part of a name", ph.locator(".nk-hit").count() == 0 and "Not found: @hans" in ph.inner_text("#content"), ph.inner_text("#content")[:300])
        ph.fill("#nk-q", "Bytebrook 2e"); ph.click("[data-nk-search]"); ph.wait_for_timeout(2500)
        check("«Bytebrook 2e» (a device name) says so clearly", "is a device name, not a contact name" in ph.inner_text("#content"), ph.inner_text("#content")[:300])
        ph.screenshot(path=str(out / "5b-device-name.png"))
        ph.fill("#nk-q", "hanspeter"); ph.click("[data-nk-search]"); wait(ph, "document.querySelector('[data-nk-add]')")
        ph.click("[data-nk-add]")
        # a stranger's request costs the PC's price (default 10 MB since 15.12. 19:24): the sheet shows it, one tap sends
        check("Add opens the friend request sheet with the price", wait(ph, "document.querySelector('#fr-sheet [data-fr-go]')"), ph.inner_text("body")[:300])
        ph.screenshot(path=str(out / "5b-request-sheet.png"))
        ph.click("#fr-sheet [data-fr-go]")
        sent = wait(ph, "!document.querySelector('#fr-sheet')", 15000)
        t0 = time.time()
        while time.time() - t0 < 15 and A.contact_book.state(B.signing_key.id) != "pending_in":
            time.sleep(0.3)
        check("request went out (through the Relay) and the PC got it", sent and A.contact_book.state(B.signing_key.id) == "pending_in",
              (sent, A.contact_book.state(B.signing_key.id), ph.inner_text("#content")[:600]))
        A.contacts_action("accept", B.signing_key.id)
        t0 = time.time()
        while time.time() - t0 < 15 and B.contact_book.state(A.signing_key.id) != "accepted":
            time.sleep(0.3)
        check("PC accepted: Phone has the contact", B.contact_book.state(A.signing_key.id) == "accepted")
        ph.evaluate(f"go('cprofile', {{ id: '{A.signing_key.id}' }})"); ph.wait_for_timeout(3000)
        check("contact profile shows the handle under the name", wait(ph, "document.querySelector('.nk-handle')") and "@hanspeter" in ph.inner_text(".nk-handle"), ph.inner_text("#content")[:400])
        ph.screenshot(path=str(out / "6-contact-with-handle.png"))
        # ---- Send to the handle from the search hit
        ph.evaluate("go('addcontact')"); wait(ph, "document.querySelector('#nk-q')")
        ph.fill("#nk-q", "hanspeter"); ph.click("[data-nk-search]"); wait(ph, "document.querySelector('[data-nk-send]')")
        check("a contact: no Add any more, Send stays", ph.locator("[data-nk-add]").count() == 0 and ph.locator("[data-nk-send]").count() == 1 and "Already a contact" in ph.inner_text(".nk-hit"))
        ph.click("[data-nk-send]")
        check("Send sheet to @hanspeter", wait(ph, "document.querySelector('#sb-sheet .sb-card')") and "to @hanspeter" in ph.inner_text("#sb-sheet"), ph.inner_text("#sb-sheet") if ph.locator("#sb-sheet").count() else "")
        wait(ph, "/Fee [0-9]/.test(document.querySelector('#sb-sheet').innerText)")
        ph.click("[data-sb-b='10000']")   # 100 BYTE = 10000 units (0.36); ph.wait_for_timeout(300)
        ph.screenshot(path=str(out / "7-send-to-handle.png"))
        before = A.ledger.balance()
        ph.click("#sb-go")
        check("sheet closes after sending", wait(ph, "!document.querySelector('#sb-sheet')", 60000))
        t0 = time.time()
        while time.time() - t0 < 30 and A.ledger.balance() != before + 10000:
            time.sleep(0.5)
        check("PC (behind @hanspeter) received exactly 100 BYTE", A.ledger.balance() == before + 10000, (before, A.ledger.balance()))
        # ---- the node API takes «@name» as recipient too
        r = json.loads(bridge("Phone")("/pay", json.dumps({"to": "@Hans-Peter", "amount": 500})))
        check("POST /api/pay to «@Hans-Peter» works", not r.get("error") and A.ledger.balance() >= before + 10000, r)
        check("no script errors (PC)", not pc.errors, pc.errors)
        check("no script errors (Phone)", not ph.errors, ph.errors)
        testenv.quiet_close(b)
finally:
    for x in nodes:
        x.running = False
print("FAILED" if bad else "ALL OK", bad)
sys.exit(1 if bad else 0)
