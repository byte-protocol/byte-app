"""BYTE Names in the app against a REAL mesh node, ONE name for everything (owner 15.12.2026): Settings > Me > My names (one
page, also behind the Wallet card) -> Choose a name (a word taken as @word OR as an older word.byte domain is refused with
suggestions) -> the main name big with its state in plain words, one sentence and Share / Web site / Renew -> a second name,
«Main name» moves it -> renew tapped twice pays once -> Host offers only the own names (no typing, no second purchase) and
writes the site into the name -> the address bar opens word.byte; a free word offers «Take @word». The page talks to the
node through BYTEHost.meshAsync.
Usage: python names_test.py OUT_DIR   (BYTE_MESH_DIR = folder of byte-mesh, default ../byte-mesh)"""
import json, os, pathlib, shutil, sys, tempfile, time
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, str(pathlib.Path(os.environ.get("BYTE_MESH_DIR", here.parent.parent / "byte-mesh"))))
os.environ["BYTE_FREE_NAME"] = "0"     # starts from «no name yet»; the free random name: tools/free_name_test.py
from mesh.node import Node
from mesh.balance import create_genesis
sys.path.insert(0, str(here))
import testenv

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()
cfgp = os.path.join(tmp, "n.json")
json.dump({"name": "Phone", "data_dir": os.path.join(tmp, "d"), "join_key": "22" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": 18795,
           "price": 0, "settings": {"profile": "cheapest"}}, open(cfgp, "w"))
node = Node(cfgp)
other = SigningKey = None
from mesh.crypto import SigningKey
rival = SigningKey()
g = create_genesis("names-ui", [[node.account.id, 1_000_000], [rival.id, 1000]])
node.set_genesis(g); node.online = True; node.start()
testenv.lab_name_price(node)    # no reward rounds in this lab: a bought name costs a test wage (1 BYTE a day of a relay place)
# a name somebody else already holds (arrives as signed records, like from a neighbour)
from mesh import names as N
from mesh.balance import Ledger
rl = Ledger(g, rival)
node.names.add(N.sign_record(rival, "claim", "kaffeehaus", years=1, fee=rl.pay(N.TEAM_ACCOUNT, 100)))   # an older domain: the word is taken


