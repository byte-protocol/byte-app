"""«Internet over BYTE / Whole device over BYTE» (ui/wholedevice.js) on the Connect page with a mocked node /whole_device:
off (use=false), app, automatic with why, whole on with the confirm countdown, whole on confirmed (gateway, way, price, cost),
not installed, not supported, an older node without the endpoint (nothing shown). Checks the row next to «Share my internet»,
the strip under the header (only while the whole device acts), the countdown, the sheet inside the screen, nothing sticking out
sideways, and that the buttons send the right POST (Switch off = mode app, Keep = confirm, a position, the use switch).
Headless Chromium, sound muted, pointer lock stubbed. Usage: python tools/wholedevice_shots.py OUT_DIR"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)

# Android-style host: meshRaw goes through BYTEHost.mesh(path, body) -> the mock below (window.__wd = state or null)
stub = """window.__wd = null; window.__posts = [];
window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,
mesh:(path, body)=>{ if (path !== '/whole_device') return null; if (!window.__wd) return JSON.stringify({error:'unknown'});
  if (body) { const d = JSON.parse(body); window.__posts.push(d);
    if (d.confirm) window.__wd.confirm_left_s = null;
    if ('use' in d) window.__wd.use = !!d.use;
    if (d.mode) { window.__wd.mode = d.mode; if (d.mode === 'app') { window.__wd.on = false; window.__wd.phase = 'off'; window.__wd.effective = window.__wd.use ? 'app' : 'none'; window.__wd.confirm_left_s = null; } } }
  return JSON.stringify(window.__wd); }};"""

BASE = {"supported": True, "installed": True, "use": True, "mode": "app", "effective": "app", "on": False, "phase": "off",
        "why": "position «Internet only in BYTE»: the BYTE browser gets internet from a gateway, the rest of the device uses its own",
        "confirm_left_s": None, "gateway": None, "route": None, "way": None, "kbit": None, "price_per_byte": None, "since_s": None,
        "bytes_up": 0, "bytes_down": 0, "cost": 0, "streams": 0, "failed": 0, "error": None, "reason": None, "adapter": None}
ON = {"on": True, "phase": "on", "effective": "whole", "gateway": "Phone B", "route": ["Phone B"], "way": ["wifi"], "kbit": 9000,
      "price_per_byte": 0, "since_s": 312, "bytes_up": 412000, "bytes_down": 18400000, "cost": 0, "streams": 14, "adapter": "BYTE (Wintun)"}
STATES = {
    "nouse": dict(BASE, use=False, effective="none", why="Internet over BYTE is switched off on this device"),
    "app": dict(BASE),
    "auto": dict(BASE, mode="auto", why="Automatic: slow way to Phone B (sound): internet stays in BYTE"),
    "confirm": dict(BASE, mode="whole", why="position «Whole device»", confirm_left_s=12, **ON),
    "whole": dict(BASE, mode="auto", why="Automatic: fast way to Phone B (wifi, 9 Mbit/s): the whole device", **dict(ON, route=["Ultrabook", "Phone B"], way=["bluetooth", "wifi"], price_per_byte=2, cost=4210)),
    "notinstalled": dict(BASE, installed=False),
    "unsupported": dict(BASE, supported=False, installed=False, use=False, effective="none", why="Internet over BYTE is switched off on this device"),
    "error": dict(BASE, mode="whole", why="position «Whole device»", error="no gateway in reach", reason="gateway Phone B gone"),
    "old": None,
}
SHEET = {"auto", "whole", "notinstalled", "unsupported", "error", "confirm"}
SAMPLE = """(mode) => {
  document.documentElement.dataset.design = 'light';
  if (innerWidth >= 700) document.documentElement.dataset.host = 'shell';
  const P = (id, allowed, on) => ({ id, present: true, allowed, device_on: on, title: id });
  Ways.z = { paths: [P('internet', true, true), P('wifi', true, true), P('bluetooth', true, true), P('sound', true, true)] };
  Ways.refresh = async () => {}; NB.load = async () => {}; NB.z = { on: true, nodes: [] }; Stick.load = async () => null;
  Hotspot.z = null; Hotspot.load = async () => null;
  const links = [{ to: 'e5f6a7b8', name: 'Phone B', kind: 'wifi', rtt_ms: 12 }, { to: 'a1b2c3d4', name: 'Ultrabook', kind: 'bluetooth', rtt_ms: 74 }];
  S.mesh = { name: 'PC', links, gone: [], price: 0, exit: { active: false, price: 0 }, earned_today: 0, internet_transport: true,
    internet: { up: true, via: 'wifi' }, gateway: { reachable: true, name: 'Phone B', via: 'wifi' },
    relay: { on: true, ways: [], price: 0, choices: [], for: [], earned: 0, bytes: 0 } };
  MeshNode.status = async () => S.mesh; S.chatNearby = [];
  localStorage.setItem('byte.cn.auto', '1'); CN.sheet = null;
  S.back = []; go('set_connection', { noHistory: true }); draw(true);   // the card «Internet over BYTE» (owner 14.12. 16:25)
}"""
MEASURE = """() => {
  const slot = document.querySelector('#wd-slot'), strip = document.querySelector('.wd-strip'), sheet = document.querySelector('.wd-sheet');
  if (slot && !sheet) slot.scrollIntoView({ block: 'center', behavior: 'instant' });   // Settings > Connection scrolls: the card must be reachable
  const sec = slot && slot.closest('.cn-wdsec'), head = sec ? sec.querySelector('.cn-sec-h').innerText.trim() : '';
  const vis = (e) => { if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.top >= -1 && r.bottom <= innerHeight + 1; };
  const wide = [...document.querySelectorAll('#content *, #wd-stripbox *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('svg,canvas,.cn-sheet'); }).length;
  const sr = sheet && sheet.getBoundingClientRect();
  const c = document.querySelector('#content');
  return { head, slot: slot ? slot.innerText.replace(/\\s+/g, ' ').trim() : null, slotVis: vis(slot), strip: strip ? strip.innerText.replace(/\\s+/g, ' ').trim() : null, stripVis: vis(strip),
    sheet: sheet ? sheet.innerText.replace(/\\s+/g, ' ').trim().slice(0, 2000) : null,
    sheetOut: !!(sr && (sr.top < -1 || sr.bottom > innerHeight + 1 || sr.left < -1 || sr.right > innerWidth + 1)),
    sheetScroll: sheet ? (() => { const b = sheet.querySelector('.cn-sheet-body'); return b.scrollHeight > b.clientHeight + 1; })() : false,
    wide, doc: document.documentElement.scrollWidth, vw: innerWidth, scrollH: c.scrollHeight, clientH: c.clientHeight };
}"""
SIZES = [("phone_b-quer", 800, 360), ("iphone", 390, 844), ("phone", 360, 740), ("phone_b", 360, 800), ("small", 360, 640), ("desktop", 1280, 800)]
bad = 0


def check(name, cond, info=""):
    global bad
    if not cond:
        bad += 1
    print("OK    " if cond else "FAIL  ", name, info)


with sync_playwright() as p:
    b = p.chromium.launch(headless=True, args=["--mute-audio"])
    for tag, w, h in SIZES:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2 if w < 700 else 1)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); pg.on("pageerror", lambda e: print("PAGEERROR", e))
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1000)
        for mode, st in STATES.items():
            for sheet in ([False, True] if mode in SHEET else [False]):
                pg.evaluate("(s) => { window.__wd = s; window.__posts = []; WD.open = false; WD.z = null; }", st)
                pg.evaluate(SAMPLE, mode); pg.wait_for_timeout(200)
                pg.evaluate("() => WD.load()"); pg.wait_for_timeout(900)
                if sheet:
                    pg.click("[data-wd-open]" if mode != "confirm" else ".wd-strip [data-wd-open]"); pg.wait_for_timeout(300)
                m = pg.evaluate(MEASURE)
                tagm = f"{tag} {w}x{h} {mode}{' sheet' if sheet else ''}"
                ok = not m["wide"] and m["doc"] <= m["vw"] and not m["sheetOut"]
                if st is None:
                    ok = ok and m["slot"] is None and m["strip"] is None
                else:
                    ok = ok and m["slotVis"] and m["head"] == "Internet over BYTE" and m["slot"].startswith("Off BYTE app only Whole device")   # the card in Settings > Connection
                    acting = st["on"]
                    ok = ok and (m["stripVis"] if acting else m["strip"] is None)
                    if mode == "confirm":
                        ok = ok and "back in" in m["strip"] and m["strip"].startswith("Keep?") and "Whole device over BYTE" in m["strip"] and "Switch off" in m["strip"]
                    if mode == "whole":
                        ok = ok and "Whole device over BYTE" in m["strip"] and "via Phone B" in m["strip"] and "Switch off" in m["strip"]
                    if sheet:
                        ok = ok and m["sheet"] and "Acting now" in m["sheet"]
                        if mode == "auto":
                            ok = ok and "slow way to Phone B" in m["sheet"]
                        if mode == "notinstalled":
                            ok = ok and "one-time network adapter setup" in m["sheet"]
                        if mode == "error":
                            ok = ok and "Problem: No gateway in reach" in m["sheet"] and "Last switched off" in m["sheet"]
                        if mode == "whole":
                            ok = ok and "2 BYTE per byte" in m["sheet"] and "4,210 BYTE" in m["sheet"]
                check(tagm, ok, json.dumps(m, ensure_ascii=False))
                pg.screenshot(path=str(out / f"{tag}_{w}x{h}_{mode}{'_sheet' if sheet else ''}.png"))
        # Buttons send the right POST (one size is enough: same code everywhere)
        if tag == "iphone":
            def run(state, sel, want, label):
                pg.evaluate("(s) => { window.__wd = s; window.__posts = []; WD.open = false; WD.z = null; }", state)
                pg.evaluate(SAMPLE, "x"); pg.evaluate("() => WD.load()"); pg.wait_for_timeout(700)
                if sel.startswith("sheet:"):
                    pg.click("#wd-slot [data-wd-open]"); pg.wait_for_timeout(200); sel = sel[6:]
                pg.click(sel); pg.wait_for_timeout(500)
                posts = pg.evaluate("() => window.__posts")
                check(f"click {label}", posts[:1] == [want], json.dumps(posts))
            run(STATES["whole"], ".wd-strip [data-wd-off]", {"mode": "app"}, "Switch off in the strip")
            run(STATES["confirm"], ".wd-strip [data-wd-keep]", {"confirm": True}, "Keep in the strip")
            # the one slider «Off / BYTE app only / Whole device» (owner 12.12. 00:26) + Automatic in the sheet
            run(STATES["app"], "[data-wd-pos=whole]", {"use": True, "mode": "whole"}, "slider Whole device")
            run(STATES["nouse"], "[data-wd-pos=whole]", {"use": True, "mode": "whole"}, "slider Whole device while off")
            run(STATES["app"], "[data-wd-pos=off]", {"use": False}, "slider Off")
            run(STATES["nouse"], "[data-wd-pos=app]", {"use": True, "mode": "app"}, "slider BYTE app only")
            run(STATES["whole"], "sheet:#wd-auto", {"mode": "whole"}, "Automatic off in the sheet (state whole is auto)")
            # after Switch off the strip is gone at once
            pg.evaluate("(s) => { window.__wd = s; window.__posts = []; WD.z = null; }", dict(STATES["whole"]))
            pg.evaluate("() => { WD.open = false; WD.paint(); return WD.load(); }"); pg.wait_for_timeout(500); pg.click(".wd-strip [data-wd-off]"); pg.wait_for_timeout(400)
            check("strip gone after Switch off", pg.evaluate("() => !document.querySelector('.wd-strip')"))
            # countdown goes down between polls
            pg.evaluate("(s) => { window.__wd = s; WD.z = null; }", dict(STATES["confirm"]))
            pg.evaluate("() => WD.load()"); pg.wait_for_timeout(300)
            a = pg.evaluate("() => +document.querySelector('.wd-left').textContent")
            pg.evaluate("() => { window.__wd = null; WD.last = Date.now() + 1e9; }")   # stop the polls, the local countdown runs
            pg.wait_for_timeout(2600)
            bb = pg.evaluate("() => +document.querySelector('.wd-left').textContent")
            check("countdown runs", a == 12 and 9 <= bb <= 10, f"{a} -> {bb}")
        c.close()
    b.close()
print("FAILED", bad) if bad else print("ALL OK")
sys.exit(1 if bad else 0)
