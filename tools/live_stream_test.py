"""Go live with moving pictures and sound (ui/live.js, byte-mesh mesh/livestream.py «Stream»; task 2b3b, 1.1.2027) against
two REAL mesh nodes, headless and SILENT: Chromium runs with --mute-audio and fake capture devices, so no camera, no
microphone and no loudspeaker of this computer is touched. The «microphone» is a 440 Hz tone made by Web Audio inside
the sender page, the «camera» Chromium's moving test picture.

Device A switches Camera on with Sound on (Anyone, 1:1). Device B watches it: the player shows the pictures at the
camera's pace (pictures/s measured in the page) and plays the sound; the played sound is recorded INSIDE the page
(Web Audio -> MediaStreamDestination -> MediaRecorder, nothing goes to a loudspeaker) and checked offline with ffmpeg:
the tone is 440 Hz and the pieces join without gaps. Also: paid bytes, the «Sound» chips, the plain English notes of an
old WebView without MediaRecorder / Web Audio, screenshots.

python tools/live_stream_test.py OUT_DIR      (BYTE_MESH_DIR = folder of byte-mesh; ffmpeg on PATH): two lab nodes here
python tools/live_stream_test.py OUT_DIR SENDER_API VIEWER_API   two lab nodes elsewhere (real devices, e.g. an ssh tunnel to
       the viewer's node), tokens in LIVE_TOKEN_SENDER / LIVE_TOKEN_VIEWER
"""
import base64, http.server, json, mimetypes, os, pathlib, shutil, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
ui = here.parent / "ui" / "index.html"
sys.path.insert(0, os.environ["BYTE_MESH_DIR"])
from mesh.node import Node  # noqa: E402
from mesh.balance import create_genesis  # noqa: E402

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
tmp = tempfile.mkdtemp()
TONE = 440.0


def cfg(name, port, **kw):
    c = {"name": name, "data_dir": os.path.join(tmp, name + "-data"), "join_key": "57" * 32, "privacy": {"relays": 0}, "token": "t", "app_port": port, "price": 0,
         "settings": {"profile": "cheapest"}, "nearby": {"on": False, "allowed": ["wifi", "lan"]}, "crawler": {"first_s": 3600}}
    c.update(kw)
    os.makedirs(c["data_dir"], exist_ok=True)   # a lab node never touches the radios (no hotspot, no nearby)
    json.dump({"enabled": False, "share": False}, open(os.path.join(c["data_dir"], "hotspot.json"), "w"))
    p = os.path.join(tmp, name + ".json"); json.dump(c, open(p, "w")); return p


def shell(api):
    """A stand-in for the desktop shell (platforms/desktop/src/main.rs) in its own threads: serves ui/ and forwards
    /mesh/* to the node's /api/* with the token, /host/* answers empty. Real HTTP, so the page's calls run in parallel
    (a Playwright route or exposed function would run them one by one in this test's thread)."""
    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, code, body, ctype="application/json"):
            self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(body)))
            self.send_header("Cache-Control", "no-store"); self.end_headers(); self.wfile.write(body)

        def _do(self):
            path = self.path.split("?")[0]
            body = self.rfile.read(int(self.headers.get("Content-Length") or 0)) if self.command == "POST" else None
            if path.startswith("/mesh/"):
                req = urllib.request.Request(api + "/api" + self.path[5:], data=body, method=self.command,
                                             headers={"X-Byte-Token": TOKEN.get(api, "t"), "Content-Type": "application/json"})
                try:
                    with urllib.request.urlopen(req, timeout=60) as r:
                        return self._send(r.status, r.read())
                except urllib.error.HTTPError as e:
                    return self._send(e.code, e.read())
                except Exception:   # noqa: BLE001
                    return self._send(502, b'{"error": "mesh not reachable"}')
            if path.startswith("/host/") or path.startswith("/core/"):
                return self._send(200, b"[]" if "/chat/nearby" in path else b"{}")
            f = (ui.parent / path.lstrip("/")).resolve() if path != "/" else ui
            if ui.parent in f.parents and f.is_file():
                return self._send(200, f.read_bytes(), mimetypes.guess_type(str(f))[0] or "application/octet-stream")
            return self._send(404, b"")
        do_GET = do_POST = _do
    s = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
    s.daemon_threads = True
    threading.Thread(target=s.serve_forever, daemon=True).start()
    return s


