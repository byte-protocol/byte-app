"""BYTE Search page (ui/finder.js) against REAL English mesh nodes, headless, silent, no mouse capture.

Host node: two page services + five publications (song, video, picture, document, a whole web site).
Phone node: what the app talks to (its real HTTP interface, token header), learns the publications by gossip and reads the
pages with "Scan network". Checks: empty states, suggestions while typing, results with icon/title/address/two sentences/
type symbol, filters, Share sheet, open a page in the browser view with Back/Next/address bar, play a song, open a
published web site, typo repair, no-result state, node-off state, timing (typing -> results), no layout jump.

python tools/finder_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh with mesh/finder.py)
"""
import json, os, pathlib, random, struct, sys, tempfile, time, urllib.request, wave, zlib
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server
from mesh.balance import create_genesis

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
GARDEN = "garden soil compost vegetables seeds tomato plant harvest water roots leaves nitrogen bed rain spade greenhouse".split()


def png(c=40):
    def chunk(k, d):
        return struct.pack(">I", len(d)) + k + d + struct.pack(">I", zlib.crc32(k + d))
    raw = b"".join(b"\x00" + bytes([(c + i * 5) % 256]) * 32 for i in range(32))
    return (b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", 32, 32, 8, 0, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(raw)) + chunk(b"IEND", b""))


def page(i, title, extra):
    rng = random.Random(i)
    body = " ".join(rng.choice(GARDEN) + (" the of and to in is".split()[j % 6] if j % 3 == 0 else "") for j in range(90))
    return f"<html><head><title>{title}</title></head><body><h1>{title}</h1><p>{body} {extra}</p><a href='about.html'>About</a></body></html>"


tmp = tempfile.mkdtemp()
os.makedirs(tmp + "/garden"); os.makedirs(tmp + "/club")
open(tmp + "/garden/index.html", "w").write(page(1, "Garden guide", "gardening for beginners"))
open(tmp + "/garden/about.html", "w").write(page(2, "About the garden guide", "who writes this"))
open(tmp + "/club/index.html", "w").write(page(3, "Tomato club", "tomatoes tomatoes"))
open(tmp + "/club/icon.png", "wb").write(png())
# the published content
os.makedirs(tmp + "/pub")
with wave.open(tmp + "/pub/tomato-song.wav", "wb") as w:
    w.setnchannels(1); w.setsampwidth(2); w.setframerate(8000); w.writeframes(b"\x00\x10" * 8000)
open(tmp + "/pub/greenhouse-tour.mp4", "wb").write(random.Random(5).randbytes(400000))
open(tmp + "/pub/tomato.png", "wb").write(png(90))
open(tmp + "/pub/planting-calendar.txt", "w").write("Planting calendar for tomatoes, carrots and beans. Sow tomatoes in March.")
os.makedirs(tmp + "/site"); open(tmp + "/site/index.html", "w").write("<html><head><title>Compost Corner</title></head><body><h1>Compost Corner</h1><p>How to make rich compost from kitchen waste, with <a href='worms.html'>worms</a>.</p></body></html>")
open(tmp + "/site/worms.html", "w").write("<html><body><p>Worms</p></body></html>")


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "55" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": port, "price": 0,
         "settings": {"profile": "cheapest"}, "nearby": {"on": False, "allowed": ["wifi", "lan"]}, "crawler": {"first_s": 3600}}
    c.update(kw)
    # a lab node on the PC never touches the radios: no hotspot, no nearby (memory byte-testknoten-hotspot; task 909d)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


def svc(n, t, f):
    return {"name": n, "title": t, "folder": f, "price": 0}


host = Node(cfg("Host", 18730, listen=[{"host": "127.0.0.1", "port": 18701, "kind": "wifi"}],
                services=[svc("gardenguide", "Garden guide", tmp + "/garden"), svc("tomatoclub", "Tomato club", tmp + "/club")]))
phone = Node(cfg("Phone", 18731, connect=[{"host": "127.0.0.1", "port": 18701, "kind": "wifi"}]))
nodes = [host, phone]
g = create_genesis("BYTE-Finder-UI", [[x.account.id, 1_000_000] for x in nodes])
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
srv = app_server(phone)
import threading
threading.Thread(target=srv.serve_forever, daemon=True).start()
port = srv.server_address[1]
t0 = time.time()
while time.time() - t0 < 30 and not (len(phone.targets()["pages"]) >= 2 and phone.links):
    time.sleep(0.3)
