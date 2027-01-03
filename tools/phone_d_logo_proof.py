"""Proof on the phone: network logo in the header, sidebar, wallet disc and setup, even when the design "Current" is
selected. Afterwards the design goes back to Network and the previously visible app comes back to the front."""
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


def adb(*a):
    return subprocess.run(["adb", "-s", DEVICE, *a], capture_output=True, timeout=30)


def picture(n):
    TARGET.mkdir(parents=True, exist_ok=True)
    (TARGET / n).write_bytes(adb("exec-out", "screencap", "-p").stdout)
    print("Picture:", n)


before = adb("shell", "dumpsys window | grep -m1 mCurrentFocus").stdout.decode()
m = re.search(r"u0 ([\w.]+)/([\w.$]+)\}", before)
adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
adb("shell", "am", "start", "-S", "-n", "org.bytenet.app/.MainActivity", "--es", "mesh_token", TOKEN)
time.sleep(6)
pid = adb("shell", "pidof org.bytenet.app").stdout.decode().strip()
adb("forward", "tcp:9333", f"localabstract:webview_devtools_remote_{pid}")
try:
    with sync_playwright() as p:
        b = p.chromium.connect_over_cdp("http://127.0.0.1:9333")
        pg = next(x for c in b.contexts for x in c.pages if "app.byte.invalid" in x.url)
        pg.wait_for_timeout(3000)
        q = "[...document.querySelectorAll('img')].map(i => i.getAttribute('src'))"
        pg.evaluate("S.back=[]; go('start', {noHistory:true})"); pg.wait_for_timeout(1500)
        print("Logos (Network design):", pg.evaluate(q), "| disc has 3 dots:", pg.evaluate("document.querySelectorAll('.disc .streams circle').length"))
        picture("30-wallet-network-logo.png")
        pg.evaluate("S.settings.ci='current'; save(); applyDesign(); buildNav(); draw()"); pg.wait_for_timeout(1200)
        print("Logos (design Current selected):", pg.evaluate(q))
        picture("31-current-design-network-logo.png")
        pg.evaluate("S.settings.ci='network'; save(); applyDesign(); buildNav(); S.back=[]; go('setup', {noHistory:true})"); pg.wait_for_timeout(1200)
        picture("32-setup.png")
        pg.evaluate("S.back=[]; go('start', {noHistory:true})")
        b.close()
finally:
    adb("forward", "--remove", "tcp:9333")
    if m:
        adb("shell", "am", "start", "-n", f"{m.group(1)}/{m.group(2)}")
