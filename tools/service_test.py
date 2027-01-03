"""Checks the desktop app in service mode: starts byte-app --service, loads the UI headless (audio off),
checks the session protection, node forwarding, chip info, page fetch, takes screenshots and stops the service.

python tools/service_test.py [--exe PATH] [--images DIR]
"""
import argparse
import json
import os
import pathlib
import subprocess
import tempfile
import time
import urllib.error
import urllib.request

from playwright.sync_api import sync_playwright

HERE = pathlib.Path(__file__).resolve().parent.parent


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--exe", default=str(HERE / "target" / "release" / ("byte-app.exe" if os.name == "nt" else "byte-app")))
    a.add_argument("--images", default=str(HERE / "docs" / "images"))
    o = a.parse_args()
    data = tempfile.mkdtemp(prefix="byteapp-test-")
    env = dict(os.environ, BYTE_DATA=data, BYTE_NAME="PC-Test")
    p = subprocess.Popen([o.exe, "--service"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
                         creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    try:
        addr_file = pathlib.Path(data) / "service-address.txt"
        for _ in range(50):
            if addr_file.exists():
                break
            time.sleep(0.1)
        url = addr_file.read_text().strip()
        base = url.split("/?")[0]
        print("Service:", base, "PID", p.pid)
        # protection: no access to /core and /host without the session cookie
        try:
            urllib.request.urlopen(base + "/core/status", timeout=5)
            print("ERROR: /core open without cookie")
        except urllib.error.HTTPError as e:
            print("without cookie:", e.code)
        target = pathlib.Path(o.images); target.mkdir(parents=True, exist_ok=True)
        with sync_playwright() as pw:
            b = pw.chromium.launch(args=["--mute-audio"])
            k = b.new_context(viewport={"width": 1280, "height": 820})
            pg = k.new_page()
            pg.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
            pg.add_init_script("localStorage.setItem('byte.settings', JSON.stringify({setUp:true}))")
            errors = []
            pg.on("pageerror", lambda e: errors.append(str(e)))
            pg.goto(url)
            pg.wait_for_timeout(2500)
            st = pg.evaluate("fetch('/core/status').then(r=>r.status)")
            print("/core/status with cookie:", st)
            print("Preview mode:", pg.evaluate("Core.preview"), "| node:", pg.evaluate("Z.state && Z.state.name"),
                  "| purse:", pg.evaluate("Z.state && Z.state.balance"), "| neighbors:", pg.evaluate("Z.nearby.map(n=>n.name).join(',')"))
            print("Device:", json.dumps(pg.evaluate("Z.device")))
            pg.screenshot(path=str(target / "windows-start-real-node.png"))
            pg.evaluate("go('history')"); pg.wait_for_timeout(800)
            pg.screenshot(path=str(target / "windows-history-real-node.png"))
            pg.evaluate("go('mesh')"); pg.wait_for_timeout(300)
            pg.select_option("#target", "https://example.org/")
            pg.click("#load"); pg.wait_for_timeout(6000)
            print("Mesh loaded:", pg.evaluate("Z.opt && [Z.opt.data, Z.opt.ms, Z.opt.route, Z.autoLevel]"), "| page:", pg.inner_text("#page")[:80].replace("\n", " "))
            pg.screenshot(path=str(target / "windows-mesh-example.png"))
            k2 = b.new_context(viewport={"width": 400, "height": 860}, device_scale_factor=2)
            p2 = k2.new_page()
            p2.add_init_script("localStorage.setItem('byte.settings', JSON.stringify({setUp:true}))")
            p2.goto(url); p2.wait_for_timeout(2500)
            p2.screenshot(path=str(target / "windows-phone-format-start.png"))
            print("Page errors:", errors or "none")
            b.close()
    finally:
        p.terminate()
        p.wait(10)
        print("Service stopped, exit", p.returncode)
        print("Log:", (pathlib.Path(data) / "byte-app.log").read_text(encoding="utf-8")[-600:])


if __name__ == "__main__":
    main()
