"""Surfing in the app (task f6a4, owner 16.12.2026 17:23): the Browse page (ui/finder.js, ui/app.js loadPage) against REAL
mesh nodes, headless, silent, no mouse capture. Measures what the owner felt in the app itself:

    User -wifi- Relay -wifi- Gateway (shares its internet, real pages)
                  |
                Search (runs a search under @bytesearch that nobody holds: like the network of 16.12.)

- «Search with» opens (click -> sheet visible), Google is not offered;
- adding Bing and switching to it (click -> pill shows Bing), a web search through the gateway (Enter -> hits on screen);
- a page through the gateway (click on a hit -> page on screen), the waiting card while it comes;
- an address the gateway cannot reach: a short error with «Try again».

python tools/surf_test.py OUT_DIR [LABEL]   (BYTE_MESH_DIR = byte-mesh folder; BYTE_UI_DIR = ui folder, default ../ui)
Writes OUT_DIR/surf_LABEL.json with the times and screenshots surf_LABEL_*.png.
"""
import json, os, pathlib, sys, tempfile, threading, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = pathlib.Path(os.environ.get("BYTE_UI_DIR") or here.parent / "ui") / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server  # noqa: E402
from mesh.balance import create_genesis  # noqa: E402

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
label = sys.argv[2] if len(sys.argv) > 2 else "run"
tmp = tempfile.mkdtemp()
off = {"on": False, "allowed": ["wifi", "lan"]}


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "66" * 32, "privacy": {"relays": 1}, "token": "t",
         "app_port": port, "price": 100, "markup": 0, "pause_relay": False, "contacts_only": False, "nearby": off,
         "crawler": {"first_s": 3600}, "settings": {"profile": "cheapest"}}
    c.update(kw)
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


P = 18760
gw = Node(cfg("Gateway", P, exit={"active": True, "markup": 0, "free": False}, listen=[{"host": "127.0.0.1", "port": P + 1, "kind": "wifi"}]))
relay = Node(cfg("Relay", P + 2, connect=[{"host": "127.0.0.1", "port": P + 1, "kind": "wifi"}], listen=[{"host": "127.0.0.1", "port": P + 3, "kind": "wifi"}]))
search = Node(cfg("Search", P + 4, connect=[{"host": "127.0.0.1", "port": P + 3, "kind": "wifi"}], search_service={"on": True, "title": "ByteSearch"}))
user = Node(cfg("User", P + 6, connect=[{"host": "127.0.0.1", "port": P + 3, "kind": "wifi"}]))
nodes = [gw, relay, search, user]
g = create_genesis("BYTE-surf-f6a4", [[x.account.id, 50_000_000_000] for x in nodes])
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
srv = app_server(user)
threading.Thread(target=srv.serve_forever, daemon=True).start()
port = srv.server_address[1]
t0 = time.time()
while time.time() - t0 < 40 and not (len(user.topo) >= 4 and any(e["node"] == gw.signing_key.id for e in user.targets()["exits"])):
    time.sleep(0.3)


