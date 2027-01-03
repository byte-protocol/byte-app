"""Seller mode (ui/seller.js, owner's idea 1.1.2027 15:45, task 6d91) against two REAL mesh nodes, headless, silent, no mouse capture.

Shop -Wi-Fi- Anna, directly linked, BYTE to a @name without a contact (owner 1.1.2027 15:43). The Shop turns «Seller mode» on
in My profile (one switch), makes a payment request «Coffee · 2 BYTE» and gets a QR code. Anna pastes the code under Send and
sees BEFORE paying: the seller's @name, «Seller · no ratings yet», what she pays for, the amount, the fee; she pays; the
receipt carries «sale:<id>»; the rating sheet opens, she gives 5 stars and a few words. The Shop's request shows «Paid», its
profile «5.0 · 1 rating from 1 buyer · 1 deal», Anna's History says «Coffee · Paid to @… · rated» with «Change rating», Find
by @name shows the badge with the rating and a Pay button. Off again: the badge goes, the rating stays.
Screenshots of every screen land in OUT_DIR (the report shows them).

python tools/seller_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, os, pathlib, re, socket, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server
from mesh.balance import create_genesis
from mesh import units

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()
OFF = {"on": False, "allowed": ["wifi", "lan"]}


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "61" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": port,
         "price": 0, "pause_relay": False, "settings": {"profile": "cheapest"}, "nearby": OFF, "contacts_only": False, "crawler": {"first_s": 3600}}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))   # never touch the PC hotspot
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


PS, PL, PA = free_port(), free_port(), free_port()
SHOP = Node(cfg("Shop", PS, listen=[{"host": "127.0.0.1", "port": PL, "kind": "wifi"}]))
ANNA = Node(cfg("Anna", PA, connect=[{"host": "127.0.0.1", "port": PL, "kind": "wifi"}]))
nodes = [SHOP, ANNA]
g = create_genesis("BYTE-Seller-UI", [[x.account.id, 10 ** 11] for x in nodes])
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
    x.names.wage_fn, x.names.round_fn = (lambda r0, r1: (100 * (r1 - r0) // 144, 1)), (lambda t: 10_000)   # lab wage for names
srv = {}
for n in nodes:
    s = app_server(n); threading.Thread(target=s.serve_forever, daemon=True).start(); srv[n.name] = s
t0 = time.time()
while time.time() - t0 < 40 and not (SHOP.signing_key.id in ANNA.topo and ANNA.signing_key.id in SHOP.topo):
    time.sleep(0.3)
SHOP.names_free()   # the shop's free @name, claimed now instead of in the next online tick
t0 = time.time()
while time.time() - t0 < 20 and not SHOP.names.nick_of_wallet(SHOP.account.id):
    time.sleep(0.3)
NICK = SHOP.names.nick_of_wallet(SHOP.account.id)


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
fingerprint:(r)=>setTimeout(()=>window.__fingerprintReply&&window.__fingerprintReply(true),30),share:(t)=>{window.__shared=t;},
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


def text(pg):
    return pg.inner_text("#content")


try:
    check("the shop has a free @name", NICK.startswith("@"), NICK)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 390, "height": 820}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        shop = page(c, "Shop")
        check("Shop sees its balance", wait(shop, "(S.state||{}).balance > 0"))
        # ---- 1) My profile: the one switch
        shop.evaluate("go('myprofile')")
        check("My profile has the switch «Seller mode», off, in plain words", wait(shop, "document.querySelector('#sl-on')")
              and "Seller mode" in text(shop) and "Off · sell with a QR code and get rated by your buyers" in text(shop), text(shop)[:600])
        check("no payment request row while off", shop.locator("[data-sl-req]").count() == 0)
        shop.screenshot(path=str(out / "1-my-profile-seller-off.png"))
        shop.click("#sl-on")
        check("switch on: the row «Payment request» and «Your rating · No ratings yet» appear",
              wait(shop, "document.querySelector('#sl-on.on') && document.querySelector('[data-sl-req]')") and "No ratings yet" in text(shop), text(shop)[:800])
        check("node: the seller card is signed and on", SHOP.sellers.is_seller(SHOP.account.id))
        t0 = time.time()
        while time.time() - t0 < 10 and not ANNA.sellers.is_seller(SHOP.account.id):
            time.sleep(0.2)
        check("the card reached Anna's node by gossip", ANNA.sellers.is_seller(SHOP.account.id))
        shop.wait_for_timeout(2800); shop.locator(".sl-switch").scroll_into_view_if_needed(); shop.screenshot(path=str(out / "2-my-profile-seller-on.png"))
        # ---- 2) the payment request
        shop.click("[data-sl-req]")
        check("page «Payment request»: what is it for, amount", wait(shop, "document.querySelector('#sl-item')") and "What is it for?" in text(shop), text(shop)[:400])
        shop.fill("#sl-item", "Coffee"); shop.fill("#sl-amt", "2")
        shop.screenshot(path=str(out / "3-payment-request-form.png"))
        shop.click("#sl-make")
        check("the QR code with «Coffee · 2.00 BYTE» is shown, not paid yet", wait(shop, "document.querySelector('#sl-qr svg')")
              and "Coffee" in text(shop) and "2.00 BYTE" in text(shop) and "Not paid yet" in text(shop), text(shop)[:600])
        link = shop.evaluate("SL.req.made.link")
        check("the link carries the @name and the signed request", link.startswith(f"byte://pay/{NICK}?") and "sig=" in link, link[:120])
        check("node: the request is kept with its item and amount", SHOP.seller_state()["requests"][0]["item"] == "Coffee"
              and SHOP.seller_state()["requests"][0]["amount"] == 2 * units.UNITS_PER_BYTE)
        shop.wait_for_timeout(600); shop.screenshot(path=str(out / "4-payment-request-qr.png"))
        # ---- 3) Anna pays: paste the code under Send
        anna = page(c, "Anna")
        check("Anna sees her balance", wait(anna, "(S.state||{}).balance > 0"))
        anna.evaluate("go('send')")
        check("Send has the @name field with Find and the Scan QR way (task 0b79, five tabs)", wait(anna, "document.querySelector('#nk-q') && document.querySelector('[data-nk-search]') && (document.querySelector('[data-nk-scan]') || document.querySelector('[data-df-way=scan]'))"), text(anna)[:400])
        anna.fill("#nk-q", link); anna.click("[data-nk-search]")   # a pasted code (or the scanned one) with a signed request opens the pay sheet
        check("the pay sheet opens with seller, item, amount, rating and fee", wait(anna, "document.querySelector('#sl-sheet .sl-pay .sb-fee b') && !/Checking/.test(document.querySelector('#sl-sheet .sb-fee b').innerText)"), "")
        sheet = anna.inner_text("#sl-sheet")
        check("sheet: «Pay a seller · to @name»", f"to {NICK}" in sheet, sheet[:300])
        check("sheet: «Seller · no ratings yet», what is paid for, amount 2 B", "Seller · no ratings yet" in sheet and "Coffee" in sheet and f"signed by {NICK}" in sheet and re.search(r"\b2\s*B\b", sheet), sheet[:600])
        check("sheet: «Free · directly connected», «You can rate afterwards»", "Free · directly connected" in sheet and "You can rate afterwards" in sheet, sheet[:600])
        check("no word pay/payment wrong: the sheet says Pay, not Send", "Tap = pay" in sheet, sheet[-200:])
        anna.wait_for_timeout(600); anna.screenshot(path=str(out / "5-pay-sheet.png"))
        before = SHOP.ledger.balance()
        anna.click("#sl-go")
        check("after paying the rating sheet opens", wait(anna, "document.querySelector('#sl-sheet .sl-ratecard')"), anna.inner_text("body")[:400])
        rate = anna.inner_text("#sl-sheet")
        check("rate sheet: «Rate @name · Coffee · how was it?», «Tap the stars», why it is trustworthy", f"Rate {NICK}" in rate and "Coffee" in rate and "Tap the stars" in rate and "only real buyers can rate, once per payment" in rate, rate[:500])
        t0 = time.time()
        while time.time() - t0 < 10 and SHOP.ledger.balance() != before + 2 * units.UNITS_PER_BYTE:
            time.sleep(0.2)
        check("node: the shop received exactly 2 BYTE", SHOP.ledger.balance() == before + 2 * units.UNITS_PER_BYTE, (before, SHOP.ledger.balance()))
        rid = ANNA.payments_out()[0]["id"]
        q = ANNA.ledger.redeemed[rid]
        check("node: the receipt carries «sale:<id>» of the shop's request", q["reference"] == "sale:" + SHOP.seller_state()["requests"][0]["id"], q["reference"])
        check("node: Anna's payment knows the item and the seller", ANNA.payments_out()[0].get("item") == "Coffee" and ANNA.payments_out()[0].get("seller") is True, ANNA.payments_out()[0])
        anna.wait_for_timeout(2800); anna.screenshot(path=str(out / "6-rate-sheet-empty.png"))
        anna.click("[data-sl-star='5']")
        check("5 stars picked: «Excellent»", wait(anna, "/Excellent/.test(document.querySelector('#sl-sheet').innerText)"))
        anna.fill("#sl-words", "Great coffee, fast")
        anna.screenshot(path=str(out / "7-rate-sheet-5-stars.png"))
        anna.click("#sl-rate-go")
        check("the rating went: toast «Thanks · @name now has 5.0 ★ from 1 rating»", wait(anna, "!document.querySelector('#sl-sheet') && /now has 5.0 ★ from 1 rating/.test(document.body.innerText)"), anna.inner_text("body")[-300:])
        t0 = time.time()
        while time.time() - t0 < 10 and SHOP.sellers.rating_for(rid) is None:
            time.sleep(0.2)
        check("node: the rating reached the shop, signed by Anna, bound to this receipt", SHOP.sellers.rating_for(rid) is not None
              and SHOP.sellers.rating_for(rid)["rater"] == ANNA.account.id and SHOP.sellers.rating_for(rid)["receipt"]["sig"] == q["sig"])
        s = SHOP.seller_state()["summary"]
        check("node: shop summary 5.0 · 1 rating · 1 buyer · 1 deal", (s["stars"], s["ratings"], s["buyers"], s["deals"]) == (5.0, 1, 1, 1), s)
        # ---- 4) the shop sees it: request paid, profile rated
        check("Shop's request page says «Paid · last by …»", wait(shop, "/Paid/.test(document.querySelector('#sl-paid').innerText)", 15000), shop.inner_text("#sl-paid"))
        shop.wait_for_timeout(2800); shop.screenshot(path=str(out / "8-request-paid.png"))
        shop.evaluate("SL.st = null; go('myprofile')")
        check("Shop's profile: «5.0», «1 rating from 1 buyer · 1 deal», the words", wait(shop, "/1 rating from 1 buyer/.test(document.querySelector('#content').innerText)")
              and "5.0" in text(shop) and "Great coffee, fast" in text(shop), text(shop)[-700:])
        shop.wait_for_timeout(2800); shop.locator(".sl-card").scroll_into_view_if_needed(); shop.screenshot(path=str(out / "9-seller-profile-rated.png"))
        # ---- 5) Anna's History: the item first, rated, «Change rating»
        anna.evaluate("go('history')")
        check("History row «Coffee · Paid to … · rated»", wait(anna, "/Coffee/.test(document.querySelector('#content').innerText)") and re.search(r"Paid to .*· rated", text(anna)), text(anna)[:500])
        anna.click(".hs-line:has-text('Coffee')")
        check("the opened row offers «Change rating» and says what was paid for", wait(anna, "document.querySelector('[data-sl-rate]')") and "Change rating" in text(anna) and "Paid for: «Coffee»" in text(anna), text(anna)[:800])
        anna.screenshot(path=str(out / "10-history-rated.png"))
        # ---- 6) Find by @name: the badge with the rating and Pay
        anna.evaluate("go('addcontact')")
        check("Add contact has «Find by @name»", wait(anna, "document.querySelector('#nk-q')"))
        anna.fill("#nk-q", NICK); anna.click("[data-nk-search]")
        check("the hit shows «Seller · 5.0 ★ · 1 rating» and Pay instead of Send", wait(anna, "document.querySelector('.nk-hit .sl-badge')") and "Seller · 5.0 ★ · 1 rating" in text(anna)
              and anna.locator("[data-sl-pay]").count() == 1 and anna.locator("[data-nk-send]").count() == 0, text(anna)[:600])
        anna.screenshot(path=str(out / "11-find-seller.png"))
        anna.click("[data-sl-pay]")
        check("Pay from the hit opens the sheet for a plain payment to the seller (no item, type the amount)",
              wait(anna, "document.querySelector('#sl-sheet .sl-pay .sb-fee b') && !/Checking/.test(document.querySelector('#sl-sheet .sb-fee b').innerText)")
              and "type the amount" in anna.inner_text("#sl-sheet") and "Seller · 5.0 ★ · 1 rating" in anna.inner_text("#sl-sheet .sl-who") and "1 rating from 1 buyer" in anna.inner_text("#sl-sheet") and "signed by" not in anna.inner_text("#sl-sheet"), anna.inner_text("#sl-sheet")[:500])
        anna.wait_for_timeout(600); anna.screenshot(path=str(out / "12-pay-sheet-by-name.png"))
        anna.evaluate("SL.close()")
        # ---- 7) a wrong code and a code of another wallet are refused in plain words, nothing paid
        anna.evaluate("go('send')"); anna.wait_for_timeout(300)
        anna.fill("#nk-q", link.replace("i=Coffee", "i=Tea")); anna.click("[data-nk-search]")
        check("a changed code: «The request is not signed by the seller · Nothing was paid»", wait(anna, "/not signed by the seller/.test((document.querySelector('#sl-sheet')||{}).innerText||'')") and "Nothing was paid" in anna.inner_text("#sl-sheet"), anna.inner_text("#sl-sheet")[:300])
        anna.wait_for_timeout(600); anna.screenshot(path=str(out / "13-tampered-code.png"))
        anna.evaluate("SL.close()")
        # ---- 8) off again: badge gone, rating stays
        shop.click("#sl-on")
        check("switch off: «Off · sell with a QR code…», the request row goes", wait(shop, "document.querySelector('#sl-on') && !document.querySelector('#sl-on.on') && !document.querySelector('[data-sl-req]')"), text(shop)[:400])
        t0 = time.time()
        while time.time() - t0 < 10 and ANNA.sellers.is_seller(SHOP.account.id):
            time.sleep(0.2)
        check("Anna's node: not a seller any more, the rating stays", not ANNA.sellers.is_seller(SHOP.account.id) and ANNA.sellers.summary(SHOP.account.id)["ratings"] == 1)
        anna.evaluate("go('receive')")
        check("Anna's Receive offers «Sell with BYTE» (her mode is off)", wait(anna, "document.querySelector('[data-sl-me]')") and "Sell with BYTE" in text(anna), text(anna)[:400])
        anna.screenshot(path=str(out / "14-receive-sell-with-byte.png"))
        check("no page errors on the Shop", not shop.errors, shop.errors[:3])
        check("no page errors on Anna", not anna.errors, anna.errors[:3])
        b.close()
finally:
    for n in nodes:
        n.running = False
print("ALL OK" if not bad else f"{bad} FAILED")
sys.exit(1 if bad else 0)