icon = png(120)
pub = host.shares.api
pub("POST", "/api/shares/create", {"paths": [tmp + "/pub/tomato-song.wav"], "title": "Tomato harvest song", "text": "A short song about the first tomato harvest of the year.", "icon": __import__("base64").b64encode(icon).decode(), "rights": True})
pub("POST", "/api/shares/create", {"paths": [tmp + "/pub/greenhouse-tour.mp4"], "title": "Greenhouse tour", "text": "A walk through a small greenhouse with tomatoes and peppers.", "rights": True})
pub("POST", "/api/shares/create", {"paths": [tmp + "/pub/tomato.png"], "title": "Tomato picture", "text": "A ripe tomato in the morning light.", "icon": __import__("base64").b64encode(png(200)).decode(), "rights": True})
pub("POST", "/api/shares/create", {"paths": [tmp + "/pub/planting-calendar.txt"], "title": "Planting calendar", "text": "When to sow tomatoes, carrots and beans, month by month.", "rights": True})
pub("POST", "/api/shares/create", {"paths": [tmp + "/site"], "title": "Compost Corner", "text": "A small web site about compost and worms.", "rights": True})
t0 = time.time()
while time.time() - t0 < 20 and len([v for v in phone.shares.store.items.values() if v.get("card")]) < 5:
    time.sleep(0.3)


