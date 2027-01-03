"""Host > Program and the Browser for programs (ui/programs.js) against two REAL mesh nodes, headless, silent, no mouse.

Device A (PC) installs the exchange-bot package in the Host tab (Program side) through the UI: the rights the package asks
for are shown in plain words with switches, the own name @exchange-bot (bought before through the node API; buying is
names_test; its site is already the hello-api) is offered, Run installs and starts the program and hangs it under the name as
the path exchange-bot.byte/app/exchange-bot (decision 16.12.2026: programs are paths under a name, the name's site stays), and
its page opens in the Browser. Device B
(Ultrabook) opens hello.byte (hello-api, installed on A through the node API), fills the form and submits it: the answer
comes from the program on A over the BYTE link. Then the list «My programs», the log sheet with «Simulate a transfer»,
the settings sheet. Pictures for a phone, a desktop and the Phone B (800x360).

python tools/programs_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh)
"""
import json, os, pathlib, sys, tempfile, threading, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node, app_server
from mesh.balance import create_genesis

sys.path.insert(0, str(here))
import testenv
DIST = pathlib.Path(os.environ.get("BYTE_DIR") or here.parent.parent / "byte") / "examples" / "programs" / "dist"   # BYTE_DIR for worktrees (task 1fe5)
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "58" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": port, "price": 0,
         "settings": {"profile": "cheapest"}, "nearby": {"on": False, "allowed": ["wifi", "lan"]}, "crawler": {"first_s": 3600}}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


A = Node(cfg("PC", 18980, listen=[{"host": "127.0.0.1", "port": 18981, "kind": "wifi"}]))
B = Node(cfg("Ultrabook", 18982, connect=[{"host": "127.0.0.1", "port": 18981, "kind": "wifi"}]))
nodes = [A, B]
g = create_genesis("BYTE-Programs-UI", [[x.account.id, 50_000_000_000] for x in nodes])
for x in nodes:
    x.set_genesis(g); x.online = True; x.start()
    testenv.lab_name_price(x)    # no reward rounds in this lab: a bought name costs a test wage
srv = {}
for n in nodes:
    s = app_server(n); threading.Thread(target=s.serve_forever, daemon=True).start(); srv[n.name] = s
