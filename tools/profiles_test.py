"""Profiles end to end with the real byte-app.exe (service mode, own temp data folder, own ports, with its own node) and the real UI.
Checks: profile switcher in the header, "Add profile" through the UI, every profile has its own purse and account address, a switch opens
the whole app in the other profile (own settings, own secure storage, own node with exactly those keys), nothing leaks between profiles,
"Earnings go to" pauses the relay of the profile that does not earn. Usage: python profiles_test.py EXE OUT_DIR"""
import json, os, pathlib, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

exe, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
data = pathlib.Path(tempfile.mkdtemp(prefix="byte-profiles-"))
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import testenv
PORT, MESH, NODE = testenv.free_ports(3)     # free ports (fixed ones fell into Windows' reserved ranges)
env = dict(os.environ, BYTE_DATA=str(data), BYTE_MESH=f"http://127.0.0.1:{MESH}", BYTE_NODE=f"http://127.0.0.1:{NODE}", BYTE_NAME="TESTPC")
env = testenv.quiet_env(env)     # the spawned nodes never touch the real hotspot
fail = 0
def check(ok, text):
    global fail; fail += (not ok); print(("ok   " if ok else "FAIL ") + text)
def start():
    return subprocess.Popen([exe, "--service", "--port", str(PORT)], env=env, creationflags=0x08000000 if os.name == "nt" else 0)
def address():
    for _ in range(80):
        try: return (data / "service-address.txt").read_text().strip()
        except OSError: time.sleep(0.25)
def node_info():
    # the shell's copy is wrapped since task 3812 (mesh-token.bin); the node's own config carries the token in clear
    tokens = [p for p in [data / "node" / "config.json", *(data / "profiles").glob("*/node/config.json")] if p.exists()]
    for p in tokens:
        try:
            tok = json.loads(p.read_text(encoding="utf-8")).get("token", "")
            rq = urllib.request.Request(f"http://127.0.0.1:{MESH}/api/info", headers={"X-Byte-Token": tok})
            return json.load(urllib.request.urlopen(rq, timeout=3))
        except Exception: pass
    return None
def wait(fn, secs=40):
    end = time.time() + secs
    while time.time() < end:
        v = fn()
        if v: return v
        time.sleep(0.5)
