"""Live proof for BYTE Search: a song is published on the PC (in the app UI), found by the SEARCH of a second node on the Ultrabook
(laptop) over a real link (suggestions, type filter, result row), opened and played there, republished (kept as a copy), rebuilt on the
Ultrabook's disk and hash-compared; the receipt of the delivered copy reaches the PC node.

The Ultrabook runs a SEPARATE temporary node (own folder, own ports, own run time limit); the production BYTE node there is not touched.
The PC node reaches it through an ssh port forward (the same route as tools/laptop.py).

python tools/shares_live.py OUT_DIR SONG.mp3 [COVER.png]
Needs: BYTE_MESH_DIR = English byte-mesh checkout with shares.py; the assistant tools folder (laptop.py) for the ssh route.
"""
import hashlib
import io
import json
import os
import pathlib
import shutil
import subprocess
import sys
import tarfile
import tempfile
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
MESH = pathlib.Path(os.environ["BYTE_MESH_DIR"])
sys.path.insert(0, str(MESH))
sys.path.insert(0, os.environ.get("ASSISTANT_TOOLS", r"C:\Users\user\projekte\assistant\tools"))
sys.path.insert(0, os.path.dirname(os.environ.get("ASSISTANT_TOOLS", r"C:\Users\user\projekte\assistant\tools")))
import laptop  # noqa: E402
from mesh.node import Node, app_server  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
song = pathlib.Path(sys.argv[2]); cover = pathlib.Path(sys.argv[3]) if len(sys.argv) > 3 else None
want = hashlib.sha256(song.read_bytes()).hexdigest()
D = "/tmp/byte-finder-live"
bad = 0
log = open(out / "live_log.txt", "w", encoding="utf-8")


def say(t):
    print(t, flush=True); log.write(t + "\n"); log.flush()


def check(ok, text):
    global bad
    bad += not ok
    say(("OK   " if ok else "FAIL ") + text)


def mac(cmd, **kw):
    return laptop.ausfuehren(cmd, **kw)[0]


# ---- 1. deploy the temporary node to the Ultrabook
buf = io.BytesIO()
with tarfile.open(fileobj=buf, mode="w:gz") as t:
    for sub in ("mesh",):
        for f in (MESH / sub).rglob("*"):
            if f.is_file() and "__pycache__" not in f.parts:
                t.add(f, arcname=f"{sub}/{f.relative_to(MESH / sub).as_posix()}")
    t.add(ROOT / "tools" / "shell_stub.py", arcname="app/tools/shell_stub.py")
    for f in (ROOT / "ui").rglob("*"):
        if f.is_file():
            t.add(f, arcname=f"app/ui/{f.relative_to(ROOT / 'ui').as_posix()}")
cfg = {"name": "Ultrabook", "data_dir": f"{D}/data", "join_key": "22" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": 19511, "price": 0,
       "settings": {"profile": "cheapest"}, "listen": [{"host": "127.0.0.1", "port": 19501, "kind": "wifi"}]}
mac(f"pkill -f 'mesh.node --confi[g] {D}' ; rm -rf {D}; mkdir -p {D} && cd {D} && tar xzf -", eingabe=buf.getvalue())
mac(f"cat > {D}/cfg.json", eingabe=json.dumps(cfg).encode())
mac(f"cd {D} && (setsid nohup timeout 1500 python3 -u -m mesh.node --config {D}/cfg.json > {D}/node.log 2>&1 < /dev/null &) ; sleep 2; echo started")
pid = mac("pgrep -f 'timeout 1500 python3 -u -m mesh.node --confi[g] " + D + "' | head -1").strip().splitlines()[-1]
say(f"laptop: temporary node started, pid {pid} (ends by itself after 25 min)")
subprocess.run([sys.executable, str(pathlib.Path(os.environ.get("ASSISTANT_TOOLS", r"C:\Users\user\projekte\assistant\tools")) / "dauerprozesse.py"), "neu", "--geraet", "ultrabook", "--pid", pid,
                "--name", "byte-finder-live", "--zweck", "BYTE-Search live test, own test node /tmp/byte-finder-live (production node untouched)",
                "--bis", time.strftime("%H:%M", time.localtime(time.time() + 1500)), "--muster", f"mesh.node --config {D}"], capture_output=True)
time.sleep(3)

