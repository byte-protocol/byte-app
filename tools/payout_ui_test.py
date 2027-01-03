"""Where your BYTE come from (top of History since 0.65) and Staking (Wallet card since 0.65; ui/payout.js, ui/stake.js; the owner
15.12.2026 20:43 task fe48, 16.12.2026 11:08-11:12 task 27a7) against a
REAL mesh node, headless, silent, no mouse capture.

One node «the owner» with genesis money; its counters get the numbers of a relaying day (earned, paid to it, gifts, paid for
relaying, sent: written into node.counters like the node counts them, in units); then it locks a real stake
(Ledger.stake over /api/stake). Checked: the source rows show exactly those amounts (short form, full value on a tap),
rows that are 0 stay away, the balance and the locked stake are named, the round reward card shows 20 % / 80 %, the own
stake and «not paid out in this test network yet»; before staking it offers «Stake», which leads to the Wallet.

python tools/payout_ui_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, os, pathlib, socket, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server
from mesh.balance import create_genesis

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0)); return s.getsockname()[1]


def cfg(name, port):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "5a" * 32, "token": "t", "app_port": port,
         "price": 0, "pause_relay": False, "settings": {"profile": "cheapest"}, "nearby": {"on": False, "allowed": ["wifi"]},
         "crawler": {"first_s": 3600}, "lab_names": False}
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))   # never the PC hotspot
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


M = Node(cfg("Alice", free_port()))
g = create_genesis("BYTE-Payout-UI", [[M.account.id, 1_300_000]])        # 13,000.00 BYTE
M.set_genesis(g); M.online = True; M.start()
srv = app_server(M); threading.Thread(target=srv.serve_forever, daemon=True).start()
port = srv.server_address[1]


def mesh(path, body):
    req = urllib.request.Request(f"http://127.0.0.1:{port}/api{path}", data=(body or "").encode() if body else None,
                                 headers={"X-Byte-Token": "t", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return r.read().decode()
    except urllib.error.HTTPError as e:
        return e.read().decode()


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


try:
    # a relaying day, as the node counts it (units, 1 BYTE = 100): 6,600 earned relaying, 4,000 paid to it, 0 gifts,
    # 150.25 paid for its own relaying, 450 sent
    M.counters.update(earned=660_000, payments_in=400_000, gifted_in=0, paid=15_025, payments_out=45_000, gifted_out=0)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 390, "height": 1400}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); pg.errors = []
        pg.on("pageerror", lambda e: pg.errors.append(str(e)))
        pg.expose_function("pyMesh", mesh)
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
        pg.evaluate("() => { S.settings.setUp = true; localStorage.setItem('byte.cn.relayAsked', '1'); }")
        # 0.65 (owner 16.12.2026 11:08-11:12, task 27a7): the Relay page carries no staking and no round card any more;
        # where your balance comes from is the top of History, staking is a card in the Wallet only
        pg.evaluate("go('relay')"); pg.wait_for_timeout(800)
        rt = pg.inner_text("#content")
        check("Relay page: no staking, no round card", pg.query_selector(".po-src, .po-round") is None and "Stake" not in rt and "stake" not in rt, rt[:600])
        pg.evaluate("go('history')"); pg.wait_for_timeout(300); pg.click("[data-f=stats]")   # five tabs (1.1.2027): it heads History › Stats
        check("History › Stats starts with «Where your balance comes from»", wait(pg, "document.querySelector('.hs-origins')"), pg.inner_text("#content")[:400])
        txt = pg.inner_text(".hs-origins")
        for what, amount in (("Relay fees", "+6.6 kB"), ("Received", "+4 kB"), ("Paid to relays", "−150.25 B"), ("Sent", "−450 B")):
            check(f"row {what} {amount}", what in txt and amount in txt, txt)
        check("a row that is 0 stays away (round reward on a developer block)", "Round reward" not in txt, txt)
        check("balance named", "Balance now" in txt)
        pg.wait_for_timeout(400)
        pg.screenshot(path=str(out / "1-history-origins.png"), full_page=True)
        pg.click(".hs-origins .po-num.in")
        check("tap on a number: exact value", wait(pg, "document.querySelector('.hs-origins').innerText.includes('6,600.00 BYTE')", 5000), pg.inner_text(".hs-origins"))
        pg.evaluate("go('start')")
        check("Wallet: one balance, no Purse/Account", wait(pg, "document.querySelector('#wallet-sum')") and pg.query_selector(".wallets, [data-drag]") is None)
        pg.evaluate("localStorage.setItem('byte.earn.seg','stake'); go('earn')")   # five tabs (1.1.2027): the stake card is Earn › Staking
        check("Earn › Staking: staking card", wait(pg, "document.querySelector('.stake-card')"), pg.inner_text("#content")[:500])
        st = pg.inner_text(".stake-card")
        check("staking card: locked, how it works", "Locked" in st and "20 %" in st and "21 days" in st, st)   # 0.107: one number, one calm line
        check("not staking: amounts to lock offered", pg.query_selector(".stake-card [data-stake-pct]") is not None, st)   # 0.69: share chips + − / + instead of fixed amounts
        r = json.loads(mesh("/stake", json.dumps({"amount": 300_000})))
        check("stake locked over /api/stake", not r.get("error"), r)
        pg.evaluate("go('history')"); pg.wait_for_timeout(600); pg.evaluate("go('earn')")
        check("stake shows in the stake card (Earn › Staking)", wait(pg, "document.querySelector('.stake-card') && document.querySelector('.stk-nums') && document.querySelector('.stk-nums').innerText.includes('3 kB')"),
              pg.inner_text(".stake-card") if pg.query_selector(".stake-card") else "")
        check("Unlock offered while staking", pg.query_selector(".stake-card [data-stake-unlock]") is not None, pg.inner_text(".stake-card"))
        pg.wait_for_timeout(600)
        pg.screenshot(path=str(out / "2-wallet-staking.png"), full_page=True)
        check("no script errors", not pg.errors, pg.errors)
        b.close()
finally:
    srv.shutdown(); M.running = False
print("FAILED" if bad else "ALL OK", bad)
sys.exit(1 if bad else 0)
