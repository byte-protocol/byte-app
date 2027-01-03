"""Contrast audit of the BYTE user interface (WCAG AA): every visible word and icon against the glass behind it.

    python tools/contrast_audit.py                      light scheme, desktop width, node at 127.0.0.1:8480
    python tools/contrast_audit.py --dark               dark scheme
    python tools/contrast_audit.py --android            360 dp wide, the page believes it runs in the Android shell
    python tools/contrast_audit.py --pages home,start   only these pages (names of go(...))
    python tools/contrast_audit.py --out DIR            screenshots and <prefix>-audit.json go there (default: test_output/contrast)
    python tools/contrast_audit.py --fake STATUS.json   a saved /api/status answer (other API paths still go to the node when it answers)
    python tools/contrast_audit.py --max 0              fail (exit 1) when more than this many places miss the ratio

What it does: a small server serves ui/ like the desktop shell does (shell.js/build.js stubs, /mesh/<path> forwarded to
the node with its token, /host/* answers 404). A silent headless Chromium (Playwright, --mute-audio, no pointer lock)
opens every page, collects each visible text node and icon with its computed colour, then hides all text and icons and
samples the rendered background behind each one (median luminance of the pixels). The contrast ratio of the composited
foreground against that sample must reach 4.5:1 for text, 3:1 for large text (>= 24 px, or >= 18.66 px bold) and icons.
Hidden sheets, pages not on screen, transparent text (alpha below 0.02) and places under an open sheet or scrim (the
element at the centre of the box is a stranger) are skipped: dimmed content behind a sheet is not meant to be read.

Exit codes: 0 every place reaches its ratio (or at most --max misses), 1 misses above --max, 2 not checkable (Playwright,
Pillow, node or token missing, or a page that drew nothing: an empty page is never a pass). Nothing on the node is changed (only GET /api/*; the pages make no POST on their own).

Why a rendered sample and not the CSS colour: the glass cards are translucent over a gradient, so the real background of a
word depends on where the card sits; the computed background-color of the element is usually transparent.
"""
from __future__ import annotations

import argparse
import http.server
import io
import json
import os
import pathlib
import re
import sys
import threading
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
DEFAULT_UI = ROOT / "ui"
DEFAULT_OUT = ROOT / "test_output" / "contrast"
MIME = {".js": "text/javascript", ".css": "text/css", ".html": "text/html; charset=utf-8", ".svg": "image/svg+xml",
        ".png": "image/png", ".woff2": "font/woff2", ".woff": "font/woff", ".json": "application/json"}
PAGES = ("home,start,relay,history,explorer,send,receive,settings,connect,names,contacts,chat,live,hosting,nearby,"
         "owndevices,backup,device,mesh,nick,calls,cellular,profile,myprofile")
ANDROID_INIT = """
window.BYTEHost = { call(){}, placeAttest(){ return "{}"; }, diag(){},
  mesh(path, body){ const x = new XMLHttpRequest(); x.open(body ? "POST" : "GET", "/mesh" + path, false);
    if (body) x.setRequestHeader("Content-Type", "application/json"); x.send(body || null);
    return x.status === 200 ? x.responseText : (x.responseText || null); } };
"""
NO_LOCK = "Element.prototype.requestPointerLock=function(){return Promise.resolve()};"

# Collect every visible text node and icon with its computed colour, size, weight, opacity and box.
COLLECT_JS = r"""() => {
 const res=[]; const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT); const seen=new Set();
 function op(e){let o=1;for(let x=e;x&&x!==document.documentElement;x=x.parentElement){o*=parseFloat(getComputedStyle(x).opacity);}return o;}
 function vis(e,r){const s=getComputedStyle(e);if(s.visibility==='hidden'||s.display==='none')return false;
   return r.width>1&&r.height>1&&r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth;}
 function cls(e){return (typeof e.className==='string'?e.className:'')}
 function covered(e,r){const x=Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),y=Math.min(innerHeight-1,Math.max(0,r.top+r.height/2));
   const top=document.elementFromPoint(x,y); if(!top)return false; return !(top===e||e.contains(top)||top.contains(e));}
 while(w.nextNode()){const n=w.currentNode;const t=n.textContent.trim();if(!t)continue;const e=n.parentElement;
  if(!e||seen.has(e))continue; if(['SCRIPT','STYLE'].includes(e.tagName))continue;
  const rg=document.createRange();rg.selectNodeContents(n);const r=rg.getBoundingClientRect();if(!vis(e,r))continue;
  if(covered(e,r))continue;
  seen.add(e);const s=getComputedStyle(e);
  res.push({t:t.slice(0,40),cls:cls(e)+'|'+e.tagName+'|'+cls(e.parentElement).slice(0,30),color:s.color,
    fs:parseFloat(s.fontSize),fw:parseInt(s.fontWeight),op:op(e),x:r.left,y:r.top,w:r.width,h:r.height});}
 document.querySelectorAll('svg').forEach(e=>{const r=e.getBoundingClientRect();if(!vis(e,r))return;const s=getComputedStyle(e);
  if(op(e)<.3&&s.pointerEvents==='none')return; if(covered(e,r))return;
  const sc=(s.stroke&&s.stroke!=='none')?s.stroke:((s.fill&&s.fill!=='none')?s.fill:s.color);
  res.push({t:'[icon]',cls:'svg|'+cls(e.parentElement).slice(0,30)+'|'+(e.parentElement.parentElement?cls(e.parentElement.parentElement).slice(0,20):''),
    color:sc,fs:24,fw:700,op:op(e),x:r.left,y:r.top,w:r.width,h:r.height,icon:1});});
 return res;}"""