TOKEN = {}
STUB = """window.BYTE_SHELL = true; Element.prototype.requestPointerLock = function () { return Promise.resolve(); };
localStorage.setItem('byte.live.consent', JSON.stringify({camera: 1, sound: 1}));"""
# The «microphone» of the sender page: a 440 Hz tone made by Web Audio in the page (real-time audio thread). Chromium's
# file-fed fake microphone delivered only a part of real time while this PC was busy (measured 1.1.2027: 10 s behind
# after 25 s), which tests Chromium's fake device, not BYTE; the camera stays Chromium's fake device.
TONE_MIC = """(() => { const md = navigator.mediaDevices, orig = md.getUserMedia.bind(md);
  md.getUserMedia = async (c) => { const st = await orig(Object.assign({}, c, {audio: false}));
    if (c && c.audio) { const ctx = new AudioContext({sampleRate: 48000}), o = ctx.createOscillator(), g = ctx.createGain(), d = ctx.createMediaStreamDestination();
      o.frequency.value = %s; g.gain.value = 0.35; o.connect(g); g.connect(d); o.start(); window.__tone = ctx; d.stream.getAudioTracks().forEach((t) => st.addTrack(t)); }
    return st; }; })();""" % TONE
# records what the player plays, inside the page (the loudspeaker stays muted): Web Audio -> MediaRecorder
RECORD = """(secs) => new Promise((ok) => {
  const p = Object.values(LIVE.players)[0];
  const dest = p.ctx.createMediaStreamDestination(); p.gain.connect(dest);
  const r = new MediaRecorder(dest.stream, {mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 128000}), parts = [];
  r.ondataavailable = (e) => parts.push(e.data);
  r.onstop = () => { const fr = new FileReader(); fr.onload = () => ok(fr.result.split(',')[1]); fr.readAsDataURL(new Blob(parts)); };
  r.start(); setTimeout(() => r.stop(), secs * 1000);
})"""


