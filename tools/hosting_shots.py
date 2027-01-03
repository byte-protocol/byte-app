"""Publish page (ui/hosting.js, rebuilt 1.1.2027, task c33b) in its states, as pictures and checks: the empty page «Publish your
first site», a site chosen (steps File · Preview · Address · Price), the price chips with the live line, errors (too big, no
index.html), «My sites» with a card per site (numbers, Update, Price, Share with QR). Sample state only, no node, no network.
Sizes: 360 dp phone light + dark, the phone B's old WebView (every shim of ui/oldwebview.js on), a desktop window light + dark.
Checks per picture: no sideways scrolling, the ways / Publish button reachable, no script error. Sound muted, pointer lock stubbed.
Usage: python tools/hosting_shots.py OUT_DIR"""
import io
import json
import os
import pathlib
import sys
import zipfile

from playwright.sync_api import sync_playwright

ui = pathlib.Path(os.environ["BYTE_UI_DIR"]) / "index.html" if os.environ.get("BYTE_UI_DIR") else pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
SETUP = """(o) => {
  document.documentElement.dataset.design = o.dark ? 'dark' : 'light';
  if (innerWidth >= 700) document.documentElement.dataset.host = 'shell';
  const MESH = { name: 'PC', links: [], gone: [], price_rule: 'fee', host: { rate: 1, sites: 1, wage_bp: 100, wage: 1, free: false }, relay: { rule: 'fee' }, earn: {}, counters: {}, internet: { up: true, via: 'wifi' }, gateway: { reachable: false } };
  Object.defineProperty(S, 'mesh', { get: () => MESH, set: () => {}, configurable: true });   // the app's own status poll must not empty the sample
  const mineSites = o.sites ? [
    { id: 'a'.repeat(64), title: 'Gartenwelt', size: 2100000, time: 1, files: [{ name: 'index.html', size: 900 }] },
    { id: 'b'.repeat(64), title: 'Photo notes', size: 640000, time: 2, files: [{ name: 'index.html', size: 900 }] }] : [];
  if (window.SH) { SH.data = { mine: mineSites }; SH.load = async () => SH.data; }
  if (window.NM) { NM.info = { mine: [] }; NM.load = async () => NM.info; }
  if (window.NK) { NK.info = { nicks: o.sites ? [{ name: '@gartenwelt', entries: { '': [{ kind: 'content', value: 'a'.repeat(64) }] }, status: 'ok' }] : [{ name: '@gartenwelt', entries: {}, status: 'ok' }], nick: '@gartenwelt' }; NK.load = async () => NK.info; }
  if (window.VP) VP.info = null;
  HO.stats = o.sites ? { ['a'.repeat(16)]: { visits: 1284, paid: 1200, earned: 2600000000, today: 37 }, ['b'.repeat(16)]: { visits: 0, paid: 0, earned: 0, today: 0 } } : {};
  HO.loadStats = async () => {};
  HO.check = null; HO.pkg = null; HO.free = false; HO.sel = null; HO.custom = ''; HO.updating = null; HO.editPrice = ''; HO.sharing = ''; HO.tpl = false; HO.err = '';
  S.back = []; go('hosting', { noHistory: true }); draw(true);
}"""


def site_zip(big=False, index=True):
    b = io.BytesIO()
    with zipfile.ZipFile(b, "w", zipfile.ZIP_DEFLATED) as z:
        if index:
            z.writestr("index.html", "<!doctype html><title>Gartenwelt</title><meta name=description content='Tomatoes and compost'><link rel=stylesheet href=s.css><h1>Gartenwelt</h1><p>Tomatoes, compost and raised beds.</p>")
        else:
            z.writestr("home.html", "<h1>x</h1>"); z.writestr("about.html", "<h1>y</h1>")
        z.writestr("s.css", "body{font:18px sans-serif;background:#eef6ee;color:#1d3b1d;padding:24px} h1{color:#0a823c}")
        if big:
            z.writestr("video.mp4", os.urandom(27 * 1048576), compress_type=zipfile.ZIP_STORED)
    return b.getvalue()


