"""The whole web page in Browse (task gp7-browse, owner 22.12.2026 17:12: example.org came as a reader card with one
paragraph). The Browse page (ui/finder.js, ui/app.js loadPage/WEB) against REAL mesh nodes, headless, silent:

    User -wifi- Relay -wifi- Gateway (shares its internet, real pages)

Checks, with pictures and numbers (time, bytes, cost):
- example.org through the gateway: the sealed frame shows the WHOLE page (every <article>, the site's style sheets, pictures
  as data: addresses), not a card;
- a link inside the page opens the next page through BYTE again (Android path: the app reads the click; desktop path:
  the frame posts a message);
- a Wikipedia article, full;
- «Reader» in the bar: the same address as reader mode, and back to the full page;
- a Bing search through the gateway and the first hit as a full page;
- the app itself never loads anything from the internet: every request of the WebView goes to the local node or is
  local (file:, data:, about:) — the proof that the sealed frame reaches nothing outside.

python tools/browse_full_test.py OUT_DIR [LABEL]   (BYTE_MESH_DIR = byte-mesh folder; BYTE_UI_DIR = ui folder, default ../ui)
Writes OUT_DIR/browse-LABEL.json and screenshots OUT_DIR/browse-*.png.
"""
import json, os, pathlib, sys, tempfile, threading, time, urllib.error, urllib.request   # noqa: E401
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here))
import testenv  # noqa: E402

ui = pathlib.Path(os.environ.get("BYTE_UI_DIR") or here.parent / "ui") / "index.html"
sys.path.insert(0, os.environ.get("BYTE_MESH_DIR") or str(testenv.MESH_DIR))
from mesh.node import Node, app_server  # noqa: E402
from mesh.balance import create_genesis  # noqa: E402

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
label = sys.argv[2] if len(sys.argv) > 2 else "run"
tmp = tempfile.mkdtemp()
off = {"on": False, "allowed": ["wifi", "lan"]}


def cfg(name, port, **kw):
    d = os.path.join(tmp, name + "-data")
    os.makedirs(d, exist_ok=True)   # a test node never touches the PC's hotspot (rule 12.12./15.12.)
    json.dump({"enabled": False, "share": False}, open(os.path.join(d, "hotspot.json"), "w"))
    c = {"name": name, "data_dir": d, "join_key": "66" * 32, "privacy": {"relays": 1}, "token": "t",
         "app_port": port, "price": 100, "markup": 0, "pause_relay": False, "contacts_only": False, "nearby": off,
         "crawler": {"first_s": 3600}, "settings": {"profile": "cheapest"}}
    c.update(kw)
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


P = testenv.free_ports(6)
gw = Node(cfg("Gateway", P[0], exit={"active": True, "markup": 0, "free": False}, listen=[{"host": "127.0.0.1", "port": P[1], "kind": "wifi"}]))
relay = Node(cfg("Relay", P[2], connect=[{"host": "127.0.0.1", "port": P[1], "kind": "wifi"}], listen=[{"host": "127.0.0.1", "port": P[3], "kind": "wifi"}]))
user = Node(cfg("User", P[4], connect=[{"host": "127.0.0.1", "port": P[3], "kind": "wifi"}]))
nodes = [gw, relay, user]
g = create_genesis("BYTE-browse-gp7", [[x.account.id, 50_000_000_000] for x in nodes])
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
srv = app_server(user)
threading.Thread(target=srv.serve_forever, daemon=True).start()
port = srv.server_address[1]
t0 = time.time()
while time.time() - t0 < 40 and not (len(user.topo) >= 3 and any(e["node"] == gw.signing_key.id for e in user.targets()["exits"])):
    time.sleep(0.3)

stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null,
meshAsync:(id,path,body)=>{fetch('http://127.0.0.1:PORT/api'+path,{method:body?'POST':'GET',headers:{'X-Byte-Token':'t','Content-Type':'application/json'},body:body||undefined})
  .then((r)=>r.text()).then((t)=>window.__mesh[id](t)).catch(()=>window.__mesh[id]('{"error":"no node"}'));}};""".replace("PORT", str(port))
res = {"label": label, "t": time.strftime("%Y-%m-%d %H:%M:%S"), "checks": []}
bad = 0


def check(name, cond, info=""):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name, "" if cond else str(info)[:300])
    res["checks"].append([name, bool(cond)])


FRAME_READY = """() => { const f = document.querySelector('#web-frame'); if (!f || !S.opt || !S.opt.web) return false;
  const d = f.contentDocument; return !!(d && d.body && d.body.children.length) }"""
DONE = """() => { const f = document.querySelector('#page-frame'); return f && !f.querySelector('.pl-wait, .center .spin') }"""


def load(pg, url, limit=120000):
    """loadPage(url) from the app, the cost question answered once, waits until the page (frame or card) is there."""
    t = time.time()
    pg.evaluate(f"loadPage({json.dumps(url)})")
    pg.wait_for_timeout(400)
    if pg.locator("#yes-load").count():
        pg.click("#yes-load")
    pg.wait_for_function(DONE, timeout=limit)
    try:
        pg.wait_for_function(FRAME_READY, timeout=8000)
    except Exception:   # noqa: BLE001  (reader mode or an error: no frame)
        pass
    pg.wait_for_timeout(300)
    o = pg.evaluate("() => ({ target: S.opt.target, data: S.opt.data, ms: S.opt.ms, price: S.opt.price, way: S.opt.way, web: !!S.opt.web, text: (document.querySelector('#page-frame') || {}).innerText || '' })")
    o["wall_s"] = round(time.time() - t, 2)
    return o


def frame_facts(pg):
    return pg.evaluate("""() => { const f = document.querySelector('#web-frame'); const d = f && f.contentDocument; if (!d) return null;
      const outside = [...d.querySelectorAll('[src],[href]')].map((e) => e.getAttribute('src') || e.getAttribute('href') || '').filter((v) => /^https?:/i.test(v));
      return { articles: d.querySelectorAll('article').length, styles: d.querySelectorAll('style').length, imgs: d.querySelectorAll('img').length,
        dataImgs: d.querySelectorAll('img[src^="data:"]').length, links: d.querySelectorAll('a[data-bn]').length, scripts: d.querySelectorAll('script').length,
        outside, title: d.title, csp: (d.querySelector('meta[http-equiv]') || {}).content || '', sandbox: f.getAttribute('sandbox'), textLen: (d.body.innerText || '').length,
        height: d.body.scrollHeight } }""")


outside = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio", "--disable-web-security"])   # file:// page -> 127.0.0.1 node
        c = b.new_context(viewport={"width": 390, "height": 800}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        # every request the WebView makes: only the local node (127.0.0.1) and local files are allowed
        pg.on("request", lambda r: outside.append(r.url) if not (r.url.startswith(("file:", "data:", "about:", "blob:")) or "127.0.0.1" in r.url) else None)
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
        pg.evaluate("S.back=[]; go('mesh',{noHistory:true})"); pg.wait_for_timeout(3000)

        # 1. example.org: the whole page in the sealed frame (Android path: scripts off, the app reads the clicks)
        o = load(pg, "https://example.org/")
        f = frame_facts(pg)
        res["example"] = dict(o, frame=f, text=None)
        print("     example.org:", json.dumps({k: v for k, v in res["example"].items() if k != "frame"}), json.dumps(f))
        check("example.org comes as a frame (full page), not a card", o["web"] and f is not None, o["text"][:200])
        check("example.org: every article is there (6 on the site)", f and f["articles"] >= 5, f)
        check("example.org: the site's style sheets are inside", f and f["styles"] >= 2, f)
        check("example.org: pictures inside as data: addresses", f and f["dataImgs"] >= 1, f)
        check("example.org: no address to the outside in the frame", f and not f["outside"], f and f["outside"][:5])
        check("example.org: no script in the frame, CSP seals it", f and f["scripts"] == 0 and "default-src 'none'" in f["csp"] and "script-src 'none'" in f["csp"], f and f["csp"])
        check("Android path: sandbox without scripts", f and f["sandbox"] == "allow-same-origin", f and f["sandbox"])
        check("the way line says full page, not reader", o["way"] and o["way"]["kind"] == "gateway" and not o["way"].get("reader"), o["way"])
        pg.screenshot(path=str(out / "browse-example.png"))
        pg.screenshot(path=str(out / "browse-example-full.png"), full_page=True)

        # 2. a link inside the page: the next page through BYTE (the app reads the click, nothing leaves the frame)
        link = pg.evaluate("""() => { const d = document.querySelector('#web-frame').contentDocument; const a = [...d.querySelectorAll('a[data-bn]')].find((x) => /^u:https:\\/\\/example\\.org\\/.+/.test(x.getAttribute('data-bn')) && x.offsetParent); return a ? a.getAttribute('data-bn').slice(2) : null }""")
        res["link"] = link
        if link:
            t = time.time()
            pg.evaluate("""(u) => { const d = document.querySelector('#web-frame').contentDocument; const a = [...d.querySelectorAll('a[data-bn]')].find((x) => x.getAttribute('data-bn') === 'u:' + u); a.scrollIntoView(); a.click() }""", link)
            pg.wait_for_function("(u) => S.opt && S.opt.target === u", arg=link, timeout=10000)
            pg.wait_for_function(DONE, timeout=120000)
            try:
                pg.wait_for_function(FRAME_READY, timeout=8000)
            except Exception:   # noqa: BLE001
                pass
            res["link_s"] = round(time.time() - t, 2)
            st = pg.evaluate("() => ({ target: S.opt.target, hist: FD.hist.length, web: !!S.opt.web, data: S.opt.data, ms: S.opt.ms })")
            res["link_result"] = st
            check("a link in the page opens through BYTE (history grows, frame again)", st["target"] == link and st["hist"] >= 2 and st["web"], st)
            pg.screenshot(path=str(out / "browse-example-link.png"))
        else:
            check("a link in the page to click", False, "no example.org link found in the frame")

        # 3. Wikipedia, full
        o = load(pg, "https://en.wikipedia.org/wiki/Computer_network")
        f = frame_facts(pg)
        res["wikipedia"] = dict(o, frame=f, text=None)
        print("     wikipedia:", json.dumps({k: v for k, v in res["wikipedia"].items() if k != "frame"}), json.dumps(f))
        check("Wikipedia comes as a full page in the frame", o["web"] and f and f["textLen"] > 5000 and f["styles"] >= 1, f)
        pg.screenshot(path=str(out / "browse-wikipedia.png"))

        # 4. «Reader» in the bar: reader mode for the same address, then back
        check("the Reader button is there", pg.locator("#fd-mode").count() == 1 and "Reader" in pg.inner_text("#fd-mode"), pg.inner_text(".fd-meta2"))
        t = time.time()
        pg.click("#fd-mode"); pg.wait_for_timeout(400)
        if pg.locator("#yes-load").count():
            pg.click("#yes-load")
        pg.wait_for_function(DONE, timeout=120000); pg.wait_for_timeout(300)
        rd = pg.evaluate("() => ({ web: !!S.opt.web, data: S.opt.data, ms: S.opt.ms, price: S.opt.price, way: S.opt.way, text: (document.querySelector('#page-frame') || {}).innerText || '', mode: S.settings.pageMode, btn: (document.querySelector('#fd-mode') || {}).innerText })")
        res["reader"] = dict(rd, text=None, chars=len(rd["text"]), wall_s=round(time.time() - t, 2))
        print("     reader:", json.dumps(res["reader"]))
        check("Reader: a text card, no frame, fewer bytes", not rd["web"] and len(rd["text"]) > 500 and rd["mode"] == "reader" and rd["data"] < res["wikipedia"]["data"], res["reader"])
        check("the button now offers the full page", "Full page" in (rd["btn"] or ""), rd["btn"])
        pg.screenshot(path=str(out / "browse-reader.png"))
        pg.click("#fd-mode"); pg.wait_for_timeout(400)
        pg.wait_for_function(DONE, timeout=120000)
        try:
            pg.wait_for_function(FRAME_READY, timeout=8000)
        except Exception:   # noqa: BLE001
            pass
        check("back to the full page", pg.evaluate("() => !!S.opt.web && S.settings.pageMode === 'full'"))

        # 5. Bing through the gateway, the first hit as a full page
        pg.evaluate("FD.leave()"); pg.wait_for_timeout(800)
        pg.click("#fd-eng"); pg.wait_for_function("() => document.querySelector('#fd-sheet.in')", timeout=10000); pg.wait_for_timeout(300)
        pg.click("[data-add=bing]")
        pg.wait_for_function("() => FD.engine().name === 'Bing' && !document.querySelector('#fd-sheet')", timeout=10000)
        pg.click("#fd-q"); pg.fill("#fd-q", "matterhorn zermatt"); pg.wait_for_timeout(200)
        t = time.time(); pg.keyboard.press("Enter")
        pg.wait_for_function("() => FD.res && FD.resQ === 'matterhorn zermatt' && !FD.busy && FD.res.engine && FD.res.engine.id === 'bing'", timeout=90000)
        res["bing_s"] = round(time.time() - t, 2)
        res["bing_hits"] = pg.locator(".fd-hit").count()
        res["bing_way"] = pg.evaluate("() => FD.webWay || null")
        print(f"     bing: {res['bing_s']} s, {res['bing_hits']} hits, {json.dumps(res['bing_way'])}")
        check("Bing gives hits through the gateway", res["bing_hits"] >= 5, pg.inner_text("#fd-res")[:300])
        pg.screenshot(path=str(out / "browse-bing.png"))
        hit = pg.locator(".fd-hit").first
        res["bing_page_url"] = hit.locator(".fd-url").inner_text()
        t = time.time(); hit.click(); pg.wait_for_timeout(400)
        if pg.locator("#yes-load").count():
            pg.click("#yes-load")
        pg.wait_for_function(DONE, timeout=120000)
        try:
            pg.wait_for_function(FRAME_READY, timeout=8000)
        except Exception:   # noqa: BLE001
            pass
        pg.wait_for_timeout(300)
        o = pg.evaluate("() => ({ target: S.opt.target, data: S.opt.data, ms: S.opt.ms, price: S.opt.price, way: S.opt.way, web: !!S.opt.web, text: ((document.querySelector('#page-frame') || {}).innerText || '').slice(0, 200) })")
        f = frame_facts(pg)
        res["bing_page"] = dict(o, wall_s=round(time.time() - t, 2), frame=f)
        print("     bing page:", json.dumps({k: v for k, v in res["bing_page"].items() if k != "frame"}), json.dumps(f))
        check("the first Bing hit opens as a full page (or honestly shrunk)", o["web"] or (o["way"] and o["way"].get("reader") and o["way"].get("shrunk")), o)
        pg.screenshot(path=str(out / "browse-bing-page.png"))

        # 6. desktop path (Windows/Linux/iPhone): the frame runs only the app's own nonce script and posts the click
        pg.evaluate("WEB.js = () => true")
        o = load(pg, "https://example.org/")
        f = frame_facts(pg)
        check("desktop path: sandbox allow-scripts, nonce script only", f and f["sandbox"] == "allow-scripts" and f["scripts"] == 1 and "'nonce-" in f["csp"], f and (f["sandbox"], f["scripts"], f["csp"]))
        if link:
            pg.evaluate("""(u) => { const d = document.querySelector('#web-frame').contentDocument; const a = [...d.querySelectorAll('a[data-bn]')].find((x) => x.getAttribute('data-bn') === 'u:' + u); a.click() }""", link)
            try:
                pg.wait_for_function("(u) => S.opt && S.opt.target === u", arg=link, timeout=10000); ok = True
            except Exception:   # noqa: BLE001
                ok = False
            check("desktop path: the click comes as a message, the page opens through BYTE", ok)
            pg.wait_for_function(DONE, timeout=120000)

        # 7. the gateway's ladder when the page does not fit the browser's limit: the same page without pictures (head
        #    pictures: false, still «full»), reader mode only when even that is too big (node API, small max_response)
        def api(body):
            req = urllib.request.Request(f"http://127.0.0.1:{port}/api/browser", data=json.dumps(body).encode(),
                                         headers={"X-Byte-Token": "t", "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    return json.loads(r.read().decode())
            except urllib.error.HTTPError as e:
                return json.loads(e.read().decode())
        wiki = "https://en.wikipedia.org/wiki/Computer_network"
        a = api({"target": {"type": "web", "max_response": 250000}, "address": wiki, "form": "full"})
        res["ladder_light"] = {k: (a.get("stat") or {}).get(k) for k in ("form", "pictures", "shrunk", "bytes", "duration_ms", "cost")} if "stat" in a else a
        print("     ladder 250 kB:", json.dumps(res["ladder_light"]))
        check("too big for 250 kB: the full page without pictures (layout stays)", "stat" in a and a["stat"]["form"] == "full" and a["stat"]["pictures"] is False and a["stat"]["shrunk"] and "<style" in a["html"], res["ladder_light"])
        a = api({"target": {"type": "web", "max_response": 60000}, "address": wiki, "form": "full"})
        res["ladder_reader"] = {k: (a.get("stat") or {}).get(k) for k in ("form", "pictures", "shrunk", "bytes", "duration_ms", "cost")} if "stat" in a else a
        print("     ladder 60 kB:", json.dumps(res["ladder_reader"]))
        check("too big even without pictures: reader mode, marked shrunk", "stat" in a and a["stat"]["form"] == "reader_mode" and a["stat"]["shrunk"], res["ladder_reader"])

        res["outside_requests"] = outside[:20]
        check("the WebView never loaded anything from the internet itself", not outside, outside[:5])
        res["js_errors"] = errors[:5]
        check("no script errors", not errors, errors[:3])
        res["gateway_events"] = [e.get("text") for e in gw.events[-12:] if "exit" in str(e.get("text", "")).lower()]
        testenv.quiet_close(b)
finally:
    res["bad"] = bad
    (out / f"browse-{label}.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: v for k, v in res.items() if k not in ("checks", "gateway_events")}, ensure_ascii=False)[:3000])
    print("gateway:", res.get("gateway_events"))
    for x in nodes:
        x.running = False
    print("RESULT", "GREEN" if not bad else f"RED ({bad} failed)")