def analyse(webm_path):
    """440 Hz? gaps? -> (frequency, share of 20 ms windows that are silent, seconds)."""
    import numpy as np
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(webm_path), "-f", "s16le", "-ac", "1", "-ar", "48000", "-"], capture_output=True, check=True).stdout
    x = np.frombuffer(raw, dtype="<i2").astype(float)
    x = x[int(0.5 * 48000):]   # the recorder's first half second
    spec = np.abs(np.fft.rfft(x * np.hanning(len(x))))
    f = float(np.fft.rfftfreq(len(x), 1 / 48000)[int(np.argmax(spec))])
    w = 960
    rms = np.sqrt(np.mean(x[: len(x) // w * w].reshape(-1, w) ** 2, axis=1))
    silent = float(np.mean(rms < 0.1 * np.median(rms))) if len(rms) else 1.0
    return f, silent, len(x) / 48000


bad = 0


def check(name, cond, info=""):
    global bad
    bad += not cond
    print("OK  " if cond else "FAIL", name, info if not cond else "")


def api(base, path, body=None):
    req = urllib.request.Request(base + "/api" + path, data=json.dumps(body).encode() if body is not None else None,
                                 headers={"X-Byte-Token": TOKEN.get(base, "t"), "Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.loads(r.read())


RUNNER = """import json, sys
sys.path.insert(0, sys.argv[1])
from mesh.node import Node, app_server
k = Node(sys.argv[2]); k.online = True; k.start()
app_server(k).serve_forever()
"""
procs = []
if len(sys.argv) >= 4:   # two lab nodes that run elsewhere (the real devices): python live_stream_test.py OUT SENDER_API VIEWER_API
    SENDER, VIEWER = sys.argv[2], sys.argv[3]
    for u, t in zip((SENDER, VIEWER), (os.environ.get("LIVE_TOKEN_SENDER", "t"), os.environ.get("LIVE_TOKEN_VIEWER", "t"))):
        TOKEN[u] = t
else:
    # two nodes, each in its OWN process (one process for both: their threads share one interpreter lock, so one node's
    # busy moment stalls the other; measured 1.1.2027: 1.4 s round trips on one computer)
    confs = [cfg("phone B", 18840, listen=[{"host": "127.0.0.1", "port": 18841, "kind": "wifi"}]),
             cfg("Ultrabook", 18842, listen=[{"host": "127.0.0.1", "port": 18843, "kind": "wifi"}], connect=[{"host": "127.0.0.1", "port": 18841, "kind": "wifi"}])]
    made = [Node(c) for c in confs]
    g = create_genesis("BYTE-Live-Stream-UI", [[x.account.id, 5_000_000_000] for x in made])
    for x in made:
        x.set_genesis(g)
    del made
    rp = pathlib.Path(tmp) / "run_node.py"; rp.write_text(RUNNER, encoding="utf-8")
    for c in confs:
        procs.append(subprocess.Popen([sys.executable, "-X", "utf8", str(rp), os.environ["BYTE_MESH_DIR"], c], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL))
    SENDER, VIEWER = "http://127.0.0.1:18840", "http://127.0.0.1:18842"
t0 = time.time()
while time.time() - t0 < 60:
    try:
        if api(VIEWER, "/live")["node"] and api(SENDER, "/live")["node"]:
            break
    except Exception:   # noqa: BLE001 - still starting
        pass
    time.sleep(0.5)
res, shells = {}, []
try:
    with sync_playwright() as p:
        b = p.chromium.launch(args=["--mute-audio", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                                    "--autoplay-policy=no-user-gesture-required",
                                    # two pages side by side, both "in front" (a phone and a laptop each show their own page)
                                    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows"])

        def page(base, extra=""):
            c = b.new_context(viewport={"width": 390, "height": 860}, device_scale_factor=2, is_mobile=True, has_touch=True)
            c.add_init_script(STUB + extra)
            pg = c.new_page(); pg.errors = []
            pg.on("pageerror", lambda e: pg.errors.append(str(e)))
            sh = shell(base); shells.append(sh)
            pg.goto(f"http://127.0.0.1:{sh.server_address[1]}/index.html"); pg.wait_for_timeout(1500)
            return pg

        a = page(SENDER, "localStorage.setItem('byte.live.sound', JSON.stringify({camera: true}));" + TONE_MIC)
        a.evaluate("S.back=[]; go('live',{noHistory:true})"); a.wait_for_timeout(800)
        check("Sound is a source of its own (microphone only)", a.evaluate("LIVE.sources().some(s=>s.id==='sound' && s.kind==='audio')"))
        a.evaluate("LIVE.toggle('camera')")
        a.wait_for_function("LIVE.on('camera') && LIVE.cap.camera && LIVE.cap.camera.soundPieces >= 2", timeout=20000)
        a.evaluate("LIVE.set('camera', {who: 'anyone', wage: 100}).then(() => LIVE.load())"); a.wait_for_timeout(600)
        a.evaluate("LIVE.open.camera = true; draw(true)"); a.wait_for_timeout(500)
        check("Camera: Sound chips Off / On (microphone)", a.evaluate("document.querySelectorAll('[data-lv-sound=camera]').length === 2 && document.querySelector('[data-lv-sound=camera][data-on=\"1\"]').classList.contains('on')"))
        a.screenshot(path=str(out / "1-sender-camera-sound.png"))

        v = page(VIEWER)
        v.evaluate("S.back=[]; go('live',{noHistory:true})")
        key = api(SENDER, "/live")["node"] + "/camera"
        v.wait_for_function(f"(LIVE.z && LIVE.z.available || []).some(x => x.key === '{key}')", timeout=30000)
        v.wait_for_timeout(300)
        v.click(f"[data-lv-watch='{key}']")   # a real tap: it also lets the sound play
        v.wait_for_function("Object.values(LIVE.players).length && Object.values(LIVE.players)[0].shownFps > 0 && Object.values(LIVE.players)[0].played >= 2", timeout=30000)
        v.wait_for_timeout(int(os.environ.get("LIVE_WARM_MS", "2500")))   # the sender steps up to the viewer's line
        # how busy this computer is: a 20 ms timer in the page (100 in 2 s on an idle computer)
        TICK = "() => new Promise(ok => { let n = 0; const t = setInterval(() => n++, 20); setTimeout(() => { clearInterval(t); ok(n); }, 2000); })"
        ticks = [a.evaluate(TICK), v.evaluate(TICK)]
        rec = v.evaluate(RECORD, 8)
        st = v.evaluate("""(() => { const p = Object.values(LIVE.players)[0], w = LIVE.z.watching.find(x => x.on);
          return {shown: p.shownFps, node_fps: w.fps, kbit: w.kbit, rtt: w.rtt_ms, lag: w.lag_ms, delay: p.delay, late: p.late, played: p.played, heard: p.heard, decoded: p.decoded, bad: p.bad, too_late: p.tooLate, no_play: p.noPlay, log: p.log.slice(-4), ahead_ms: p.log.length ? p.log[p.log.length - 1].ahead : null,
                  bytes: w.bytes, video: w.video_bytes, audio: w.audio_bytes, sound_s: w.sound_s, cost: w.cost, ctx: p.ctx.state, src: p.src.slice(0, 23)}; })()""")
        v.wait_for_timeout(300); v.evaluate("draw(true)"); v.wait_for_timeout(400)
        v.screenshot(path=str(out / "2-viewer-picture-sound.png"))
        v.locator(".lv-watch.on").screenshot(path=str(out / "2b-viewer-card.png"))
        a.evaluate("LIVE.load().then(() => draw(true))"); a.wait_for_timeout(700)
        a.screenshot(path=str(out / "3-sender-watched.png"))
        mine = next(c for c in api(SENDER, "/live")["mine"] if c["name"] == "camera")
        st["sender"] = a.evaluate("(h => ({pictures: h.frames, step: h.step(), width: LIVE.LADDER[h.step()][0], per_s: LIVE.LADDER[h.step()][2], picture_bytes: h.lastBytes(), work_ms: Math.round(h.work || 0), sound_way: h.soundWay, sound_pieces: h.soundPieces, sound_bytes: h.soundBytes, demand: (LIVE.pub.camera || {}).demand}))(LIVE.cap.camera)")
        (out / "viewer-sound.webm").write_bytes(base64.b64decode(rec))
        f, silent, secs = analyse(out / "viewer-sound.webm")
        res = dict(st, timer_ticks_of_100=ticks, tone_hz=round(f, 1), silent_share=round(silent, 3), recorded_s=round(secs, 1), owner_earned=mine["earned"],
                   owner_pieces=mine["sound_pieces"], owner_viewers=mine["viewers"])
        print("  measured:", json.dumps(res))
        # a busy computer (its timers run late: fewer than 60 of 100 ticks) paints fewer pictures; the bar follows it, the
        # numbers are printed either way
        busy = min(ticks) < 60
        need_fps, need_quiet = (2, 0.10) if busy else (4, 0.05)
        check(f"viewer shows moving pictures (>= {need_fps} pictures/s in the page{', busy computer' if busy else ''})", st["shown"] >= need_fps, st)
        check(f"the node sees the camera's rate (>= {need_fps} pictures/s)", st["node_fps"] >= need_fps, st)
        check("sound plays in the viewer (Web Audio running, pieces played)", st["ctx"] == "running" and st["played"] >= 5, st)
        check("the played sound is the 440 Hz tone", abs(f - TONE) < 5, f)
        check(f"the sound pieces join without gaps (< {need_quiet:.0%} silent 20 ms windows)", silent < need_quiet, silent)
        check("the viewer paid, the owner earned", st["cost"] > 0 and mine["earned"] > 0, (st["cost"], mine["earned"]))
        check("sender line says «with sound» and counts the viewer", "with sound" in a.inner_text("[data-lv-src=camera]") and "1 watching" in a.inner_text("[data-lv-src=camera]"), a.inner_text("[data-lv-src=camera]"))
        check("viewer: «Sound on» chip and pictures/s in the line", "Sound on" in v.inner_text(".lv-watch.on") and "pictures/s" in v.inner_text(".lv-watch.on"), v.inner_text(".lv-watch.on"))
        v.click("[data-lv-hear]"); v.wait_for_timeout(300)
        check("a tap mutes", "Tap for sound" in v.inner_text(".lv-watch.on") and v.evaluate("Object.values(LIVE.players)[0].gain.gain.value") == 0)
        v.click(f"[data-lv-watch='{key}']"); v.wait_for_timeout(800)
        check("watching off: the player is gone", v.evaluate("Object.keys(LIVE.players).length") == 0)
        check("no page errors", not a.errors and not v.errors, a.errors + v.errors)

        # an old WebView: no MediaRecorder, no Web Audio -> plain notes, the pictures still go
        o = page(SENDER, "delete window.MediaRecorder; delete window.AudioContext; delete window.webkitAudioContext; delete window.AudioEncoder; delete window.MediaStreamTrackProcessor;")
        check("old WebView: the sender says sound needs a newer WebView", o.evaluate("LIVE.recMime()") == "" and "newer Android System WebView" in o.evaluate("LIVE.NO_REC"))
        check("old WebView: the viewer says it cannot play the sound", o.evaluate("(() => { const p = new LIVE.Player({key:'x/y',node:'x',channel:'y'}); p.stop(); return p.noPlay === true && LIVE.NO_PLAY.startsWith('This device cannot play'); })()"))
        b.close()
finally:
    for pr in procs:
        pr.kill()
    for s_ in shells:
        s_.shutdown()
    (out / "result.json").write_text(json.dumps(res, indent=1), encoding="utf-8")
    shutil.rmtree(tmp, ignore_errors=True)
print("ALL OK" if not bad else f"{bad} FAILED")
sys.exit(1 if bad else 0)
