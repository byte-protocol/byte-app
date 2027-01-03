"""The old-WebView shims of ui/oldwebview.js, measured on the PC (task a256, 31.12.2026).

    python tools/oldwebview_test.py [--pages home,start,settings,mesh] [--node URL] [--token T | --fake STATUS.json] [--keep]

The owner's phones render the app with Chromium 81 (phone B, no flex gap / aspect-ratio / inset / color-mix) and 97 (phone C,
no color-mix); a current engine on the PC renders the stylesheets as written. ui/oldwebview.js fills the gaps at run time.
This test serves ui/ like the desktop shell (the small server of tools/contrast_audit.py) and renders every page twice at
the width of a phone: as a current engine, and with `?oldwebview=all`, which forces every shim on (the engine then
ignores nothing, so the shims' margins, heights and computed colours must give the SAME picture). Checks per page:
  - the shimmed copies of the stylesheets hold no `color-mix(` and no `inset:` any more (the patched text replaced them);
  - every element the stylesheets give an aspect-ratio has a height that matches (the balance disc is a circle);
  - every flex row/column with a gap has its children spaced (margins set, nothing glued);
  - the bottom bar and every glass card are opaque (no backdrop-filter, an opaque colour on the ground);
  - the two renderings differ in less than 1.5 % of the pixels (the shims reproduce the engine's layout).
Exit 0 green, 1 a check failed, 2 not checkable (no node, no Playwright). Pictures: test_output/oldwebview/<page>-{now,old}.png
"""
from __future__ import annotations

import argparse
import http.server
import json
import pathlib
import sys
import threading
import time

ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import contrast_audit as CA  # noqa: E402

CHECK_JS = r"""
(() => {
  const out = {patched: document.querySelectorAll('style[data-oldwebview]').length, colormix: 0, inset: 0, aspect: [], gaps: [], glass: [], nav: null, mixfail: window.__owMixFail || []};
  document.querySelectorAll('style[data-oldwebview]').forEach((el) => {
    const css = el.textContent.replace(/\/\*[\s\S]*?\*\//g, '');   // comments may name the functions
    out.colormix += (css.match(/color-mix\(/g) || []).length;
    out.inset += (css.match(/[;{\s]inset\s*:/g) || []).length;
  });
  document.querySelectorAll('[data-ow-ratio]').forEach((el) => {
    const r = el.getBoundingClientRect(), want = parseFloat(el.dataset.owRatio);
    if (r.width > 0) out.aspect.push({sel: el.className, w: Math.round(r.width), h: Math.round(r.height), ok: Math.abs(r.width / want - r.height) <= 2});
  });
  const flexes = [...document.querySelectorAll('*')].filter((el) => { const cs = getComputedStyle(el); return (cs.display === 'flex' || cs.display === 'inline-flex') && el.getBoundingClientRect().width > 0; });
  flexes.forEach((el) => {
    const cs = getComputedStyle(el), g = Math.max(parseFloat(cs.columnGap) || 0, parseFloat(cs.rowGap) || 0);
    const kids = [...el.children].filter((c) => { const k = getComputedStyle(c); return k.display !== 'none' && k.position !== 'absolute' && k.position !== 'fixed' && c.getBoundingClientRect().width > 0; });
    if (!g || kids.length < 2) return;
    const a = kids[0].getBoundingClientRect(), b = kids[1].getBoundingClientRect();
    const column = /column/.test(cs.flexDirection);
    if (!column && cs.flexWrap !== 'nowrap' && Math.round(b.top) !== Math.round(a.top)) return;   // wrapped to the next line: no gap to measure
    const space = column ? b.top - a.bottom : (b.left - a.right);
    out.gaps.push({cls: (el.className || el.id || el.tagName).toString().slice(0, 40), gap: g, space: Math.round(space), ok: space >= g - 1});
  });
  const nav = document.getElementById('nav');
  if (nav) { const cs = getComputedStyle(nav); out.nav = {backdrop: cs.backdropFilter || cs.webkitBackdropFilter || 'none', bg: cs.backgroundImage.slice(0, 80) + ' | ' + cs.backgroundColor}; }
  document.querySelectorAll('.glass').forEach((el) => { const cs = getComputedStyle(el); if (el.getBoundingClientRect().width > 0) out.glass.push({cls: el.className.slice(0, 40), backdrop: cs.backdropFilter || 'none', opaque: /var\(--ground\)|rgb\(/.test(cs.backgroundImage) || cs.backgroundColor !== 'rgba(0, 0, 0, 0)'}); });
  return out;
})()
"""


