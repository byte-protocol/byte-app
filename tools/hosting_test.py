"""Hosting + Browser (ui/hosting.js, ui/finder.js) against two REAL English mesh nodes, headless, silent, no mouse capture.

Device A hosts a web site (a ZIP with index.html, a second page, a stylesheet, a picture and a script) under its own name
gartenwelt.byte in the Hosting tab. Device B finds it with ByteSearch (words from the text), opens it in the Browser and
follows a link, goes Back, opens a page by its address (gartenwelt.byte/about.html). Checks the sandbox: the site's script
runs (desktop) but cannot read the app or reach the node or the internet; on Android scripts stay off and links still work.
Internet scope: without a gateway nothing is loaded and this device's own internet is never used.

python tools/hosting_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import io, json, os, pathlib, struct, sys, tempfile, threading, time, urllib.request, zipfile, zlib
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server
from mesh.balance import create_genesis

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)


def png(w=40, h=24):
    def chunk(k, d):
        return struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d))
    raw = b"".join(b"\x00" + bytes(v for i in range(w) for v in ((40 + i * 5) % 256, (120 + y * 4) % 256, 90)) for y in range(h))
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w, h, 8, 2, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b"")


INDEX = """<!doctype html><html><head><meta charset="utf-8"><title>Gartenwelt</title>
<meta name="description" content="Tomatoes, compost and raised beds: a small garden site hosted in the BYTE network.">
<link rel="stylesheet" href="css/style.css"></head><body>
<h1 id="h">Gartenwelt</h1><img id="logo" src="img/logo.png" alt="logo">
<p>Tomatoes, compost and raised beds.</p><a id="to-about" href="about.html">About us</a>
<p id="js">scripts off</p>
<script src="js/app.js"></script></body></html>"""
ABOUT = """<!doctype html><html><head><title>About Gartenwelt</title><link rel="stylesheet" href="css/style.css"></head>
<body><h1 id="h">About</h1><a id="home" href="./">Home</a></body></html>"""
CSS = "h1{color:rgb(10, 130, 60)} body{background:url(../img/logo.png) no-repeat right top}"
JS = """var r = ["ran"];
try { r.push(parent.document.title ? "LEAK-parent" : "x"); } catch (e) { r.push("parent-blocked"); }
try { r.push(window.BYTEHost ? "LEAK-host" : "no-host"); } catch (e) { r.push("no-host"); }
try { r.push(localStorage.length >= 0 ? "LEAK-storage" : "x"); } catch (e) { r.push("storage-blocked"); }
document.getElementById("js").textContent = r.join(" ");
fetch("http://127.0.0.1:%PORT%/api/status").then(function () { document.getElementById("js").textContent += " LEAK-fetch"; }, function () { document.getElementById("js").textContent += " fetch-blocked"; });"""

tmp = tempfile.mkdtemp()


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "56" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": port, "price": 0,
         "settings": {"profile": "cheapest"}, "nearby": {"on": False, "allowed": ["wifi", "lan"]}, "crawler": {"first_s": 3600}}
    c.update(kw)
    # a lab node on the PC never touches the radios: no hotspot, no nearby (memory byte-testknoten-hotspot; task 909d)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


PORT = int(os.environ.get("BYTE_TEST_PORTS", "18760"))   # two runs side by side (another agent's test): BYTE_TEST_PORTS=18860
A = Node(cfg("PC", PORT, listen=[{"host": "127.0.0.1", "port": PORT + 1, "kind": "wifi"}]))
B = Node(cfg("Ultrabook", PORT + 2, connect=[{"host": "127.0.0.1", "port": PORT + 1, "kind": "wifi"}]))
nodes = [A, B]
g = create_genesis("BYTE-Hosting-UI", [[x.account.id, 1_000_000] for x in nodes])
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
srv = {}
for n in nodes:
    s = app_server(n); threading.Thread(target=s.serve_forever, daemon=True).start(); srv[n.name] = s
t0 = time.time()
while time.time() - t0 < 30 and not (A.links and B.links):
    time.sleep(0.3)
portB = srv["Ultrabook"].server_address[1]
# ONE name (15.12.): the site opens at the own name; every device got a free name by itself, so the test uses that one
t0 = time.time()
while time.time() - t0 < 30 and not A.names_info()["nicks"]:
    time.sleep(0.3)
WD = A.names_info()["nicks"][0]["name"].lstrip("@"); WB = WD + ".byte"

zbuf = io.BytesIO()
with zipfile.ZipFile(zbuf, "w", zipfile.ZIP_DEFLATED) as z:
    z.writestr("gartenwelt/index.html", INDEX); z.writestr("gartenwelt/about.html", ABOUT)
    z.writestr("gartenwelt/css/style.css", CSS); z.writestr("gartenwelt/img/logo.png", png())
    z.writestr("gartenwelt/js/app.js", JS.replace("%PORT%", str(portB)))
    z.writestr("__MACOSX/._index.html", "junk")
zpath = os.path.join(tmp, "gartenwelt.zip"); open(zpath, "wb").write(zbuf.getvalue())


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
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>{window.__ownNet=(window.__ownNet||0)+1;return null},mesh:()=>null,
meshAsync:(id,path,body)=>{window.pyMesh(path,body).then((t)=>window.__mesh[id](t));}};"""
bad = 0


