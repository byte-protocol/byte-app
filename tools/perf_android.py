"""Performance measurement in the Android app over the WebView devtools socket (raw CDP, works with old WebViews that
Playwright refuses).  Steps: adb forward tcp:9240 localabstract:webview_devtools_remote_<pid of org.bytenet.app>.
Measures: load timing and biggest resources, tab switch time (go -> two frames painted), node requests per idle period
(BYTEHost.meshAsync / mesh / fetch wrapped), long tasks, DOM size, animations, blur elements, JS heap.
Usage: python tools/perf_android.py OUT_DIR LABEL [--cdp http://127.0.0.1:9240] [--idle 15]"""
import json, pathlib, statistics, sys, time, urllib.request
import websocket

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True); label = sys.argv[2]
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
cdp, IDLE = arg("--cdp", "http://127.0.0.1:9240"), int(arg("--idle", "15"))
TABS = ["home", "mesh", "hosting", "contacts", "relay", "start", "settings"]
NAMES = {"home": "Home", "mesh": "Browse", "hosting": "Host", "contacts": "Chat", "relay": "Earn", "start": "Wallet", "settings": "Settings"}

pages = json.load(urllib.request.urlopen(cdp + "/json"))
page = next(p for p in pages if p.get("type") == "page" and "index.html" in p.get("url", ""))
ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=60, suppress_origin=True)
seq = 0


def ev(expr, promise=False):
    global seq
    seq += 1
    ws.send(json.dumps({"id": seq, "method": "Runtime.evaluate", "params": {"expression": expr, "awaitPromise": promise, "returnByValue": True}}))
    while True:
        m = json.loads(ws.recv())
        if m.get("id") == seq:
            r = m.get("result", {}).get("result", {})
            if "exceptionDetails" in m.get("result", {}): raise RuntimeError(json.dumps(m["result"]["exceptionDetails"])[:300])
            return r.get("value")


STATIC = """(() => { const nav = performance.getEntriesByType('navigation')[0] || {};
  const res = performance.getEntriesByType('resource').map(r => ({name: r.name.split('/').pop().split('?')[0], type: r.initiatorType, ms: Math.round(r.duration), bytes: r.encodedBodySize || r.transferSize || 0}));
  res.sort((a, b) => b.ms - a.ms);
  const all = [...document.querySelectorAll('*')];
  const blur = all.filter(e => { const s = getComputedStyle(e); return (s.backdropFilter && s.backdropFilter !== 'none') || (s.webkitBackdropFilter && s.webkitBackdropFilter !== 'none'); }).length;
  const anim = document.getAnimations ? document.getAnimations().length : -1;
  const mem = performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null;
  return {url: location.href, hidden: document.hidden, lite: document.documentElement.classList.contains('lite'), page: S.page, width: innerWidth, height: innerHeight,
    domContentLoaded: Math.round(nav.domContentLoadedEventEnd || 0), loadEnd: Math.round(nav.loadEventEnd || 0), scripts: res.filter(r => r.type === 'script').length,
    resources: res.slice(0, 15), dom: all.length, blur, animations: anim, heapMB: mem, ua: navigator.userAgent}; })()"""
SWITCH = """new Promise(ok => { const t0 = performance.now(); go('%s', {noHistory: true}); requestAnimationFrame(() => requestAnimationFrame(() => ok(performance.now() - t0))); })"""
COUNT_START = """(() => { window.__rq = {}; const add = p => { p = String(p).split('?')[0]; window.__rq[p] = (window.__rq[p] || 0) + 1; };
  if (window.BYTEHost && !window.__wrapped) { window.__wrapped = true; const H = window.BYTEHost;
    for (const k of ['meshAsync', 'mesh', 'chatNearby', 'chatInbox', 'chatState', 'connection', 'device', 'cellular', 'hotspot', 'phoneState', 'permissions']) {
      if (typeof H[k] === 'function') { const f = H[k].bind(H); H[k] = (...a) => { add(k === 'meshAsync' ? 'mesh' + a[1] : k === 'mesh' ? 'mesh' + a[0] : 'host/' + k); return f(...a); }; } }
    const of = window.fetch; window.fetch = (u, o) => { add('fetch ' + String(u).replace(/^https?:\\/\\/[^/]+/, '')); return of(u, o); }; }
  window.__lt = []; try { window.__lto = new PerformanceObserver(l => { for (const e of l.getEntries()) window.__lt.push(Math.round(e.duration)); }); window.__lto.observe({type: 'longtask'}); } catch (e) {} return true; })()"""
COUNT_STOP = """(() => { try { window.__lto.disconnect(); } catch (e) {} return {rq: window.__rq, lt: window.__lt}; })()"""


def idle(seconds):
    ev(COUNT_START); time.sleep(seconds); r = ev(COUNT_STOP)
    rq = r["rq"] or {}; total = sum(rq.values()); lt = r["lt"] or []
    return {"seconds": seconds, "total": total, "perSecond": round(total / seconds, 2), "byPath": dict(sorted(rq.items(), key=lambda x: -x[1])), "longTasks": len(lt), "longTaskMs": sum(lt), "longTaskMax": max(lt or [0])}


r = {"label": label, "time": time.strftime("%Y-%m-%d %H:%M:%S"), "static": ev(STATIC)}
st = r["static"]; was = st["page"]
print(f"[{label}] page={was} hidden={st['hidden']} lite={st['lite']} {st['width']}x{st['height']} dom={st['dom']} blur={st['blur']} anim={st['animations']} heap={st['heapMB']}MB DCL={st['domContentLoaded']}ms load={st['loadEnd']}ms scripts={st['scripts']}")
print("  UA", st["ua"][:90])
for x in st["resources"][:8]: print(f"     {x['ms']:5d} ms {x['bytes']//1024:5d} kB {x['name']}")
sw = {t: [] for t in TABS}
for rnd in range(3):
    for t in TABS:
        sw[t].append(ev(SWITCH % t, True)); time.sleep(0.5)
r["switch"] = {t: {"median": round(statistics.median(v), 1), "max": round(max(v), 1), "all": [round(x, 1) for x in v]} for t, v in sw.items()}
for t in TABS: print(f"  switch {NAMES[t]:8s} median {r['switch'][t]['median']:7.1f} ms  max {r['switch'][t]['max']:7.1f} ms")
ev("go('home', {noHistory: true})"); time.sleep(1.5)
r["idleHome"] = idle(IDLE)
print(f"  Home idle {IDLE} s: {r['idleHome']['total']} node/host calls ({r['idleHome']['perSecond']}/s), long tasks {r['idleHome']['longTasks']} ({r['idleHome']['longTaskMs']} ms, max {r['idleHome']['longTaskMax']})")
for k, v in list(r["idleHome"]["byPath"].items())[:14]: print(f"     {v:4d}  {k}")
ev("go('settings', {noHistory: true})"); time.sleep(1.5)
r["idleSettings"] = idle(IDLE)
print(f"  Settings idle {IDLE} s: {r['idleSettings']['total']} calls ({r['idleSettings']['perSecond']}/s), long tasks {r['idleSettings']['longTasks']} ({r['idleSettings']['longTaskMs']} ms)")
for k, v in list(r["idleSettings"]["byPath"].items())[:10]: print(f"     {v:4d}  {k}")
ev(f"S.back=[]; go('{was}', {{noHistory: true}})")
(out / f"{label}.json").write_text(json.dumps(r, indent=1), encoding="utf-8")
print("written", out / f"{label}.json")
