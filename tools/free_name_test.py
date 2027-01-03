"""Free random name + own name with the fee to the relay pot (owner 15.12.2026 16:53 «Yes», task 8723), app against a REAL
mesh node: the wallet gets its free name by itself (@<word><6 digits>, no fee); Wallet card and My names show it as «Your
free name» with «Change name»; choosing an own name shows the price (relay days x day wage, 003e) and «goes into the next round's reward»; a name the
wallet cannot pay is said on the page and Claim stays off (task 1fe5).
Usage: python free_name_test.py OUT_DIR   (BYTE_MESH_DIR = folder of byte-mesh, default ../byte-mesh)"""
import json, os, pathlib, re, shutil, sys, tempfile, time
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, str(pathlib.Path(os.environ.get("BYTE_MESH_DIR", here.parent.parent / "byte-mesh"))))
os.environ["BYTE_FREE_NAME"] = "1"
from mesh.node import Node
from mesh.balance import create_genesis

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()
cfgp = os.path.join(tmp, "n.json")
json.dump({"name": "Phone", "data_dir": os.path.join(tmp, "d"), "join_key": "22" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": 18797,
           "price": 0, "settings": {"profile": "cheapest"}}, open(cfgp, "w"))
node = Node(cfgp)
other = SigningKey = None
from mesh.crypto import SigningKey
rival = SigningKey()
g = create_genesis("free-name-ui", [[node.account.id, 1_000_000], [rival.id, 1000]])
node.set_genesis(g); node.online = True; node.start()
from mesh import names as N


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
        node.names_free()
        free = N.free_names(node.account.id)[0]
        s = node.names.state(free)
        check(f"the wallet got its free name {free} without a fee", s.get("owner") == node.account.id and node.ledger.balance() == 1_000_000)
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1500)
        pg.evaluate("go('start')"); pg.wait_for_timeout(1500)
        t = pg.inner_text("#content")
        check("Wallet card: the free name, «Your free name · tap to choose your own»", free in t and "Your free name · tap to choose your own" in t)
        pg.screenshot(path=str(out / "1-wallet-free-name.png"))
        pg.evaluate("go('names')"); pg.wait_for_timeout(1200)
        t = pg.inner_text("#content")
        check("My names: the free name big, «Change name», the fee goes into the next round's reward = the relay pot (owner 16.12. 15:07, wording 909d)", free in t and "Change name" in t
              and "Your own name costs a fee that goes into the next round's reward (the relay pot), not to a person." in t)
        pg.screenshot(path=str(out / "2-my-names-free.png"))
        pg.click(".nk-act[data-nk-new]"); pg.wait_for_timeout(800)
        pg.fill("#nk-in", "gartenhaus"); pg.wait_for_timeout(1300)
        t = pg.inner_text("#content")
        check("Change name: price and «goes into the next round's reward», the free name stays",
              "the fee goes into the next round's reward" in t and f"Your free name {free} stays yours." in t and "Team" not in t)
        # no relay wage settled in this lab network: the price is the whole relay pot of a day, and the page says so (T17, task 909d)
        check("price without a settled wage: the note «No relay wage settled in this network yet» and «one relay place earns»", "No relay wage settled in this network yet" in t and "one relay place earns in 1 day" in t)
        pg.screenshot(path=str(out / "3-change-name-price.png"))
        pg.fill("#nk-in", free[1:]); pg.wait_for_timeout(1300)
        check("another wallet's free form cannot be typed in: own free name is «already yours»", "already own" in pg.inner_text("#content"))
        pg.fill("#nk-in", "glen-123456"); pg.wait_for_timeout(1300)
        check("a look-alike of a free name is refused", "kept for free names" in pg.inner_text("#content"))
        pg.fill("#nk-in", "gartenhaus"); pg.wait_for_timeout(1300)
        # task 1fe5: the price follows the day wage of a relay place (003e); with the full pot of the rule standing in it is far
        # more than this wallet has: the page says so and the button stays off (before: a tap and an error toast)
        t = pg.inner_text("#content")
        check("a name the wallet cannot pay: «not enough for this name yet», Claim off",
              "not enough for this name yet" in t and pg.evaluate("document.querySelector('#nk-go').disabled"))
        pg.screenshot(path=str(out / "3a-not-enough.png"))
        # the paid claim itself (commit, reveal after the confirmers, fee into the next round's reward) is tested in byte-mesh
        # tests/test_names*.py and test_nameprice; before the network has a day of relay wages the price is the whole pot
        check("no page errors", not errors)
        if errors:
            print(errors[:3])
        b.close()
finally:
    node.running = False
    shutil.rmtree(tmp, ignore_errors=True)
print("FAILED:", bad) if bad else print("all OK")
sys.exit(1 if bad else 0)
