"""The wage field in a real browser (0.182/0.183, task ce08): typed to 0.01 %, − / + a tenth of a percent, held they run and
speed up, the chips Free and 1:1, the ceiling 200 %, and what the node gets (POST /api/settings body: wage_bp, wage, markup).
Headless, sound muted, pointer lock stubbed, no node (MeshNode.settings is captured). Pictures of the field itself (clipped to
the card) at desktop size, at the phone B size as the Android shell, and with every shim of ui/oldwebview.js forced on.
Usage: python tools/wage_field_test.py OUT_DIR"""
import json
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
SAMPLE = """(coarse) => {
  document.documentElement.dataset.design = 'light';
  if (innerWidth >= 700) document.documentElement.dataset.host = 'shell';
  Ways.z = { paths: [] }; Ways.refresh = async () => {}; NB.load = async () => {}; NB.z = { on: true, nodes: [] }; Stick.load = async () => null;
  Hotspot.z = { present: true, enabled: false, role: 'searching', host_class: 'fixed_exclusive', own: { on: false, byte: false, ssid: '', can: true, share: false }, welcome: { on: false } }; Hotspot.load = async () => Hotspot.z;
  S.mesh = { name: 'PC', links: [{ to: 'a1b2c3d4', name: 'Ultrabook', kind: 'wifi', rtt_ms: 12 }], gone: [], price: 100050000, wage: 100, wage_bp: 10005, relay_free: false,
    exit: { active: true, markup: 1, markup_bp: 100, free: false, price: 101000000 }, earned_today: 0, internet_transport: true, internet: { up: true, via: 'wifi' },
    gateway: { reachable: false, name: null, via: null }, relay: { on: true, ways: null, price: 100050000, wage: 100, wage_bp: 10005, way_wage: {}, way_wage_bp: {}, way_prices: {}, choices: ['wifi','hotspot','bluetooth'], for: [], earned: 0, live: { bytes: 0, requests: 0, rate: 0, open: 0 }, income: { earned: 0, forwarded: 0, net: 0 } },
    earn: {}, counters: {}, mesh: ['PC', 'Ultrabook'], net: { nodes: 2, relays: 1, exits: 0 } };
  window.__bodies = [];
  MeshNode.status = async () => S.mesh;   // no node here: the app's status poll must not wipe the sample (it sets S.mesh = null without a node)
  MeshNode.settings = async (b) => { window.__bodies.push(b); const m = Object.assign({}, S.mesh);
    if (b.relay_free !== undefined) { m.relay_free = b.relay_free; m.relay = Object.assign({}, m.relay, { free: b.relay_free }); }
    if (b.wage_bp !== undefined) { m.wage = b.wage; m.relay = Object.assign({}, m.relay, { wage: b.wage }); if (!coarse) { m.wage_bp = b.wage_bp; m.relay.wage_bp = b.wage_bp; } }   // a node of whole percent keeps only `wage`
    return m; };
  if (coarse) { delete S.mesh.wage_bp; delete S.mesh.relay.wage_bp; delete S.mesh.relay.way_wage_bp; delete S.mesh.exit.markup_bp; S.mesh.wage = 101; S.mesh.relay.wage = 101; S.mesh.price = 101000000; S.mesh.relay.price = 101000000; }   // the PC's 0.183 node: whole percent only
  window.__toasts = []; const t0 = window.toast; window.toast = (t) => { window.__toasts.push(t); return t0 && t0(t); };
  localStorage.setItem('byte.cn.relayAsked', '1'); localStorage.setItem('byte.cn.auto', '1');
  S.back = []; go('relay', { noHistory: true }); draw(true);
}"""
fails = 0


def check(ok, text, extra=""):
    global fails
    fails += not ok
    print(("ok   " if ok else "FAIL ") + text + (f"  [{extra}]" if extra else ""))


def field(pg):
    # the fee card of the five tabs (1.1.2027, «Your fee +0.05 %»): the input holds the part on top of 1:1 (data-cn-woff = 100);
    # the test reads and types the whole wage as before, value = input + off
    return pg.evaluate("""() => { const f = document.querySelector('[data-cn-wage="main"]'); const i = f && f.querySelector('.cn-wage-in');
      const off = f ? +(f.dataset.cnWoff || 0) : 0, n = (x) => String(Number((+x + off).toFixed(2)));
      return { value: i ? n(i.value) : null, step: i ? i.step : null, max: i ? n(i.max) : null, type: i ? i.type : null, mode: i ? i.getAttribute('inputmode') : null,
        line: f ? f.querySelector('[data-cn-wline]').textContent : '', ex: f && f.querySelector('[data-cn-wex]') ? f.querySelector('[data-cn-wex]').textContent : '',
        lit: f ? [...f.querySelectorAll('.cn-wage-chip.on')].map(c => c.textContent.trim()) : [], off,
        range: !!document.querySelector('.cn-wage input[type=range]') }; }""")


