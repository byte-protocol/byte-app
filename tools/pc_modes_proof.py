"""Proof in the real PC app (WebView2 remote control, app started with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9230);
template: the phone proof (no flicker, normal/expert mode, percent fields, full country list, cellular protection).
Remote control of the real app WebView, one screenshot of the window per step. Restores the node settings.
python tools/pc_modes_proof.py TARGET_DIR"""
import json, pathlib, subprocess, sys
from playwright.sync_api import sync_playwright

import testenv

TARGET = pathlib.Path(sys.argv[1]); TARGET.mkdir(parents=True, exist_ok=True)
HWND = [0]


def picture(n):
    h = HWND[0] or find_window()
    subprocess.run([sys.executable, str(pathlib.Path(__file__).parent / "window_image.py"), str(h), str(TARGET / n)], check=True); print("Picture:", n)


def find_window():
    import ctypes, ctypes.wintypes as w
    u = ctypes.windll.user32; res = []
    pids = {int(x) for x in subprocess.check_output(["powershell", "-c", "(Get-Process byte-app).Id"]).split()}
    def cb(h, l):
        p = w.DWORD(); u.GetWindowThreadProcessId(h, ctypes.byref(p))
        if p.value in pids and u.IsWindowVisible(h):
            n = u.GetWindowTextLengthW(h); t = ctypes.create_unicode_buffer(n + 1); u.GetWindowTextW(h, t, n + 1)
            if t.value == "BYTE": res.append(h)
        return True
    u.EnumWindows(ctypes.WINFUNCTYPE(ctypes.c_bool, w.HWND, w.LPARAM)(cb), 0)
    HWND[0] = res[0]; return res[0]


with sync_playwright() as p:
    b = p.chromium.connect_over_cdp("http://127.0.0.1:9230")
    pg = next(x for c in b.contexts for x in c.pages if "127.0.0.1:48470" in x.url)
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
