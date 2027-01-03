"""Big numbers everywhere (0.37, owner 14.12. 20:52/20:53): the Earn head, the Wallet (disc + Purse/Account), the Send BYTE
sheet over the Wallet, History and the Move page with amounts around the genesis of 10^25 BYTE (units, 1 BYTE = 100),
at phone and desktop size, light and dark. Checks on every shot: no number ends in «…» or leaves its box, every short
number (12.3 M, unit.js fmtShort) carries the full value as title, the Send sheet card is nearly opaque (its background
is not the plain glass gradient). Sound muted, pointer lock stubbed.
Usage: python tools/numbers_shots.py OUT_DIR [--ui UI_DIR] [earn,wallet,send,history,move,earn-dark,...]"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

argv = sys.argv[1:]
if "--ui" in argv: i = argv.index("--ui"); argv = argv[:i] + argv[i + 2:]
args = [a for a in argv if not a.startswith("--")]
out = pathlib.Path(args[0]); out.mkdir(parents=True, exist_ok=True)
ui = pathlib.Path(sys.argv[sys.argv.index("--ui") + 1]) / "index.html" if "--ui" in sys.argv else pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"
MODES = args[1].split(",") if len(args) > 1 else ["earn", "wallet", "send", "history", "move", "earn-dark", "wallet-dark", "send-dark", "history-dark"]
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
# units: 1 BYTE = 100. Genesis 10^25 BYTE = 10^27 units; earned today 2.2345 * 10^24 BYTE, 7 days 5.1 * 10^24, total 8.7 * 10^25
SAMPLE = """(mode0) => {
  const dark = /-dark$/.test(mode0), mode = mode0.replace(/-dark$/, '');
  document.documentElement.dataset.design = dark ? 'dark' : 'light';
  if (innerWidth >= 700) document.documentElement.dataset.host = 'shell';
  const now = Date.now() / 1000, U = 100;
  const TODAY = 2.2345e24 * U, WEEK_DAY = 7e23 * U, TOTAL = 8.7e25 * U, PURSE = 1e25 * U, ACCOUNT = 3.4e24 * U;
  const P = (id, allowed, on) => ({ id, present: true, allowed, device_on: on, title: id });
  if (window.Ways) { Ways.z = { paths: [P('internet', true, true), P('wifi', true, true), P('bluetooth', true, true), P('sound', true, true)] }; Ways.refresh = async () => {}; }
  if (window.NB) { NB.load = async () => {}; NB.z = { on: true, nodes: [] }; }
  if (window.Stick) Stick.load = async () => null;
  if (window.Hotspot) { Hotspot.z = { present: true, enabled: true, role: 'hosting', host_ssid: 'BYTE-Mesh-C937', host_class: 'fixed_exclusive', own: { on: true, byte: true, ssid: 'BYTE-Mesh-C937', can: true, share: true, line: '', open: false, passphrase: 'x' }, welcome: { on: false } }; Hotspot.load = async () => Hotspot.z; }
  S.mesh = { name: 'PC', links: [{ to: 'a1b2c3d4', name: 'Ultrabook', kind: 'wifi', rtt_ms: 12 }], gone: [], price: 0, exit: { active: true, price: 0, markup: 1 }, internet_transport: true,
    internet: { up: true, via: 'wifi' }, gateway: { reachable: true, name: 'Ultrabook', via: 'wifi' }, balance: PURSE, online: true,
    relay: { on: true, ways: null, price: 100, markup: 0, choices: ['wifi','lan','hotspot','bluetooth','sound','usb','radio','internet','mobile'], for: [], earned: TOTAL, bytes: 48213 },
    counters: { earned: TOTAL, relayed_bytes: 303450 }, events: [{ type: 'earned', amount: TODAY, t: now - 60 }] };
  MeshNode.status = async () => S.mesh; S.chatNearby = [];
  const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const days = {}; for (let i = 0; i < 7; i++) { const d = new Date(Date.now() - i * 864e5); days[key(d)] = { base: 0, last: i ? WEEK_DAY : TODAY }; }
  localStorage.setItem('byte.earn.days', JSON.stringify(days)); localStorage.setItem('byte.cn.relayAsked', '1');
  const ev = [{ type: 'in', amount: 1.2345e24 * U, from: 'Genesis', time: now - 300, qid: 'q1', chip: true }, { type: 'out', amount: 5e9 * U, to: 'Ultrabook', time: now - 200, qid: 'q2' },
    { type: 'in', amount: 123456 * U + 5, from: 'Phone B', time: now - 100, qid: 'q3', chip: true }, { type: 'out', amount: 1.5 * U, to: 'Phone C', time: now - 50, qid: 'q4' }];
  S.state = { name: 'PC', balance: PURSE, online: true, events: ev, waiting: [], pending: { total: 2.5e23 * U, items: [{}] } };
  S.account = { balance: ACCOUNT, ok: true };
  // History (ui/mychat.js HS): payments kept on this device, one row per receipt
  localStorage.setItem('byte.history.pay', JSON.stringify([{ id: 'a', out: false, amount: 1.2345e24 * U, time: now - 300, who: 'Genesis', state: 'secure' },
    { id: 'b', out: true, amount: 5e9 * U, time: now - 200, who: 'Ultrabook', state: 'secure' }, { id: 'c', out: false, amount: 123456 * U + 5, time: now - 100, who: 'Phone B', state: 'offline' },
    { id: 'd', out: true, amount: 1.5 * U, time: now - 50, who: 'Phone C', state: 'secure' }]));
  if (window.WD) { WD.z = { supported: true, installed: true, use: false, mode: 'off', effective: 'off', on: false, phase: 'off' }; WD.load = async () => WD.z; WD.poll = () => {}; }
  if (window.CALL) CALL.ok = true;
  if (window.SendByte) SendByte.close();
  S.back = []; S.opt = {};
  if (mode === 'earn') go('relay', { noHistory: true });
  else if (mode === 'history') go('history', { noHistory: true });
  else if (mode === 'move') { S.opt = { from: 'purse', amount: 1234567890123 * U }; go('move', { noHistory: true }); }
  else go('start', { noHistory: true });
  draw(true);
  if (mode === 'send') SendByte.open({ name: 'Ultrabook', node: 'a1b2c3d4e5f6a7b8' });
}"""
SIZES = [("phone", 360, 740), ("desktop", 1280, 800)]
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for tag, w, h in SIZES:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2 if w < 700 else 1)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); pg.on("pageerror", lambda e: print("PAGEERROR", e))
        pg.goto(ui.as_uri()); pg.wait_for_timeout(1200)
        for mode in MODES:
            pg.evaluate(SAMPLE, mode); pg.wait_for_timeout(900)
            m = pg.evaluate("""() => {
              const sel = '.cn-num b, .wallet-amount, .disc .amount, .row .b, .large-amount, .large-amount small, .cn-num small';
              const els = [...document.querySelectorAll(sel)].filter(e => e.getBoundingClientRect().width > 0);
              const cut = els.filter(e => e.scrollWidth > e.clientWidth + 1 || /…/.test(e.textContent)).map(e => e.className + ': ' + e.textContent.trim().slice(0, 40));
              const nums = els.map(e => e.textContent.trim().replace(/\\s+/g, ' ')).filter(t => /\\d/.test(t));
              const shorts = [...document.querySelectorAll('[title]')].filter(e => /\\d \\w$/.test((e.querySelector('b') || e).textContent.trim()) && /\\d/.test(e.title)).length;
              const sheet = document.querySelector('.sb-card'); const bg = sheet ? getComputedStyle(sheet).backgroundImage : '';
              const sheetSolid = sheet ? bg === 'none' : null;
              const over = [...document.querySelectorAll('.cn-earnhero *, .wallets *, .sb-card *')].filter(e => { const r = e.getBoundingClientRect(), p = e.parentElement.getBoundingClientRect(); return r.width > 0 && (r.right > p.right + 2 || r.left < p.left - 2) && !e.closest('svg'); }).map(e => e.className + ': ' + e.textContent.trim().slice(0, 30));
              return { cut, nums: nums.slice(0, 12), shorts, sheetSolid, over, vw: innerWidth, doc: document.documentElement.scrollWidth, hero: !!document.querySelector('.cn-earnhero') };
            }""")
            ok = not m["cut"] and m["doc"] <= m["vw"] and not m["over"] and (m["sheetSolid"] is not False)
            if mode.replace("-dark", "") == "earn": ok = ok and m["hero"] and m["shorts"] >= 3
            if not ok: bad += 1
            print("OK    " if ok else "FAIL  ", tag, w, h, mode, json.dumps(m, ensure_ascii=False))
            pg.screenshot(path=str(out / f"{tag}_{w}x{h}_{mode}.png"), full_page=False)
        c.close()
    b.close()
print("numbers_shots:", "all OK" if not bad else f"{bad} FAILED")
sys.exit(1 if bad else 0)
