"""Proof in the real PC app (started with WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9230):
Connect button, status point, globe and sentence come from one source (netStatus). One window screenshot per state.
python tools/status_proof.py TARGET_DIR"""
import pathlib, subprocess, sys
from playwright.sync_api import sync_playwright

TARGET = pathlib.Path(sys.argv[1]); TARGET.mkdir(parents=True, exist_ok=True)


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
    return res[0]


def picture(n):
    subprocess.run([sys.executable, str(pathlib.Path(__file__).parent / "window_image.py"), str(find_window()), str(TARGET / n)], check=True); print("Picture:", n)


JS = """(() => { const n = netStatus(), g = internetRoute();
  return {state: n.state, nodes: n.nodes, line: n.line, button: document.querySelector('#cn-go') && document.querySelector('#cn-go').className,
          label: document.querySelector('.connect-label') && document.querySelector('.connect-label').textContent,
          status: document.querySelector('.cn-status') && document.querySelector('.cn-status').textContent,
          dot: document.querySelector('#net-dot').className, globe: document.querySelector('#net-globe').className, route: g.text}; })()"""

with sync_playwright() as p:
    b = p.chromium.connect_over_cdp("http://127.0.0.1:9230")
    pg = next(x for c in b.contexts for x in c.pages if "127.0.0.1:48470" in x.url)
    ev = pg.evaluate
    ev("S.back=[]; go('home',{noHistory:true})"); pg.wait_for_timeout(1500)
    print("start:", ev(JS))
    want = ev("HM.on()")
    if want:   # red first: switch relaying off (Home > This device)
        ev("HM.toggle()"); pg.wait_for_timeout(2500)
    print("OFF:", ev(JS)); picture("01-red-not-connected.png")
    pg.click("#cn-go"); pg.wait_for_timeout(700)
    print("ON (right after tap):", ev(JS)); picture("02-after-tap.png")
    for i in range(12):
        pg.wait_for_timeout(2500)
        if ev("netStatus().state") == "on": break
    print("later:", ev(JS)); picture("03-later.png")
    ev("S.back=[]; go('settings',{noHistory:true})"); pg.wait_for_timeout(1200)
    print("settings page:", ev(JS)); picture("04-other-page.png")
