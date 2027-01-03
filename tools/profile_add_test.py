"""Add profile end to end with the real byte-app.exe (service mode, own temp data folder, own ports, own node) and the real UI:
New profile -> name optional (anonymous) -> 12 fresh words -> tap 3 of them back (a wrong tap is refused) -> the profile opens
with its own wallet and address; Backup shows the same 12 words (hidden until tapped); Restore with 12 words gives the same
account back; profiles never share keys, words, settings or balance. The words are only compared inside this script and never
printed; screenshots of the word pages are blurred. Usage: python profile_add_test.py EXE OUT_DIR"""
import json, os, pathlib, re, shutil, subprocess, sys, tempfile, time, urllib.request
from playwright.sync_api import sync_playwright

exe, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
data = pathlib.Path(tempfile.mkdtemp(prefix="byte-profileadd-"))
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import testenv
PORT, MESH, NODE = testenv.free_ports(3)     # free ports (fixed ones fell into Windows' reserved ranges)
env = dict(os.environ, BYTE_DATA=str(data), BYTE_MESH=f"http://127.0.0.1:{MESH}", BYTE_NODE=f"http://127.0.0.1:{NODE}", BYTE_NAME="TESTPC")
env = testenv.quiet_env(env)     # the spawned nodes never touch the real hotspot
fail = 0
def check(ok, text):
    global fail; fail += (not ok); print(("ok   " if ok else "FAIL ") + text)
def address():
    for _ in range(80):
        try: return (data / "service-address.txt").read_text().strip()
        except OSError: time.sleep(0.25)
BLUR = "document.querySelectorAll('.word-grid li, .quiz .chip, #r-words').forEach(e => e.style.filter = 'blur(6px)')"
def shot(pg, name, blur=False):
    if blur: pg.evaluate(BLUR)
    pg.screenshot(path=str(out / f"{name}.png"))
def profiles(pg):
    return json.loads(pg.evaluate("fetch('/host/profiles',{method:'POST',body:'{}'}).then(r=>r.text())"))
def wait_profile(pg, name):
    pg.wait_for_function(f"document.querySelector('#profile-switch') && document.querySelector('#profile-switch').title=={json.dumps(name)}", timeout=60000)
    pg.wait_for_timeout(1500)

