"""Performance measurement in the real desktop app over CDP (app started with
WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9230, the installer scripts set this).
Measures: load timing and size of every script/style, tab switch time (go -> two frames painted) for every tab,
requests to the local service per 20 s while Home and while Settings are open, long tasks, DOM size, running animations,
elements with a backdrop blur, JS heap.  Usage: python tools/perf_measure.py OUT_DIR LABEL [--cdp http://127.0.0.1:9230] [--port 48470]
Writes OUT_DIR/LABEL.json and OUT_DIR/LABEL.md and leaves the app on the page it was on."""
import json, pathlib, statistics, sys, time
from playwright.sync_api import sync_playwright

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); label = sys.argv[2]
cdp = sys.argv[sys.argv.index("--cdp") + 1] if "--cdp" in sys.argv else "http://127.0.0.1:9230"
port = sys.argv[sys.argv.index("--port") + 1] if "--port" in sys.argv else "48470"
MATCH = sys.argv[sys.argv.index("--match") + 1] if "--match" in sys.argv else f"127.0.0.1:{port}"   # Android: --match app.byte.invalid
IDLE = int(sys.argv[sys.argv.index("--idle") + 1]) if "--idle" in sys.argv else 20
TABS = ["home", "mesh", "hosting", "contacts", "relay", "start", "settings"]
NAMES = {"home": "Home", "mesh": "Browse", "hosting": "Host", "contacts": "Chat", "relay": "Earn", "start": "Wallet", "settings": "Settings"}

SWITCH = """async (id) => { const t0 = performance.now(); go(id, {noHistory: true});
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); return performance.now() - t0; }"""
LONGTASK_START = """() => { window.__lt = []; try { window.__lto = new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push([Math.round(e.startTime), Math.round(e.duration)]); });
  window.__lto.observe({type: 'longtask', buffered: false}); } catch (e) { window.__lt = null; } }"""
LONGTASK_STOP = """() => { const r = window.__lt; try { window.__lto.disconnect(); } catch (e) {} return r; }"""
STATIC = """() => { const nav = performance.getEntriesByType('navigation')[0] || {};
  const res = performance.getEntriesByType('resource').map(r => ({name: r.name.split('/').pop().split('?')[0], type: r.initiatorType, ms: Math.round(r.duration), bytes: r.encodedBodySize || r.transferSize || 0})).filter(r => ['script', 'link', 'css', 'img', 'other'].includes(r.type));
  res.sort((a, b) => b.bytes - a.bytes);
  const all = [...document.querySelectorAll('*')];
  const blur = all.filter(e => { const s = getComputedStyle(e); return (s.backdropFilter && s.backdropFilter !== 'none') || (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none'); }).length;
  const anim = document.getAnimations ? document.getAnimations().length : -1;
  const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  return {url: location.href.replace(/t=[0-9a-f]+/, 't=…'), hidden: document.hidden, lite: document.documentElement.classList.contains('lite'), page: S.page,
    width: innerWidth, height: innerHeight, domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0), loadEnd: Math.round(nav.loadEventEnd || 0),
    scripts: res.filter(r => r.type === 'script').length, styles: res.filter(r => r.type === 'link').length, bytesTotal: res.reduce((a, r) => a + r.bytes, 0),
    resources: res.slice(0, 25), dom: all.length, blur, animations: anim, heapMB: mem, ua: navigator.userAgent}; }"""


def requests_during(pg, seconds):
    counts = {}

    def on_req(r):
        p = r.url.split('?')[0].split('/', 3)[-1]
        counts[p] = counts.get(p, 0) + 1
    pg.on("request", on_req)
    pg.evaluate(LONGTASK_START)
    pg.wait_for_timeout(seconds * 1000)
    lt = pg.evaluate(LONGTASK_STOP)
    pg.remove_listener("request", on_req)
    total = sum(counts.values())
    return {"seconds": seconds, "total": total, "perSecond": round(total / seconds, 2), "byPath": dict(sorted(counts.items(), key=lambda x: -x[1])),
            "longTasks": len(lt or []), "longTaskMs": sum(d for _, d in (lt or [])), "longTaskMax": max([d for _, d in (lt or [])] or [0])}