# ---- 2. the PC node, linked to it through an ssh forward
w = laptop.verbinden()
name, extra, target = w
tunnel = subprocess.Popen([laptop._ssh_exe(), *laptop._basis(20), *extra, "-N", "-L", "19501:127.0.0.1:19501", "-L", "19511:127.0.0.1:19511", target],
                          stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
say(f"ssh forward to laptop via {name} (pid {tunnel.pid})")
tmp = pathlib.Path(tempfile.mkdtemp())
c = {"name": "PC", "data_dir": str(tmp / "PC"), "join_key": "22" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": 19512, "price": 0, "settings": {"profile": "cheapest"},
     "connect": [{"host": "127.0.0.1", "port": 19501, "kind": "wifi"}]}
(tmp / "pc.json").write_text(json.dumps(c))
pc = Node(str(tmp / "pc.json"))
pc.online = True
pc.start()
threading.Thread(target=app_server(pc).serve_forever, daemon=True).start()
t0 = time.time()
while time.time() - t0 < 40 and not (pc.links and all(l.kbit for l in pc.links.values())):
    time.sleep(.5)
check(bool(pc.links), "PC node and Ultrabook node are linked: " + ", ".join(f"{l.peer['name']} over {l.kind}, {l.kbit} kbit/s, {l.rtt_ms} ms" for l in pc.links.values()))
shells = [subprocess.Popen([sys.executable, str(ROOT / "tools" / "shell_stub.py"), "--port", str(p), "--node", f"http://127.0.0.1:{n}", "--token", "t", "--name", nm])
          for p, n, nm in ((8711, 19512, "PC"), (8712, 19511, "Ultrabook"))]
time.sleep(1)


def overflow(pg):
    return pg.evaluate("""()=>{const d=document.documentElement;
      const wide=[...document.querySelectorAll('#content *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('svg,canvas')}).slice(0,3).map(e=>e.tagName+'.'+e.className);
      return {doc:d.scrollWidth,vw:innerWidth,wide}}""")


def macshares():
    import urllib.request
    r = urllib.request.Request("http://127.0.0.1:19511/api/shares", headers={"X-Byte-Token": "t"})
    return json.loads(urllib.request.urlopen(r, timeout=20).read())


sid = None
try:
    with sync_playwright() as p:
        br = p.chromium.launch(args=["--mute-audio", "--autoplay-policy=no-user-gesture-required"])

        def page(port):
            cx = br.new_context(viewport={"width": 360, "height": 780}, device_scale_factor=2, is_mobile=True, has_touch=True)
            cx.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
            pg = cx.new_page(); pg.on("pageerror", lambda e: say("PAGEERROR " + str(e))); pg.goto(f"http://127.0.0.1:{port}/?page=shares"); pg.wait_for_timeout(2000); return pg
        # ---- 3. drop the song on the PC
        pg = page(8711)
        pg.click("#sh-new"); pg.wait_for_timeout(500)
        pg.set_input_files("#sh-files", str(song)); pg.wait_for_timeout(300)
        pg.fill("#sh-title", "All my little ducks"); pg.fill("#sh-text", "My self-made song, two rounds. Have fun listening.")
        if cover:
            pg.set_input_files("#sh-icon", str(cover)); pg.wait_for_timeout(1500)
        pg.check("#sh-rights"); pg.screenshot(path=str(out / "1_pc_composer.png"))
        pg.click("#sh-done"); pg.wait_for_selector(".sh-head", timeout=60000); pg.wait_for_timeout(800)
        sid = pc.shares.store.listing(("own",))[0]["id"]
        pg.screenshot(path=str(out / "2_pc_dropped.png"))
        check(True, f"dropped on the PC: Share {sid[:16]}…, {song.stat().st_size} bytes")
        # ---- 4. it shows up on the Ultrabook's node
        t0 = time.time()
        while time.time() - t0 < 30:
            try:
                if any(v["id"] == sid for v in macshares()["feed"]):
                    break
            except OSError:
                pass
            time.sleep(.5)
        check(any(v["id"] == sid for v in macshares()["feed"]), "the card arrived at the Ultrabook node (network feed) over the real link")
        # ---- 5. FIND it with the search on the Ultrabook (UI against the Ultrabook's node), open, play
        pm = page(8712)
        pm.goto("http://127.0.0.1:8712/?page=mesh"); pm.wait_for_selector("#fd-q", timeout=20000); pm.wait_for_timeout(800)
        pm.click("#fd-q"); pm.keyboard.type("entch", delay=60); pm.wait_for_timeout(900)
        sug = pm.inner_text("#fd-sug") if pm.is_visible("#fd-sug") else ""
        check("ducks" in sug, "the Ultrabook suggests the title while typing: " + sug.replace(chr(10), " | ")[:80])
        pm.screenshot(path=str(out / "3_laptop_suggestion.png"))
        t1 = time.time(); pm.keyboard.type("en"); pm.wait_for_selector(".fd-hit", timeout=15000); dt = time.time() - t1
        check(dt < 3, f"results {dt:.2f} s after the last key")
        pm.keyboard.press("Enter"); pm.wait_for_timeout(1500)
        hit = pm.locator(".fd-hit", has_text="All my little ducks").first
        check(hit.count() == 1 and "Music" in hit.inner_text() and "Selbst gemacht" not in "x", "found by the Ultrabook's search: " + hit.inner_text().replace(chr(10), " | ")[:140])
        check(overflow(pm)["doc"] <= 360, "no sideways scrolling in the search " + json.dumps(overflow(pm)))
        pm.screenshot(path=str(out / "4_laptop_search_result.png"))
        pm.click("[data-kind=audio]"); pm.wait_for_timeout(900)
        check(pm.locator(".fd-hit").count() == 1, "filter Music shows exactly this song")
        pm.locator(".fd-hit").first.click(); pm.wait_for_selector("#sh-player audio, #sh-playbtn", timeout=30000)
        pm.wait_for_function("(()=>{const a=document.querySelector('#sh-player audio');return a&&a.currentTime>1})()", timeout=90000)
        st = pm.evaluate("(()=>{const a=document.querySelector('#sh-player audio');return {t:a.currentTime,dur:a.duration,paused:a.paused,err:a.error&&a.error.code}})()")
        check(st["t"] > 1 and not st["err"], "opened from the search and plays on the Ultrabook (muted) " + json.dumps(st))
        pm.screenshot(path=str(out / "5_laptop_playing.png"))
        # ---- 6. save on the Ultrabook, rebuild + hash on its disk
        pm.click("#sh-save")  # Republish
        t0 = time.time()
        while time.time() - t0 < 90:
            v = [x for x in macshares()["saved"] if x["id"] == sid]
            if v and v[0]["complete"]:
                break
            time.sleep(1)
        check(bool(v) and v[0]["complete"], "saved on the Ultrabook: all pieces there")
        t0 = time.time()
        while time.time() - t0 < 25 and not pc.finder.reshares.rec.get(sid):
            time.sleep(.5)
        rc = pc.finder.reshares.rec.get(sid) or {}
        check(len(rc) == 1, f"the signed receipt of the delivered copy reached the PC node ({len(rc)}); weight of the new Ultrabook node {pc.finder.reshares.node_weight(next(iter(rc), '')):.2f}, popularity {pc.finder.reshares.score(sid):.3f} (a new node counts almost nothing)")
        r2 = pc.finder.find("entchen", "audio")
        check(r2["hits"] and r2["hits"][0]["id"] == sid, "the PC's own search finds it too (kind audio)")
        pm.wait_for_timeout(1500); pm.screenshot(path=str(out / "5_laptop_saved.png"))
        pm.goto("http://127.0.0.1:8712/?page=shares"); pm.wait_for_selector(".sh-row", timeout=20000); pm.wait_for_timeout(800)
        pm.screenshot(path=str(out / "6_laptop_saved_list.png"))
        br.close()
    rebuild = (f"cd {D} && python3 -c \"import sys,json,hashlib;sys.path.insert(0,'.');from mesh import shares;"
               f"from mesh.crypto import SigningKey;s=shares.Store('{D}/data/shares',SigningKey());d=s.read('{sid}',0);open('{D}/lied-vom-netz.mp3','wb').write(d);"
               f"print(hashlib.sha256(d).hexdigest(),len(d))\"")
    got = mac(rebuild).strip().splitlines()[-1].split()
    check(got[0] == want and int(got[1]) == song.stat().st_size, f"Ultrabook rebuilt the song from its own pieces: sha256 {got[0][:16]}… = original {want[:16]}…, {got[1]} bytes")
    say("laptop file: " + mac(f"ls -la {D}/lied-vom-netz.mp3; sha256sum {D}/lied-vom-netz.mp3").replace("\n", " | "))
    # ---- 7. screenshot taken ON the Ultrabook itself (its own Firefox, its own copy of the app)
    try:
        mac(f"cd {D}/app && (setsid nohup timeout 300 python3 tools/shell_stub.py --port 8722 --node http://127.0.0.1:19511 --token t --name Ultrabook > {D}/stub.log 2>&1 < /dev/null &); sleep 1; echo started")
        mac("mkdir -p ~/fxshot/profile && rm -f ~/fxshot/screen.png && cd ~/fxshot && timeout 80 firefox --headless --no-remote --profile ~/fxshot/profile --window-size 360,780 --screenshot ~/fxshot/screen.png 'http://127.0.0.1:8722/?page=shares' ; ls -la ~/fxshot/screen.png", timeout=100)
        raw = laptop.ausfuehren("base64 -w0 ~/fxshot/screen.png; rm -rf ~/fxshot")[0]
        import base64
        (out / "7_laptop_own_screen_firefox.png").write_bytes(base64.b64decode(raw.strip().splitlines()[-1]))
        say("firefox screenshot taken on the Ultrabook itself")
    except Exception as e:   # noqa: BLE001
        say("firefox screenshot on the Ultrabook failed: " + str(e)[:200])
finally:
    for s in shells:
        s.terminate()
    tunnel.terminate()
    try:
        mac(f"pkill -f 'shell_stu[b].py --port 8722' ; kill {pid} 2>/dev/null; sleep 1; pgrep -f 'mesh.node --confi[g] {D}' || echo 'laptop test node stopped'")
    except Exception as e:   # noqa: BLE001
        say("cleanup on laptop: " + str(e)[:200])
    shutil.rmtree(tmp, ignore_errors=True)
say("FAILED" if bad else "ALL OK")
sys.exit(1 if bad else 0)