(data / "run-as-node.json").write_text('{"on": true}')
proc = subprocess.Popen([exe, "--service", "--port", str(PORT)], env=env, creationflags=0x08000000 if os.name == "nt" else 0)
url = address()
secrets = []   # every word list seen here, to look for them in files afterwards
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 420, "height": 860})
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(url); pg.wait_for_timeout(800)
        pg.evaluate("localStorage.setItem('byte.settings','{\"setUp\":true,\"marker\":\"main-only\"}'); localStorage.setItem('byte.cn.relayAsked','1')"); pg.reload(); pg.wait_for_timeout(1500)
        main = next(x for x in profiles(pg)["list"] if x["id"] == "main")
        check(main["words"] is True and len(main["account"]) == 64, "a fresh install: the first profile has 12 words and an account address")
        # ---- New profile through the UI ----
        pg.click("#profile-switch"); pg.wait_for_timeout(300); shot(pg, "01_menue")
        pg.click("[data-add]"); pg.wait_for_timeout(400); shot(pg, "02_neu_oder_wiederherstellen")
        check(pg.locator("[data-step=name]").count() == 1 and pg.locator("[data-step=restore]").count() == 1, "Add profile offers: create new, restore with 12 words")
        pg.click("[data-step=name]"); pg.wait_for_timeout(300); shot(pg, "03_name_optional")
        pg.click("#a-next"); pg.wait_for_timeout(600)
        words = pg.locator(".word-grid li").evaluate_all("l => l.map(e => e.lastChild.textContent)"); secrets.append(words)
        check(len(words) == 12 and all(re.fullmatch("[a-z]{3,8}", w) for w in words), "12 words are shown, numbered")
        shot(pg, "04_zwoelf_woerter_verpixelt", blur=True)
        pg.click("#a-wrote"); pg.wait_for_timeout(300)
        # one wrong tap is refused
        ask = int(re.search(r"#(\d+)", pg.inner_text(".quiz-ask")).group(1)) - 1
        wrong = next(x for x in pg.locator("[data-pick]").all_inner_texts() if x != words[ask])
        pg.locator("[data-pick]", has_text=re.compile(f"^{wrong}$")).first.click(); pg.wait_for_timeout(300)
        check(pg.locator(".quiz .chip.wrong").count() == 1 and pg.locator(".quiz-dots .done").count() == 0, "a wrong word is refused, the check stays")
        shot(pg, "05_pruefung_verpixelt", blur=True)
        for i in range(3):
            ask = int(re.search(r"#(\d+)", pg.inner_text(".quiz-ask")).group(1)) - 1
            check(pg.locator("[data-pick]").count() == 6, f"check {i + 1}: word #{ask + 1}, six to choose from")
            pg.locator("[data-pick]", has_text=re.compile(f"^{words[ask]}$")).first.click(); pg.wait_for_timeout(400)
        lst = profiles(pg)
        new = next((x for x in lst["list"] if x["id"] != "main"), None)
        check(bool(new) and new["name"].startswith("BYTE-"), f"without a name the profile is anonymous: {new and new['name']}")
        wait_profile(pg, new["name"])
        check(pg.evaluate("((window.BYTE_SHELL||{}).profile||{}).id") == new["id"], "the new profile is open")
        check(pg.evaluate("S.page") == "start", "it opens on the wallet")
        txt = pg.inner_text("#content")
        check(new["account"][:10] in txt and new["account"][-8:] in txt, "the wallet shows the new address")
        check(new["account"] != main["account"] and new["purse"] != main["purse"], "own account and own purse, different from the first profile")
        check(pg.locator("#go-button").count() == 0 and "main-only" not in (pg.evaluate("localStorage.getItem('byte.settings')") or ""), "no welcome again, and no settings of the first profile")
        check(pg.evaluate("localStorage.getItem('byte.cn.relayAsked')") == "1", "the relay question is not asked a second time")
        shot(pg, "06_neues_profil_wallet_mit_adresse")
        # ---- Backup shows the same words, hidden until tapped ----
        pg.evaluate("go('backup')"); pg.wait_for_timeout(800)
        check(pg.locator(".word-grid li").count() == 0 and pg.locator("#b-show").count() == 1, "Backup hides the words until tapped")
        shot(pg, "07_backup_verdeckt")
        pg.click("#b-show"); pg.wait_for_timeout(300)
        check(pg.locator(".word-grid li").evaluate_all("l => l.map(e => e.lastChild.textContent)") == words, "Backup shows exactly the 12 words of this profile")
        # ---- Restore: the same words cannot come twice; a typo is caught ----
        pg.click("#profile-switch"); pg.wait_for_timeout(300); pg.click("[data-add]"); pg.wait_for_timeout(300)
        pg.click("[data-step=restore]"); pg.wait_for_timeout(300)
        pg.fill("#r-words", " ".join(words[:11])); pg.wait_for_timeout(300)
        check("11 of 12" in pg.inner_text("#r-state"), "restore counts the words")
        pg.fill("#r-words", " ".join(words)); pg.wait_for_timeout(800)
        check("already here" in pg.inner_text("#r-state"), "the same account is not added twice")
        # ---- Restore a known account (words of a second device, made by the shell) ----
        other = pg.evaluate("fetch('/host/profile/words/new',{method:'POST',body:'{}'}).then(r=>r.json())")["words"]; secrets.append(other)
        pg.fill("#r-words", "1. " + " ".join(w.upper() if i == 0 else w for i, w in enumerate(other))); pg.wait_for_timeout(800)
        st = pg.inner_text("#r-state")
        check("12 words fit" in st, "restore accepts numbers and capitals")
        shot(pg, "08_wiederherstellen_verpixelt", blur=True)
        pg.fill("#a-name", "Restored"); pg.click("#r-go")
        wait_profile(pg, "Restored")
        restored = next(x for x in profiles(pg)["list"] if x["name"] == "Restored")
        check(restored["account"][:6] in st, "restored profile has the account the check showed")
        pg.evaluate("go('backup')"); pg.wait_for_timeout(800); pg.click("#b-show"); pg.wait_for_timeout(300)
        check(pg.locator(".word-grid li").evaluate_all("l => l.map(e => e.lastChild.textContent)") == other, "restored profile keeps its words for Backup")
        accts = [x["account"] for x in profiles(pg)["list"]]; purses = [x["purse"] for x in profiles(pg)["list"]]
        check(len(set(accts)) == 3 and len(set(purses)) == 3, "three profiles, three accounts, three purses")
        # ---- back to the first profile: its own things are still there ----
        pg.click("#profile-switch"); pg.wait_for_timeout(300)
        pg.locator(".profile-row[data-switch]").first.click()
        wait_profile(pg, "Me")
        check("main-only" in (pg.evaluate("localStorage.getItem('byte.settings')") or ""), "back in the first profile its settings are there")
        shot(pg, "09_zurueck_im_ersten_profil")
        check(not errs, f"no page errors {errs[:2]}")
        b.close()
finally:
    subprocess.run(["taskkill", "/F", "/PID", str(proc.pid)], capture_output=True)
    for l in subprocess.run(["netstat", "-ano", "-p", "tcp"], capture_output=True, text=True, encoding="oem", errors="replace").stdout.splitlines():   # German Windows: cp850, not utf-8 (task 1fe5)
        if l.split()[1:3] in ([f"127.0.0.1:{MESH}", "0.0.0.0:0"], [f"127.0.0.1:{PORT}", "0.0.0.0:0"]):
            subprocess.run(["taskkill", "/F", "/PID", l.split()[-1]], capture_output=True)
    time.sleep(1)
    # no words in any log or plain file of the data folder (keys.json holds keys, never words; Windows wraps words.bin)
    leaks = []
    for f in data.rglob("*"):
        if f.is_file() and f.stat().st_size < 5_000_000:
            t = f.read_bytes().decode("utf-8", "ignore").lower()
            if any(" ".join(w[:4]) in t for w in secrets): leaks.append(f.name)
    check(not leaks, f"the 12 words are in no file of the data folder in plain text {leaks}")
    shutil.rmtree(data, ignore_errors=True)
    check(not data.exists(), "test data folder removed (test profiles gone)")
print("FAILED" if fail else "ALL OK"); sys.exit(1 if fail else 0)
