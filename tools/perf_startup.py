"""Start time of the interface: a fresh headless Chromium (empty cache) loads the running desktop app's own page URL N times
and reports navigation -> DOMContentLoaded -> first content drawn (#content has children) -> load, plus the bytes transferred.
The URL with its token is read from the running app over CDP (the installer starts the app with --remote-debugging-port=9230).
Usage: python tools/perf_startup.py LABEL [--rounds 5] [--cdp http://127.0.0.1:9230] [--port 48470] [--out OUT_DIR]"""
import json, pathlib, statistics, sys, time
from playwright.sync_api import sync_playwright

label = sys.argv[1]
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
rounds, cdp, port = int(arg("--rounds", "5")), arg("--cdp", "http://127.0.0.1:9230"), arg("--port", "48470")
out = pathlib.Path(arg("--out", str(pathlib.Path(__file__).resolve().parent.parent / "target" / "perf")))
out.mkdir(parents=True, exist_ok=True)
TIMING = """() => { const n = performance.getEntriesByType('navigation')[0], res = performance.getEntriesByType('resource');
  return {dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), first: window.__firstDraw || null,
    bytes: res.reduce((a, r) => a + (r.encodedBodySize || 0), 0), files: res.length, world: res.some(r => r.name.includes('world.js'))}; }"""
MARK = """new MutationObserver((m, o) => { const c = document.querySelector('#content'); if (c && c.children.length) { window.__firstDraw = Math.round(performance.now()); o.disconnect(); } }).observe(document.documentElement, {childList: true, subtree: true});"""

with sync_playwright() as p:
    live = p.chromium.connect_over_cdp(cdp)
    ctx, pg0 = next((c, x) for c in live.contexts for x in c.pages if f"127.0.0.1:{port}" in x.url)
    origin = pg0.evaluate("location.origin")
    tok = next((k["value"] for k in ctx.cookies(origin) if k["name"] == "byte_t"), "")   # HttpOnly, readable over CDP
    url = f"{origin}/?t={tok}"
    rows = []
    for i in range(rounds):
        b = p.chromium.launch(args=["--mute-audio"])
        c = b.new_context(viewport={"width": 600, "height": 800})
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(MARK)
        pg = c.new_page()
        pg.goto(url, wait_until="load"); pg.wait_for_timeout(1500)
        t = pg.evaluate(TIMING); rows.append(t); print(f"  round {i+1}: DCL {t['dcl']} ms, first content {t['first']} ms, load {t['load']} ms, {t['files']} files {t['bytes']//1024} kB, world.js loaded at start: {t['world']}")
        b.close()
    med = lambda k: round(statistics.median([r[k] or 0 for r in rows]))
    res = {"label": label, "time": time.strftime("%Y-%m-%d %H:%M:%S"), "url": url.split("?")[0], "rounds": rows, "median": {k: med(k) for k in ("dcl", "first", "load", "bytes", "files")}}
    print(f"[{label}] median: DCL {res['median']['dcl']} ms, first content {res['median']['first']} ms, load {res['median']['load']} ms, {res['median']['files']} files, {res['median']['bytes']//1024} kB")
    (out / f"startup-{label}.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
