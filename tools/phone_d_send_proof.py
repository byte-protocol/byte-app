"""Proof on the phone: wallet with the real balance from the mesh node, send 100 BYTE (test balance) to the PC like a
user (choose device, 100, confirm), cross-check at the PC node. Afterwards the previously visible app comes back to the front."""
import json
import os
import pathlib
import re
import subprocess
import sys
import time

from playwright.sync_api import sync_playwright

import testenv

sys.path.insert(0, str(testenv.MESH_DIR))
import devices as g  # noqa: E402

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
os.chdir(testenv.MESH_DIR)
pc0 = g.api("PC", "/api/status")["balance"]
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
        pg.evaluate("S.back=[]; go('start', {noHistory:true})"); pg.wait_for_timeout(1500)
        print("Wallet:", pg.evaluate("[S.sourceMesh, S.state.balance, allNearby().map(n=>n.name)]"))
        picture("20-wallet-real.png")
        pg.click("[data-go=send]"); pg.wait_for_timeout(1000)
        pg.click('[data-to="PC"]'); pg.wait_for_timeout(500); pg.click("[data-b='100']"); pg.wait_for_timeout(500)
        picture("21-send-pc.png")
        t0 = time.time()
        print("Send without fingerprint (same route):", pg.evaluate("MeshNode.pay(allNearby().find(n=>n.name==='PC').meshNode, 100)")); pg.wait_for_timeout(3000)
        print("Message:", pg.inner_text("#toast"), "| page now:", pg.evaluate("S.page"))
        picture("22-after-send.png")
        b.close()
finally:
    adb("forward", "--remove", "tcp:9333")
    if m:
        adb("shell", "am", "start", "-n", f"{m.group(1)}/{m.group(2)}")
time.sleep(3)
pc1 = g.api("PC", "/api/status")
print("PC balance before/after:", pc0, pc1["balance"], "| last PC events:",
      json.dumps([e["text"] for e in pc1["events"][-4:]]))