HIDE_CSS = ("*{color:transparent !important;-webkit-text-fill-color:transparent !important;text-shadow:none !important;"
            "caret-color:transparent !important} svg,svg *{stroke:transparent !important;fill:transparent !important}"
            " img{visibility:hidden !important}")
UNHIDE_JS = "document.querySelectorAll('style').forEach(s=>{if(s.textContent.startsWith('*{color:transparent'))s.remove()})"
# Extra steps per page: (suffix, javascript to run before sampling)
STEPS = {
    "explorer": [("", None)] + [(f"-{t}", f"(()=>{{const b=document.querySelector('.xp-tabs button:nth-child({i})');b&&b.click()}})()")
                                for i, t in ((2, "tx"), (3, "events"), (4, "accounts"))]
    + [("-detail", "(()=>{const b=document.querySelector('.xp-tabs button:nth-child(2)');b&&b.click();"
                   "setTimeout(()=>{const r=document.querySelector('.xp-row');r&&r.click()},600)})()")],
    # the Publish page rebuilt 1.1.2027 (task c33b): a site chosen (steps), a price typed, My sites with Share open
    "hosting": [("", None), ("-steps", "HO.template('Garden','Tomatoes and compost')"),
                ("-custom", "(()=>{HO.sel='custom';HO.custom='25';draw(true)})()"),
                ("-sites", "(()=>{HO.pkg=null;HO.sel=null;const id='a'.repeat(64);SH.data={mine:[{id,title:'Gartenwelt',size:2100000,time:1,files:[{name:'index.html',size:900}]}]};"
                           "HO.stats={['a'.repeat(16)]:{visits:12,paid:10,earned:260000000,today:3}};HO.sharing=id;draw(true)})()")],
    "history": [("", None), ("-row", "(document.querySelector('.hs-line')||document.body).click()")],
    # the conversation with the emoji panel open (ui/emoji.js, task ad74): a sample chat, the node has none for the audit
    "contacts": [("", None), ("-emoji", "(()=>{const t=Date.now()/1000;S.chats={em1:{adr:'em1',name:'Laptop',node:'em1',messages:["
                 "{me:false,text:'Happy new year \\u{1F389}',time:t-3600},{me:true,text:'Yes \\u{1F60E}',time:t-3500,delivered:true},"
                 "{me:false,text:'\\u{1F44D}\\u{1F525}',time:t-120}],last:t-120,seen:t}};S.back=[];"
                 "go(innerWidth>=760?'contacts':'conversation',{adr:'em1',name:'Laptop',noHistory:true});draw(true);"
                 "setTimeout(()=>{const b=document.getElementById('c-emoji');b&&b.click()},500)})()")],
}


# ---- colour maths (pure, tested in contrast_audit_test.py) ----------------------------------------------------------
def parse_color(c: str) -> tuple[float, float, float, float]:
    """'rgb(1, 2, 3)', 'rgba(1,2,3,0.5)' or 'color(srgb 0.1 0.2 0.3 / 0.5)' -> (r, g, b, alpha) with r,g,b in 0..255."""
    c = c.strip()
    if c.startswith("color("):
        inner = c[c.index("(") + 1:c.rindex(")")]
        head, _, al = inner.partition("/")
        v = [float(x) for x in re.findall(r"-?[\d.]+(?:e-?\d+)?", head)]
        alpha = float(al.strip()) if al.strip() else 1.0
        return (v[0] * 255, v[1] * 255, v[2] * 255, alpha)
    v = [float(x) for x in re.findall(r"-?[\d.]+(?:e-?\d+)?", c)]
    if len(v) < 3:
        return (0.0, 0.0, 0.0, 1.0)
    return (v[0], v[1], v[2], v[3] if len(v) > 3 else 1.0)


def luminance(c) -> float:
    def f(x):
        x = max(0.0, min(255.0, x)) / 255
        return x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4
    return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2])