def mesh(path, body):
    """The app's call, forwarded to the real HTTP interface of the user's node (what the shell does)."""
    req = urllib.request.Request(f"http://127.0.0.1:{port}/api{path}", data=(body or "").encode() if body else None,
                                 headers={"X-Byte-Token": "t", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return r.read().decode()
    except urllib.error.HTTPError as e:
        return e.read().decode()


stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null,
meshAsync:(id,path,body)=>{fetch('http://127.0.0.1:PORT/api'+path,{method:body?'POST':'GET',headers:{'X-Byte-Token':'t','Content-Type':'application/json'},body:body||undefined})
  .then((r)=>r.text()).then((t)=>window.__mesh[id](t)).catch(()=>window.__mesh[id]('{"error":"no node"}'));}};""".replace("PORT", str(port))
# the page talks to the node itself (fetch): a Python callback would block Playwright while the gateway works, so the
# waiting card could never be seen from the test (task 10b2)
res = {"label": label, "t": time.strftime("%Y-%m-%d %H:%M:%S")}
bad = 0


def check(name, cond, info=""):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name, "" if cond else info)
    res.setdefault("checks", []).append([name, bool(cond)])


def timed(pg, name, action, until, limit=60000):
    t = time.time()
    action()
    try:
        pg.wait_for_function(until, timeout=limit)
        res[name] = round(time.time() - t, 2)
    except Exception:   # noqa: BLE001
        res[name] = None
    print(f"     {name}: {res[name]} s")
    return res[name]


try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio", "--disable-web-security"])   # file:// page -> 127.0.0.1 node
        c = b.new_context(viewport={"width": 390, "height": 800}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
        # a full page sits in the sealed frame (#web-frame, task gp7-browse), reader mode and errors in the card itself
        pg.evaluate("window.pageText = () => { const f = document.querySelector('#web-frame'); const d = f && f.contentDocument; return (d && d.body ? d.body.innerText : '') + ((document.querySelector('#page-frame') || {}).innerText || '') }")
        pg.evaluate("S.back=[]; go('mesh',{noHistory:true})"); pg.wait_for_timeout(6000)   # Browse open, the list loaded once

        # 1. «Search with» opens
        timed(pg, "sheet_open_s", lambda: pg.click("#fd-eng"),
              "() => { const s = document.querySelector('#fd-sheet.in'); return s && /Search with/.test(s.innerText) }")
        pg.wait_for_timeout(600)
        sheet = pg.inner_text("#fd-sheet") if pg.locator("#fd-sheet").count() else ""
        check("Google not offered", "Google" not in sheet, sheet)
        check("Bing and DuckDuckGo offered", "Bing" in sheet and "DuckDuckGo" in sheet, sheet)
        check("Mojeek not offered (captcha)", "Mojeek" not in sheet, sheet)
        pg.screenshot(path=str(out / f"surf_{label}_1_sheet.png"))

        # 2. add Bing (it becomes the search)
        timed(pg, "switch_bing_s", lambda: pg.click("[data-add=bing]"),
              "() => FD.engine().name === 'Bing' && !document.querySelector('#fd-sheet')")   # the pill shows only the icon on a phone
        # 3. a web search through the gateway
        pg.click("#fd-q"); pg.fill("#fd-q", "zermatt wetter")
        pg.wait_for_timeout(300)
        timed(pg, "search_bing_s", lambda: pg.keyboard.press("Enter"),
              "() => FD.res && FD.resQ === 'zermatt wetter' && !FD.busy && FD.res.engine && FD.res.engine.id === 'bing'")
        pg.wait_for_timeout(300)
        res["bing_hits"] = pg.locator(".fd-hit").count()
        check("Bing gives hits", res["bing_hits"] >= 5, pg.inner_text("#fd-res")[:300])
        pg.screenshot(path=str(out / f"surf_{label}_2_bing.png"))

        # 4. switch back to DuckDuckGo (add) and search
        pg.click("#fd-eng"); pg.wait_for_timeout(400)
        timed(pg, "switch_ddg_s", lambda: pg.click("[data-add=duckduckgo]"),
              "() => FD.engine().name === 'DuckDuckGo' && !document.querySelector('#fd-sheet')")
        pg.wait_for_function("() => FD.res && FD.resQ === 'zermatt wetter' && !FD.busy && FD.res.engine && FD.res.engine.id === 'duckduckgo'", timeout=60000)
        res["ddg_hits"] = pg.locator(".fd-hit").count()
        check("DuckDuckGo gives hits", res["ddg_hits"] >= 5)

        # 5. a page through the gateway: the first Wikipedia hit, else the first hit
        hit = pg.locator(".fd-hit", has_text="wikipedia").first if pg.locator(".fd-hit", has_text="wikipedia").count() else pg.locator(".fd-hit").first
        res["page_url"] = hit.locator(".fd-url").inner_text()
        t = time.time()
        hit.click()
        pg.wait_for_timeout(250)
        pg.screenshot(path=str(out / f"surf_{label}_3_loading.png"))
        res["waiting_card"] = pg.locator(".pl-wait").count() > 0
        ok_cost = pg.locator("#yes-load").count() > 0
        if ok_cost:   # the cost question (asked once per gateway since f6a4, before every page before)
            pg.screenshot(path=str(out / f"surf_{label}_3a_cost.png"))
            t1 = time.time()
            pg.click("#yes-load")
            try:   # the waiting card must be there at once, before the gateway answers
                pg.wait_for_function("() => document.querySelector('.pl-wait')", timeout=5000)
                res["waiting_card"] = True
                res["waiting_card_after_s"] = round(time.time() - t1, 2)
            except Exception:   # noqa: BLE001
                res["waiting_card"] = False
                res["waiting_card_frame"] = (pg.inner_html("#page-frame") or "")[:300]
            pg.screenshot(path=str(out / f"surf_{label}_3_loading.png"))
        check("waiting card while the page comes", res["waiting_card"])
        try:
            pg.wait_for_function("() => { const f = document.querySelector('#page-frame'); return f && !f.querySelector('.pl-wait, .center .spin') && pageText().length > 200 || /not reachable|Not enough|did not answer|too big/i.test(f ? f.innerText : '') }", timeout=90000)
            res["page_s"] = round(time.time() - t, 2)
        except Exception:   # noqa: BLE001
            res["page_s"] = None
        res["page_cost_question"] = ok_cost
        res["page_chars"] = pg.evaluate("pageText().length")
        print(f"     page_s: {res['page_s']} ({res['page_url']}, {res['page_chars']} chars, cost question {ok_cost})")
        check("page on screen", res["page_chars"] > 200, pg.evaluate("pageText().slice(0, 300)"))
        pg.screenshot(path=str(out / f"surf_{label}_4_page.png"))

        # 6. a second page: no cost question any more (same gateway)
        pg.evaluate("loadPage('https://en.wikipedia.org/wiki/Matterhorn')")
        pg.wait_for_timeout(500)
        res["second_page_cost_question"] = pg.locator("#yes-load").count() > 0
        if res["second_page_cost_question"]:
            pg.click("#yes-load")
        pg.wait_for_function("() => { const f = document.querySelector('#page-frame'); return f && !f.querySelector('.pl-wait, .center .spin') && pageText().length > 200 }", timeout=90000)

        # 7. an address the gateway cannot reach: short error, «Try again»
        pg.evaluate("loadPage('https://no-such-host-f6a4.invalid/')")
        pg.wait_for_timeout(500)
        if pg.locator("#yes-load").count():
            pg.click("#yes-load")
        pg.wait_for_function("() => { const f = document.querySelector('#page-frame'); return f && !f.querySelector('.pl-wait, .center .spin') }", timeout=90000)
        pg.wait_for_timeout(300)
        res["error_text"] = pg.inner_text("#page-frame")[:200]
        res["error_retry"] = pg.locator("#pl-retry").count() > 0
        check("error is short, with Try again", res["error_retry"] and "urlopen" not in res["error_text"] and "Errno" not in res["error_text"], res["error_text"])
        pg.screenshot(path=str(out / f"surf_{label}_5_error.png"))
        res["js_errors"] = errors[:5]
        check("no script errors", not errors, errors[:3])
        b.close()
finally:
    (out / f"surf_{label}.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: v for k, v in res.items() if k != "checks"}, ensure_ascii=False))
    for x in nodes:
        x.running = False
        for l in list(x.links.values()):
            l.close()
    os._exit(1 if bad else 0)
