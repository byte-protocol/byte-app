"""Fees flow back to the network (owner 1.1.2027 15:54, task a9ed): pictures and checks of where the app shows it, against a
REAL mesh node, headless, silent, no mouse capture. The node settles two rounds of the rule the way rounds.py tells the app
(event «round» with roles, fee_roles, issuance, fees and fee_from) and its `earn` block carries a fee part; checked:
History's reward row says «… from network fees», the opened row «New BYTE» / «From network fees» and «Name fees shared
with everyone»; the Relay page's Details split the same way; the Explorer's round list names the fee pot and the
round sheet lists New BYTE, Fee pot and Where from (the names behind it).

python tools/feeshare_shots.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh with rounds._fee_from)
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


M = Node(cfg("PearlF9", free_port()))
g = create_genesis("BYTE-Fee-Share-UI", [[M.account.id, 1_300_000]])        # 13,000.00 BYTE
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
    M.rounds.start = int(time.time()) - 7200   # the lab network «runs» (History hides rows from before the network's start)
    rel, stk = 96 * 10 ** 6, 24 * 10 ** 6            # what the rule paid this device in round 41: relay and staking share
    frel, fstk = 18 * 10 ** 6, 45 * 10 ** 5          # of which from the fee pot (name fees of others)
    src = {"claims": 2, "renewals": 1, "names": [{"name": "@gartenhaus", "op": "claim", "amount": str(30 * 10 ** 6)},
                                                  {"name": "@wanderer", "op": "claim", "amount": str(12 * 10 ** 6)},
                                                  {"name": "bakery.byte", "op": "renew", "amount": str(8 * 10 ** 6)}], "other": "0"}
    M.event("round", "Round 40 settled (certified): 3 relay(s) on the closing list, 4 reward receipt(s), 1.2 kB BYTE paid by the rule",
            round=40, receipts=4, amount=80 * 10 ** 6, amount_text=str(80 * 10 ** 6), relays=3, roles={"relay": str(80 * 10 ** 6)},
            fee_roles={}, issuance=str(300 * 10 ** 6), fees="0", how="certified", digest="ab" * 32)
    time.sleep(1.1)   # History keys a row by the event's second
    M.event("round", "Round 41 settled (certified): 3 relay(s) on the closing list, 5 reward receipt(s), 1.7 kB BYTE paid by the rule",
            round=41, receipts=5, amount=rel + stk, amount_text=str(rel + stk), relays=3, roles={"relay": str(rel), "confirm": str(stk)},
            fee_roles={"relay": str(frel), "confirm": str(fstk)}, issuance=str(300 * 10 ** 6), fees=str(50 * 10 ** 6), how="certified",
            digest="cd" * 32, fee_from=src)
    per = {"reward": {"total": str(80 * 10 ** 6 + rel), "today": str(80 * 10 ** 6 + rel), "week": str(80 * 10 ** 6 + rel),
                      "fees": {"total": str(frel), "today": str(frel), "week": str(frel)}},
           "stake": {"total": str(stk), "today": str(stk), "week": str(stk), "fees": {"total": str(fstk), "today": str(fstk), "week": str(fstk)}}}
    M.earn_state = lambda: M.earn.state(0, per)
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 390, "height": 900}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); pg.errors = []
        pg.on("pageerror", lambda e: pg.errors.append(str(e)))
        pg.expose_function("pyMesh", mesh)
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
        pg.evaluate("() => { S.settings.setUp = true; localStorage.setItem('byte.cn.relayAsked', '1'); }")
        pg.evaluate("go('history')"); pg.wait_for_timeout(1500)
        ok = wait(pg, "document.querySelector('#content').innerText.includes('from network fees')")
        t = pg.inner_text("#content")
        check("History: the reward row says «… from network fees»", ok, t[:900])
        pg.screenshot(path=str(out / "1-history-rows.png"))
        row = pg.query_selector("[data-hs-key^='reward']") or pg.query_selector("[data-hs-key]")
        if row:
            row.click(); pg.wait_for_timeout(500)
        t = pg.inner_text("#content")
        check("History opened: New BYTE · From network fees · Name fees shared with everyone",
              "New BYTE" in t and "From network fees" in t and "Name fees shared with everyone" in t, t[:1500])
        el = pg.query_selector(".hs-detail")
        if el:
            el.scroll_into_view_if_needed(); pg.wait_for_timeout(300)
        pg.screenshot(path=str(out / "2-history-opened.png"))
        pg.evaluate("go('relay')"); pg.wait_for_timeout(800)
        if pg.query_selector("[data-cn-earndet]"):   # 0.107: the sources sit behind «Details» on the Relay page
            pg.click("[data-cn-earndet]"); pg.wait_for_timeout(500)
        ok = wait(pg, "document.querySelector('.er-split')", 8000)
        box = pg.query_selector(".hm-earn") or pg.query_selector(".er-card")
        t = box.inner_text() if box else pg.inner_text("#content")
        check("Relay › Details: Relay reward apart in New BYTE and From network fees", ok and "New BYTE" in t and "From network fees" in t, t[:800])
        if box:
            box.scroll_into_view_if_needed(); pg.wait_for_timeout(300)
            box.screenshot(path=str(out / "3-relay-earned-details.png"))
        pg.evaluate("go('explorer')"); pg.wait_for_timeout(1500)
        pg.click("[data-xp-tab='events']"); pg.wait_for_timeout(500)
        if pg.query_selector("[data-xp-rounds='1']"):
            pg.click("[data-xp-rounds='1']"); pg.wait_for_timeout(500)
        t = pg.inner_text("#content")
        check("Explorer rounds: the round with fees names its fee pot", "fees shared" in t, t[:800])
        pg.screenshot(path=str(out / "4-explorer-rounds.png"))
        rows = pg.query_selector_all("[data-xp-ev]")
        hit = [r for r in rows if "Round 41" in r.inner_text()]
        if hit:
            hit[0].click(); pg.wait_for_timeout(600)
        s = pg.inner_text("#xp-sheet") if pg.query_selector("#xp-sheet") else ""
        check("Explorer round sheet: New BYTE, Fee pot, Where from with the names", "New BYTE" in s and "Fee pot" in s and "Where from" in s
              and "2 names bought" in s and "@gartenhaus" in s and "bakery.byte" in s, s)
        pg.screenshot(path=str(out / "5-explorer-round-sheet.png"))
        check("no script errors", not pg.errors, pg.errors)
        b.close()
finally:
    srv.shutdown(); M.running = False
print("FAILED" if bad else "ALL OK", bad)
sys.exit(1 if bad else 0)
