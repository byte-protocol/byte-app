"""One identity in the app against a REAL mesh node (owner 16.12.2026): My names shows the free short address
three-words.id.byte and the «Web paths» card -> Add a path (where: own name or short address; what: a site, a program, a live
channel; folder word) -> the node holds the mount -> the rows read name.byte/<folder>, /app/<prog>, /live/<channel> ->
the address bar opens name.byte/blog/x.html as the second site with the rest of the path, name.byte/app/shop as the
program, a short address -> one chat per person (a message from another device of a contact lands in that contact's chat).
Usage: python identity_test.py OUT_DIR   (BYTE_MESH_DIR = folder of byte-mesh, default ../byte-mesh)"""
import json, os, pathlib, shutil, sys, tempfile, time
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, str(pathlib.Path(os.environ.get("BYTE_MESH_DIR", here.parent.parent / "byte-mesh"))))
os.environ["BYTE_FREE_NAME"] = "0"
from mesh.node import Node
from mesh.balance import create_genesis
from mesh import identity

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()
cfgp = os.path.join(tmp, "n.json")
json.dump({"name": "Phone", "data_dir": os.path.join(tmp, "d"), "join_key": "22" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": 18796,
           "price": 0, "settings": {"profile": "cheapest"}, "lab_names": True}, open(cfgp, "w"))
