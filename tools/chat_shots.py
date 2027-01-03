"""The tab Chat like WhatsApp (owner 12.12.2026 09:49), sample state, no node: desktop = list left + conversation right,
phone = list, a tap opens the conversation with the contact's head (Call, Send BYTE, profile), the bar = paper clip + Send.
Checks the parts, nothing sticks out, no page errors. Sound muted, pointer lock stubbed.
Usage: python tools/chat_shots.py OUT_DIR"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

ui = pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};
localStorage.setItem('byte.cn.relayAsked','1');"""
SAMPLE = """(mode) => {
  const t = Date.now() / 1000;
  CT.load = async () => CT.s;
  CT.s = { profile: { name: 'Me' }, contacts: [
      { id: 'mac1', name: 'Laptop Air', state: 'accepted', online: true, ways: ['wifi'], route: [] },
      { id: 'phone_aa', name: 'Phone A', state: 'accepted', online: false, ways: [] },
      { id: 'phone_b', name: 'Phone B', state: 'accepted', online: true, ways: ['bluetooth'], route: [] } ],
    incoming: [{ id: 'new1', name: 'BYTE-Fern4c' }], outgoing: [], near: [] };
  S.chats = {
    mac1: { adr: 'mac1', name: 'Laptop Air', node: 'mac1', messages: [
      { me: false, text: 'Hi, are you on the hotspot?', time: t - 3600 }, { me: true, text: 'Yes, over BYTE now', time: t - 3500, delivered: true },
      { me: false, text: 'Great, I send you the photos', time: t - 120 }, { me: false, text: 'Two files coming', time: t - 60 } ], last: t - 60, seen: t - 3550 },
    phone_aa: { adr: 'phone_aa', name: 'Phone A', node: 'phone_aa', messages: [{ me: true, amount: 25, time: t - 90000, delivered: true }], last: t - 90000, seen: t } };
  WA.q = ''; WA.sheet = mode === 'new';
  S.back = [];
  if (mode === 'conv') go('conversation', { adr: 'mac1', name: 'Laptop Air', noHistory: true });
  else go('contacts', mode === 'open' ? { adr: 'mac1', name: 'Laptop Air', noHistory: true } : { noHistory: true });
  draw(true);
}"""
CHECK = """() => {
  const q = (s) => document.querySelectorAll(s);
  const wide = [...q('#content *')].filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) && !e.closest('svg,canvas,.cn-sheet'); }).map(e => e.className).slice(0, 3);
  return { page: S.page, items: [...q('.wa-list .wa-item b')].map(b => b.textContent), unread: [...q('.wa-items .wa-unread')].map(b => b.textContent),
    req: q('.wa-req').length, search: q('#wa-q').length, newBtn: q('.wa-list [data-wa-new]').length,
    head: (document.querySelector('.wa-head .wa-who b') || {}).textContent || '', call: q('.wa-head [data-call]').length, send: q('.wa-head [data-wa-send]').length,
    clip: q('#c-share-file').length, coin: q('#c-balance:not([hidden])').length, mail: q('#c-mail:not([hidden])').length, go: q('#c-go').length,
    right: q('.wa-right .wa-conv').length, bubbles: q('#messages > div[style*="align-self"]').length, sheet: q('.wa-sheet [data-wa-open]').length,
    sheetAdd: q('.wa-sheet [data-go="addcontact"]').length, nav: [...q(innerWidth < 700 ? '#nav button' : '#sidebar button')].map(b => b.dataset.go), wide };
}"""
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for tag, w, h in (("phone", 390, 844), ("desktop", 1280, 800), ("laptop", 1440, 900)):
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2 if w < 700 else 1)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); errs = []; pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1200)
        modes = ["list", "new", "conv"] if w < 760 else ["list", "open", "new"]
        for mode in modes:
            pg.evaluate(SAMPLE, mode); pg.wait_for_timeout(600)
            m = pg.evaluate(CHECK)
            ok = not m["wide"] and m["nav"][3:4] == ["contacts"]
            if mode in ("list", "open", "new"):
                ok = ok and m["items"] == ["Laptop Air", "Phone A"] and m["unread"][:1] == ([] if mode == "open" else ["2"]) and m["req"] == 1 and m["search"] == 1 and m["newBtn"] >= 1
            if mode == "open":   # desktop: the conversation right next to the list
                ok = ok and m["right"] == 1 and m["head"] == "Laptop Air" and m["call"] == 1 and m["send"] == 1 and m["clip"] == 1 and m["go"] == 1 and m["coin"] == 0 and m["mail"] == 0 and m["bubbles"] == 5
            if mode == "conv":   # phone: the conversation alone, same head and bar
                ok = ok and m["head"] == "Laptop Air" and m["call"] == 1 and m["send"] == 1 and m["clip"] == 1 and m["coin"] == 0 and m["mail"] == 0 and m["bubbles"] == 5
            if mode == "new":
                ok = ok and m["sheet"] == 3 and m["sheetAdd"] == 1
            ok = ok and not errs
            bad += not ok
            print("OK  " if ok else "FAIL", tag, w, h, mode, json.dumps(m), errs[:2])
            pg.screenshot(path=str(out / f"chat_{tag}_{mode}.png"))
        c.close()
    b.close()
sys.exit(1 if bad else 0)
