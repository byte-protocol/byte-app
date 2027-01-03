"""Performance rules of the interface (12.12.2026), checked headless against ../ui served over HTTP as the desktop shell does:
shared node reads (meshRaw GET in flight or younger than 900 ms = one request, POST forgets, copies are independent), shared
/host reads (node, chat state) but not the chat inbox, world.js not loaded at start and loaded when a map is drawn, sound
decoding in a worker (an encoded beacon is found, the main thread is free meanwhile), background veils without a filter,
Home at rest asks the whole-device state at most every 3 s.  Usage: python tools/perf_test.py   (sound muted)"""
import functools, http.server, json, pathlib, sys, threading
from playwright.sync_api import sync_playwright

UI = pathlib.Path(__file__).resolve().parent.parent / "ui"
bad = 0


def check(ok, text):
    global bad
    bad += not ok
    print(("OK   " if ok else "FAIL ") + text)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass


srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(UI)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f"http://127.0.0.1:{srv.server_address[1]}"
counts = {}

with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    c = b.new_context(viewport={"width": 600, "height": 800})
    c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
    c.add_init_script("window.BYTE_SHELL={platform:'test',name:'Test',profile:null};")   # hostKind() = shell: /mesh and /host over fetch

    def answer(route, request):
        path = request.url.split(base, 1)[1].split("?")[0]
        counts[path] = counts.get(path, 0) + 1
        if path.startswith("/mesh/"):
            body = {"name": "Node", "id": "abc", "balance": 5, "online": True, "links": [], "events": [], "n": counts[path]}
        elif path in ("/host/chat/inbox", "/host/chat/nearby"): body = []
        elif path == "/host/chat/state": body = {"delivered": []}
        elif path == "/host/node": body = {"on": True, "running": True, "n": counts[path]}
        else: body = {"ok": True, "n": counts[path]}
        route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    c.route(f"{base}/mesh/**", answer); c.route(f"{base}/host/**", answer); c.route(f"{base}/core/**", lambda r, q: r.fulfill(status=502, body="{}"))
    pg = c.new_page(); errors = []; pg.on("pageerror", lambda e: errors.append(str(e)))
    pg.goto(base + "/index.html?page=settings"); pg.wait_for_timeout(1500)
    check(not errors, f"page loads without errors {errors[:2]}")

    # 1. shared reads
    counts.clear()
    r = pg.evaluate("Promise.all([meshRaw('/perf_a'), meshRaw('/perf_a'), meshRaw('/perf_a'), meshRaw('/perf_a')])")
    check(counts.get("/mesh/perf_a") == 1, f"four parallel meshRaw GET = one request ({counts.get('/mesh/perf_a')})")
    check(all(x["n"] == 1 for x in r) and len(r) == 4, "all four callers got the answer")
    pg.evaluate("meshRaw('/perf_a').then(r => { r.name = 'changed'; })")
    r2 = pg.evaluate("meshRaw('/perf_a')")
    check(r2["name"] == "Node" and counts.get("/mesh/perf_a") == 1, "a caller changing its copy does not touch the shared answer; still one request within 900 ms")
    pg.wait_for_timeout(1000)
    pg.evaluate("meshRaw('/perf_a')")
    check(counts.get("/mesh/perf_a") == 2, f"after 900 ms a new request ({counts.get('/mesh/perf_a')})")
    pg.evaluate("meshRaw('/perf_a', {x: 1})")
    pg.evaluate("meshRaw('/perf_a')")
    check(counts.get("/mesh/perf_a") == 4, f"a POST forgets the shared answer: GET after POST is fresh ({counts.get('/mesh/perf_a')} = 2 GET + 1 POST + 1 GET)")
    # 2. /host reads
    counts.clear()
    pg.evaluate("Promise.all([fetch('/host/node').then(r => r.json()), fetch('/host/node').then(r => r.json()), fetch('/host/chat/state').then(r => r.json()), fetch('/host/chat/state').then(r => r.json())])")
    check(counts.get("/host/node") == 1 and counts.get("/host/chat/state") == 1, f"/host/node and /host/chat/state shared ({counts})")
    pg.evaluate("Promise.all([fetch('/host/chat/inbox').then(r => r.json()), fetch('/host/chat/inbox').then(r => r.json())])")
    check(counts.get("/host/chat/inbox") == 2, f"/host/chat/inbox never shared ({counts.get('/host/chat/inbox')})")
    # 3. world.js lazy
    loaded = pg.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('world.js'))")
    check(not loaded, "world.js is not loaded at start")
    check(pg.evaluate("Array.isArray(WORLD) && WORLD.length === 0"), "WORLD is empty before a map is drawn")
    pg.evaluate("go('explorer', {noHistory: true})"); pg.wait_for_timeout(600)
    pg.evaluate("(document.querySelector('[data-xp=\"map\"], #xp-tabs button:nth-child(5), .xp-tab-map') || {}).click && document.querySelector('[data-xp=\"map\"], #xp-tabs button:nth-child(5), .xp-tab-map').click()")
    pg.wait_for_timeout(300)
    pg.evaluate("WorldData.load()"); pg.wait_for_timeout(500)
    check(pg.evaluate("WORLD.length > 200"), f"world.js loads on demand ({pg.evaluate('WORLD.length')} countries)")
    check(pg.evaluate("performance.getEntriesByType('resource').some(r => r.name.includes('world.js'))"), "world.js was fetched then")
    cv = pg.evaluate("!!document.querySelector('#ex-canvas')")
    if cv:
        pg.evaluate("drawExplorerMap()"); pg.wait_for_timeout(400)
        check(pg.evaluate("EX.map && EX.map.el && EX.map.el.width > 0"), "the explorer map draws with the outlines")
    # 4. sound decoding in a worker
    pg.evaluate("go('settings', {noHistory: true})"); pg.wait_for_timeout(300)
    res = pg.evaluate("""async () => { const key = 'ab'.repeat(32), beacon = smBeacon(key, '10.0.0.7', false), y = smEncode(beacon, 'u13', 0.3);
      const x = new Float32Array(SM_RATE * 7); for (let i = 0; i < x.length; i++) x[i] = (Math.random() - 0.5) * 0.02; x.set(y, SM_RATE);
      let ticks = 0; const tick = () => { ticks++; if (ticks < 200) setTimeout(tick, 5); }; tick();
      const t0 = performance.now(); const r = await SoundSearch.decode(x, true); const ms = performance.now() - t0;
      await new Promise(ok => setTimeout(ok, 50));
      return {worker: !!SoundSearch.worker, frames: r.frames.length, band: r.frames[0] && r.frames[0].band, key: r.frames[0] && smReadBeacon(r.frames[0].data).key, ultra: r.ultra, ms: Math.round(ms), ticks}; }""")
    check(res["worker"], "SoundSearch.decode uses a worker")
    check(res["frames"] == 1 and res["band"] == "u13" and res["key"] and ("ab" * 32).startswith(res["key"]), f"the beacon is decoded in the worker ({res['frames']} frame, band {res['band']}, key {res['key']})")
    check(res["ultra"] in (True, False), f"ultrasound check answered ({res['ultra']})")
    check(res["ticks"] >= 10, f"the main thread kept running while decoding ({res['ticks']} timer ticks during {res['ms']} ms)")
    # 5. veils without a filter, glass still glass
    veil = pg.evaluate("getComputedStyle(document.querySelector('#background .s1')).filter")
    glass = pg.evaluate("getComputedStyle(document.querySelector('#nav')).backdropFilter")
    check(veil == "none", f"background veils carry no filter ({veil})")
    check("blur" in glass, f"glass surfaces keep their backdrop blur ({glass})")
    # 6. Home at rest: whole-device poll every 3 s, not 1.5 s
    pg.evaluate("go('home', {noHistory: true})"); pg.wait_for_timeout(1000); counts.clear(); pg.wait_for_timeout(6200)
    check(counts.get("/mesh/whole_device", 0) <= 3, f"whole_device asked at most 3 times in 6 s on Home ({counts.get('/mesh/whole_device', 0)})")
    check(counts.get("/mesh/status", 0) <= 4, f"status asked at most 4 times in 6 s on Home ({counts.get('/mesh/status', 0)})")
    # 7. decorative animations rest without focus (Rest in core.js): data-rest pauses the ring, waking continues it
    pg.evaluate("document.documentElement.dataset.rest = '1'"); pg.wait_for_timeout(100)
    ring = pg.evaluate("(() => { const r = document.querySelector('.connect-ring'); return r ? getComputedStyle(r).animationPlayState : 'no ring'; })()")
    check(ring in ("paused", "no ring"), f"with data-rest the connect ring is paused ({ring})")
    pg.evaluate("Rest.wake()"); pg.wait_for_timeout(100)
    ring2 = pg.evaluate("(() => { const r = document.querySelector('.connect-ring'); return [!!document.documentElement.dataset.rest, r ? getComputedStyle(r).animationPlayState : 'no ring']; })()")
    check(ring2[0] is False and ring2[1] in ("running", "no ring"), f"Rest.wake() continues it ({ring2})")
    check(pg.evaluate("Rest.MS") >= 20000, f"rest only after {pg.evaluate('Rest.MS')} ms without focus")
    check(not errors, f"no page errors at the end {errors[:3]}")
    b.close()
srv.shutdown()
print("ALL OK" if not bad else f"{bad} FAILED")
sys.exit(1 if bad else 0)