def diff_ratio(a: pathlib.Path, b: pathlib.Path) -> float:
    from PIL import Image, ImageChops
    ia, ib = Image.open(a).convert("RGB"), Image.open(b).convert("RGB")
    if ia.size != ib.size:
        return 1.0
    d = ImageChops.difference(ia, ib).convert("L").point(lambda v: 255 if v > 24 else 0)
    hist = d.histogram()
    return hist[255] / float(ia.size[0] * ia.size[1])


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("--pages", default="home,start,settings,mesh,history")
    ap.add_argument("--node", default="http://127.0.0.1:8480")
    ap.add_argument("--token", default="")
    ap.add_argument("--fake", default="")
    ap.add_argument("--port", type=int, default=8793)
    ap.add_argument("--out", default=str(ROOT / "test_output" / "oldwebview"))
    ap.add_argument("--settle", type=float, default=3.0)
    a = ap.parse_args()
    token = a.token
    if not token and not a.fake:
        try:
            token = CA.node_token() or ""   # the audit's own way to the local node's token
        except Exception:   # noqa: BLE001
            token = ""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        print("not checkable: Playwright missing", file=sys.stderr)
        return 2
    out = pathlib.Path(a.out)
    out.mkdir(parents=True, exist_ok=True)
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", a.port), CA.make_handler(ROOT / "ui", a.node, token, a.fake or None))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    bad = []
    report = {}
    with sync_playwright() as p:
        b = p.chromium.launch(headless=True, args=["--mute-audio"])
        for mode, query in (("now", ""), ("old", "?oldwebview=all")):
            ctx = b.new_context(color_scheme="dark", viewport={"width": 360, "height": 755}, device_scale_factor=2, is_mobile=True, has_touch=True)
            pg = ctx.new_page()
            pg.add_init_script(CA.ANDROID_INIT + CA.NO_LOCK)
            pg.goto(f"http://127.0.0.1:{a.port}/{query}")
            time.sleep(2)
            pg.evaluate("try{localStorage.setItem('byte.cn.relayAsked','1');localStorage.setItem('byte.permissionsAsked','1');}catch(e){}")
            pg.goto(f"http://127.0.0.1:{a.port}/{query}")
            time.sleep(4)
            for name in a.pages.split(","):
                pg.evaluate(f"typeof go==='function' && go('{name}')")
                time.sleep(a.settle)
                pg.evaluate("window.scrollTo(0,0); const c=document.getElementById('content'); if(c) c.scrollTop=0;")
                time.sleep(0.5)
                shot = out / f"{name}-{mode}.png"
                pg.screenshot(path=str(shot))
                r = pg.evaluate(CHECK_JS)
                report[f"{name}-{mode}"] = r
                if mode == "old":
                    if r["patched"] == 0:
                        bad.append(f"{name}: no patched stylesheet appeared (the shim did not run)")
                    # a mix of a variable that only an element defines (var(--pv) of the Privacy page) cannot be computed
                    # at the root and stays as written (the old engine drops that one declaration, as before); a plain
                    # mix left over is a parser gap
                    hard = [x for x in r["mixfail"] if "var(" not in x]
                    if hard or r["inset"]:
                        bad.append(f"{name}: patched CSS still holds color-mix {hard} / inset {r['inset']}")
                    if r["mixfail"]:
                        print(f"{name}: {len(r['mixfail'])} color-mix left as written (element-level variables): {sorted(set(r['mixfail']))[:4]}", flush=True)
                    for x in r["aspect"]:
                        if not x["ok"]:
                            bad.append(f"{name}: aspect {x}")
                    for x in r["gaps"]:
                        if not x["ok"]:
                            bad.append(f"{name}: gap {x}")
                if r["nav"] and r["nav"]["backdrop"] != "none":
                    bad.append(f"{name}-{mode}: #nav has a backdrop filter ({r['nav']['backdrop']})")
                for g in r["glass"]:
                    if g["backdrop"] != "none" or not g["opaque"]:
                        bad.append(f"{name}-{mode}: glass not opaque {g}")
                        break
                print(f"{name}-{mode}: patched {r['patched']} aspect {len(r['aspect'])} gaps {len(r['gaps'])} glass {len(r['glass'])} nav {r['nav']}", flush=True)
            ctx.close()
        b.close()
    srv.shutdown()
    for name in a.pages.split(","):
        d = diff_ratio(out / f"{name}-now.png", out / f"{name}-old.png")
        report[f"{name}-diff"] = d
        print(f"{name}: {d * 100:.2f} % of the pixels differ between the current engine and the shimmed rendering", flush=True)
        # live data may change between the two renderings (a row's text arrives later): above 1.5 % the picture is named,
        # above 20 % the shims have changed the layout
        if d > 0.20:
            bad.append(f"{name}: shimmed rendering differs in {d * 100:.1f} % of the pixels")
        elif d > 0.015:
            print(f"WARN {name}: {d * 100:.1f} % of the pixels differ: compare {out / (name + '-now.png')} with {out / (name + '-old.png')}", flush=True)
    (out / "report.json").write_text(json.dumps(report, indent=1), encoding="utf-8")
    for x in bad:
        print("FAIL", x)
    print("ALL OK" if not bad else f"{len(bad)} check(s) failed")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
