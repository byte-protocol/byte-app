"""CPU profile of the real desktop app over CDP while a page is open (default Home, 20 s): top functions by self time,
running animations, elements with a backdrop blur.  Usage: python tools/perf_profile.py OUT_FILE [--page home] [--seconds 20] [--cdp URL] [--port 48470]"""
import collections, json, pathlib, sys
from playwright.sync_api import sync_playwright

out = pathlib.Path(sys.argv[1])
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
page_id, seconds, cdp, port = arg("--page", "home"), int(arg("--seconds", "20")), arg("--cdp", "http://127.0.0.1:9230"), arg("--port", "48470")
ANIM = """() => (document.getAnimations ? document.getAnimations() : []).map(a => { const t = a.effect && a.effect.target; return (a.animationName || a.transitionProperty || a.constructor.name) + ' @ ' + (t ? t.tagName.toLowerCase() + (t.id ? '#' + t.id : '') + (t.className && typeof t.className === 'string' ? '.' + t.className.split(' ').join('.') : '') : '?'); })"""
BLUR = """() => [...document.querySelectorAll('*')].filter(e => { const s = getComputedStyle(e); return (s.backdropFilter && s.backdropFilter !== 'none'); }).map(e => e.tagName.toLowerCase() + (e.id ? '#' + e.id : '') + (typeof e.className === 'string' && e.className ? '.' + e.className.split(' ').join('.') : '') + ' ' + getComputedStyle(e).backdropFilter)"""

with sync_playwright() as p:
    b = p.chromium.connect_over_cdp(cdp)
    pg = next(x for c in b.contexts for x in c.pages if f"127.0.0.1:{port}" in x.url)
    was = pg.evaluate("S.page")
    pg.evaluate(f"go('{page_id}', {{noHistory: true}})"); pg.wait_for_timeout(1500)
    anims = pg.evaluate(ANIM); blur = pg.evaluate(BLUR)
    cl = pg.context.new_cdp_session(pg)
    cl.send("Profiler.enable"); cl.send("Profiler.setSamplingInterval", {"interval": 500}); cl.send("Profiler.start")
    pg.wait_for_timeout(seconds * 1000)
    prof = cl.send("Profiler.stop")["profile"]
    cl.send("Profiler.disable")
    pg.evaluate(f"S.back=[]; go('{was}', {{noHistory: true}})")
    nodes = {n["id"]: n for n in prof["nodes"]}
    self_us = collections.Counter(); url_us = collections.Counter()
    deltas = prof.get("timeDeltas", []); samples = prof.get("samples", [])
    total = 0
    for i, sid in enumerate(samples):
        dt = deltas[i] if i < len(deltas) else 0
        total += dt
        n = nodes.get(sid); cf = n["callFrame"] if n else {}
        name = cf.get("functionName") or "(anonymous)"
        if name in ("(idle)", "(program)", "(garbage collector)", "(root)"):
            self_us[name] += dt; continue
        key = f"{name}  {cf.get('url', '').split('/')[-1].split('?')[0]}:{cf.get('lineNumber', 0) + 1}"
        self_us[key] += dt; url_us[cf.get("url", "").split("/")[-1].split("?")[0] or "(native)"] += dt
    busy = total - self_us["(idle)"]
    lines = [f"# CPU profile · page {page_id} · {seconds} s · total {total/1e6:.1f} s, busy {busy/1e6:.2f} s = {busy/max(total,1)*100:.1f} % of the main thread", "",
             "## Top functions by self time", ""] + [f"- {v/1000:8.1f} ms  {k}" for k, v in self_us.most_common(30) if k != "(idle)"] + ["", "## By file", ""] + [f"- {v/1000:8.1f} ms  {k}" for k, v in url_us.most_common(15)] + ["", f"## Running animations ({len(anims)})", ""] + [f"- {a}" for a in sorted(anims)] + ["", f"## Backdrop blur ({len(blur)})", ""] + [f"- {x}" for x in blur]
    out.write_text("\n".join(lines), encoding="utf-8")
    print("\n".join(lines[:60]))