(data / "run-as-node.json").write_text('{"on": true}')
proc = start(); url = address()
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 420, "height": 820})
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url); pg.wait_for_timeout(800)
        pg.evaluate("localStorage.setItem('byte.settings','{\"setUp\":true,\"marker\":\"main-only\"}'); localStorage.setItem('byte.cn.relayAsked','1')"); pg.reload(); pg.wait_for_timeout(1200)
        check(pg.locator("#profile-switch").count() == 1 and pg.locator("#profile-switch").get_attribute("title") == "Me", "header shows the profile switcher (round avatar + name)")
        main_node = wait(node_info)
        check(bool(main_node), "the node of the first profile runs")
        # first profile keeps its old data: rename to the owner through the profile page
        pg.evaluate("go('profile',{id:'main'})"); pg.wait_for_timeout(500)
        pg.fill("#p-name", "Alice"); pg.click("#p-save"); pg.wait_for_timeout(700)
        check(pg.locator("#profile-switch").get_attribute("title") == "Alice", "first profile renamed (name can be changed)")
        # add two profiles with the calls of the Add profile page (fresh 12 words each; the whole UI flow with the words check and
        # the switch is in profile_add_test.py)
        for name in ("Genesis", "BYTE Search"):
            r = pg.evaluate("n => fetch('/host/profile/words/new',{method:'POST',body:'{}'}).then(r=>r.json()).then(w => fetch('/host/profile/add',{method:'POST',body:JSON.stringify({name:n,icon:'star',words:w.words.join(' ')})})).then(r=>r.json())", name)
            check(r.get("ok") is True, f"profile {name} added with its own 12 words")
        pg.reload(); pg.wait_for_timeout(1200)
        pg.click("#profile-switch"); pg.wait_for_timeout(500)
        pg.screenshot(path=str(out / "profil_menue.png"))
        rows = pg.locator(".profile-row[data-switch]").all_inner_texts()
        check(len(rows) == 3 and any("Genesis" in r for r in rows) and any("BYTE Search" in r for r in rows), f"menu lists the three profiles: {[r.splitlines()[0] for r in rows]}")
        pg.keyboard.press("Escape")
        lst = json.loads(pg.evaluate("fetch('/host/profiles',{method:'POST',body:'{}'}).then(r=>r.text())"))
        purses = {x["name"]: x["purse"] for x in lst["list"]}; accts = {x["name"]: x["account"] for x in lst["list"]}
        check(len(set(purses.values())) == 3 and all(len(v) == 64 for v in purses.values()), "three different purse addresses")
        check(len(set(accts.values())) == 3 and not set(accts.values()) & set(purses.values()), "three different account addresses, none equal to a purse")
        check(main_node and main_node.get("id", main_node.get("adr")) == purses["Alice"], "the running node is exactly the purse of the first profile")
        # secure storage of the first profile
        key = "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60"
        put = pg.evaluate(f"fetch('/host/secret',{{method:'POST',body:JSON.stringify({{op:'put',id:'k1',value:'{key}'}})}}).then(r=>r.json())")
        check(put.get("ok") is True, "key stored in the secure storage of the first profile")
        pg.screenshot(path=str(out / "profil_owner_wallet.png"))
        # switch to Genesis through the menu
        pg.click("#profile-switch"); pg.wait_for_timeout(300)
        pg.locator(".profile-row[data-switch]", has_text="Genesis").click()
        pg.wait_for_function("document.querySelector('#profile-switch') && document.querySelector('#profile-switch').title=='Genesis'", timeout=60000); pg.wait_for_timeout(1500)
        check(pg.locator("#profile-switch").get_attribute("title") == "Genesis", "switch reloaded the whole app in profile Genesis")
        check("main-only" not in (pg.evaluate("localStorage.getItem('byte.settings')") or ""), "settings of the first profile are not visible in Genesis")
        has = pg.evaluate("fetch('/host/secret',{method:'POST',body:JSON.stringify({op:'has',id:'k1'})}).then(r=>r.json())")
        check(has.get("ok") is False, "secure storage of the first profile is not visible in Genesis")
        pg.evaluate("localStorage.setItem('byte.settings','{\"setUp\":true,\"marker\":\"genesis-only\"}')"); pg.reload(); pg.wait_for_timeout(1200)
        node = wait(lambda: (lambda n: n if n and n.get("id", n.get("adr")) == purses["Genesis"] else None)(node_info()), 60)
        check(bool(node), "the node of this device now runs with the keys of Genesis (one device, one node)")
        pg.screenshot(path=str(out / "profil_genesis_wallet.png"))
        pg.evaluate("go('settings')"); pg.wait_for_timeout(500)
        check("Genesis" in pg.inner_text(".hub-profile") and "Name, picture, @name, backup" in pg.inner_text(".hub-profile"), "settings show the profile card")
        # relay earnings: the first profile earns, so the node of Genesis does not relay
        cfg = json.loads((data / "profiles" / next(x["id"] for x in lst["list"] if x["name"] == "Genesis") / "node" / "config.json").read_text())
        check(cfg.get("pause_relay") is True, "Genesis does not relay while the first profile gets the earnings")
        # back to the owner
        pg.click("#profile-switch"); pg.wait_for_timeout(300)
        pg.locator(".profile-row[data-switch]", has_text="Alice").click()
        pg.wait_for_function("document.querySelector('#profile-switch') && document.querySelector('#profile-switch').title=='Alice'", timeout=60000); pg.wait_for_timeout(1500)
        check("main-only" in (pg.evaluate("localStorage.getItem('byte.settings')") or ""), "back in the first profile its own settings are still there")
        has = pg.evaluate("fetch('/host/secret',{method:'POST',body:JSON.stringify({op:'has',id:'k1'})}).then(r=>r.json())")
        check(has.get("ok") is True, "its key is still in its secure storage")
        node = wait(lambda: (lambda n: n if n and n.get("id", n.get("adr")) == purses["Alice"] else None)(node_info()), 60)
        check(bool(node), "the node is the first profile's node again")
        check(not errs, f"no page errors {errs[:2]}")
        b.close()
finally:
    # stop what the test started: the app and its test node (found by their own ports)
    subprocess.run(["taskkill", "/F", "/PID", str(proc.pid)], capture_output=True)
    pids = subprocess.run(["netstat", "-ano", "-p", "tcp"], capture_output=True, text=True, encoding="oem", errors="replace").stdout.splitlines()
    for l in pids:
        if l.split()[1:3] in ([f"127.0.0.1:{MESH}", "0.0.0.0:0"], [f"127.0.0.1:{PORT}", "0.0.0.0:0"]):
            subprocess.run(["taskkill", "/F", "/PID", l.split()[-1]], capture_output=True)
time.sleep(1); shutil.rmtree(data, ignore_errors=True)   # test profiles and their keys are gone again
print("FAILED" if fail else "ALL OK"); sys.exit(1 if fail else 0)


