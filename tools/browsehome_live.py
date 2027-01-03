"""The Browse start page (ui/browsehome.js + byte-mesh mesh/paidvisits.py, task 2b3b W7) with two REAL lab nodes and the real
app, headless, silent, no mouse capture, no radios (own lab genesis, loopback only).

1. Nothing published yet: Browse shows «No sites yet» and «Publish the first one» (the button opens Publish).
2. Host publishes two real sites, Visitor pays one visit of «Garden World» over the paid way (node.site_fetch): Browse
   shows «Popular in BYTE» with Garden World (1 paid visit) and «New in BYTE» with the other site.
Screenshots at 390 and 360 px of both states.

python tools/browsehome_live.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, os, pathlib, shutil, socket, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server  # noqa: E402
from mesh.balance import create_genesis  # noqa: E402
from mesh import paidvisits, units  # noqa: E402

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
prefix = sys.argv[2] if len(sys.argv) > 2 else "browse-"
tmp = tempfile.mkdtemp(prefix="byte-browsehome-live-")
JOIN = os.urandom(32).hex()   # a node of another run is refused at the handshake
SITES = [("Garden World", "Tomatoes, compost and raised beds for small gardens."),
         ("Bakery Corner", "Fresh bread every morning, recipes and opening hours.")]


def free_port():
    with socket.socket() as k:
        k.bind(("127.0.0.1", 0)); return k.getsockname()[1]


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": JOIN,
         "privacy": {"relays": 0}, "token": "t", "app_port": port, "price": 0, "lab_loopback": True,
         "settings": {"profile": "cheapest"}, "nearby": {"on": False, "allowed": ["wifi", "lan"]}, "crawler": {"first_s": 3600}}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))   # never the PC's radios
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


units.configure(units.DECIMALS_NEW, units.SUPPLY_2_80)
LP = free_port()
H = Node(cfg("Host", free_port(), listen=[{"host": "127.0.0.1", "port": LP, "kind": "wifi"}]))
V = Node(cfg("Visitor", free_port(), connect=[{"host": "127.0.0.1", "port": LP, "kind": "wifi"}]))
nodes = [H, V]
g = create_genesis("BYTE-browsehome-live | units:8", [[x.account.id, 100000 * units.UNITS_PER_BYTE] for x in nodes])   # the visitor price is 1 BYTE per byte: a page costs a few thousand
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
srv = {}
for n in nodes:
    s = app_server(n); threading.Thread(target=s.serve_forever, daemon=True).start(); srv[n.name] = s
t0 = time.time()
while time.time() - t0 < 30 and not (H.signing_key.id in V.topo and V.signing_key.id in H.topo):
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
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null,
meshAsync:(id,path,body)=>{window.pyMesh(path,body).then((t)=>window.__mesh[id](t));}};"""
bad = 0
report = {}


def check(name, cond, info=""):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name, info if not cond else "")


def wait(pg, js, ms=20000):
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception:
        return False


try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])

        def page(name, w):
            c = b.new_context(viewport={"width": w, "height": 800}, device_scale_factor=2, is_mobile=True, has_touch=True)
            c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
            c.add_init_script(stub)
            pg = c.new_page(); pg.errors = []
            pg.on("pageerror", lambda e: pg.errors.append(str(e)))
            pg.expose_function("pyMesh", bridge(name))
            pg.goto(ui.as_uri()); pg.wait_for_timeout(1800)
            pg.evaluate("S.back=[]; go('mesh',{noHistory:true})")
            return pg

        # 1. nothing published
        for w in (390, 360):
            m = page("Visitor", w)
            check(f"{w}: «No sites yet» + «Publish the first one»", wait(m, "!!document.querySelector('.bh-empty') && /Publish the first one/.test(document.querySelector('#bh-publish').textContent)"),
                  m.evaluate("(document.querySelector('#fd-res')||{}).innerText"))
            check(f"{w}: the field is the big start-page field", m.evaluate("!!document.querySelector('.fd-top.bh-top #fd-q')"))
            m.wait_for_timeout(400)
            m.screenshot(path=str(out / f"{prefix}empty-{w}.png"))
            check(f"{w}: no sideways scroll of the start page", m.evaluate("document.querySelector('.bh-empty').getBoundingClientRect().right <= innerWidth"))
            if w == 390:
                m.click("#bh-publish")
                check("the button opens Publish", wait(m, "S.page==='hosting'", 8000), m.evaluate("S.page"))
            check(f"{w}: no script errors", not m.errors, "; ".join(m.errors[:3]))
            m.context.close()

        # 2. two real sites, one paid visit
        sids = []
        for i, (title, desc) in enumerate(SITES):
            d = os.path.join(tmp, f"site{i}"); os.makedirs(d)
            open(os.path.join(d, "index.html"), "w", encoding="utf-8").write(
                f"<!doctype html><html><head><meta charset='utf-8'><title>{title}</title></head><body><h1 id='h'>{title}</h1><p>{desc}</p></body></html>")
            sids.append(H.shares.create([os.path.join(d, "index.html")], title, desc, rights=True, topics=["site"])["id"])
            time.sleep(1.1)   # the second site is the newer one
        t0 = time.time()
        while time.time() - t0 < 30 and not (all(s in V.shares.store.items for s in sids)
                                             and sids[0][:16] in ((V.topo.get(H.signing_key.id) or {}).get("host") or {}).get("sites", [])):
            time.sleep(0.5)
        check("the visitor's node knows both sites", all(s in V.shares.store.items for s in sids))
        check("the host charges visitors (a visit is paid)", H.host_rate() > 0, str(H.host_rate()))
        r = V.site_fetch(sids[0], "index.html")
        report["visit"] = r["stat"]
        check("one paid visit of Garden World", (r["stat"].get("cost") or 0) > 0, json.dumps(r["stat"]))
        report["home_visitor"] = {k: [(h["title"], h.get("visits")) for h in v] for k, v in paidvisits.home(V).items() if k in ("popular", "new")}
        report["home_host"] = {k: [(h["title"], h.get("visits")) for h in v] for k, v in paidvisits.home(H).items() if k in ("popular", "new")}
        for w in (390, 360):
            m = page("Visitor", w)
            check(f"{w}: Popular with Garden World (1 paid visit), New with Bakery Corner",
                  wait(m, "/Popular in BYTE[\\s\\S]*Garden World[\\s\\S]*1 paid visit[\\s\\S]*New in BYTE[\\s\\S]*Bakery Corner/.test((document.querySelector('#fd-res')||{}).innerText)"),
                  m.evaluate("(document.querySelector('#fd-res')||{}).innerText"))
            m.wait_for_timeout(400)
            m.screenshot(path=str(out / f"{prefix}sites-{w}.png"))
            check(f"{w}: rows fit the width", m.evaluate("[...document.querySelectorAll('.bh-sect')].every(e => e.getBoundingClientRect().right <= innerWidth)"))
            if w == 390:
                m.click("[data-bh='1']")   # Bakery Corner under New
                check("a row opens the site", wait(m, "S.page==='mesh' && !!(S.opt||{}).site", 10000), m.evaluate("JSON.stringify(Object.keys(S.opt||{}))"))
            check(f"{w}: no script errors", not m.errors, "; ".join(m.errors[:3]))
            m.context.close()
        b.close()
finally:
    for x in nodes:
        x.running = False
        for l in list(x.links.values()):
            l.close()
    for s in srv.values():
        s.shutdown()
    print(json.dumps(report, indent=1, default=str))
    shutil.rmtree(tmp, ignore_errors=True)
print("bad:", bad)
sys.exit(1 if bad else 0)