def typed(pg, wage):
    """what to type into the fee card for a whole wage (the input holds wage − off)"""
    off = pg.evaluate("+(document.querySelector('[data-cn-wage=\"main\"]').dataset.cnWoff || 0)")
    return str(round(float(wage) - off, 2)).rstrip("0").rstrip(".") if "." in str(round(float(wage) - off, 2)) else str(round(float(wage) - off, 2))


def bodies(pg):
    return pg.evaluate("window.__bodies.splice(0)")


with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for tag, w, h, old in (("pc", 1280, 800, False), ("wiko", 360, 800, False), ("wiko-old", 360, 800, True)):
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2 if w < 700 else 1)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(ui.as_uri() + ("?oldwebview=all" if old else "")); pg.wait_for_timeout(1200)
        pg.evaluate(SAMPLE, False); pg.wait_for_timeout(800)
        f = field(pg)
        check(f["value"] == "100.05" and f["step"] == "0.01" and f["max"] == "200" and f["type"] == "number" and f["mode"] == "decimal" and not f["range"],
              f"{tag}: the field shows the node's 100.05 %, a number input with step 0.01 up to 200, no slider", json.dumps(f))
        check("100.05 % of the bytes" in f["line"] and "1.0005 GB" in f["ex"], f"{tag}: the line under it reads the fine wage", f["line"])
        # + once: a tenth of a percent, the body after the debounce
        plus = pg.locator('[data-cn-wage="main"] [data-cn-wstep="1"]')
        plus.click(); pg.wait_for_timeout(600)
        f, bs = field(pg), bodies(pg)
        check(f["value"] == "100.15" and bs and bs[-1] == {"relay_free": False, "wage_bp": 10015, "wage": 100, "markup": 0},
              f"{tag}: one tap on + = +0.1 % (100.15), the node gets wage_bp 10015 next to wage 100 / markup 0", json.dumps([f["value"], bs]))
        # typed: two decimals
        inp = pg.locator('[data-cn-wage="main"] .cn-wage-in')
        inp.click(); inp.fill(typed(pg, "123.45")); inp.press("Enter"); pg.wait_for_timeout(500)
        f, bs = field(pg), bodies(pg)
        check(f["value"] == "123.45" and bs and bs[-1]["wage_bp"] == 12345 and bs[-1]["wage"] == 123 and bs[-1]["markup"] == 23,
              f"{tag}: typed 123.45 + Enter -> wage_bp 12345 (an older node reads 123 %)", json.dumps([f["value"], bs[-1:] ]))
        if f["value"] is None:
            print("DEBUG", errs[:3], pg.evaluate("JSON.stringify({page: S.page, on: CN.relayOn(), relay: CN.relay(), mesh: !!S.mesh, html: (document.querySelector('#content')||{}).innerHTML.slice(0, 600)})"))
            break
        # held +: runs and speeds up (0.1 per tick for 1.2 s, then 1 per tick): 2.5 s held gives far more than 25 x 0.1
        box = plus.bounding_box()
        pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); pg.mouse.down(); t0 = time.time(); pg.wait_for_timeout(2500); pg.mouse.up(); held = time.time() - t0
        pg.wait_for_timeout(500)
        f, bs = field(pg), bodies(pg)
        delta = round(float(f["value"]) - 123.45, 2)
        check(5 <= delta <= 15, f"{tag}: + held {held:.1f} s moved the wage by {delta} % (a tenth per tick, whole percent after 1.2 s; without the run a tap gives 0.1)", json.dumps(f["value"]))
        check(bs and abs(bs[-1]["wage_bp"] - round(float(f["value"]) * 100)) == 0, f"{tag}: after letting go the node got the final value once", json.dumps(bs[-1:]))
        # held 4 s: ten percent per tick after 3 s -> the ceiling 200 comes fast and holds
        pg.mouse.move(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2); pg.mouse.down(); pg.wait_for_timeout(4200); pg.mouse.up(); pg.wait_for_timeout(500)
        f, bs = field(pg), bodies(pg)
        check(f["value"] == "200" and bs and bs[-1]["wage_bp"] == 20000, f"{tag}: + held 4.2 s reaches the ceiling 200 % and stops there (ten percent per tick after 3 s)", json.dumps([f["value"], bs[-1:]]))
        # typed above the ceiling: clamped
        inp.click(); inp.fill(typed(pg, "500")); inp.press("Enter"); pg.wait_for_timeout(500)
        f, bs = field(pg), bodies(pg)
        check(f["value"] == "200" and (not bs or bs[-1]["wage_bp"] == 20000), f"{tag}: typed 500 -> 200 (the ceiling)", json.dumps([f["value"], bs[-1:]]))
        # − once from 200: 199.9
        pg.locator('[data-cn-wage="main"] [data-cn-wstep="-1"]').click(); pg.wait_for_timeout(600)
        f, bs = field(pg), bodies(pg)
        check(f["value"] == "199.9" and bs and bs[-1]["wage_bp"] == 19990, f"{tag}: one tap on − = −0.1 % (199.9), wage_bp 19990", json.dumps([f["value"], bs[-1:]]))
        # chips
        pg.locator('[data-cn-wage="main"] [data-cn-wset="0"]').click(); pg.wait_for_timeout(500)
        f, bs = field(pg), bodies(pg)
        check(f["value"] == "0" and f["lit"] == ["Free"] and bs and bs[-1] == {"relay_free": True} and f["ex"].startswith("Free"),
              f"{tag}: chip Free -> 0, lit, the node gets relay_free", json.dumps([f["value"], f["lit"], bs[-1:]]))
        pg.locator('[data-cn-wage="main"] [data-cn-wset="100"]').click(); pg.wait_for_timeout(500)
        f, bs = field(pg), bodies(pg)
        check(f["value"] == "100" and f["lit"] in (["1:1"], ["1:1 · no fee"]) and bs and bs[-1] == {"relay_free": False, "wage_bp": 10000, "wage": 100, "markup": 0},
              f"{tag}: chip 1:1 -> 100, lit, the node gets wage_bp 10000", json.dumps([f["value"], f["lit"], bs[-1:]]))
        inp.click(); inp.fill(typed(pg, "100.05")); inp.press("Enter"); pg.wait_for_timeout(500); bodies(pg)
        # the picture of the card with the field, value 100.05 read from the DOM in the same state
        card = pg.locator('[data-cn-wage="main"]').locator("xpath=ancestor::section[1]")
        name = f"wage_field_{tag}.png"
        card.screenshot(path=str(out / name))
        f = field(pg)
        check(f["value"] == "100.05" and not errs, f"{tag}: picture {name} shows the card with the field at 100.05 % (DOM value at the moment of the picture: {f['value']}), no page errors", json.dumps(errs[:2]))
        if tag == "pc":
            # the PC's node of 0.183 (whole percent, no wage_bp; owner 1.1.2027 01:36): taps step 1 %, typed decimals round, no nagging toast
            pg.evaluate(SAMPLE, True); pg.wait_for_timeout(800)
            f = field(pg)
            check(f["value"] == "101" and f["step"] == "1" and pg.evaluate("!!document.querySelector('.cn-wage-coarse')"), "pc, node of whole percent: the field shows 101 with step 1 and the hint line", json.dumps(f))
            pg.locator('[data-cn-wage="main"] [data-cn-wstep="1"]').click(); pg.wait_for_timeout(600)
            f, bs = field(pg), bodies(pg)
            check(f["value"] == "102" and bs and bs[-1]["wage"] == 102 and bs[-1]["markup"] == 2, "pc, node of whole percent: one tap on + = +1 % (102), the node gets wage 102", json.dumps([f["value"], bs[-1:]]))
            inp = pg.locator('[data-cn-wage="main"] .cn-wage-in'); inp.click(); inp.fill(typed(pg, "103.4")); inp.press("Enter"); pg.wait_for_timeout(500)
            f, bs = field(pg), bodies(pg)
            check(f["value"] == "103" and bs and bs[-1]["wage"] == 103, "pc, node of whole percent: typed 103.4 -> 103 (rounded in the field)", json.dumps([f["value"], bs[-1:]]))
            toasts = pg.evaluate("window.__toasts")
            check(not any("Steps" in t or "newer" in t for t in toasts), "pc, node of whole percent: no «Steps finer than 1 %» toast any more", json.dumps(toasts))
            pg.locator('[data-cn-wage="main"]').locator("xpath=ancestor::section[1]").screenshot(path=str(out / "wage_field_pc_node_whole_percent.png"))
            print("picture wage_field_pc_node_whole_percent.png: the field on a node of whole percent (value", field(pg)["value"], ")")
        c.close()
    b.close()
print("FAILED" if fails else "ALL OK", fails)
sys.exit(1 if fails else 0)