t0 = time.time()
while time.time() - t0 < 30 and not (A.links and B.links):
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
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>{window.__ownNet=(window.__ownNet||0)+1;return null},mesh:()=>null,
meshAsync:(id,path,body)=>{window.pyMesh(path,body).then((t)=>window.__mesh[id](t));}};"""
bad = 0


def check(name, cond, info=""):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name, info if not cond else "", flush=True)


def wait(pg, js, ms=20000):
    try:
        pg.wait_for_function(js, timeout=ms); return True
    except Exception:
        return False


def frame(pg):
    return pg.frame_locator("#site-frame")


# hello-api on A through the node API (the UI part is shown with the exchange-bot), named hello.byte
hello = A.programs.install(open(DIST / "hello-api.zip", "rb").read())
pid_hello = hello["pid"]
A.names_claim("exchange-bot")    # the own name the program will hang under (one name, 15.12.): Host offers the own names only
A.names_site("exchange-bot", "app", pid_hello)    # the name already shows a site (here the hello-api): installing must keep it
site_before = [t for t in A.names.state("@exchange-bot")["entries"][""]]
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
        a.evaluate("S.back=[]; go('hosting',{noHistory:true})"); a.wait_for_timeout(900)
        check("Host page has the two ways Web site | Program", a.evaluate("document.querySelectorAll('[data-ho-kind]').length") == 2)
        a.click("[data-ho-kind=program]"); a.wait_for_timeout(900)
        check("program side: how-card, package pick, own name line, run button visible without scrolling",
              a.evaluate("!!document.querySelector('#pr-zip') && !!document.querySelector('#ho-line') && !!document.querySelector('#ho-go') && document.querySelector('#ho-go').getBoundingClientRect().bottom <= window.innerHeight"),
              a.evaluate("document.querySelector('#ho-go') && document.querySelector('#ho-go').getBoundingClientRect().bottom + ' / ' + window.innerHeight"))
        check("engine shown", a.evaluate("(PRG.info && PRG.info.engine && PRG.info.engine.available) === true"), a.evaluate("JSON.stringify(PRG.info && PRG.info.engine)"))
        a.screenshot(path=str(out / "1-host-program-empty.png"))
        a.set_input_files("#pr-zip", str(DIST / "exchange-bot.zip"))
        check("package inspected: title, rights", wait(a, "PRG.pkg && !PRG.pkg.busy && PRG.pkg.manifest && PRG.pkg.manifest.name==='exchange-bot'"), a.evaluate("JSON.stringify(PRG.pkg && (PRG.pkg.err||PRG.pkg.manifest))"))
        check("rights in plain words with switches for pay and internet", a.evaluate("document.querySelectorAll('[data-pr-grant]').length") == 2 and "May send up to" in a.inner_text("#pr-grantbox") and "example.org" in a.inner_text("#pr-grantbox"))
        # the own name is offered (no typed name, nothing bought here) and Run is enabled (task 6246: before, Run stayed
        # disabled and the install claimed the bare word and failed with «Not your name»)
        check("own name offered: exchange-bot.byte chosen, no name field",
              wait(a, "HO.name==='exchange-bot' && !!document.querySelector('[data-ho-name=\"exchange-bot\"].on') && !document.querySelector('#ho-name')", 15000)
              and "exchange-bot.byte" in a.inner_text("#ho-line"), a.inner_text(".ho-namecard"))
        check("the line names the path and keeps the site", wait(a, "(document.querySelector('#ho-line')||{}).textContent.includes('exchange-bot.byte/app/exchange-bot')", 10000)
              and "stays" in a.inner_text("#ho-line") and "replace" not in a.inner_text("#ho-line"), a.inner_text("#ho-line"))
        check("Run is enabled once a package and the name are chosen", wait(a, "!document.querySelector('#ho-go').disabled", 15000),
              "HO.check = " + a.evaluate("JSON.stringify(HO.check)"))
        a.screenshot(path=str(out / "2-package-rights.png"), full_page=True)
        grants = a.evaluate("PRG.grants")
        a.click("#ho-go")
        check("installed: the program's page opens in the Browser", wait(a, "S.page==='mesh' && S.opt && S.opt.site && S.opt.site.app && S.opt.site.domain==='exchange-bot/app/exchange-bot' && S.opt.target==='https://exchange-bot.byte/app/exchange-bot/'", 60000),
              a.evaluate("PRG.err + ' ' + JSON.stringify(S.opt && [S.opt.target, S.opt.site && S.opt.site.domain])"))
        inst = A.programs.get("exchange-bot")
        check("installed with the chosen rights and running", inst is not None and inst.running is True
              and all(inst.grants[k]["on"] == grants[k]["on"] for k in ("pay", "net")), str(inst and inst.grants))
        ent = A.names.state("@exchange-bot").get("entries") or {}
        check("path entry app/exchange-bot points to the program", ent.get("app/exchange-bot") == [{"kind": "app", "value": inst.pid if inst else ""}], str(ent.get("app/exchange-bot")))
        check("the name's site, wallet and device are unchanged", ent.get("") == site_before, str(ent.get("")))
        check("A sees the bot's page (built by the program)", wait(a, "!!document.querySelector('#site-frame')") and "USDT" in frame(a).locator("h1").inner_text(timeout=20000))
        check("way line says own program, free", wait(a, "S.opt && S.opt.way && S.opt.way.own===true"))
        a.wait_for_timeout(600)
        a.screenshot(path=str(out / "3-exchange-bot-page-on-A.png"))
        pid_bot = A.programs.get("exchange-bot").pid
        # hello.byte -> hello-api (name set through the UI's node), then B opens it
        A.names_claim("hello"); A.names_site("hello", "app", pid_hello)       # a word is a nick @hello now (the page's /names/set with the bare word fails)
        t0 = time.time()
        while time.time() - t0 < 40 and not (B.names.resolve("hello.byte").get("targets") and B.names.resolve("exchange-bot.byte/app/exchange-bot").get("mount") and pid_hello[:16] in ((B.topo.get(A.signing_key.id) or {}).get("host") or {}).get("apps", [])):
            time.sleep(0.5)
        check("B knows hello.byte and that A runs the program", bool(B.names.resolve("hello.byte").get("targets")))
        m = page("Ultrabook")
        m.evaluate("S.back=[]; go('mesh',{noHistory:true})"); m.wait_for_timeout(600)
        m.evaluate("FD.openAddress('hello.byte')")
        check("B: hello.byte opens the program's page from A", wait(m, "S.opt && S.opt.site && S.opt.site.app", 30000) and "Hello API" in frame(m).locator("h1").inner_text(timeout=30000), m.evaluate("JSON.stringify(S.opt && S.opt.site)"))
        check("B: way line says BYTE network, not own, cost shown", wait(m, "S.opt && S.opt.way && S.opt.way.own===false && S.opt.way.via", 15000), m.evaluate("JSON.stringify(S.opt && S.opt.way)"))
        check("B: stylesheet of the package applied in the frame", frame(m).locator("body").evaluate("e=>getComputedStyle(e).backgroundColor") == "rgb(15, 18, 24)")
        m.screenshot(path=str(out / "4-hello-form-on-B.png"))
        frame(m).locator("input[name=name]").fill("Visitor from the Ultrabook")
        frame(m).locator("button").click()
        check("B: the form is answered by the program (POST over BYTE)", wait(m, "S.opt && S.opt.site && S.opt.site.method==='POST'", 20000) and wait(m, "true", 100) and "Hello, Visitor from the Ultrabook" in frame(m).locator(".hello").inner_text(timeout=30000))
        m.screenshot(path=str(out / "5-hello-greeted-on-B.png"))
        m.evaluate("FD.openAddress('hello.byte/api/time')")
        check("B: JSON API of the program shown", wait(m, "S.opt && S.opt.site && S.opt.site.path==='api/time'", 20000) and '"visits"' in frame(m).locator("pre").inner_text(timeout=30000))
        m.evaluate("FD.openAddress('exchange-bot.byte/app/exchange-bot')")
        check("B: exchange-bot.byte/app/exchange-bot opens the bot from A", wait(m, "S.opt && S.opt.site && S.opt.site.app && S.opt.site.id==='%s'" % pid_bot, 30000)
              and "USDT" in frame(m).locator("h1").inner_text(timeout=30000), m.evaluate("JSON.stringify(S.opt && S.opt.site)"))
        m.screenshot(path=str(out / "5b-bot-path-on-B.png"))
        m.evaluate("FD.openAddress('exchange-bot.byte')")
        check("B: exchange-bot.byte still shows the name's site (hello-api)", wait(m, "S.opt && S.opt.site && S.opt.site.id==='%s'" % pid_hello, 30000)
              and "Hello API" in frame(m).locator("h1").inner_text(timeout=30000), m.evaluate("JSON.stringify(S.opt && S.opt.site)"))
        check("B: never its own internet", m.evaluate("window.__ownNet||0") == 0 and not [u for u in m.ext if not u.startswith("file:")], str(m.ext[:3]))
        # My programs on A: list, log sheet with the test button, settings sheet
        a.evaluate("S.back=[]; go('hosting',{noHistory:true})"); a.wait_for_timeout(1200)
        check("A: My programs lists both with a status dot", wait(a, "document.querySelectorAll('.pr-row').length===2 && document.querySelectorAll('.pr-dot.running').length===2", 15000), a.evaluate("document.querySelectorAll('.pr-row').length"))
        a.evaluate("document.querySelector('.pr-list').scrollIntoView()"); a.wait_for_timeout(300)
        a.screenshot(path=str(out / "6-my-programs-on-A.png"))
        a.locator(".pr-list").screenshot(path=str(out / "6b-my-programs-list.png"))
        check("A: the list shows the bot's address", "exchange-bot.byte/app/exchange-bot" in a.inner_text(".pr-list"), a.inner_text(".pr-list"))
        a.click(f"[data-pr-log='{pid_bot}']"); a.wait_for_timeout(1200)
        check("A: log sheet shows the program's log and the test button", "exchange-bot started" in a.inner_text("#pr-log") and a.is_visible("#pr-log-test"))
        a.click("#pr-log-test"); a.wait_for_timeout(2500)
        check("A: simulated transfer is in the log (unknown sender -> unmatched)", "TEST transfer" in a.inner_text("#pr-log") and "unmatched" in a.inner_text("#pr-log"), a.inner_text("#pr-log")[-300:])
        a.screenshot(path=str(out / "7-log-sheet-on-A.png"))
        a.click("#pr-sheet-x"); a.wait_for_timeout(400)
        a.click(f"[data-pr-cog='{pid_bot}']"); a.wait_for_timeout(1000)
        check("A: settings sheet has rights (pay, internet) and the config fields from program.json", a.locator("#pr-pay-on").count() == 1 and a.is_visible("#pr-net-hosts") and a.evaluate("document.querySelectorAll('[data-pr-cfg]').length") >= 6)
        a.screenshot(path=str(out / "8-settings-sheet-on-A.png"))
        a.fill("[data-pr-cfg=merchant]", "0x" + "ab" * 20); a.click("#pr-save"); a.wait_for_timeout(1500)
        check("A: saved config reaches the node", A.programs.get("exchange-bot").config.get("merchant") == "0x" + "ab" * 20, A.programs.get("exchange-bot").config.get("merchant"))
        a.click(f"[data-pr-toggle='{pid_bot}']"); a.wait_for_timeout(1500)
        check("A: Stop works", A.programs.get("exchange-bot").running is False and wait(a, "document.querySelectorAll('.pr-dot.running').length===1", 10000))
        a.click(f"[data-pr-toggle='{pid_bot}']"); a.wait_for_timeout(1500)
        check("A: Start works", A.programs.get("exchange-bot").running is True)
        # other screens
        w = page("PC", 1280, 800); w.evaluate("HO.kind='program'; S.back=[]; go('hosting',{noHistory:true})"); w.wait_for_timeout(1200)
        w.screenshot(path=str(out / "9-host-program-desktop.png"))
        k = page("PC", 800, 360); k.evaluate("HO.kind='program'; S.back=[]; go('hosting',{noHistory:true})"); k.wait_for_timeout(1200)
        k.screenshot(path=str(out / "10-host-program-phone_b.png"))
        check("no page errors", not a.errors and not m.errors and not w.errors, str((a.errors + m.errors + w.errors)[:3]))
        b.close()
finally:
    for x in nodes:
        x.running = False; x.programs.running = False
        for q in list(x.programs.items.values()):
            q.stop()
        for l in list(x.links.values()):
            l.close()
print("FAILS:", bad, flush=True)
os._exit(1 if bad else 0)   # the nodes' daemon threads still write: a normal exit ended in a fatal error at shutdown
