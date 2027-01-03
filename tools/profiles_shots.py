"""Screenshots of the real app (service mode, temp data) in the layout sizes: home, wallet, settings, profile menu. Usage: python profiles_shots.py EXE OUT_DIR"""
import os, pathlib, subprocess, sys, tempfile, time
from playwright.sync_api import sync_playwright
exe, out = sys.argv[1], pathlib.Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
data = pathlib.Path(tempfile.mkdtemp(prefix="byte-shots-")); (data / "run-as-node.json").write_text('{"on": false}')
env = dict(os.environ, BYTE_DATA=str(data), BYTE_MESH="http://127.0.0.1:19481", BYTE_NAME="TESTPC")
proc = subprocess.Popen([exe, "--service", "--port", "49474"], env=env, creationflags=0x08000000 if os.name == "nt" else 0)
try:
    for _ in range(80):
        if (data / "service-address.txt").exists(): break
        time.sleep(0.25)
    url = (data / "service-address.txt").read_text().strip()
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio"])
        for w, h in ((1280, 800), (390, 844)):
            c = b.new_context(viewport={"width": w, "height": h}); c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
            pg = c.new_page(); pg.goto(url); pg.evaluate("localStorage.setItem('byte.settings','{\"setUp\":true}')"); pg.reload(); pg.wait_for_timeout(1500)
            for v in ("home", "start", "settings"):
                pg.evaluate(f"go('{v}',{{noHistory:true}})"); pg.wait_for_timeout(700); pg.screenshot(path=str(out / f"{w}_{v}.png"))
            pg.evaluate("go('home',{noHistory:true})"); pg.wait_for_timeout(500); pg.click("#profile-switch"); pg.wait_for_timeout(500); pg.screenshot(path=str(out / f"{w}_profilmenue.png"))
            c.close()
        b.close()
finally:
    subprocess.run(["taskkill", "/F", "/PID", str(proc.pid)], capture_output=True)