with sync_playwright() as p:
    b = p.chromium.connect_over_cdp(cdp)
    pg = next(x for c in b.contexts for x in c.pages if MATCH in x.url)
    r = {"label": label, "time": time.strftime("%Y-%m-%d %H:%M:%S")}
    r["static"] = pg.evaluate(STATIC)
    was = r["static"]["page"]
    print(f"[{label}] page={was} hidden={r['static']['hidden']} lite={r['static']['lite']} dom={r['static']['dom']} blur={r['static']['blur']} anim={r['static']['animations']} heap={r['static']['heapMB']}MB bytes={r['static']['bytesTotal']//1024}kB scripts={r['static']['scripts']} DCL={r['static']['domContentLoaded']}ms")
    # tab switches: 3 rounds through all tabs, median per tab (the first round pays for cold caches)
    sw = {t: [] for t in TABS}
    for rnd in range(3):
        for t in TABS:
            sw[t].append(pg.evaluate(SWITCH, t)); pg.wait_for_timeout(400)
    r["switch"] = {t: {"median": round(statistics.median(v), 1), "max": round(max(v), 1), "all": [round(x, 1) for x in v]} for t, v in sw.items()}
    for t in TABS: print(f"  switch {NAMES[t]:8s} median {r['switch'][t]['median']:7.1f} ms  max {r['switch'][t]['max']:7.1f} ms")
    # idle request rate + long tasks on Home and on Settings
    pg.evaluate("go('home', {noHistory: true})"); pg.wait_for_timeout(1500)
    r["idleHome"] = requests_during(pg, IDLE)
    print(f"  Home idle {IDLE} s: {r['idleHome']['total']} requests ({r['idleHome']['perSecond']}/s), long tasks {r['idleHome']['longTasks']} ({r['idleHome']['longTaskMs']} ms)")
    for k, v in list(r["idleHome"]["byPath"].items())[:14]: print(f"     {v:4d}  {k}")
    pg.evaluate("go('settings', {noHistory: true})"); pg.wait_for_timeout(1500)
    r["idleSettings"] = requests_during(pg, IDLE)
    print(f"  Settings idle {IDLE} s: {r['idleSettings']['total']} requests ({r['idleSettings']['perSecond']}/s), long tasks {r['idleSettings']['longTasks']} ({r['idleSettings']['longTaskMs']} ms)")
    for k, v in list(r["idleSettings"]["byPath"].items())[:14]: print(f"     {v:4d}  {k}")
    pg.evaluate(f"S.back=[]; go('{was}', {{noHistory: true}})")
    (out / f"{label}.json").write_text(json.dumps(r, indent=1), encoding="utf-8")
    md = [f"# BYTE app performance · {label} · {r['time']}", "", f"page {was}, hidden {r['static']['hidden']}, lite {r['static']['lite']}, {r['static']['width']}x{r['static']['height']}", "",
          f"DOMContentLoaded {r['static']['domContentLoaded']} ms, load {r['static']['loadEnd']} ms, {r['static']['scripts']} scripts + {r['static']['styles']} styles = {r['static']['bytesTotal']//1024} kB", "",
          "| Tab | median ms | max ms |", "|---|---|---|"] + [f"| {NAMES[t]} | {r['switch'][t]['median']} | {r['switch'][t]['max']} |" for t in TABS] + ["",
          f"Idle Home {IDLE} s: {r['idleHome']['total']} requests ({r['idleHome']['perSecond']}/s), long tasks {r['idleHome']['longTasks']} / {r['idleHome']['longTaskMs']} ms",
          f"Idle Settings {IDLE} s: {r['idleSettings']['total']} requests ({r['idleSettings']['perSecond']}/s), long tasks {r['idleSettings']['longTasks']} / {r['idleSettings']['longTaskMs']} ms", "",
          f"DOM {r['static']['dom']} elements, {r['static']['blur']} with backdrop blur, {r['static']['animations']} running animations, JS heap {r['static']['heapMB']} MB", "",
          "Biggest resources:"] + [f"- {x['name']} {x['bytes']//1024} kB {x['ms']} ms" for x in r["static"]["resources"][:12]]
    (out / f"{label}.md").write_text("\n".join(md), encoding="utf-8")
    print("written", out / f"{label}.json")