def mesh(path, body):
    """The app's call, forwarded to the real HTTP interface of the phone node (what the shell does)."""
    req = urllib.request.Request(f"http://127.0.0.1:{port}/api{path}", data=(body or "").encode() if body else None,
                                 headers={"X-Byte-Token": "t", "Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.read().decode()
    except urllib.error.HTTPError as e:
        return e.read().decode()


stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null,
meshAsync:(id,path,body)=>{window.pyMesh(path,body).then((t)=>window.__mesh[id](t));}};"""
bad = 0


def check(name, cond, info=""):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name, info if not cond else "")


def settle(pg, ms=700):
    pg.wait_for_timeout(ms)


try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 390, "height": 800}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.expose_function("pyMesh", mesh)
        pg.goto(ui.as_uri()); settle(pg, 1500)
        pg.evaluate("S.back=[]; go('mesh',{noHistory:true})"); settle(pg, 1500)

        check("big search field", pg.is_visible("#fd-q") and pg.locator("#fd-q").bounding_box()["height"] >= 40)
        check("header Browse, no Publish button (Hosting tab instead)", pg.inner_text("#header h1") == "Browse" and pg.locator("#hd-share").count() == 0)
        check("no type filters (owner 11.12.: sites only)", pg.locator(".fd-chip").count() == 0)
        print("DBG", pg.evaluate("JSON.stringify({res: FD.res && FD.res.hits.length, err: FD.error, busy: FD.busy})"), errors[:3])
        txt = pg.inner_text("#fd-res")
        check("empty field: list of what is published in the network", "Tomato harvest song" in txt and "New and popular" in txt, txt)
        pg.screenshot(path=str(out / "01_start.png"))

        # suggestions while typing
        pg.click("#fd-q"); pg.keyboard.type("tom", delay=40); settle(pg, 500)
        sug = pg.inner_text("#fd-sug") if pg.is_visible("#fd-sug") else ""
        check("suggestions while typing", "Tomato" in sug, sug)
        pg.screenshot(path=str(out / "02_suggestions.png"))

        # a real timing: from last key to results on screen
        t1 = time.time()
        pg.keyboard.type("ato"); pg.wait_for_selector(".fd-hit", timeout=5000)
        check("results quickly after typing", time.time() - t1 < 2.5, f"{time.time() - t1:.2f}s")
        pg.keyboard.press("Enter"); settle(pg, 1800)
        txt = pg.inner_text("#fd-res")
        check("hits: song, video, picture, calendar, site", all(x in txt for x in ("Tomato harvest song", "Greenhouse tour", "Tomato picture", "Planting calendar")), txt)
        first = pg.locator(".fd-hit").first
        check("hit has icon 32x32, title, address line, text", first.locator("img.fd-img, .fd-letter").count() == 1 and first.locator(".fd-url").inner_text() != "" and first.locator("p").count() == 1)
        check("type symbol on every hit", pg.locator(".fd-hit .fd-badge").count() == pg.locator(".fd-hit").count())
        check("share button on every hit", pg.locator(".fd-hit .fd-act").count() == pg.locator(".fd-hit").count())
        img = pg.locator(".fd-hit img.fd-img").first.bounding_box()
        check("icon is 32x32", img and round(img["width"]) == 32 and round(img["height"]) == 32)
        pg.screenshot(path=str(out / "03_results.png"))

        # older publications are still found under All (no filters any more)
        pg.fill("#fd-q", "compost"); pg.keyboard.press("Enter"); settle(pg, 900)
        check("published web site found", "Compost Corner" in pg.inner_text("#fd-res"), pg.inner_text("#fd-res"))
        pg.fill("#fd-q", "tomato"); pg.keyboard.press("Enter"); settle(pg, 900)

        # Share sheet
        pg.locator(".fd-hit .fd-act").first.click(); settle(pg, 400)
        check("Share sheet: copy link", pg.is_visible("#fd-copy") and "Copy link" in pg.inner_text("#fd-sheet"))
        pg.screenshot(path=str(out / "04_share_sheet.png"))
        pg.click("#fd-close"); settle(pg, 400)

        # open the song: detail page, played at once
        pg.click("#fd-q"); pg.fill("#fd-q", "tomato song"); pg.keyboard.press("Enter"); settle(pg, 1500)
        pg.locator(".fd-hit", has_text="Tomato harvest song").first.click(); settle(pg, 2500)
        check("song opens in the app and plays (audio element)", pg.locator("#sh-player audio").count() == 1, pg.inner_text("#content")[:200])
        check("Republish and Share buttons", "Republish" in pg.inner_text("#content") and "Share" in pg.inner_text("#content"))
        pg.screenshot(path=str(out / "05_song.png"))
        pg.evaluate("goBack()"); settle(pg, 900)
        check("Back returns to the results (still there)", pg.is_visible("#fd-q") and pg.input_value("#fd-q") == "tomato song" and pg.locator(".fd-hit").count() >= 1)

        # Scan network, then a page opens in the browser view
        # the page has no scan button any more (0.55: only a search crawls, the page offers «Get found»); the node reads the page services
        scanned = phone.search_network({"pages": 50})
        check("the node reads the page services over the mesh", scanned["pages_read"] >= 2, str(scanned))
        pg.fill("#fd-q", "garden guide"); pg.keyboard.press("Enter"); settle(pg, 2000)
        t = pg.inner_text("#fd-res")
        check("page from the network found after scanning", "Garden guide" in t, t[:300])
        pg.locator(".fd-hit", has_text="Garden guide").first.click(); settle(pg, 3500)
        check("page opens in the app browser with address bar", pg.is_visible("#fd-addr") and ".byte" in pg.input_value("#fd-addr"), pg.input_value("#fd-addr") if pg.is_visible("#fd-addr") else "no bar")
        # a full page sits in the sealed frame (#web-frame, task gp7-browse), reader mode in the card itself
        page_text = pg.evaluate("() => { const f = document.querySelector('#web-frame'); const d = f && f.contentDocument; return (d && d.body ? d.body.innerText : '') + (document.querySelector('#page-frame') || {}).innerText }")
        check("page content shown", "Garden guide" in page_text, page_text[:200])
        pg.screenshot(path=str(out / "06_page.png"))
        check("Back/Next buttons present", pg.is_visible("#fd-b") and pg.is_visible("#fd-n"))
        pg.click("#fd-b"); settle(pg, 900)
        check("Back leaves the page, results are still there", pg.is_visible("#fd-q") and pg.locator(".fd-hit").count() >= 1)

        # published web site opens in the browser view
        pg.fill("#fd-q", "compost"); pg.keyboard.press("Enter"); settle(pg, 1500)
        pg.locator(".fd-hit", has_text="Compost Corner").first.click(); settle(pg, 2500)
        site_h1 = pg.frame_locator("#site-frame").locator("h1").inner_text(timeout=15000) if pg.locator("#site-frame").count() else ""
        check("published web site opens in the safe site view", pg.is_visible("#fd-addr") and site_h1 == "Compost Corner", site_h1)
        pg.screenshot(path=str(out / "07_site.png"))
        pg.click("#fd-b"); settle(pg, 700)

        # typo, no result, node off
        pg.fill("#fd-q", "tomatoe sonk"); pg.keyboard.press("Enter"); settle(pg, 1500)
        check("typo repaired: 'Showing results for'", "Showing results for" in pg.inner_text("#fd-res") and "Tomato harvest song" in pg.inner_text("#fd-res"), pg.inner_text("#fd-res")[:200])
        pg.fill("#fd-q", "qqqqzzzz"); pg.keyboard.press("Enter"); settle(pg, 1500)
        # Publish and Get found stand once, in the row under the field (task 909d, T13); the no-result card repeats none of them
        check("no result state is helpful", "No results for" in pg.inner_text("#fd-res") and pg.is_visible("#fd-found2") and pg.locator("#fd-res .chip").count() == 0)
        pg.screenshot(path=str(out / "08_no_results.png"))

        # layout: nothing jumps while the results are replaced (the chip row and the field keep their place)
        y0 = pg.locator("#fd-chips").bounding_box()["y"]
        pg.fill("#fd-q", "garden"); pg.wait_for_timeout(100)
        check("result list stays in place while typing", abs(pg.locator("#fd-chips").bounding_box()["y"] - y0) < 1)

        # wide screen
        pg.set_viewport_size({"width": 1100, "height": 800}); pg.fill("#fd-q", "tomato"); pg.keyboard.press("Enter"); settle(pg, 1500)
        pg.screenshot(path=str(out / "09_wide.png"))
        pg.set_viewport_size({"width": 390, "height": 800})

        check("no script errors", not errors, str(errors[:3]))
        b.close()
finally:
    for x in nodes:
        x.running = False
    srv.shutdown()
print("FAILED:", bad)
sys.exit(1 if bad else 0)