node = Node(cfgp)
g = create_genesis("identity-ui", [[node.account.id, 1_000_000]])
node.set_genesis(g); node.online = True; node.start()
# no reward rounds here: a bought name costs the test wage of a relay place, 1 BYTE a day (task 003e, byte-mesh mesh/nameprice.py)
node.names.wage_fn, node.names.round_fn = (lambda r0, r1: (100 * (r1 - r0) // 144, 1)), (lambda t: 10_000)
SITE, SITE2, PROG = "ab" * 16, "cd" * 16, "ef" * 16
node.names_claim("garten", 1, {"": [{"kind": "content", "value": SITE}]})
node.live.set_channel({"channel": "gps", "kind": "sensor", "title": "Location", "on": True})
ME = node.signing_key.id


def mesh(path, body):
    d = json.loads(body) if body else {}
    try:
        if path == "/info":
            return json.dumps({"id": ME, "account": node.account.id})
        if path == "/status":
            return json.dumps(node.status())
        if path == "/names":
            return json.dumps(node.names_info())
        if path == "/names/aliases":
            return json.dumps(node.names.aliases())
        if path == "/names/fees":
            return json.dumps(node.names.fee_log())
        if path == "/names/resolve":
            return json.dumps(node.names_resolve(d["text"], wait=0.2))
        if path == "/names/mount":
            return json.dumps(node.names_mount(d["name"], d.get("key", ""), d.get("kind", "content"), d.get("value")))
        if path == "/identity":
            return json.dumps(node.identity_status())
        if path == "/identity/mount":
            return json.dumps(node.identity_mount(d.get("key", ""), d.get("kind", "content"), d.get("value")))
        if path == "/shares":   # two published sites (a Publish with an index.html each)
            return json.dumps({"mine": [{"id": SITE, "title": "Garden World", "files": [{"name": "index.html", "kind": "page"}], "size": 1000},
                                        {"id": SITE2, "title": "Winter Blog", "files": [{"name": "index.html", "kind": "page"}], "size": 1000}], "saved": [], "feed": []})
        if path == "/programs":
            return json.dumps({"engine": {"available": True}, "mine": [{"pid": PROG, "name": "shop", "title": "Little Shop", "status": "running"}]})
        if path == "/live":
            return json.dumps(node.live.view())
        if path == "/live/watch":
            return json.dumps(node.live.watch(d))
        if path == "/contacts":
            return json.dumps(node.contacts_status())
        if path == "/chat":
            return json.dumps(node.chat_list())
        if path == "/profile":
            return json.dumps(node.contact_book.my_profile())
    except Exception as e:  # noqa: BLE001
        return json.dumps({"error": str(e)})
    return None


stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Android 10',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null,
meshAsync:(id,path,body)=>{window.pyMesh(path,body).then((t)=>window.__mesh[id](t));}};"""
bad = 0


def check(name, cond):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name)


try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2, is_mobile=True, has_touch=True)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page()
        errors = []
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.expose_function("pyMesh", mesh)
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
        addr = node.identity_status()["address"]
        pg.evaluate("S.back=[]; go('settings',{noHistory:true})"); pg.wait_for_timeout(600)
        pg.evaluate("go('myprofile')"); pg.wait_for_timeout(1500)
        t = pg.inner_text("#content")
        check("My profile shows the free short address with Copy and Share", addr in t and pg.locator("[data-id-copy]").count() == 1 and pg.locator("[data-id-share]").count() == 1)
        pg.evaluate("go('names')"); pg.wait_for_timeout(1800)
        t = pg.inner_text("#content")
        check("My names: the name, the short address next to it, the «Web paths» card with «Add a path»", "@garten" in t and addr in t and "Web paths" in t and "Add a path" in t)
        check("no path yet: the card explains name.byte/shop, /app/…, /live/… in one line", "name.byte/shop" in t and "/live/" in t)
        pg.screenshot(path=str(out / "identity_names.png"), full_page=True)
        # Add a path: the sheet offers where (garten.byte, the short address) and what (2 sites, 1 program, 1 live channel)
        pg.click("[data-id-add]"); pg.wait_for_timeout(600)
        places = pg.locator("[data-id-place]").all_inner_texts()
        things = pg.locator("[data-id-thing]").count()
        check("sheet: where = garten.byte + short address; what = Garden World, Winter Blog, Little Shop, Location", places == ["garten.byte", addr] and things == 4)
        pg.screenshot(path=str(out / "identity_sheet.png"), full_page=True)
        pg.locator("[data-id-thing]").nth(1).click(); pg.wait_for_timeout(400)
        check("a site: the folder word comes from its title (winter-blog), editable", pg.input_value("#id-folder") == "" and pg.get_attribute("#id-folder", "placeholder") == "winter-blog"
              and "garten.byte/winter-blog" in pg.inner_text("#id-sheet"))
        pg.fill("#id-folder", "blog"); pg.wait_for_timeout(200)
        pg.click("#id-save"); pg.wait_for_timeout(1800)
        ent = node.names.state("@garten")["entries"]
        check("the node holds garten.byte/blog -> Winter Blog, the person targets stay", ent.get("blog") == [{"kind": "content", "value": SITE2}] and [x["kind"] for x in ent[""]] == ["wallet", "node", "content"])
        t = pg.inner_text("#content")
        check("row «garten.byte/blog · Web site · Winter Blog»", "garten.byte/blog" in t and "Winter Blog" in t)
        # the program and the live channel, keys fixed (app/shop, live/gps)
        pg.click("[data-id-add]"); pg.wait_for_timeout(500)
        pg.locator("[data-id-thing]").nth(2).click(); pg.wait_for_timeout(300)
        check("a program: garten.byte/app/shop, no folder field", "garten.byte/app/shop" in pg.inner_text("#id-sheet") and pg.locator("#id-folder").count() == 0)
        pg.click("#id-save"); pg.wait_for_timeout(1800)
        pg.click("[data-id-add]"); pg.wait_for_timeout(500)
        pg.locator("[data-id-thing]").nth(3).click(); pg.wait_for_timeout(300)
        check("a live channel: garten.byte/live/gps", "garten.byte/live/gps" in pg.inner_text("#id-sheet"))
        pg.click("#id-save"); pg.wait_for_timeout(1800)
        ent = node.names.state("@garten")["entries"]
        check("node: app/shop -> program, live/gps -> stream <device>/gps", ent.get("app/shop") == [{"kind": "app", "value": PROG}] and ent.get("live/gps") == [{"kind": "stream", "value": ME + "/gps"}])
        check("the live channel knows its address", node.live.view_channel(node.live.out["gps"])["address"] == "garten.byte/live/gps")
        t = pg.inner_text("#content")
        check("three rows with Open and Take off", all(x in t for x in ("garten.byte/blog", "garten.byte/app/shop", "garten.byte/live/gps")) and pg.locator("[data-id-off]").count() == 3)
        pg.screenshot(path=str(out / "identity_paths.png"), full_page=True)
        # the short address gets a path too (no bought name needed)
        pg.click("[data-id-add]"); pg.wait_for_timeout(500)
        pg.locator("[data-id-place]").nth(1).click(); pg.wait_for_timeout(300)
        pg.locator("[data-id-thing]").nth(0).click(); pg.wait_for_timeout(300)
        pg.fill("#id-folder", "garden"); pg.click("#id-save"); pg.wait_for_timeout(1800)
        st = node.identity_status()
        check("short address holds /garden -> Garden World (signed identity card, public now)", st["entries"].get("garden") == [{"kind": "content", "value": SITE}] and st["public"])
        check("row «" + addr + "/garden»", addr + "/garden" in pg.inner_text("#content"))
        # the browser: a path below the name opens the second site with the rest of the path; the program; the short address
        pg.evaluate("S.back=[]; go('mesh',{noHistory:true})"); pg.wait_for_timeout(800)
        pg.evaluate("FD.openAddress('garten.byte/blog/2026/x.html')"); pg.wait_for_timeout(2000)
        o = pg.evaluate("S.opt && S.opt.site")
        check("garten.byte/blog/2026/x.html opens Winter Blog, file 2026/x.html", o and o["id"] == SITE2 and o["path"] == "2026/x.html" and o["domain"] == "garten/blog")
        check("header reads garten.byte/blog", pg.inner_text("#header h1").strip() == "garten.byte/blog")
        pg.screenshot(path=str(out / "identity_browse_blog.png"))
        pg.evaluate("FD.openAddress('garten.byte/about.html')"); pg.wait_for_timeout(2000)
        o = pg.evaluate("S.opt && S.opt.site")
        check("garten.byte/about.html stays the main site", o and o["id"] == SITE and o["path"] == "about.html")
        pg.evaluate("FD.openAddress('garten.byte/app/shop/buy')"); pg.wait_for_timeout(2000)
        o = pg.evaluate("S.opt && S.opt.site")
        check("garten.byte/app/shop/buy opens the program with path buy", o and o["id"] == PROG and o["app"] and o["path"] == "buy")
        pg.evaluate(f"FD.openAddress('{addr}/garden')"); pg.wait_for_timeout(2000)
        o = pg.evaluate("S.opt && S.opt.site")
        check("the short address opens its site", o and o["id"] == SITE and o["domain"].startswith(addr.replace(".byte", "")))
        other = identity.short("ff" * 32)
        pg.evaluate(f"FD.openAddress('{other}')"); pg.wait_for_timeout(2000)
        check("an unknown short address: honest sentence, no «Take @name»", "Nobody shows anything" in pg.inner_text("#page-frame") and "Take @" not in pg.inner_text("#page-frame"))
        pg.screenshot(path=str(out / "identity_browse_unknown.png"))
        pg.evaluate("FD.openAddress('garten.byte/live/gps')"); pg.wait_for_timeout(2000)
        check("garten.byte/live/gps goes to Live and watches the channel", pg.evaluate("S.page") == "live" and (ME + "/gps") in node.live.inc)
        # one chat per person: a message from another device of a contact lands in the contact's chat
        A, B = "11" * 32, "22" * 32
        n = pg.evaluate("(() => { S.chats = S.chats || {}; MC.sync([{peer_id: '%s', person: '%s', mid: 'm9', direction: 'in', text: 'from my tablet', peer: 'Tablet'}]); return Object.keys(S.chats); })()" % (A, B))
        check("chat list keys the message by the person (contact), not by the device", n == [B] and pg.evaluate("S.chats['%s'].messages[0].text" % B) == "from my tablet")
        check("no page errors", not errors)
        for e in errors:
            print("   pageerror:", e)
finally:
    node.running = False
    shutil.rmtree(tmp, ignore_errors=True)
print("checks failed:", bad)
sys.exit(1 if bad else 0)