def mesh(path, body):
    d = json.loads(body) if body else {}
    try:
        if path == "/info":
            return json.dumps({"id": node.signing_key.id, "account": node.account.id})
        if path == "/status":
            return json.dumps(node.status())
        if path == "/names":
            return json.dumps(node.names_info())
        if path == "/names/fees":
            return json.dumps(node.names.fee_log())
        if path == "/names/aliases":
            return json.dumps(node.names.aliases())
        if path == "/names/check":
            return json.dumps(node.names_check(d.get("name", ""), int(d.get("years", 1))))
        if path == "/names/resolve":
            return json.dumps(node.names_resolve(d["text"], wait=0.2))
        if path == "/names/claim":
            return json.dumps(node.names_claim(d["name"], d.get("years", 1), d.get("entries")))
        if path == "/names/set":
            return json.dumps(node.names_set(d["name"], d["entries"]))
        if path == "/names/renew":
            return json.dumps(node.names_renew(d["name"], d.get("years", 1)))
        if path == "/names/main":
            return json.dumps(node.names_main(d["name"]))
        if path == "/names/site":
            return json.dumps(node.names_site(d["name"], d.get("kind", "content"), d.get("value")))
        if path == "/shares":
            return json.dumps({"mine": []})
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
        pg.evaluate("S.back=[]; go('settings',{noHistory:true})"); pg.wait_for_timeout(800)
        pg.evaluate("go('myprofile')"); pg.wait_for_timeout(1200)
        # My profile has the @name row (opens My names); the second row «My names» of the account group is left out there (task 909d)
        # (this lab page has no /contacts bridge, so the @name row itself is not drawn here; nick_test checks it with real nodes)
        check("Settings > Me (My profile): the account rows Backup / Restore, no second «My names» row", "Backup" in pg.inner_text("#content") and "Restore" in pg.inner_text("#content") and pg.locator("[data-go-names]").count() == 0)
        pg.evaluate("go('names')"); pg.wait_for_timeout(1200)
        check("one page «My names», empty: honest text", "No name yet" in pg.inner_text("#content") and "name.byte" in pg.inner_text("#content"))
        pg.screenshot(path=str(out / "namen_leer.png"))
        pg.click("[data-nk-new]"); pg.wait_for_timeout(600)
        pg.fill("#nk-in", "kaffeehaus"); pg.wait_for_timeout(1300)
        t = pg.inner_text("#content")
        check("a word taken as an older domain is taken as @word too, with suggestions", "taken" in t and pg.locator("[data-nk-pick]").count() >= 1, )
        pg.screenshot(path=str(out / "namen_vergeben.png"))
        pg.fill("#nk-in", "gartenhaus"); pg.wait_for_timeout(1300)
        t = pg.inner_text("#content")
        check("free: «@gartenhaus and gartenhaus.byte are free»", "@gartenhaus and gartenhaus.byte are free" in t and pg.is_enabled("#nk-go"))
        pg.screenshot(path=str(out / "namen_frei.png"))
        bal = node.ledger.balance()
        pg.click("#nk-go"); pg.wait_for_timeout(1800)
        check("claimed once: fee to the relay pot, @gartenhaus owned by this wallet", node.names.state("@gartenhaus")["owner"] == node.account.id and bal - node.ledger.balance() == 100)
        t = pg.inner_text("#content")
        check("main name big, gartenhaus.byte, state in plain words, one sentence", "@gartenhaus" in t and "gartenhaus.byte" in t and "· valid until" in t
              and "Friends add you with @gartenhaus instead of a QR code" in t)
        check("actions with icons: Share, Add web site, Renew", pg.locator(".nk-act .round svg").count() == 3 and all(x in t for x in ("Share", "Add web site", "Renew")))
        pg.screenshot(path=str(out / "namen_hauptname.png"), full_page=True)
        # double tap on renew: one renewal, paid once
        bal = node.ledger.balance()
        pg.evaluate("document.querySelector('.nk-main [data-nk-renew]').click(); document.querySelector('.nk-main [data-nk-renew]').click()")
        pg.wait_for_timeout(1500)
        check("renew tapped twice: only one renewal, 1 BYTE paid once", bal - node.ledger.balance() == 100
              and sum(1 for r in node.names.proof("@gartenhaus") if r["op"] == "renew") == 1)
        print("   renew records:", [r["op"] for r in node.names.proof("@gartenhaus")], "paid", bal - node.ledger.balance())
        r2 = node.names_renew("@gartenhaus")
        check("the node itself refuses a second renewal within 2 minutes (API, not only the button)", r2.get("already") is True and bal - node.ledger.balance() == 100)
        # a second name, then «Main name»
        node.clock_skew = 0
        pg.evaluate("NK.check=null; go('nicknew')"); pg.wait_for_timeout(500)
        pg.fill("#nk-in", "zweitname"); pg.wait_for_timeout(1300)
        pg.click("#nk-go"); pg.wait_for_timeout(1800)
        t = pg.inner_text("#content")
        check("second name listed under «More names» with Main name / Web site / Renew", "More names" in t and "@zweitname" in t and pg.locator("[data-nk-main]").count() == 1)
        pg.click("[data-nk-main]"); pg.wait_for_timeout(1800)
        check("«Main name» moves it: node and page say @zweitname", node.names_info()["nick"] == "@zweitname" and pg.inner_text(".nk-main h2") == "@zweitname")
        pg.screenshot(path=str(out / "namen_zweiter.png"), full_page=True)
        # Host: only the own names, no typing; the site goes into the name
        pg.evaluate("go('hosting')"); pg.wait_for_timeout(1500)
        t = pg.inner_text("#content").replace(chr(10), " ")
        check("Host: no text field for a name, chips of the own names, the main name chosen", pg.locator("#ho-name").count() == 0
              and pg.locator("[data-ho-name]").count() == 2 and "Your site opens at zweitname.byte" in t and "@zweitname for contacts" in t, )
        print("   host:", t[:600].replace(chr(10), " | "))
        pg.screenshot(path=str(out / "namen_host.png"), full_page=True)
        site = "ab" * 16
        node.names_site("zweitname", "content", site)
        check("site in the name: @zweitname keeps wallet + device, zweitname.byte opens the site",
              [t_["kind"] for t_ in node.names.state("@zweitname")["entries"][""]] == ["wallet", "node", "content"]
              and node.names_resolve("zweitname.byte", wait=0.1)["targets"] == [{"kind": "content", "value": site}])
        # address bar
        pg.evaluate("S.back=[]; go('mesh',{noHistory:true})"); pg.wait_for_timeout(800)
        pg.evaluate("loadPage('gartenhaus.byte')"); pg.wait_for_timeout(1200)
        check("address bar: gartenhaus.byte belongs to @gartenhaus, no site yet", "belongs to @gartenhaus" in pg.inner_text("#page-frame"))
        pg.screenshot(path=str(out / "namen_adresszeile.png"))
        pg.evaluate("loadPage('niemandsland.byte')"); pg.wait_for_timeout(1200)
        check("free word offers «Take @niemandsland»", "is free" in pg.inner_text("#page-frame") and "Take @niemandsland" in pg.inner_text("#page-frame"))
        check("no page errors", not errors)
        if errors:
            print(errors)
        b.close()
finally:
    node.running = False
    shutil.rmtree(tmp, ignore_errors=True)
print("FAILED" if bad else "ALL OK")
sys.exit(1 if bad else 0)

