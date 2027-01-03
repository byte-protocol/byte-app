"""Relays (Settings > Privacy, ui/privacy.js) with sample node answers (owner 14.12.2026 18:19: default 3, three plain
choices with «Recommended» on 3, slider 0-5, speed/cost and the expert speed filter folded away, dots and the ask sheet).
Checks per state: badge text and colour (0 red, 1-2 yellow, 3+ green), which choice row is on, the recommended mark sits
on the default, the number, no sideways scroll at phone width; the default 3 when the app holds nothing and the node
says nothing; a tap on a choice row and a finger drag of the slider post {relays} to the node; the overview line of the
Privacy group; the folded speed filter still works (expert) and warns when the filter leaves too few relays; the ask
sheet («Only 1 of 3 relays reachable right now.» · Continue with 1 relay / Wait) resolves with 1 and with null; the dots
PV.dotN / PV.dotOf carry the right colour. Sound muted, pointer lock stubbed.
Usage: python tools/privacy_shots.py OUT_DIR"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)


def sample(relays, min_mbit=0, max_mbit=None, default=3):
    steps = [{"relays": n, "extra_ms": n * 46, "fee_rate": n * 100, "measured_ms": {0: 9, 1: 41, 3: 118}.get(n),
              "measured_n": 5 if n in (0, 1, 3) else 0} for n in range(6)]
    return {"settings": {"relays": relays, "min_mbit": min_mbit, "max_mbit": max_mbit, "prefer": "fast", "chosen": relays != default},
            "preview": {"eligible": 5, "eligible_all": 6, "per_relay_ms": 46, "relay_rate": 100, "steps": steps,
                        "max": 5, "speeds": [0.7, 3.2, 18.5, 48.0, 230.0]},
            "level": {}, "measured": {}, "default": default, "max": 5, "online_min": 2,
            "seen": [{"what": "message", "sender_name": "PC", "direct": relays == 0, "hop_name": "PC" if relays == 0 else "Relay-3",
                      "ip": "192.168.137.1" if relays == 0 else "192.168.137.57", "kind": "wifi"}]}


STATES = [("r0", sample(0), "red", "Direct: peer sees your address"),
          ("r1", sample(1), "yellow", "Hidden from peer, relay knows both ends"),
          ("r3", sample(3), "green", "Anonymous (onion-encrypted)"),
          ("r5", sample(5), "green", "Anonymous (onion-encrypted)"),
          ("few", sample(3, 20, None), "green", "Anonymous (onion-encrypted)")]
COLORS = {"red": "rgb(255, 107, 107)", "yellow": "rgb(242, 181, 58)", "green": "rgb(63, 214, 143)"}
RANDOM = "Relays are drawn at random from the whole network for every connection; each device at most once."
SIZES = [("phone", 360, 780), ("desktop", 1280, 900)]
fails = []


def document_has_own(pg):
    """Anything about owners or an «own device» level on the page? Must never be (owner 22.12.2026)."""
    t = pg.inner_text("body").lower()
    return "own device" in t or "owner" in t or "nothing to hide" in t


def check(name, ok, got=None):
    print(name, "OK" if ok else "FAIL", json.dumps(got) if got is not None else "")
    if not ok:
        fails.append(name)


MOCK = """(z) => { window.__posts = []; window.meshRaw = async (path, d) => { if (path === '/privacy') { if (d) { window.__posts.push(d);
    Object.assign(z.settings, d); } return JSON.parse(JSON.stringify(z)); } return null; };
    document.documentElement.dataset.design = 'dark'; }"""
READ = """() => { const b = document.querySelector('#pv-badge'); const on = document.querySelector('.pv-choice.on');
    const mark = document.querySelector('#pv-mark'); const rec = document.querySelector('.pv-choice .pv-rec');
    return { text: b && b.textContent.trim(), color: b && getComputedStyle(b.querySelector('i')).backgroundColor,
      num: document.querySelector('#pv-num').textContent, on: on && on.dataset.pvSet, mark: mark && mark.textContent.trim(),
      rec: rec && rec.closest('.pv-choice').dataset.pvSet, filterOpen: document.querySelector('#pv-filter').open,
      moreOpen: document.querySelector('#pv-card details').open,
      match: document.querySelector('#pv-match').textContent, warn: !!document.querySelector('small.pv-warn'),
      note: document.querySelector('.pv-note').textContent.trim(),
      wide: document.documentElement.scrollWidth > innerWidth + 1 }; }"""

with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for size, w, h in SIZES:
        for name, z, color, text in STATES:
            pg = b.new_page(viewport={"width": w, "height": h})
            pg.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
            pg.goto(ui.as_uri())
            pg.wait_for_timeout(600)
            pg.evaluate(MOCK, z)
            pg.evaluate("() => { go('set_privacy'); draw(true); }")
            pg.wait_for_timeout(700)
            got = pg.evaluate(READ)
            n = z["settings"]["relays"]
            want_on = "0" if n == 0 else "1" if n < 3 else "3"
            ok = (got["text"] == text and got["color"] == COLORS[color] and not got["wide"] and got["num"] == str(n)
                  and got["on"] == want_on and got["rec"] == "3" and (got["mark"] or "").startswith("3")
                  and not got["filterOpen"] and not got["moreOpen"])
            if name == "few":   # the filter leaves 2 of 6 for 3: said in the note and in the (folded) expert card
                ok = ok and got["warn"] and got["match"].startswith("2 relays available right now") and "only 2 relays are in reach" in got["note"]
            else:
                ok = ok and not got["warn"] and "asks you first" in got["note"]
            # owner 22.12.2026 (HARD): the random draw said in one sentence, no owner anywhere on the page
            page_text = pg.inner_text("#content") if pg.locator("#content").count() else pg.inner_text("body")
            ok = ok and RANDOM in got["note"] and "owner" not in page_text.lower() and "own device" not in page_text.lower()
            check(f"{size} {name}", ok, got)
            pg.screenshot(path=str(out / f"privacy-{size}-{name}.png"), full_page=True)
            if name == "r3" and size == "phone":
                pg.evaluate("() => { document.querySelector('#pv-filter').open = true; document.querySelector('#pv-card details').open = true; }")
                pg.wait_for_timeout(200)
                pg.screenshot(path=str(out / "privacy-phone-r3-open.png"), full_page=True)
            if name == "r0" and size == "phone":
                # a tap on the green choice sets 3 and posts it; then a finger drag 3 -> 1 posts 1
                pg.click(".pv-choice.pv-green")
                pg.wait_for_timeout(500)
                d = pg.evaluate("""() => ({ text: document.querySelector('#pv-badge').textContent.trim(), num: document.querySelector('#pv-num').textContent,
                    on: (document.querySelector('.pv-choice.on') || {}).dataset && document.querySelector('.pv-choice.on').dataset.pvSet, posts: window.__posts })""")
                check("tap green -> 3", d["text"] == "Anonymous (onion-encrypted)" and d["num"] == "3" and d["on"] == "3" and d["posts"] and d["posts"][-1].get("relays") == 3, d)
                pg.evaluate("""() => { const s = document.querySelector('#pv-slider'); s.value = 1; s.dispatchEvent(new Event('input'));
                    s.dispatchEvent(new Event('change')); }""")
                pg.wait_for_timeout(500)
                d = pg.evaluate("""() => ({ text: document.querySelector('#pv-badge').textContent.trim(), on: document.querySelector('.pv-choice.on').dataset.pvSet, posts: window.__posts })""")
                check("drag 3->1", d["text"] == "Hidden from peer, relay knows both ends" and d["on"] == "1" and d["posts"][-1].get("relays") == 1, d)
                pg.screenshot(path=str(out / "privacy-phone-drag1.png"), full_page=True)
            pg.close()

    # default 3 when the app holds nothing and no node answers; the overview line; dots; the ask sheet
    pg = b.new_page(viewport={"width": 360, "height": 780})
    pg.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
    pg.goto(ui.as_uri())
    pg.wait_for_timeout(600)
    pg.evaluate("() => { delete S.settings.privacy; PV.z = null; window.meshRaw = async () => null; document.documentElement.dataset.design = 'dark'; go('set_privacy'); draw(true); }")
    pg.wait_for_timeout(500)
    d = pg.evaluate("""() => ({ num: document.querySelector('#pv-num').textContent, text: document.querySelector('#pv-badge').textContent.trim(),
        cfg: PV.cfg().relays, line: hubGroup('privacy')[3]() })""")
    check("default 3 without any choice", d["num"] == "3" and d["text"] == "Anonymous (onion-encrypted)" and d["cfg"] == 3 and d["line"].startswith("Anonymous · 3 relays (recommended)"), d)
    pg.screenshot(path=str(out / "privacy-phone-default.png"), full_page=True)
    d = pg.evaluate("""() => { const c = (h) => { const t = document.createElement('div'); t.innerHTML = h; document.body.appendChild(t);
        const i = t.querySelector('.pv-dot'); const r = { cls: i.className, title: i.title, color: getComputedStyle(i).backgroundColor }; t.remove(); return r; };
        return { d0: c(PV.dotN(0)), d2: c(PV.dotN(2)), d3: c(PV.dotN(3)),
                 old: c(PV.dotOf({ own_device: true, level: { color: 'own' }, used: 0 })),   // an older node's «own» level: by the number, red
                 old3: c(PV.dotOf({ own_device: true, level: { color: 'own', relays: 3 } })),
                 lv: c(PV.dotOf({ level: { color: 'yellow' }, used: 1 })), opt: PV.options({ options: [{ relays: 2, level: { color: 'own' } }] })[0].color }; }""")
    check("dots: colour only by the number of relays, no own/blue", d["d0"]["color"] == COLORS["red"] and d["d2"]["color"] == COLORS["yellow"] and d["d3"]["color"] == COLORS["green"]
          and d["old"]["color"] == COLORS["red"] and d["old"]["title"] == "0 relays · Direct" and d["old3"]["color"] == COLORS["green"]
          and d["lv"]["title"] == "1 relay · Hidden" and d["d3"]["title"] == "3 relays · Anonymous" and d["opt"] == "yellow"
          and not document_has_own(pg), d)
    # the ask sheet: Continue with 1 relay -> 1; Wait -> null
    pv = {"fallback": "too_few", "set": 3, "short": "Only 1 of 3 relays reachable right now.",
          "possible": {"relays": 1, "level": {"color": "yellow"}}}
    pg.evaluate("(pv) => { window.__ask = PV.ask(pv, 'Message'); }", pv)
    pg.wait_for_timeout(300)
    d = pg.evaluate("""() => ({ text: document.querySelector('.pv-ask-head b').textContent, small: document.querySelector('.pv-ask-head small').textContent,
        go: document.querySelector('#pv-go').textContent.trim(), wait: document.querySelector('#pv-wait').textContent.trim(),
        color: getComputedStyle(document.querySelector('.pv-ask-head .pv-dot')).backgroundColor })""")
    check("ask sheet shows", d["text"] == "Only 1 of 3 relays reachable right now." and d["go"] == "Use 1 relay now" and d["wait"] == "Wait"
          and d["color"] == COLORS["yellow"] and "Fewer relays = less anonymous, only for this one. Your setting stays." in d["small"], d)
    pg.screenshot(path=str(out / "privacy-phone-ask.png"))
    pg.click("#pv-go")
    v = pg.evaluate("() => window.__ask")
    check("ask continue -> 1", v == 1 and pg.evaluate("() => !document.querySelector('#pv-sheet')"), v)
    pg.evaluate("(pv) => { window.__ask = PV.ask(pv, 'Page'); }", pv)
    pg.wait_for_timeout(200)
    pg.click("#pv-wait")
    v = pg.evaluate("() => window.__ask")
    check("ask wait -> null", v is None and pg.evaluate("() => !document.querySelector('#pv-sheet')"), v)
    # every reachable number is its own choice: 3 set, 2 / 1 / direct there -> three choices (best first) + Wait
    pv3 = {"fallback": "too_few", "set": 3, "short": "Only 2 of 3 relays reachable right now.",
           "possible": {"relays": 2, "level": {"color": "yellow"}},
           "options": [{"relays": 2, "level": {"color": "yellow"}}, {"relays": 1, "level": {"color": "yellow"}}, {"relays": 0, "level": {"color": "red"}}]}
    pg.evaluate("(pv) => { window.__ask = PV.ask(pv, 'Message'); }", pv3)
    pg.wait_for_timeout(200)
    d = pg.evaluate("""() => ({ btns: [...document.querySelectorAll('[data-pv-go]')].map((b) => [b.dataset.pvGo, b.textContent.trim(), getComputedStyle(b.querySelector('.pv-dot')).backgroundColor]),
        wait: !!document.querySelector('#pv-wait') })""")
    check("ask lists every choice (2, 1, direct) + Wait", [b[0] for b in d["btns"]] == ["2", "1", "0"] and d["btns"][0][1] == "Use 2 relays now" and d["btns"][1][1] == "Use 1 relay now"
          and d["btns"][2][1] == "Go direct now" and d["btns"][2][2] == COLORS["red"] and d["btns"][0][2] == COLORS["yellow"] and d["wait"], d)
    pg.screenshot(path=str(out / "privacy-phone-ask-options.png"))
    pg.click("[data-pv-go='1']")
    check("ask picks the middle choice -> 1", pg.evaluate("() => window.__ask") == 1)
    pv0 = {"fallback": "too_few", "set": 2, "short": "No relay available, you set 2.", "possible": {"relays": 0, "level": {"color": "red"}}}
    pg.evaluate("(pv) => { window.__ask = PV.ask(pv, 'Payment'); }", pv0)
    pg.wait_for_timeout(200)
    d = pg.evaluate("() => ({ go: document.querySelector('#pv-go').textContent.trim(), color: getComputedStyle(document.querySelector('.pv-ask-head .pv-dot')).backgroundColor })")
    check("ask with 0 possible: Direct, red", d["go"] == "Go direct now" and d["color"] == COLORS["red"], d)
    pg.click("#pv-go")
    check("ask continue directly -> 0", pg.evaluate("() => window.__ask") == 0)
    pv2 = {"fallback": "too_few", "set": 3, "short": "No route to this device right now.", "possible": None}
    pg.evaluate("(pv) => { window.__ask = PV.ask(pv); }", pv2)
    pg.wait_for_timeout(200)
    d = pg.evaluate("() => ({ go: !!document.querySelector('#pv-go'), wait: !!document.querySelector('#pv-wait') })")
    check("ask without a route: only Wait", not d["go"] and d["wait"], d)
    pg.click("#pv-wait")
    pg.close()
    b.close()
print("FAILS", fails)
sys.exit(1 if fails else 0)
