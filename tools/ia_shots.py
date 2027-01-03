"""Screenshots of the app's main pages for a layout review (light / dark, 360 dp phone and desktop, optionally the old
WebView shims forced). Serves ui/ like tools/contrast_audit.py does (its handler: /mesh/* to the local node with its token).

    python tools/ia_shots.py --out DIR [--ui DIR] [--pages home,relay,...] [--tag before] [--old] [--node URL]

Writes <tag>-<scheme>-<width>-<page>.png (viewport) and ...-full.png (whole page) per page. Exit 0 when every page drew
something, 2 when the node or Playwright is missing. Nothing on the node is changed (GET only).
"""
from __future__ import annotations
import argparse, http.server, pathlib, sys, threading, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import contrast_audit as CA   # noqa: E402

def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--ui", default=str(CA.DEFAULT_UI)); ap.add_argument("--out", required=True)
    ap.add_argument("--node", default="http://127.0.0.1:8480"); ap.add_argument("--token", default="")
    ap.add_argument("--pages", default="home,relay,start,explorer,settings,hosting,mesh,contacts,history,set_connection,set_updates,earn")
    ap.add_argument("--tag", default="shot"); ap.add_argument("--old", action="store_true", help="force the old-WebView shims (?oldwebview=all)")
    ap.add_argument("--sizes", default="360x740,1280x800"); ap.add_argument("--schemes", default="light,dark")
    ap.add_argument("--port", type=int, default=18512); ap.add_argument("--settle", type=float, default=2.5)
    ap.add_argument("--steps", default="", help="page=js||page=js extra clicks before the shot (suffix -step)")
    ap.add_argument("--ls", action="append", default=[], help="key=value set in localStorage before the pages (draft flags)")
    a = ap.parse_args()
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as e:
        print("not checkable:", e, file=sys.stderr); return 2
    token = a.token or CA.node_token()
    if not token:
        print("not checkable: no node token", file=sys.stderr); return 2
    ui = pathlib.Path(a.ui); out = pathlib.Path(a.out); out.mkdir(parents=True, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", a.port), CA.make_handler(ui, a.node, token, None))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    steps = {}
    for s in filter(None, a.steps.split("||")):
        k, v = s.split("=", 1); steps.setdefault(k, []).append(v)
    empty = []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--mute-audio"])
            for scheme in a.schemes.split(","):
                for size in a.sizes.split(","):
                    w, h = (int(x) for x in size.split("x")); mobile = w < 700
                    ctx = b.new_context(color_scheme=scheme, viewport={"width": w, "height": h}, device_scale_factor=2, is_mobile=mobile, has_touch=mobile)
                    pg = ctx.new_page(); pg.add_init_script((CA.ANDROID_INIT if mobile else "") + CA.NO_LOCK)
                    pg.on("pageerror", lambda e: print("PAGEERROR", e, flush=True))
                    url = f"http://127.0.0.1:{a.port}/" + ("?oldwebview=all" if a.old else "")
                    pg.goto(url); time.sleep(2)
                    pg.evaluate("try{localStorage.setItem('byte.cn.relayAsked','1');}catch(e){}")
                    for kv in a.ls:
                        k, v = kv.split("=", 1); pg.evaluate(f"try{{localStorage.setItem({k!r},{v!r});}}catch(e){{}}")
                    pg.goto(url); time.sleep(4)
                    for name in a.pages.split(","):
                        pg.evaluate(f"typeof go==='function' && go('{name}')"); time.sleep(a.settle)
                        txt = len(pg.evaluate("document.body.innerText"))
                        if txt < 5: empty.append(f"{scheme}-{w}-{name}")
                        base = out / f"{a.tag}-{scheme}-{w}-{name}"
                        pg.screenshot(path=str(base) + ".png"); pg.screenshot(path=str(base) + "-full.png", full_page=True)
                        for i, js in enumerate(steps.get(name, [])):
                            pg.evaluate(js); time.sleep(1.5)
                            pg.screenshot(path=f"{base}-step{i + 1}.png"); pg.screenshot(path=f"{base}-step{i + 1}-full.png", full_page=True)
                        print(f"{a.tag} {scheme} {w} {name}: {txt} chars", flush=True)
                    ctx.close()
            b.close()
    finally:
        srv.shutdown()
    if empty:
        print("empty pages:", ", ".join(empty), file=sys.stderr); return 1
    return 0

if __name__ == "__main__":
    sys.exit(main())
