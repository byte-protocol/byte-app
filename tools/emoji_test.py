"""Emojis in the chat (ui/emoji.js, task ad74): the smiley button in the message bar, the panel, picking, sending, the
large bubble, the length word, the recently used group and the old-WebView rendering. No node: a sample chat in the page,
the shell stubbed like tools/chat_shots.py. Phone (360 x 780, touch) and desktop (1280 x 800); the phone once more with
`?oldwebview=all` (the shims of ui/oldwebview.js forced on, as phone A's Chromium 81 sees it). Sound muted, pointer lock
stubbed. Pictures: OUT_DIR/emoji_<tag>_<step>.png. Exit 0 green, 1 a check failed.
Usage: python tools/emoji_test.py OUT_DIR
"""
import functools
import http.server
import json
import pathlib
import socket
import sys
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parent.parent
UI = ROOT / "ui"
out = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "test_output" / "emoji"); out.mkdir(parents=True, exist_ok=True)

STUB = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};
localStorage.setItem('byte.cn.relayAsked','1'); localStorage.removeItem('byte.emoji.recent');"""
SAMPLE = """() => {
  const t = Date.now() / 1000;
  CT.load = async () => CT.s;
  CT.s = { profile: { name: 'Me' }, contacts: [ { id: 'mac1', name: 'Ultrabook Air', state: 'accepted', online: true, ways: ['wifi'], route: [] } ], incoming: [], outgoing: [], near: [] };
  S.chats = { mac1: { adr: 'mac1', name: 'Ultrabook Air', node: 'mac1', messages: [
      { me: false, text: 'Happy new year \\u{1F389} are you on the hotspot?', time: t - 3600 },
      { me: true, text: 'Yes, over BYTE now \\u{1F60E}', time: t - 3500, delivered: true },
      { me: false, text: '\\u{1F44D}\\u{1F525}', time: t - 120 } ], last: t - 120, seen: t } };
  WA.q = ''; WA.sheet = false; S.back = [];
  if (innerWidth >= 760) go('contacts', { adr: 'mac1', name: 'Ultrabook Air', noHistory: true });
  else go('conversation', { adr: 'mac1', name: 'Ultrabook Air', noHistory: true });
  draw(true);
}"""
CHECK = """() => {
  const q = (s) => document.querySelectorAll(s), r = (e) => e ? e.getBoundingClientRect() : null;
  const btn = document.getElementById('c-emoji'), bar = btn && btn.closest('.wa-input'), panel = document.getElementById('em-panel');
  const cells = [...q('#em-grid .em-ch')], tabs = [...q('#em-panel .em-tab')];
  // the tabs must all fit (no scrolling to the groups); the grid scrolls, so its cells are judged by the grid's box
  const outWin = (b) => b.width > 0 && (b.right > innerWidth + 1 || b.left < -1 || b.bottom > innerHeight + 1 || b.top < -1);
  const off = panel ? [panel, panel.querySelector('#em-grid'), ...tabs].filter((e) => e && outWin(r(e))).length : 0;
  const cs = btn ? getComputedStyle(btn) : null;
  return { btn: !!btn, btnRound: cs ? cs.borderRadius : '', btnBox: r(btn), barBox: r(bar), panel: !!panel, panelBox: r(panel), panelOpaque: panel ? getComputedStyle(panel).backgroundColor : '',
    cells: cells.length, cellH: cells[0] ? r(cells[0]).height : 0, cellW: cells[0] ? r(cells[0]).width : 0, first: cells[0] ? cells[0].dataset.em : '', tabs: tabs.length,
    tabOn: (document.querySelector('#em-panel .em-tab.on') || {}).getAttribute ? document.querySelector('#em-panel .em-tab.on').dataset.emGroup : '',
    recentTab: q('#em-panel [data-em-group="recent"]').length, off, field: (document.getElementById('c-text') || {}).value,
    bubbles: [...q('#messages > div[style*="align-self"]')].map((d) => d.firstElementChild.textContent.trim()),
    big: [...q('#messages .em-big')].map((e) => ({ t: e.textContent, fs: parseFloat(getComputedStyle(e).fontSize) })),
    toast: (document.getElementById('toast') || {}).textContent, toastOn: !!document.querySelector('#toast.show'),
    supported: typeof EM !== 'undefined' ? EM.GROUPS.reduce((n, g) => n + EM.list(g.id).filter((e) => EM.supports(e)).length, 0) : -1,
    total: typeof EM !== 'undefined' ? EM.GROUPS.reduce((n, g) => n + EM.list(g.id).length, 0) : -1 };
}"""


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


def serve():
    h = functools.partial(Quiet, directory=str(UI))
    s = socket.socket(); s.bind(("127.0.0.1", 0)); port = s.getsockname()[1]; s.close()
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", port), h)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, port


def main():
    srv, port = serve()
    bad = 0
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(args=["--mute-audio"])
            for tag, w, h, query in (("phone", 360, 780, ""), ("desktop", 1280, 800, ""), ("phone-old", 360, 780, "?oldwebview=all")):
                c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2 if w < 700 else 1)
                c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
                c.add_init_script(STUB)
                pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
                pg.goto(f"http://127.0.0.1:{port}/index.html{query}"); pg.wait_for_timeout(1500)
                pg.evaluate(SAMPLE); pg.wait_for_timeout(700)
                fails = []
                m = pg.evaluate(CHECK)
                # 1. the button sits in the bar, round, before the field; the bubbles show the emojis; the emoji-only one is large
                if not (m["btn"] and m["btnRound"].startswith("50%") and m["barBox"] and m["btnBox"]["left"] >= m["barBox"]["left"]): fails.append(f"button {m['btn']} {m['btnRound']}")
                if not any("\U0001F389" in t for t in m["bubbles"]) or not any("\U0001F60E" in t for t in m["bubbles"]): fails.append(f"emoji bubbles {m['bubbles']}")
                if not (m["big"] and m["big"][0]["t"] == "\U0001F44D\U0001F525" and m["big"][0]["fs"] >= 30): fails.append(f"large emoji bubble {m['big']}")
                if not (m["total"] >= 1000 and m["supported"] >= m["total"] * 0.9): fails.append(f"engine draws {m['supported']} of {m['total']} emojis")
                pg.screenshot(path=str(out / f"emoji_{tag}_bar.png"))
                # 2. open the panel: above the bar, inside the window, groups as tabs, a grid of 40 px cells, opaque
                pg.click("#c-emoji"); pg.wait_for_timeout(400)
                m = pg.evaluate(CHECK)
                if not m["panel"]: fails.append("no panel")
                else:
                    pb, bb = m["panelBox"], m["barBox"]
                    if not (pb["bottom"] <= bb["top"] + 1 and pb["top"] >= 0 and pb["left"] >= -1 and pb["right"] <= w + 1): fails.append(f"panel place {pb} bar {bb}")
                    if m["off"]: fails.append(f"{m['off']} panel parts outside the window")
                    if not (m["tabs"] >= 9 and m["tabOn"] == "smileys" and m["recentTab"] == 0): fails.append(f"tabs {m['tabs']} on {m['tabOn']} recent {m['recentTab']}")
                    if not (m["cells"] >= 90 and 36 <= m["cellH"] <= 48 and m["cellW"] >= 36): fails.append(f"cells {m['cells']} {m['cellW']}x{m['cellH']}")
                    if "rgba(0, 0, 0, 0)" in m["panelOpaque"] or m["panelOpaque"] == "transparent": fails.append(f"panel see-through {m['panelOpaque']}")
                pg.screenshot(path=str(out / f"emoji_{tag}_panel.png"))
                # 3. pick two emojis (at the cursor), a third group, then send: the bubble carries them, the recent tab appears first
                pg.fill("#c-text", "Cheers ")
                pg.click('#em-grid .em-ch[data-em="\U0001F600"]'); pg.wait_for_timeout(150)
                pg.click('#em-panel .em-tab[data-em-group="hearts"]'); pg.wait_for_timeout(150)
                pg.click('#em-grid .em-ch[data-em="❤️"]'); pg.wait_for_timeout(150)
                m = pg.evaluate(CHECK)
                if m["field"] != "Cheers \U0001F600❤️": fails.append(f"field after picks {m['field']!r}")
                if not (m["recentTab"] == 1 and m["panel"]): fails.append(f"recent tab {m['recentTab']} panel {m['panel']}")
                pg.click('#em-panel .em-tab[data-em-group="recent"]'); pg.wait_for_timeout(150)
                m = pg.evaluate(CHECK)
                if not (m["tabOn"] == "recent" and m["first"] == "❤️" and m["cells"] == 2): fails.append(f"recent group {m['tabOn']} {m['first']} {m['cells']}")
                pg.screenshot(path=str(out / f"emoji_{tag}_recent.png"))
                before = len(m["bubbles"])
                pg.click("#c-go"); pg.wait_for_timeout(700)
                m = pg.evaluate(CHECK)
                if not (len(m["bubbles"]) == before + 1 and m["bubbles"][-1] == "Cheers \U0001F600❤️"): fails.append(f"sent bubble {m['bubbles'][-1:]} ({len(m['bubbles'])} of {before + 1})")
                if m["field"]: fails.append(f"field not emptied {m['field']!r}")
                pg.screenshot(path=str(out / f"emoji_{tag}_sent.png"))
                # 4. a message the node would cut (2001 code points, 4002 UTF-16 units) is refused with a word, nothing sent
                pg.evaluate("() => { const f = document.getElementById('c-text'); f.value = '\\u{1F600}'.repeat(2001); }")
                pg.click("#c-go"); pg.wait_for_timeout(300)
                m = pg.evaluate(CHECK)
                if not (m["toastOn"] and "too long" in (m["toast"] or "") and len(m["bubbles"]) == before + 1): fails.append(f"long message: toast {m['toastOn']} {m['toast']!r} bubbles {len(m['bubbles'])}")
                # 5. Escape closes the panel (and so does a tap outside)
                pg.evaluate("() => { const f = document.getElementById('c-text'); f.value = ''; }")
                if pg.evaluate("!!document.getElementById('em-panel')"):
                    pg.keyboard.press("Escape"); pg.wait_for_timeout(200)
                if pg.evaluate("!!document.getElementById('em-panel')"): fails.append("Escape left the panel open")
                pg.click("#c-emoji"); pg.wait_for_timeout(200)
                pg.mouse.click(w // 2, 120); pg.wait_for_timeout(200)
                if pg.evaluate("!!document.getElementById('em-panel')"): fails.append("a tap outside left the panel open")
                if errs: fails.append(f"page errors {errs[:2]}")
                ok = not fails
                bad += not ok
                print("OK  " if ok else "FAIL", tag, w, h, query, json.dumps({k: m[k] for k in ("cells", "tabs", "supported", "total")}), fails)
                c.close()
            b.close()
    finally:
        srv.shutdown()
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
