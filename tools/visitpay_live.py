"""«Visitors get paid» (ui/visitpay.js + byte-mesh mesh/visitpay.py, task 2b3b) with two REAL lab nodes and the real app,
headless, silent, no mouse capture, no radios (lab genesis, loopback only).

Owner hosts a site and in Publish picks «Visitors get paid» (amount per visit, budget, Save). Visitor opens the site: the line
«This site pays you X BYTE for visiting» stands above it before it loads, then the reward arrives as a normal receipt. A
second open the same day pays nothing. Balances before/after and the History rows of both sides, screenshots of each step.

python tools/visitpay_live.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, os, pathlib, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server  # noqa: E402
from mesh.balance import create_genesis  # noqa: E402
from mesh import units  # noqa: E402

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp(prefix="byte-visitpay-live-")
JOIN = os.urandom(32).hex()   # a node of another run is refused at the handshake
INDEX = """<!doctype html><html><head><meta charset="utf-8"><title>Garden World</title>
<meta name="description" content="Tomatoes and compost"></head><body style="font-family:sans-serif;padding:24px">
<h1 id="h">Garden World</h1><p>Tomatoes, compost and raised beds.</p></body></html>"""


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": JOIN,
         "privacy": {"relays": 0}, "token": "t", "app_port": port, "price": 0, "lab_loopback": True,
         "settings": {"profile": "cheapest"}, "nearby": {"on": False, "allowed": ["wifi", "lan"]}, "crawler": {"first_s": 3600}}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))   # never the PC's radios
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


units.configure(units.DECIMALS_NEW, units.SUPPLY_2_80)
B1 = units.UNITS_PER_BYTE
import socket  # noqa: E402


def free_port():
    with socket.socket() as k:
        k.bind(("127.0.0.1", 0)); return k.getsockname()[1]


LP = free_port()
A = Node(cfg("Owner", free_port(), listen=[{"host": "127.0.0.1", "port": LP, "kind": "wifi"}]))
V = Node(cfg("Visitor", free_port(), connect=[{"host": "127.0.0.1", "port": LP, "kind": "wifi"}]))
nodes = [A, V]
g = create_genesis("BYTE-visitpay-live | units:8", [[x.account.id, 1000 * B1] for x in nodes])
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
srv = {}
for n in nodes:
    s = app_server(n); threading.Thread(target=s.serve_forever, daemon=True).start(); srv[n.name] = s
t0 = time.time()
while time.time() - t0 < 30 and not (A.signing_key.id in V.topo and V.signing_key.id in A.topo):
    time.sleep(0.3)

site = os.path.join(tmp, "site"); os.makedirs(site)
open(os.path.join(site, "index.html"), "w", encoding="utf-8").write(INDEX)
SID = A.shares.create([os.path.join(site, "index.html")], "Garden World", "Tomatoes and compost", rights=True, topics=["site"])["id"]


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
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null,
meshAsync:(id,path,body)=>{window.pyMesh(path,body).then((t)=>window.__mesh[id](t));}};"""
bad = 0
report = {"sid": SID[:16]}


def check(name, cond, info=""):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name, info if not cond else "")


def wait(pg, js, ms=20000):
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception:
        return False


def bal(n):
    return units.fmt(n.ledger.balance())


