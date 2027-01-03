"""Hosting page (Browse > Publish) with the field «Visitors pay» (0.182, task ce08, owner 1.1.2027 00:42) on one screen: sample
state (a node of 0.182 whose host price is 100.05 %), at the phone B size as the Android shell, with every shim of
ui/oldwebview.js forced on (the picture the phone B's WebView 81 gets), and at desktop size. Checks that the field is there, holds
the fine price, its chips Free and 1:1, and that the Host button is still fully visible on the phone without scrolling.
Sound muted, pointer lock stubbed, no node, no network.
Usage: python tools/hosting_shots.py OUT_DIR"""
import json
import os
import pathlib
import sys

from playwright.sync_api import sync_playwright

ui = pathlib.Path(os.environ["BYTE_UI_DIR"]) / "index.html" if os.environ.get("BYTE_UI_DIR") else pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
SAMPLE = """(dark) => {
  document.documentElement.dataset.design = dark ? 'dark' : 'light';
  if (innerWidth >= 700) document.documentElement.dataset.host = 'shell';
  S.mesh = { name: 'PC', links: [], gone: [], price: 100050000, wage: 100, wage_bp: 10005, relay_free: false, exit: { active: true, markup: 1, markup_bp: 100, free: false, price: 101000000 },
    host: { rate: 100050000, sites: 1, wage_bp: 10005, wage: 100, free: false }, earn: {}, counters: {}, internet: { up: true, via: 'wifi' }, gateway: { reachable: false } };
  if (window.SH) { SH.data = { mine: [] }; SH.load = async () => SH.data; }
  if (window.NM) { NM.info = { mine: [] }; NM.load = async () => NM.info; }
  if (window.NK) { NK.info = { nicks: [{ name: '@gartenwelt', entries: {}, status: 'ok' }], nick: '@gartenwelt' }; NK.load = async () => NK.info; }
  HO.check = null; HO.pkg = null;
  S.back = []; go('hosting', { noHistory: true }); draw(true);
}"""
SIZES = [("wiko", 360, 800, False), ("wiko-old", 360, 800, True), ("desktop", 1280, 800, False)]
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for tag, w, h, old in SIZES:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2 if w < 700 else 1)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(ui.as_uri() + ("?oldwebview=all" if old else "")); pg.wait_for_timeout(1200)
        for dark in (False, True) if tag == "wiko" else (False,):
            pg.evaluate(SAMPLE, dark); pg.wait_for_timeout(800)
            m = pg.evaluate("""() => { const f = document.querySelector('[data-cn-wage="host"]'); const inp = f && f.querySelector('.cn-wage-in');
              const go = document.querySelector('#ho-go'); const r = go && go.getBoundingClientRect(); const fr = f && f.getBoundingClientRect();
              const card = f && f.closest('.ho-paycard'); if (card) card.scrollIntoView({ block: 'center' });
              return { field: !!f, value: inp ? inp.value : null, disabled: inp ? inp.disabled : null, chips: f ? [...f.querySelectorAll('[data-cn-wset]')].map(c => c.textContent.trim()) : [],
                line: f ? (f.querySelector('[data-cn-wline]') || {}).textContent : '', range: !!document.querySelector('.ho input[type=range]'),
                belowGo: !!(r && fr && fr.top > r.bottom), wide: document.documentElement.scrollWidth <= innerWidth + 1 }; }""")
            pg.wait_for_timeout(300)   # the card scrolled into view (on a phone it sits below the Host button, which keeps its place above the fold)
            ok = m["field"] and m["value"] == "100.05" and m["disabled"] is False and m["chips"] == ["Free", "1:1"] and "1.0005 B" in m["line"] and not m["range"] and m["wide"] and m["belowGo"] and not errs
            bad += not ok
            name = f"{tag}_{w}x{h}_hosting{'-dark' if dark else ''}.png"
            print("OK    " if ok else "FAIL  ", name, json.dumps(m), errs[:2])
            pg.screenshot(path=str(out / name))
        c.close()
    b.close()
sys.exit(1 if bad else 0)
