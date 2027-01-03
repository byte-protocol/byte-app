"""CPU profile of the Android app over the WebView devtools socket (raw CDP): what blocks the JS thread while a page is
opened and then idles.  adb forward tcp:9240 localabstract:webview_devtools_remote_<pid> first.
Usage: python tools/perf_android_profile.py OUT_FILE [--page home] [--seconds 8] [--cdp http://127.0.0.1:9240]"""
import collections, json, pathlib, sys, time, urllib.request
import websocket

out = pathlib.Path(sys.argv[1])
arg = lambda k, d: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else d
cdp, page_id, seconds = arg("--cdp", "http://127.0.0.1:9240"), arg("--page", "home"), int(arg("--seconds", "8"))
pages = json.load(urllib.request.urlopen(cdp + "/json"))
page = next(p for p in pages if p.get("type") == "page" and "index.html" in p.get("url", ""))
ws = websocket.create_connection(page["webSocketDebuggerUrl"], timeout=120, suppress_origin=True)
seq = 0


def call(method, params=None):
    global seq
    seq += 1
    ws.send(json.dumps({"id": seq, "method": method, "params": params or {}}))
    while True:
        m = json.loads(ws.recv())
        if m.get("id") == seq: return m.get("result", {})


def ev(expr):
    return call("Runtime.evaluate", {"expression": expr, "returnByValue": True}).get("result", {}).get("value")


was = ev("S.page")
call("Profiler.enable"); call("Profiler.setSamplingInterval", {"interval": 1000}); call("Profiler.start")
ev(f"go('{page_id}', {{noHistory: true}})")
time.sleep(seconds)
prof = call("Profiler.stop")["profile"]
call("Profiler.disable")
ev(f"S.back=[]; go('{was}', {{noHistory: true}})")
nodes = {n["id"]: n for n in prof["nodes"]}
parent = {}
for n in prof["nodes"]:
    for c in n.get("children", []): parent[c] = n["id"]
self_us = collections.Counter(); stack_us = collections.Counter(); total = 0
for i, sid in enumerate(prof.get("samples", [])):
    dt = prof["timeDeltas"][i] if i < len(prof["timeDeltas"]) else 0
    total += dt
    n = nodes.get(sid); cf = n["callFrame"] if n else {}
    name = cf.get("functionName") or "(anonymous)"
    if name in ("(idle)", "(program)", "(garbage collector)", "(root)"): self_us[name] += dt; continue
    key = f"{name}  {cf.get('url', '').split('/')[-1]}:{cf.get('lineNumber', 0) + 1}"
    self_us[key] += dt
    # the chain of callers for the top offenders
    chain = []; cur = sid
    while cur in parent and len(chain) < 8:
        cur = parent[cur]; c = nodes[cur]["callFrame"]
        if c.get("functionName") and c["functionName"] not in ("(root)",): chain.append(f"{c['functionName']}:{c.get('lineNumber', 0) + 1}")
    stack_us[key + "  <- " + " <- ".join(chain[:5])] += dt
busy = total - self_us["(idle)"]
lines = [f"# Android CPU profile · page {page_id} · {seconds} s · total {total/1e6:.1f} s, busy {busy/1e6:.2f} s = {busy/max(total,1)*100:.1f} % of the JS thread", "",
         "## Top functions by self time", ""] + [f"- {v/1000:8.1f} ms  {k}" for k, v in self_us.most_common(25) if k != "(idle)"] + ["", "## With callers", ""] + [f"- {v/1000:8.1f} ms  {k}" for k, v in stack_us.most_common(15)]
out.write_text("\n".join(lines), encoding="utf-8")
print("\n".join(lines[:50]))