SIZES = [("phone", 360, 800, False), ("phone-old", 360, 800, True), ("desktop", 1280, 860, False)]
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for tag, w, h, old in SIZES:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2 if w < 700 else 1)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(ui.as_uri() + ("?oldwebview=all" if old else "")); pg.wait_for_timeout(1200)

        def shot(name, dark, cond):
            global bad
            pg.wait_for_timeout(500)
            m = pg.evaluate("() => ({ wide: document.documentElement.scrollWidth <= innerWidth + 1, h: document.querySelector('#content').scrollHeight })")
            ok = m["wide"] and cond(pg) and not errs
            bad += not ok
            fn = f"{tag}_{w}x{h}_{name}{'-dark' if dark else ''}.png"
            print("OK    " if ok else "FAIL  ", fn, json.dumps(m), errs[:2])
            pg.screenshot(path=str(out / fn), full_page=False)

        for dark in (False, True) if tag == "phone" else (False,):
            pg.evaluate(SETUP, {"dark": dark, "sites": False}); pg.wait_for_timeout(600)
            shot("1-empty", dark, lambda q: q.locator("text=Publish your first site").count() == 1 and q.locator("#ho-zip").count() == 1 and q.locator(".ho-way").first.bounding_box()["y"] + 100 < h)
            pg.set_input_files("#ho-zip", files=[{"name": "garden.zip", "mimeType": "application/zip", "buffer": site_zip()}])
            pg.wait_for_function("HO.pkg && !HO.pkg.busy && HO.pkg.view !== undefined", timeout=8000); pg.wait_for_timeout(500)
            shot("2-steps", dark, lambda q: q.locator(".ho-stepcard").count() == 3 and q.locator("#ho-go").count() == 1 and q.locator("#ho-go").is_enabled())
            pg.locator(".ho-stepcard").nth(2).scroll_into_view_if_needed()
            shot("3-price", dark, lambda q: "Visitors pay you" in q.locator(".ho-sum").inner_text())
            pg.click("[data-ho-price=custom]"); pg.fill(".ho-pc", "25"); pg.wait_for_timeout(300)
            shot("3b-custom", dark, lambda q: "Visitors pay you" in q.locator(".ho-sum").inner_text())
            pg.click("[data-ho-price=free]")
            shot("3c-free", dark, lambda q: "visitors pay nothing" in q.locator(".ho-sum").inner_text())
            pg.click("#ho-free"); pg.wait_for_timeout(300)
            shot("3d-free-address", dark, lambda q: q.locator("#ho-go").is_enabled())
            pg.set_input_files("#ho-zip", files=[{"name": "big.zip", "mimeType": "application/zip", "buffer": site_zip(big=True)}]) if pg.locator("#ho-zip").count() else None
            pg.evaluate("HO.pkg = null; draw(true)"); pg.wait_for_timeout(300)
            pg.set_input_files("#ho-zip", files=[{"name": "big.zip", "mimeType": "application/zip", "buffer": site_zip(big=True)}])
            pg.wait_for_function("HO.pkg && HO.pkg.err", timeout=10000)
            shot("4-error-big", dark, lambda q: "25 MB" in q.locator(".ho-problem").inner_text())
            pg.set_input_files("#ho-zip", files=[{"name": "odd.zip", "mimeType": "application/zip", "buffer": site_zip(index=False)}])
            pg.wait_for_function("HO.pkg && HO.pkg.err && /index/.test(HO.pkg.err)", timeout=10000)
            shot("4b-error-noindex", dark, lambda q: "no index.html" in q.locator(".ho-problem").inner_text())
            pg.evaluate(SETUP, {"dark": dark, "sites": True}); pg.wait_for_timeout(600)
            shot("5-my-sites", dark, lambda q: q.locator(".ho-site").count() == 2 and "1284" in q.locator(".ho-nums").first.inner_text())
            pg.locator("[data-ho-share]").first.click(); pg.wait_for_timeout(400)
            pg.locator(".ho-share").scroll_into_view_if_needed()
            shot("6-share", dark, lambda q: q.locator(".ho-qr svg").count() == 1 and "gartenwelt.byte" in q.locator(".ho-link").inner_text())
            pg.locator("[data-ho-editprice]").first.click(); pg.wait_for_timeout(400)
            pg.locator(".ho-priceedit").scroll_into_view_if_needed()
            shot("7-change-price", dark, lambda q: q.locator("[data-ho-saveprice]").count() == 1)
            pg.locator("[data-ho-update]").first.click(); pg.wait_for_timeout(400)
            shot("8-update", dark, lambda q: "Update gartenwelt.byte" in q.locator(".ho-h").inner_text())
        c.close()
    b.close()
sys.exit(1 if bad else 0)