try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])

        def page(name, w=390, h=844):
            c = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=True, has_touch=True)
            c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
            c.add_init_script(stub)
            pg = c.new_page(); pg.errors = []
            pg.on("pageerror", lambda e: pg.errors.append(str(e)))
            pg.expose_function("pyMesh", bridge(name))
            pg.goto(ui.as_uri()); pg.wait_for_timeout(1800)
            return pg

        a = page("Owner")
        a.evaluate("S.back=[]; go('hosting',{noHistory:true})")
        check("Publish: three choices", wait(a, "[...document.querySelectorAll('[data-vp-mode]')].map(x=>x.textContent).join('|')==='Free|Visitors pay|Visitors get paid'"),
              a.evaluate("[...document.querySelectorAll('[data-vp-mode]')].map(x=>x.textContent).join('|')"))
        check("«Visitors get paid» can be chosen (node knows it)", wait(a, "!document.querySelector('[data-vp-mode=paid]').disabled", 8000))
        a.click("[data-vp-mode=paid]")
        check("amount and budget fields", wait(a, "!!document.querySelector('#vp-amount') && !!document.querySelector('#vp-budget')"))
        a.fill("#vp-amount", "5"); a.fill("#vp-budget", "50")
        a.locator(".vp-choice").scroll_into_view_if_needed()
        a.wait_for_timeout(300)
        report["line"] = a.inner_text("#vp-line")
        a.screenshot(path=str(out / "1-owner-publish-visitors-get-paid.png"))
        a.click("#vp-save")
        check("saved on the node", wait(a, "VP.info && VP.info.amount > 0", 10000) and A.visitpay.view()["amount"] == 5 * B1 and A.visitpay.view()["budget"] == 50 * B1, json.dumps(A.visitpay.view()))
        check("pages free while visitors get paid", A.host_rate() == 0, str(A.cfg.get("host")))
        a.wait_for_timeout(500)
        a.locator(".vp-choice").scroll_into_view_if_needed()
        a.screenshot(path=str(out / "2-owner-saved.png"))
        report["owner_status_line"] = a.evaluate("VP.statusLine()")

        t0 = time.time()
        while time.time() - t0 < 30 and not (SID in V.shares.store.items and V.visitpay.check(SID).get("pays")):
            time.sleep(0.5)
        check("the visitor's node knows the site and its reward", V.visitpay.check(SID).get("pays"), json.dumps(V.visitpay.check(SID)))
        report["before"] = {"owner": bal(A), "visitor": bal(V)}
        o0, v0 = A.ledger.balance(), V.ledger.balance()

        m = page("Visitor")
        # hold the site back a moment so the line can be seen before anything of the site is shown
        m.evaluate("window._view = SITE.view; SITE.view = async (id) => { await new Promise(r => setTimeout(r, 1500)); return window._view(id); }; void 0")
        m.evaluate(f"SITE.open('{SID}', 'index.html', null)")
        check("«This site pays you 5.00 BYTE for visiting» before the site loads",
              wait(m, "(document.querySelector('#vp-banner')||{}).textContent==='This site pays you 5.00 BYTE for visiting' && document.querySelector('#page-frame').classList.contains('site-loading')", 8000),
              m.evaluate("(document.querySelector('#vp-banner')||{}).textContent"))
        m.screenshot(path=str(out / "3-visitor-before-load.png"))
        f = m.frame_locator("#site-frame")
        check("the site is shown", f.locator("#h").inner_text(timeout=30000) == "Garden World")
        check("the line turns «on their way»", wait(m, "/on their way to you/.test((document.querySelector('#vp-banner')||{}).textContent)", 15000),
              m.evaluate("(document.querySelector('#vp-banner')||{}).textContent"))
        m.wait_for_timeout(300)
        m.screenshot(path=str(out / "4-visitor-site-shown.png"))
        t0 = time.time()
        while time.time() - t0 < 20 and V.ledger.balance() != v0 + 5 * B1:
            time.sleep(0.3)
        check("visitor +5 BYTE", V.ledger.balance() == v0 + 5 * B1, f"{units.fmt(V.ledger.balance() - v0)}")
        check("owner -5 BYTE (plus nothing else)", A.ledger.balance() <= o0 - 5 * B1, f"{units.fmt(o0 - A.ledger.balance())}")
        report["after"] = {"owner": bal(A), "visitor": bal(V)}
        report["owner_log"] = A.visitpay.view()["log"]
        report["owner_events"] = [e["text"] for e in A.events if e["type"] in ("sent", "visit_pay")][-3:]
        report["visitor_events"] = [e["text"] for e in V.events if e["type"] == "received"][-2:]

        # the same day again: nothing more
        m.evaluate("SITE.view = window._view; VP.banner = {}; FD.leave && FD.leave()")
        m.wait_for_timeout(300)
        m.evaluate(f"SITE.open('{SID}', 'index.html', null)")
        check("second visit the same day: no second reward", wait(m, "/on their way|today/.test((document.querySelector('#vp-banner')||{}).textContent)", 15000))
        m.wait_for_timeout(2500)
        check("balance unchanged after the second visit", V.ledger.balance() == v0 + 5 * B1)
        report["second_banner"] = m.evaluate("(document.querySelector('#vp-banner')||{}).textContent")

        # History of both sides
        for pg, n in ((m, "visitor"), (a, "owner")):
            pg.evaluate("S.back=[]; go('history',{noHistory:true})")
            wait(pg, "/visit/i.test((document.querySelector('#content')||{}).innerText||'')", 15000)
            pg.wait_for_timeout(600)
            report[f"history_{n}"] = [l for l in pg.inner_text("#content").split("\n") if "visit" in l.lower()][:4]
            pg.screenshot(path=str(out / f"5-history-{n}.png"))
        check("visitor History: «Paid for visiting Garden World»", any("Paid for visiting Garden World" in l for l in report["history_visitor"]), json.dumps(report["history_visitor"]))
        check("owner History: «Paid a visitor of Garden World»", any("Paid a visitor of Garden World" in l for l in report["history_owner"]), json.dumps(report["history_owner"]))
        a.evaluate("S.back=[]; go('hosting',{noHistory:true})"); a.wait_for_timeout(1200)
        a.evaluate("VP.load().then(()=>draw(true))"); a.wait_for_timeout(800)
        a.locator(".vp-choice").scroll_into_view_if_needed(); a.wait_for_timeout(300)
        report["owner_status_after"] = a.evaluate("VP.statusLine()")
        a.screenshot(path=str(out / "6-owner-after-one-visit.png"))
        for pg, n in ((a, "owner"), (m, "visitor")):
            check(f"no script errors {n}", not pg.errors, "; ".join(pg.errors[:3]))
        b.close()
finally:
    for x in nodes:
        x.running = False
        for l in list(x.links.values()):
            l.close()
    for s in srv.values():
        s.shutdown()
json.dump(report, open(out / "report.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
print(json.dumps(report, ensure_ascii=False, indent=1))
print("FAILED:", bad)
sys.exit(1 if bad else 0)
