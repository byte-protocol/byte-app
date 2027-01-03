"""Proof on a real phone: no flicker, normal/expert mode, percent fields, full country list, cellular protection.
Remote control of the real app WebView, one screenshot of the device per step. Restores the node settings.
python tools/phone_d_modes_proof.py TARGET_DIR"""
import json, pathlib, re, subprocess, sys, time
from playwright.sync_api import sync_playwright

import testenv

DEVICE = testenv.PHONE
TARGET = pathlib.Path(sys.argv[1]); TARGET.mkdir(parents=True, exist_ok=True)
TOKEN = testenv.mesh_token()


def adb(*a, t=30):
    return subprocess.run(["adb", "-s", DEVICE, *a], capture_output=True, timeout=t)


def picture(n):
    (TARGET / n).write_bytes(adb("exec-out", "screencap", "-p").stdout); print("Picture:", n)


adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
adb("shell", "am", "start", "-n", "org.bytenet.app/.MainActivity", "--es", "mesh_token", TOKEN)
time.sleep(6)
unix = adb("shell", "cat /proc/net/unix").stdout.decode()
pid = adb("shell", "pidof org.bytenet.app").stdout.decode().strip()
name = next(s for s in sorted(set(re.findall(r"@(webview_devtools_remote_\d+)", unix))) if s.endswith("_" + pid))
adb("forward", "tcp:9357", f"localabstract:{name}")
with sync_playwright() as p:
    b = p.chromium.connect_over_cdp("http://127.0.0.1:9357")
    pg = next(x for c in b.contexts for x in c.pages if "app.byte.invalid" in x.url)
    ev = pg.evaluate
    if ev("S.page") == "setup":
        pg.click("#go-button"); pg.wait_for_timeout(800)
        if pg.query_selector("#call-ok"): pg.click("#call-ok")
    pg.wait_for_timeout(2500)
    before = ev("S.mesh && {price: S.mesh.price, exit: S.mesh.exit}"); print("Node before:", before)
    ev("S.settings.expert=false; save(); S.back=[]; go('earn',{noHistory:true})"); pg.wait_for_timeout(1200)
    # 1) flicker: rebuild counter on #content over 14 s (refresh interval 3 s)
    ev("window.__m=0; new MutationObserver(l=>{window.__m+=l.length}).observe(document.querySelector('#content'),{childList:true,subtree:true})")
    ev("window.__pageEl=document.querySelector('#content .page')")
    pg.wait_for_timeout(14000)
    print("Mutations in 14 s on Earn (normal):", ev("window.__m"), "| same .page element:", ev("window.__pageEl===document.querySelector('#content .page')"))
    picture("01-earn-normal.png")
    ev("S.back=[]; go('settings',{noHistory:true})"); pg.wait_for_timeout(1000); picture("02-settings-normal.png")
    pg.click("#s-expert"); pg.wait_for_timeout(1000); picture("03-settings-expert.png")
    ev("S.back=[]; go('earn',{noHistory:true})"); pg.wait_for_timeout(1200)
    ev("window.__m=0; window.__pageEl=document.querySelector('#content .page')")
    pg.wait_for_timeout(10000)
    print("Mutations in 10 s on Earn (expert):", ev("window.__m"), "| same .page element:", ev("window.__pageEl===document.querySelector('#content .page')"))
    print("Slider step/min/max:", ev("(r=>[r.step,r.min,r.max])(document.querySelector('[data-price-relay]'))"))
    pg.fill("[data-field-relay]", "10"); pg.dispatch_event("[data-field-relay]", "change"); pg.wait_for_timeout(1500)
    print("after entering 10: slider", ev("document.querySelector('[data-price-relay]').value"), "node price", ev("S.mesh.price"))
    pg.click("[data-price-relay] ~ [data-pm='1']"); pg.wait_for_timeout(1500)
    print("after plus: field", ev("document.querySelector('[data-field-relay]').value"), "slider", ev("document.querySelector('[data-price-relay]').value"), "node price", ev("S.mesh.price"))
    pg.fill("[data-field-relay]", "250"); pg.dispatch_event("[data-field-relay]", "change"); pg.wait_for_timeout(1200)
    print("entered 250 -> limited to", ev("document.querySelector('[data-field-relay]').value"))
    picture("04-earn-expert-percent.png")
    ev("S.back=[]; go('cellular',{noHistory:true})"); pg.wait_for_timeout(1200)
    print("Countries in the list:", ev("document.querySelectorAll('[data-country]').length"))
    picture("05-cellular-countries.png")
    pg.fill("#c-search", "switz"); pg.wait_for_timeout(600)
    print("Search 'switz':", ev("[...document.querySelectorAll('[data-country] b')].map(x=>x.textContent)"))
    picture("06-cellular-search.png")
    # 2) cellular protection: real SIM values, then abroad simulated
    print("Real cellular situation:", ev("window.BYTEHost.cellular()"))
    ev("window.__km=Core.cellularInfo; Core.cellularInfo=async()=>({sim:'US',network:'DE',roaming:true,cellular:true,metered:true,data_saver:false})")
    ev("cellularRules()"); pg.wait_for_timeout(2500)
    ev("S.back=[]; go('earn',{noHistory:true})"); pg.wait_for_timeout(1500)
    print("Abroad simulated: reason:", ev("S.cellularReason"), "| node exit.active:", ev("S.mesh.exit && S.mesh.exit.active"))
    picture("07-abroad-wifi-only.png")
    ev("Core.cellularInfo=window.__km"); ev("cellularRules()"); pg.wait_for_timeout(2500)
    print("Back in the home country: reason:", ev("S.cellularReason"), "| node exit.active:", ev("S.mesh.exit && S.mesh.exit.active"))
    # restore
    ev(f"MeshNode.settings({json.dumps({'price': before['price'], 'exit': {'active': before['exit']['active'], 'price': before['exit']['price']}, 'pause_relay': False})})")
    ev("S.settings.expert=false; save(); S.back=[]; go('start',{noHistory:true})"); pg.wait_for_timeout(1500)
    print("Node afterwards:", ev("S.mesh && {price: S.mesh.price, exit: S.mesh.exit}"))