def check(name, cond, info=""):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name, info if not cond else "")


def wait(pg, js, ms=20000):
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception:
        return False


def frame(pg):
    return pg.frame_locator("#site-frame")


def wait_py(cond, secs=30):
    t0 = time.time()
    while time.time() - t0 < secs:
        if cond():
            return True
        time.sleep(0.3)
    return cond()


try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])

        def page(name, w=390, h=800):
            c = b.new_context(viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=w < 600, has_touch=w < 600)
            c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
            c.add_init_script(stub)
            pg = c.new_page(); pg.errors = []
            pg.on("pageerror", lambda e: pg.errors.append(str(e)))
            pg.ext = []
            pg.on("request", lambda r: pg.ext.append(r.url) if r.url.startswith("http") else None)
            pg.expose_function("pyMesh", bridge(name))
            pg.goto(ui.as_uri()); pg.wait_for_timeout(1800)
            return pg

        a = page("PC")
        check("nav has Browse; Hosting is no tab of its own (Browse > Publish, 15.12.)", "Browse" in a.evaluate("NAV.map(x=>x[1])") and "Hosting" not in a.evaluate("NAV.map(x=>x[1])"), a.evaluate("NAV.map(x=>x[1]).join(',')"))
        a.evaluate("S.back=[]; go('hosting',{noHistory:true})"); a.wait_for_timeout(900)
        a.screenshot(path=str(out / "1-hosting-empty.png"))
        # the page is longer than the screen since «Go live» and the name card came (af74, 15.12.): what counts is that the Host button is seen at once
        # rebuilt 1.1.2027 (task c33b): the empty page says «Publish your first site» and the three ways are all in view at once
        check("hosting: «Publish your first site» and its ways are fully visible on a phone without scrolling", a.evaluate("(()=>{const w=[...document.querySelectorAll('.ho-way')]; return document.body.innerText.includes('Publish your first site') && w.length>=2 && w.every(x=>{const r=x.getBoundingClientRect();return r.bottom<=innerHeight && r.top>=0})})()"))
        a.set_input_files("#ho-zip", zpath)
        check("ZIP read: 5 files, title", wait(a, "HO.pkg && !HO.pkg.busy && HO.pkg.files && HO.pkg.files.length===5 && HO.pkg.title==='Gartenwelt'"), a.evaluate("JSON.stringify(HO.pkg && {e:HO.pkg.err, n:(HO.pkg.files||[]).map(f=>f.name)})"))
        check("name taken from the title, checked free", wait(a, "HO.check && HO.check.ok && HO.check.name==='" + WD + "'", 8000), a.evaluate("JSON.stringify(HO.check)"))
        a.screenshot(path=str(out / "2-hosting-ready.png"))
        a.click("#ho-go")
        check("hosted: the site opens in the Browser", wait(a, "S.page==='mesh' && S.opt && S.opt.site && S.opt.site.domain==='" + WD + "'", 60000), a.evaluate("HO.err"))
        check("A sees its own site", wait(a, "!!document.querySelector('#site-frame')") and frame(a).locator("#h").inner_text(timeout=15000) == "Gartenwelt")
        a.screenshot(path=str(out / "3-hosted-on-A.png"))
        # the name reaches B (gossip) and the site's card too
        t0 = time.time()
        while time.time() - t0 < 30 and not (B.names.resolve("" + WB + "").get("targets") and any(v.get("card") for v in B.shares.store.items.values())):
            time.sleep(0.5)
        check("B knows " + WB + " and the site's card", bool(B.names.resolve("" + WB + "").get("targets")))

        m = page("Ultrabook")
        m.evaluate("NM.alias = {}")                                   # as if the app had started before the site was hosted
        m.evaluate("S.back=[]; go('mesh',{noHistory:true})"); m.wait_for_timeout(1200)
        check("Browse header, no ByteSearch/Internet switch any more (0.53)", m.inner_text("#header h1") == "Browse" and m.locator(".fd-scope").count() == 0)
        check("no Publish button, no filter chips", m.locator("#hd-share").count() == 0 and m.locator(".fd-chip").count() == 0)
        m.fill("#fd-q", "raised beds compost"); m.press("#fd-q", "Enter")
        check("ByteSearch finds the site with its name", wait(m, "[...document.querySelectorAll('.fd-hit')].some(x=>(x.querySelector('.fd-url')||{}).textContent.startsWith('" + WB + "') && x.textContent.includes('Gartenwelt'))", 15000),
              m.evaluate("[...document.querySelectorAll('.fd-hit')].map(x=>x.innerText).join(' | ')"))
        m.screenshot(path=str(out / "4-bytesearch-on-B.png"))
        m.locator(".fd-hit", has_text="" + WB + "").first.click()
        # «Earn for every visit» (task 37d2, 1.1.2027): A's site carries the default visitor price (1:1), so B is asked first,
        # like before a page through an internet gateway; Load brings the page over the paid way and A earns
        balB0, earnA0 = B.ledger.balance(), A.counters.get("earned", 0)
        check("B is asked before anything is paid: «About … for this site» + Load", wait(m, "!!document.querySelector('#site-ask #yes-load')", 30000), m.inner_text("#page-frame"))
        ask = m.inner_text("#site-ask") if m.locator("#site-ask").count() else ""
        check("the question names the price, the host and the site", "About " in ask and "for this site" in ask and "hosted by " in ask and WB in ask, ask)
        m.screenshot(path=str(out / "4b-visitor-price-question-on-B.png"))
        m.click("#site-ask #yes-load")
        f = frame(m)
        opened = wait(m, "(()=>{const d=document.querySelector('#site-frame'); const h=d&&d.contentDocument&&d.contentDocument.querySelector('#h'); return !!h && h.innerText==='Gartenwelt'})()", 30000)
        check("B opens the site after Load", opened, (m.inner_text("#page-frame")[:300] + " | B events: " + " / ".join(e.get("text", "")[:120] for e in B.status()["events"][-6:])) if not opened else "")
        check("way line: hosted by … · … paid", wait(m, "/hosted by .+ paid/.test(document.querySelector('.fd-meta2').textContent)", 15000), m.inner_text(".fd-meta2"))
        check("the host earned, the visitor paid", wait_py(lambda: A.counters.get("earned", 0) > earnA0 and B.ledger.balance() < balB0, 40),
              f"A earned {A.counters.get('earned', 0)} (before {earnA0}), B balance {B.ledger.balance()} (before {balB0})")
        a.evaluate("S.back=[]; go('history',{noHistory:true})"); a.wait_for_timeout(1500)
        check("A's History shows «Earned from visits»", wait(a, "document.body.innerText.includes('Earned from visits')", 20000), a.inner_text("#content")[:300])
        a.screenshot(path=str(out / "4c-earned-from-visits-on-A.png"))
        # «My sites» numbers (task c33b): the node counted B's paid visit and what it paid
        a.evaluate("HO.stats = null; S.back=[]; go('hosting',{noHistory:true})")
        check("My sites: the card shows the visit and what it earned", wait(a, "(()=>{const n=document.querySelector('.ho-nums'); return !!n && /^[1-9]/.test(n.querySelector('b').innerText) && !/^0(\.0+)? ?B/.test(n.querySelectorAll('b')[2].innerText)})()", 20000), a.evaluate("(document.querySelector('.ho-nums')||{}).innerText"))
        a.screenshot(path=str(out / "4d-my-sites-numbers-on-A.png"))
        a.evaluate("S.back=[]; go('mesh',{noHistory:true})"); a.wait_for_timeout(500)
        check("stylesheet applied", f.locator("#h").evaluate("e=>getComputedStyle(e).color") == "rgb(10, 130, 60)")
        check("picture shown", f.locator("#logo").evaluate("e=>e.complete && e.naturalWidth===40"))
        check("CSS background picture inlined", f.locator("body").evaluate("e=>getComputedStyle(e).backgroundImage.startsWith('url(\"data:image/png')"))
        check("Android: site scripts off", f.locator("#js").inner_text() == "scripts off")
        check("address bar shows " + WB + "", m.input_value("#fd-addr") == "https://" + WB + "/" and m.inner_text("#header h1") == "" + WB + "")
        check("way: BYTE network", "BYTE network" in m.inner_text(".fd-meta2"), m.inner_text(".fd-meta2"))
        m.screenshot(path=str(out / "5-site-on-B.png"))
        f.locator("#to-about").click()
        check("link to the second page (scripts off)", f.locator("#h").inner_text(timeout=15000) == "About" and m.input_value("#fd-addr") == "https://" + WB + "/about.html")
        m.click("#fd-b")
        check("Back to the start page", f.locator("#h").inner_text(timeout=15000) == "Gartenwelt")
        m.click("#fd-b"); m.wait_for_timeout(500)
        check("Back again: the results", m.is_visible("#fd-q"))
        # progressive loading on a slow line (owner 11.12. 23:44/23:45): very slow = text + styles, pictures on a tap
        m.evaluate("SITE.data = {}; SITE.views = {}; SITE.speed = 5; SITE._m = SITE.measure; SITE.measure = async () => {}; FD.openAddress('" + WB + "')")
        f = frame(m)
        check("very slow line: text and styles first", f.locator("#h").inner_text(timeout=30000) == "Gartenwelt"
              and wait(m, "/pictures on a tap/.test(document.querySelector('.fd-meta2').textContent)", 15000), m.inner_text(".fd-meta2"))
        check("very slow line: styles applied, picture is a placeholder", f.locator("#h").evaluate("e=>getComputedStyle(e).color") == "rgb(10, 130, 60)"
              and f.locator("#logo").evaluate("e=>e.getAttribute('src').startsWith('data:image/svg')"))
        m.screenshot(path=str(out / "5b-very-slow-pictures-on-tap.png"))
        m.click("#fd-pics")
        check("tap: the pictures come", wait(m, "(()=>{const d=document.querySelector('#site-frame').contentDocument; const i=d&&d.querySelector('#logo'); return !!(i&&i.complete&&i.naturalWidth===40)})()", 15000))
        m.evaluate("SITE.data = {}; SITE.views = {}; SITE.speed = 50; SITE.pics = false; window._st = []; window._p0 = SITE.progress; SITE.progress = (s, o) => { _st.push(s); _p0(s, o); }; FD.openAddress('" + WB + "')")
        check("slow line: text, then styles, then pictures", wait(m, "(()=>{const d=document.querySelector('#site-frame').contentDocument; const i=d&&d.querySelector('#logo'); return !!(i&&i.complete&&i.naturalWidth===40)})()", 20000)
              and m.evaluate("_st.join('|')").count("loading") >= 2, m.evaluate("_st.join('|')"))
        m.evaluate("SITE.measure = SITE._m; SITE.speed = 0; SITE.progress = _p0")
        # desktop: scripts on, but sandboxed
        m.evaluate("SITE.js = () => true; FD.openAddress('" + WB + "')")
        f = frame(m)
        check("address " + WB + " opens the site", f.locator("#h").inner_text(timeout=30000) == "Gartenwelt")
        ok = wait(m, "(()=>{try{return document.querySelector('#site-frame').contentDocument===null}catch(e){return true}})()", 3000)
        check("frame has its own origin (app cannot be reached from it)", ok)
        js = ""
        t0 = time.time()
        while time.time() - t0 < 8 and "fetch-" not in js:
            js = f.locator("#js").inner_text(); time.sleep(0.3)
        check("site script runs, sees neither app, host bridge, storage nor network", js.startswith("ran parent-blocked") and "LEAK" not in js and "fetch-blocked" in js, js)
        f.locator("#to-about").click()
        wait(m, "document.querySelector('#fd-addr') && document.querySelector('#fd-addr').value.endsWith('/about.html')", 15000); m.wait_for_timeout(800)
        check("link with scripts on", f.locator("#h").inner_text(timeout=15000) == "About")
        m.fill("#fd-addr", "" + WB + "/about.html"); m.press("#fd-addr", "Enter")
        check("address with a path", f.locator("#h").inner_text(timeout=15000) == "About" and m.input_value("#fd-addr").endswith("/about.html"))
        m.screenshot(path=str(out / "6-site-about-on-B.png"))
        # the internet: never over this device's own connection; without a gateway nothing is loaded
        m.evaluate("FD.leave(); FD.scope='web'; draw(true)"); m.wait_for_timeout(500)
        check("internet scope: still the Browse header", m.inner_text("#header h1") == "Browse", m.inner_text("#header h1"))
        m.screenshot(path=str(out / "7-internet-scope.png"))
        m.evaluate("loadPage('https://example.org/')")
        check("no gateway: clear message", wait(m, "document.querySelector('#page-frame') && document.querySelector('#page-frame').textContent.includes('No internet gateway')", 30000), m.inner_text("#page-frame") if m.locator("#page-frame").count() else "")
        check("own internet never used", m.evaluate("window.__ownNet||0") == 0 and not [u for u in m.ext + a.ext if "example.org" in u], str(m.ext[-5:]))
        m.screenshot(path=str(out / "8-no-gateway.png"))
        # wide window (PC)
        w = page("PC", 1280, 800)
        w.evaluate("S.back=[]; go('hosting',{noHistory:true})"); w.wait_for_timeout(1500)
        check("PC: My sites lists " + WB + "", "" + WB + "" in w.inner_text("#content"))
        w.screenshot(path=str(out / "9-hosting-pc.png"))
        # Phone B landscape
        k = page("Ultrabook", 800, 360)
        k.evaluate("S.back=[]; go('hosting',{noHistory:true})"); k.wait_for_timeout(900)
        k.screenshot(path=str(out / "10-hosting-wiko.png"))
        check("phone B landscape: the ways to publish are reachable (the page scrolls, nothing sideways)", k.evaluate("(()=>{const r=document.querySelector('.ho-way').getBoundingClientRect();return r.top>=0 && r.top<innerHeight && document.documentElement.scrollWidth<=innerWidth+1})()"))
        for pg, n in ((a, "A"), (m, "B"), (w, "PC"), (k, "phone B")):
            check(f"no script errors {n}", not pg.errors, "; ".join(pg.errors[:3]))
        b.close()
finally:
    for x in nodes:
        x.running = False
    for s in srv.values():
        s.shutdown()
print("FAILED:", bad)
sys.exit(1 if bad else 0)
