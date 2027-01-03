"""Proof on a real phone: start the app (connected to the mesh node of the device), click like a user through the WebView
remote control and take a real screenshot of the device (adb screencap) at each step.
At the end the previously visible app comes back to the front.

python tools/phone_d_cdp_proof.py TARGET_DIR
"""
import json
import pathlib
import re
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

import testenv

DEVICE = testenv.PHONE
TARGET = pathlib.Path(sys.argv[1])
TOKEN = testenv.mesh_token()


def adb(*a, t=30):
    return subprocess.run(["adb", "-s", DEVICE, *a], capture_output=True, timeout=t)


def picture(name):
    TARGET.mkdir(parents=True, exist_ok=True)
    (TARGET / name).write_bytes(adb("exec-out", "screencap", "-p").stdout)
    print("Picture:", name)


def main():
    before = adb("shell", "dumpsys window | grep -m1 mCurrentFocus").stdout.decode()
    m = re.search(r"u0 ([\w.]+)/([\w.$]+)\}", before)
    adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
    adb("shell", "am", "start", "-S", "-n", "org.bytenet.app/.MainActivity", "--es", "mesh_token", TOKEN)
    time.sleep(6)
    unix = adb("shell", "cat /proc/net/unix").stdout.decode()
    sock = sorted(set(re.findall(r"@(webview_devtools_remote_\d+)", unix)))
    pid = adb("shell", "pidof org.bytenet.app").stdout.decode().strip()
    name = next((s for s in sock if s.endswith("_" + pid)), sock[-1] if sock else None)
    print("WebView remote control:", name)
    adb("forward", "tcp:9333", f"localabstract:{name}")
    try:
        with sync_playwright() as p:
            b = p.chromium.connect_over_cdp("http://127.0.0.1:9333")
            pg = next(x for c in b.contexts for x in c.pages if "app.byte.invalid" in x.url)
            log = lambda c: pg.evaluate(c)  # noqa: E731
            if log("S.page") == "setup":
                picture("01-setup.png")
                pg.click("#go-button")
            pg.wait_for_timeout(2500)
            print("Device:", json.dumps(log("S.device"))[:300])
            print("Mesh node:", log("S.mesh && {name: S.mesh.name, links: S.mesh.links.map(l => l.name + ':' + l.kind), exits: (S.mesh.targets.exits||[]).map(a=>a.name+':'+a.price)}"))
            log("S.back=[]; go('start', {noHistory:true})"); pg.wait_for_timeout(1500)
            picture("02-wallet.png")
            pg.click("[data-go=send]"); pg.wait_for_timeout(1200)
            if pg.query_selector("[data-to]"):
                pg.click("[data-to]"); pg.wait_for_timeout(500); pg.click("[data-b='100']"); pg.wait_for_timeout(600)
            print("Send state:", pg.inner_text("#content")[-220:].replace("\n", " | "))
            picture("03-send.png")
            log("S.back=[]; go('earn', {noHistory:true})"); pg.wait_for_timeout(1500)
            print("Earn:", pg.inner_text("#content")[:300].replace("\n", " | "))
            picture("04-earn.png")
            pg.click("[data-explain]:nth-of-type(3)"); pg.wait_for_timeout(700)
            picture("05-network-cost-explanation.png")
            pg.mouse.click(5, 5)
            log("S.back=[]; go('settings', {noHistory:true})"); pg.wait_for_timeout(1200)
            picture("06-settings-network.png")
            pg.click(".ci-tile[data-ci=current]"); pg.wait_for_timeout(1200)
            print("Design now:", log("document.documentElement.dataset.ci"), "| saved:", log("JSON.parse(localStorage.getItem('byte.settings')).ci"))
            picture("07-settings-current.png")
            pg.click(".ci-tile[data-ci=network]"); pg.wait_for_timeout(1200)
            print("Design back:", log("document.documentElement.dataset.ci"))
            # use internet from the PC (price first, confirm)
            log("S.back=[]; go('device', {name:'PC'})"); pg.wait_for_timeout(1000)
            picture("08-device-pc.png")
            if pg.query_selector("[data-do=internet]"):
                pg.click("[data-do=internet]"); pg.wait_for_timeout(1000)
                pg.select_option("#target", "https://example.org/")
                pg.click("#load-button"); pg.wait_for_timeout(4000)
                print("Before loading:", pg.inner_text("#page-frame")[:160].replace("\n", " | "))
                picture("09-price-before.png")
                if pg.query_selector("#yes-load"):
                    pg.click("#yes-load"); pg.wait_for_timeout(20000)
                print("Loaded:", log("S.opt && [S.opt.route, S.opt.data, S.opt.price, S.opt.ms]"), "|", pg.inner_text("#page-frame")[:100].replace("\n", " "))
                picture("10-page-loaded.png")
            log("S.back=[]; go('history', {noHistory:true})"); pg.wait_for_timeout(1200)
            picture("11-history.png")
            log("S.back=[]; go('start', {noHistory:true})")
            b.close()
    finally:
        adb("forward", "--remove", "tcp:9333")
        if m:
            adb("shell", "am", "start", "-n", f"{m.group(1)}/{m.group(2)}")
            time.sleep(1.5)
            print("in front again:", adb("shell", "dumpsys window | grep -m1 mCurrentFocus").stdout.decode().strip())


if __name__ == "__main__":
    main()