def contrast(a, b) -> float:
    la, lb = luminance(a), luminance(b)
    la, lb = max(la, lb), min(la, lb)
    return (la + 0.05) / (lb + 0.05)


def composite(fg, alpha: float, bg):
    return tuple(fg[i] * alpha + bg[i] * (1 - alpha) for i in range(3))


def required_ratio(font_px: float, weight: int, icon: bool) -> float:
    if icon:
        return 3.0
    if font_px >= 24 or (font_px >= 18.66 and weight >= 700):
        return 3.0
    return 4.5


def judge(items, background, scale: int):
    """items from COLLECT_JS, background a PIL image (RGB) of the page with text hidden -> list of misses."""
    bad = []
    for it in items:
        x0, y0 = max(0, int(it["x"] * scale)), max(0, int(it["y"] * scale))
        x1, y1 = min(background.width, int((it["x"] + it["w"]) * scale)), min(background.height, int((it["y"] + it["h"]) * scale))
        if x1 - x0 < 2 or y1 - y0 < 2:
            continue
        raw = background.crop((x0, y0, x1, y1)).tobytes()
        px = sorted((raw[i:i + 3] for i in range(0, len(raw), 3)), key=luminance)
        bgc = px[len(px) // 2]
        fg = parse_color(it["color"])
        alpha = fg[3] * it["op"]
        if alpha < 0.02:
            continue
        ratio = contrast(composite(fg, alpha, bgc), bgc)
        need = required_ratio(it["fs"], it["fw"], bool(it.get("icon")))
        if ratio < need:
            bad.append({"t": it["t"], "cls": it["cls"], "fs": it["fs"], "ratio": round(ratio, 2), "need": need,
                        "alpha": round(alpha, 2), "fg": it["color"], "bg": list(bgc)})
    return bad


# ---- the small shell server ------------------------------------------------------------------------------------------
def node_token() -> str:
    """Token of the local node: node/config.json in the data dir (Windows %APPDATA%/BYTE, else ~/.byte)."""
    base = pathlib.Path(os.environ.get("APPDATA") or (pathlib.Path.home() / ".byte"))
    if os.environ.get("APPDATA"):
        base = base / "BYTE"
    cfg = base / "node" / "config.json"
    if cfg.is_file():
        return str(json.loads(cfg.read_text(encoding="utf-8")).get("token") or "")
    return ""


def make_handler(ui: pathlib.Path, node: str, token: str, fake: str | None):
    class H(http.server.BaseHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def _send(self, code, body, ct="application/json"):
            self.send_response(code)
            self.send_header("Content-Type", ct)
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def _mesh(self, method):
            path = self.path[len("/mesh"):]
            n = int(self.headers.get("Content-Length") or 0)
            body = self.rfile.read(n) if n else None
            if fake and path.split("?")[0] == "/status" and method == "GET":
                return self._send(200, pathlib.Path(fake).read_bytes())
            if fake and not token:
                return self._send(404, b'{"error":"fake node"}')
            req = urllib.request.Request(node + "/api" + path, data=body, method=method,
                                         headers={"X-Byte-Token": token, "Content-Type": "application/json"})
            try:
                with urllib.request.urlopen(req, timeout=20) as r:
                    return self._send(r.status, r.read())
            except urllib.error.HTTPError as e:
                return self._send(e.code, e.read())
            except Exception as e:  # noqa: BLE001
                return self._send(502, json.dumps({"error": str(e)}).encode())

        def do_POST(self):
            if self.path.startswith("/mesh/"):
                return self._mesh("POST")
            return self._send(404, b'{"error":"no host"}')

        def do_GET(self):
            p = self.path.split("?")[0]
            if p.startswith("/mesh/"):
                return self._mesh("GET")
            if p.startswith("/host/"):
                return self._send(404, b'{"error":"no host"}')
            if p == "/shell.js":
                return self._send(200, b'window.BYTE_SHELL={"platform":"windows","name":"BYTE-Audit","profile":null};', "text/javascript")
            if p == "/build.js":
                return self._send(200, b'window.BYTE_BUILD={"version":"audit","app":"audit","mesh":"audit","date":"","text":"audit"};', "text/javascript")
            fp = ui / ("index.html" if p == "/" else p.lstrip("/"))
            if not fp.is_file():
                return self._send(404, b"not found", "text/plain")
            return self._send(200, fp.read_bytes(), MIME.get(fp.suffix, "application/octet-stream"))
    return H


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--ui", default=str(DEFAULT_UI))
    ap.add_argument("--out", default=str(DEFAULT_OUT))
    ap.add_argument("--node", default="http://127.0.0.1:8480")
    ap.add_argument("--token", default="")
    ap.add_argument("--fake", default="")
    ap.add_argument("--dark", action="store_true")
    ap.add_argument("--android", action="store_true")
    ap.add_argument("--pages", default=PAGES)
    ap.add_argument("--prefix", default="")
    ap.add_argument("--port", type=int, default=18511)
    ap.add_argument("--max", type=int, default=0, help="allowed misses before exit 1")
    ap.add_argument("--settle", type=float, default=2.5, help="seconds to wait after opening a page")
    a = ap.parse_args()
    ui = pathlib.Path(a.ui)
    if not (ui / "index.html").is_file():
        print(f"no ui at {ui}", file=sys.stderr)
        return 2
    try:
        from PIL import Image
        from playwright.sync_api import sync_playwright
    except ImportError as e:
        print(f"not checkable: {e} (pip install playwright pillow; playwright install chromium)", file=sys.stderr)
        return 2
    token = a.token or node_token()
    if not a.fake and not token:
        print("not checkable: no node token (use --token or --fake STATUS.json)", file=sys.stderr)
        return 2
    if not a.fake:
        err = None
        for _ in range(3):   # a busy node may stall one answer; three tries
            try:
                req = urllib.request.Request(a.node + "/api/status", headers={"X-Byte-Token": token})
                with urllib.request.urlopen(req, timeout=15) as r:
                    json.load(r)
                err = None
                break
            except Exception as e:  # noqa: BLE001
                err = e
        if err is not None:
            print(f"not checkable: node {a.node} does not answer ({err}); use --fake STATUS.json", file=sys.stderr)
            return 2
    prefix = a.prefix or ("dark" if a.dark else "light") + ("-android" if a.android else "")
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", a.port), make_handler(ui, a.node, token, a.fake or None))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    scale = 2
    results = {}
    empty = []
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--mute-audio"])
            ctx = b.new_context(color_scheme="dark" if a.dark else "light",
                                viewport={"width": 360 if a.android else 420, "height": 755},
                                device_scale_factor=scale, is_mobile=a.android, has_touch=a.android)
            pg = ctx.new_page()
            pg.add_init_script((ANDROID_INIT if a.android else "") + NO_LOCK)
            pg.goto(f"http://127.0.0.1:{a.port}/")
            time.sleep(2)
            pg.evaluate("try{localStorage.setItem('byte.cn.relayAsked','1');}catch(e){}")
            pg.goto(f"http://127.0.0.1:{a.port}/")
            time.sleep(4)
            for name in a.pages.split(","):
                pg.evaluate(f"typeof go==='function' && go('{name}')")
                time.sleep(a.settle)
                for suf, js in STEPS.get(name, [("", None)]):
                    if js:
                        pg.evaluate(js)
                        time.sleep(2)
                    items = pg.evaluate(COLLECT_JS)
                    waited = 0.0
                    while not items and waited < 20:   # a slow node: the page draws its data a little later
                        time.sleep(1)
                        waited += 1
                        items = pg.evaluate(COLLECT_JS)
                    if not items:
                        empty.append(name + suf)
                        chars = len(pg.evaluate("document.body.innerText"))
                        shown = pg.evaluate("typeof S !== 'undefined' && S.page")
                        print(f"{name + suf}: nothing visible after {a.settle + waited:.0f} s (body text {chars} chars, page {shown})", flush=True)
                    (out / f"{prefix}-{name}{suf}.png").write_bytes(pg.screenshot())
                    pg.add_style_tag(content=HIDE_CSS)
                    time.sleep(0.3)
                    bg = Image.open(io.BytesIO(pg.screenshot())).convert("RGB")
                    pg.evaluate(UNHIDE_JS)
                    bad = judge(items, bg, scale)
                    results[name + suf] = {"n": len(items), "bad": bad}
                    print(f"{name + suf}: {len(items)} places, {len(bad)} below ratio", flush=True)
            b.close()
    finally:
        srv.shutdown()
    (out / f"{prefix}-audit.json").write_text(json.dumps(results, indent=1, ensure_ascii=False), encoding="utf-8")
    total = sum(len(v["bad"]) for v in results.values())
    places = sum(v["n"] for v in results.values())
    print(f"TOTAL {places} places, {total} below ratio ({prefix}); details in {out / (prefix + '-audit.json')}")
    for k, v in results.items():
        for m in v["bad"]:
            print(f"  {k}: '{m['t']}' {m['ratio']} < {m['need']} ({m['cls']}, {m['fs']}px, alpha {m['alpha']})")
    if empty:
        print(f"not checkable: {len(empty)} page(s) drew nothing ({', '.join(empty)})", file=sys.stderr)
        return 2
    return 0 if total <= a.max else 1


if __name__ == "__main__":
    sys.exit(main())
