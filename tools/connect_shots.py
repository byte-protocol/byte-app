"""Connect page (Home) on one screen: sample state (ways, devices, relay ways, for whom) at phone, Phone B, tablet and desktop
sizes; checks that the page does not scroll (content height <= visible height) and nothing sticks out sideways.
Sound muted, pointer lock stubbed. "seen" = no live link, only a closed one: the heading must say "Last seen", not "Connected with".
The build line must stay inside its card. 0.6 evening: internet status line + «Share my internet» on top, «With internet /
Fully offline» with the gateway line, the roles Host / Relay / Share internet, the Wi-Fi sheet (networks nearby) and the Host
sheet (name, open, QR). "offline" = internet_transport off (no gateway line, Internet way off); a mode ending in "-dark" is the
same state in the dark theme (the others are light). Phone sizes run as the Android shell (data-host android): the cards there
must have no backdrop blur (the grey box in the top left of «Connect to devices», owner 21:48).
12.12. (owner 00:11, every function once): order Connect, Internet, ways, roles; no shield/globe/dot in the header on
Home, no second Connect switch, no «Share my internet» outside its sheet, no Internet ball under the ways, «No internet gateway
in reach». 12.12. 06:13 (the owner «far too many buttons»): Home = the Connect button (state + peers, the gear Advanced) and, once in BYTE,
«Share your connection» (Hotspot, Bluetooth, Sound) + ONE «Share internet» switch with its hint; no internet choice, roles or
other ways on Home ("adv" = the Advanced sheet with them). Usage: python tools/connect_shots.py OUT_DIR [connected|alone|seen|off|offline|me|sheet|band|wifi|host|connected-dark|...]"""
import json
import pathlib
import sys

from playwright.sync_api import sync_playwright

import os
ui = pathlib.Path(os.environ["BYTE_UI_DIR"]) / "index.html" if os.environ.get("BYTE_UI_DIR") else pathlib.Path(__file__).resolve().parent.parent / "ui" / "index.html"   # BYTE_UI_DIR: shots of another checkout (before/after)
out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
MODES = sys.argv[2].split(",") if len(sys.argv) > 2 else ["connected", "alone", "seen", "off", "out", "offline", "adv", "me", "sheet", "band", "wifi", "host", "create", "share",
                                                         "earn", "addc", "price", "first", "mac", "earn-alone", "setc", "setc-dark",
                                                         "connected-dark", "alone-dark", "out-dark", "adv-dark", "host-dark", "share-dark", "earn-dark", "addc-dark", "first-dark"]
stub = """window.BYTEHost={call:()=>null,device:()=>JSON.stringify({platform:'Windows',chip:{kind:'?',one_shot:false,attested:false,text:'x'},fingerprint:false}),
cellular:()=>'{"cellular":false}',chatNearby:()=>'[]',chatInbox:()=>'[]',chatState:()=>'{}',phoneBook:()=>'[]',
connection:()=>JSON.stringify({status:'good',repair:false,points:[{ok:true,text:'ok'}],missing:[]}),repair:()=>'{}',
permissions:()=>JSON.stringify({missing:[],permanent:false}),askPermissions:()=>{},fetch:()=>null,mesh:()=>null};"""
# Sample state: a PC with Wi-Fi, cable, hotspot, Bluetooth, sound, ESP32; three devices; relays over hotspot + Bluetooth
SAMPLE = """(mode0) => {
  const dark = /-dark$/.test(mode0), m0 = mode0.replace(/-dark$/, ''), create = m0 === 'create', out = m0 === 'out' || m0 === 'earn-alone', mode = create || out ? 'alone' : m0 === 'earn' || m0 === 'setc' ? 'connected' : m0;   // create = alone + Host sheet
  document.documentElement.dataset.design = dark ? 'dark' : 'light';
  if (innerWidth >= 700) document.documentElement.dataset.host = 'shell';   // desktop sizes: the real glass; phones: Android shell
  const P = (id, allowed, on) => ({ id, present: true, allowed, device_on: on, title: id });
  Ways.z = { paths: [P('internet', true, true), P('wifi', true, true), P('lan', false, false), P('bluetooth', true, true), P('sound', true, true), P('esp32', true, true)] };
  Ways.refresh = async () => {}; NB.load = async () => {}; NB.z = { on: true, nodes: [] }; Stick.load = async () => null;
  Hotspot.z = { present: true, enabled: true, role: 'hosting', host_ssid: 'BYTE-Mesh-C937', host_class: 'fixed_exclusive',
    own: { on: true, byte: true, ssid: 'BYTE-Mesh-C937', can: true, share: true, line: '', open: false, passphrase: 'Hotspot-24',
      qr: 'WIFI:T:WPA;S:BYTE-Mesh-C937;P:Hotspot-24;;', note: 'Windows needs a password for its hotspot' },
    welcome: { on: true, url: 'http://192.168.137.1/', files: 4, captive: false } }; Hotspot.load = async () => Hotspot.z;
  if (mode === 'mac') Hotspot.z = { present: true, enabled: true, role: 'searching', host_class: 'none', reason: 'The Wi-Fi chip cannot open a hotspot, this device only joins.',
    own: { on: false, byte: false, ssid: null, can: false, share: null, line: 'The Wi-Fi chip cannot open a hotspot, this device only joins.' }, welcome: { on: false } };   // Ultrabook Broadcom wl
  if (mode === 'alone') Hotspot.z = { present: true, enabled: true, role: 'searching', host_class: 'fixed_exclusive', own: { on: false, byte: false, ssid: '', can: true, share: false }, welcome: { on: false } };
  const links = mode === 'alone' || mode === 'seen' ? [] : [{ to: 'a1b2c3d4', name: 'Ultrabook', kind: 'bluetooth', rtt_ms: 74 }, { to: 'e5f6a7b8', name: 'Phone B', kind: 'wifi', rtt_ms: 12 }, { to: 'c9d0e1f2', name: 'ESP32 C937', kind: 'radio', rtt_ms: 120 }];
  const gone = mode === 'alone' ? [] : [{ to: 'f3a4b5c6', name: 'Phone A Phone A', kind: 'wifi', ago: 140 }];
  const offline = mode === 'offline';
  S.mesh = { name: 'PC', links, gone, price: 0, exit: { active: mode !== 'alone', price: 0 }, earned_today: 0,
    internet_transport: !offline, internet: mode === 'alone' ? { up: false, via: null } : { up: true, via: 'wifi' },
    gateway: offline ? { reachable: false, name: null, via: null } : mode === 'alone' ? { reachable: false, name: null, via: null } : { reachable: true, name: 'Ultrabook', via: 'bluetooth' },
    relay: { on: true, ways: ['hotspot', 'bluetooth'], price: 100050000, wage: 100, wage_bp: 10005, way_wage: { hotspot: 106 }, way_wage_bp: { hotspot: 10550 },   // 0.182: basis points (100.05 %, hotspot 105.5 %) choices: ['wifi','lan','hotspot','bluetooth','sound','usb','radio','internet','mobile'],
      for: mode === 'alone' ? [] : [{ id: 'e5f6a7b8', name: 'phone B', ways: ['wifi', 'hotspot'], bytes: 48213, requests: 12, earned: 0, ago: 3, active: true }], earned: 0, bytes: 48213 } };
  MeshNode.status = async () => S.mesh; S.chatNearby = [];
  // the «Internet over BYTE» slider of wholedevice.js sits in the Internet card on real devices: part of the fit check
  if (window.WD) { WD.z = { supported: true, installed: true, use: true, mode: 'app', effective: 'app', why: 'only the BYTE app uses a gateway', on: false, phase: 'off' }; WD.load = async () => WD.z; WD.poll = () => {}; }
  window.BYTE_BUILD = { version: '0.6', app: '7ab6df0', mesh: '8828d29', date: '2026-12-11', text: 'Version 0.6 · build 7ab6df0/8828d29 · 2026-12-11' };
  if (window.CALL) CALL.ok = true;
  CN.sheet = create ? { kind: 'host' } : mode === 'adv' ? { kind: 'adv' } : mode === 'sheet' ? { kind: 'dev', key: 'a1b2c3d4' } : mode === 'band' ? { kind: 'sound' } : mode === 'wifi' ? { kind: 'wifi' } : mode === 'host' ? { kind: 'host' } : mode === 'share' ? { kind: 'share' } : mode === 'addc' || mode === 'mac' ? { kind: 'add' } : mode === 'price' ? { kind: 'price', id: 'hotspot' } : null;
  localStorage.removeItem('byte.cn.cards'); CN.addedRun = null; CN.first = null;
  if (mode === 'first') localStorage.removeItem('byte.cn.relayAsked'); else localStorage.setItem('byte.cn.relayAsked', '1');   // first start: the one question
  CN.wifi = mode === 'wifi' ? { list: CNX.wifiList({ networks: [
    { ssid: 'Home-5G_88A1', signal: 82, secure: true, byte: false, connected: true },
    { ssid: 'BYTE-Mesh-C937', signal: 64, secure: false, byte: true, connected: false },
    { ssid: 'Nachbar-WLAN', signal: 40, secure: true, byte: false, connected: false },
    { ssid: 'BYTE-Ultrabook', signal: 30, secure: false, byte: true, connected: false },
    { ssid: 'FreeWifi-Bahnhof', signal: 18, secure: false, byte: false, connected: false } ] }), pick: 'Nachbar-WLAN' } : null;
  localStorage.setItem('byte.cn.auto', mode === 'off' || out ? '0' : '1');
  localStorage.setItem('byte.earn.expert', '1');   // the shots check the wage per connection: behind «More» (owner 14.12.)
  if (mode === 'me') CN.sheet = { kind: 'me' };
  // Home = only Connect; «Share your connection» is the tab Earn (id relay, owner 12.12. 08:58)
  // Earn (hero, switch, wage) = tab relay; the cards, Add connection and the price sheet = Settings > Connection (owner 14.12. 16:25/16:33)
  S.back = []; go(['earn', 'earn-alone', 'share', 'price'].includes(m0) ? 'relay' : ['addc', 'mac', 'setc'].includes(m0) ? 'set_connection' : 'home', { noHistory: true }); draw(true);
}"""
# Phone (phone E phone A Pro ~360x780 css), phone B (720x1600 at 2x = 360x800), small phone, tablet, desktop, Ultrabook
SIZES = [("phone", 360, 740), ("wiko", 360, 800), ("small", 360, 640), ("iphone", 390, 844), ("tablet", 900, 700),
         ("wiko-quer", 800, 360), ("desktop", 1280, 800), ("laptop", 1440, 900)]
# BYTE_SHOT_SIZES=wiko,desktop picks sizes; BYTE_SHOT_OLDWEBVIEW=1 renders with ?oldwebview=all (every shim of ui/oldwebview.js
# forced on: the picture the phone B's WebView 81 gets, task ce08), the files then carry the suffix -old
if os.environ.get("BYTE_SHOT_SIZES"):
    SIZES = [z for z in SIZES if z[0] in os.environ["BYTE_SHOT_SIZES"].split(",")]
OLD = bool(os.environ.get("BYTE_SHOT_OLDWEBVIEW"))
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(args=["--mute-audio"])
    for tag, w, h in SIZES:
        c = b.new_context(viewport={"width": w, "height": h}, is_mobile=w < 700, has_touch=w < 700, device_scale_factor=2 if w < 700 else 1)
        c.add_init_script("Element.prototype.requestPointerLock=function(){return Promise.resolve()};")
        c.add_init_script(stub)
        pg = c.new_page(); pg.on("pageerror", lambda e: print("PAGEERROR", e))
        pg.goto(ui.as_uri() + ("?oldwebview=all" if OLD else "")); pg.wait_for_timeout(1200)
        tag = tag + ("-old" if OLD else "")
        for mode in MODES:
            pg.evaluate(SAMPLE, mode); pg.wait_for_timeout(700)
            if mode.replace("-dark", "") in ("share", "price"):   # the gateway fee sheet and the wage sheet of one way open from their chips on the Relay page (task ce08)
                try:
                    pg.click('[data-cn-sheet="share"]' if mode.startswith("share") else '[data-cn-price]', timeout=2000); pg.wait_for_timeout(600)
                except Exception as e:
                    print("no chip", e)
            m = pg.evaluate("""()=>{const c=document.querySelector('#content');const wide=[...document.querySelectorAll('#content *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&(r.right>innerWidth+1||r.left<-1)&&!e.closest('svg,canvas,.cn-sheet')}).length;
              const nav=document.querySelector('#nav');const navTop=nav&&nav.offsetParent?nav.getBoundingClientRect().top:innerHeight;
              const last=[...document.querySelectorAll('.cn-home > section')].pop();const bottom=last?last.getBoundingClientRect().bottom:0;
              const hero=document.querySelector('.cn-top'),bl=document.querySelector('.cn-top .cn-build');const hr=hero&&hero.getBoundingClientRect(),br=bl&&bl.getBoundingClientRect();
              const buildOut=!!(hr&&br&&(br.left<hr.left-1||br.right>hr.right+1||br.bottom>hr.bottom+1));
              const inEl=document.querySelector('.cn-share');const blur=inEl?getComputedStyle(inEl).backdropFilter:'';
              const host=document.documentElement.dataset.host;const sh=document.querySelector('.cn-sheet');
              const net=sh&&sh.querySelector('.cn-inet');const mode=sh&&sh.querySelector('.cn-mode button.on');const gw=sh&&sh.querySelector('.cn-gw');
              const roles=[...document.querySelectorAll('.cn-sheet .cn-role b')].map(b=>b.textContent);
              const sr=sh&&sh.getBoundingClientRect();const sheetOut=!!(sr&&(sr.top<-1||sr.bottom>innerHeight+1||sr.left<-1||sr.right>innerWidth+1));
              const wfirst=[...document.querySelectorAll('.cn-wnet b')].map(b=>b.textContent).slice(0,2).join('|');
              const pass=!!document.querySelector('#cn-pass');const qr=document.querySelectorAll('.cn-sheet .cn-qr-code svg').length;
              const share=[...document.querySelectorAll('.cn-home > section .cn-card .t b')].map(b=>b.textContent);const wdsec=document.querySelectorAll('.cn-wdsec').length;const setlink=document.querySelectorAll('.cn-setlink[data-go="set_connection"]').length;const wage=document.querySelectorAll('.cn-home > section [data-cn-wage="main"]').length;
              const nas=[...document.querySelectorAll('.cn-sheet [data-cn-na]')].map(b=>b.dataset.cnNa);const adds=[...document.querySelectorAll('.cn-sheet [data-cn-add]')].map(b=>b.dataset.cnAdd);const steps=document.querySelectorAll('.cn-sheet .cn-step').length,stepOn=[...document.querySelectorAll('.cn-sheet .cn-step.on b')].map(b=>b.textContent).join('');
              const first=document.querySelector('.cn-first');const fq=first?first.querySelector('.cn-sheet-head b').textContent:'';const fyes=!!document.querySelector('[data-cn-fyes="1"][aria-checked="true"]');const fstep=(document.querySelector('.cn-first [data-cn-wage="first"] .cn-wage-in')||{}).value||'';
              const prices=[...document.querySelectorAll('.cn-home > section .cn-card .cn-price span')].map(b=>b.textContent);const bridge=document.querySelectorAll('.cn-home > section [data-cn-bridge]').length;const later=document.querySelectorAll('.cn-later-hint').length;const addBtn=document.querySelectorAll('.cn-home > section [data-cn-sheet="add"]').length;
              const use=Object.fromEntries([...document.querySelectorAll('.cn-home > section .cn-card .cn-sw2 [data-way],.cn-home > section .cn-card .cn-sw2 [data-cn-use]')].map(b=>[b.dataset.way||b.dataset.cnUse,b.classList.contains('on')]));const relay=document.querySelectorAll('.cn-home > section .cn-card .cn-sw2 [data-cn-share]').length;const cols=[...document.querySelectorAll('.cn-cols span')].map(x=>x.textContent);
              const si=document.querySelector('#cn-ssid');const ssid=si?si.value:'';const createBtn=!!document.querySelector('[data-cn-host="1"]');
              const fee=document.querySelector('#cn-fee');const feeV=fee?+fee.value:null;const profs=document.querySelectorAll('[data-cn-prof]').length;
              const page='.cn-home > section ';
              const dup={icons:document.querySelectorAll('#header #net-globe,#header #net-shield,#header #net-dot').length,go:document.querySelectorAll('#cn-go').length,
                gwsw:document.querySelectorAll('#cn-share-sw').length,modes:document.querySelectorAll(page+'[data-cn-mode]').length,
                roles:document.querySelectorAll(page+'.cn-role').length,ways:document.querySelectorAll(page+'[data-cn-sheet="wifi"],'+page+'[data-cn-way="lan"]').length,
                adv:document.querySelectorAll(page+'[data-cn-sheet="adv"]').length,hint:document.querySelectorAll(page+'.cn-hint').length};
              const order=[...document.querySelectorAll('.cn-home > section')].map(e=>['cn-top','cn-earnhero','cn-ways-sec','cn-wdsec','cn-share'].find(c=>e.classList.contains(c))).join(',');
              const state=(document.querySelector('.cn-state')||{}).textContent||'';
              const sEl=document.querySelector('.cn-card[data-cn-card="hotspot"] .cn-ssid span');const sR=sEl&&sEl.getBoundingClientRect();const sCard=sEl&&sEl.closest('.cn-card').getBoundingClientRect();
              const ssidRow={text:sEl?sEl.textContent:'',clip:!!(sEl&&(sEl.scrollWidth>sEl.clientWidth+1||sR.right>sCard.right+1||sR.bottom>sCard.bottom+1)),hint:(document.querySelector('.cn-card[data-cn-card="hotspot"] .t > .cn-tl small')||{}).textContent||''};
              return {use,relay,cols,wdsec,setlink,wage,ssidRow,bridge,later,nas,fq,fyes,fstep,adds,steps,stepOn,prices,addBtn,dup,order,state:state.trim(),share,feeV,profs,ssid,createBtn,host,blur,inet:net?net.textContent.trim():'',mode:mode?mode.textContent.trim():'',gw:gw?gw.textContent.trim():'',roles,sheetOut,wfirst,pass,qr,buildOut,scrollH:c.scrollHeight,clientH:c.clientHeight,wide,bottom:Math.round(bottom),navTop:Math.round(navTop),doc:document.documentElement.scrollWidth,vw:innerWidth}}""")
            earn0 = mode.replace("-dark", "") in ("earn", "addc", "price", "mac", "earn-alone", "setc")   # Earn and Settings > Connection may scroll
            ok = (earn0 or (m["scrollH"] <= m["clientH"] + 1 and m["bottom"] <= m["navTop"] + 1)) and not m["wide"] and m["doc"] <= m["vw"] and not m["buildOut"] and not m["sheetOut"]
            base = mode.replace("-dark", "")
            base, create = ("alone", True) if base == "create" else (base, False)
            ok = ok and (m["host"] != "android" or m["blur"] in ("none", ""))   # Android: no backdrop blur on the cards (grey box)
            # Home = only Connect (the button, the gear); the tab Earn = «Share your connection» (owner 12.12. 08:58)
            d = m["dup"]
            earn = base in ("earn", "addc", "price", "mac", "earn-alone", "setc")
            ok = ok and d["modes"] == 0 and d["roles"] == 0 and d["ways"] == 0
            if not earn:   # no shield / globe / dot in the header on Home only (other tabs keep them)
                ok = ok and d["icons"] == 0 and d["go"] == 1 and d["adv"] == 1 and m["order"] == "cn-top" and d["gwsw"] == 0 and m["share"] == []
                ok = ok and (m["state"].startswith("Connected · 3 peers") if base not in ("alone", "seen", "out") else not m["state"].startswith("Connected"))
                if base == "out":
                    ok = ok and m["state"].startswith("Not connected")
            elif base == "earn-alone":   # Earn before connecting: the hero, the switch and a line to connect on Home first; no cards
                ok = ok and d["go"] == 0 and m["order"] == "cn-earnhero,cn-share" and m["later"] == 1 and m["addBtn"] == 0 and m["share"] == [] and m["bridge"] == 0 and m["wdsec"] == 0 and m["setlink"] == 1
            elif base == "earn":   # Earn = earnings, ONE switch, ONE wage slider, nothing else (owner 14.12. 16:25/16:33)
                ok = ok and d["go"] == 0 and m["order"] == "cn-earnhero,cn-share" and d["gwsw"] == 0 and m["bridge"] == 0 and m["share"] == [] and m["addBtn"] == 0 and m["wdsec"] == 0 and m["wage"] == 1 and m["setlink"] == 1 and m["prices"] == []
            else:
                # Settings > Connection: «Internet over BYTE» (receive) first, then «Share your connection» with the choice and the
                # cards (owner 12.12. 08:19): the hotspot first, then the explicit relay way Bluetooth; Sound only behind «Add connection»
                mac = base == "mac"   # no hotspot mode: no hotspot card, the hotspot greyed in «Add connection»
                ok = ok and d["go"] == 0 and m["order"] == "cn-wdsec,cn-ways-sec" and d["gwsw"] == 0 and m["bridge"] == 2 and m["share"] == ["Hotspot", "Wi-Fi", "Phone call", "Cable", "Sound", "Bluetooth", "USB", "Internet"] and m["addBtn"] == 0 and m["wage"] == 0 and m["wdsec"] == 1
                ok = ok and m["prices"] == (["1:1"] * 6 if mac else ["105 %", "1:1", "1:1", "1:1", "1:1", "1:1", "1:1"])   # wage per connection (behind «More»: the shots set byte.earn.expert); mac: the greyed hotspot has no price
                ok = ok and m["use"] == {"hotspot": True, "wifi": True, "lan": False, "sound": True, "bluetooth": True, "esp32": True, "internet": True} and m["relay"] == 8 and m["cols"] == ["Use", "Relay"]   # 0.37: one list, Use + Relay per row
                if not mac:   # hotspot on: the Wi-Fi name complete on its own line, never cut, the hint without it (owner 12.12. 13:34)
                    ok = ok and m["ssidRow"]["text"] == "BYTE-Mesh-C937" and not m["ssidRow"]["clip"] and m["ssidRow"]["hint"] == "Your network · others join and route through you · you earn"
            if base == "mac":
                ok = ok and m["nas"] == [] and m["adds"] == ["usb"]   # the hotspot is a greyed card now (fixed ways, owner 10:27)
            if base == "addc":   # Add connection: the ways of this device without a card
                ok = ok and m["adds"] == ["usb"]   # Add connection: only special ways (USB/ESP32 here)
            if base == "first":   # first start (owner 08:41): one question, Yes and 1 % chosen
                ok = ok and m["fq"] == "Pass data on and earn BYTE?" and m["fyes"] and m["fstep"] == "100"   # 0.25: the wage slider at 100 % = 1:1
            if base == "price":   # price of the hotspot: round steps only in BYTE, its own 5 % chosen
                ok = ok and m["steps"] == 7 and m["stepOn"] == "105 %"
            if base == "adv":   # Advanced: With internet / Fully offline once, the gateway line, Host + Relay
                ok = ok and m["roles"] == ["Host", "Relay"] and m["inet"] == "This device: Wi-Fi" and m["mode"] == "With internet" and m["gw"] == "Internet gateway: Ultrabook over Bluetooth"
            if base == "wifi":
                ok = ok and m["wfirst"] == "BYTE-Mesh-C937|BYTE-Ultrabook" and m["pass"]
            if base == "host":
                ok = ok and m["qr"] >= 1
            if base == "share":   # gateway fee sheet: fee slider default 1 % on top, Fastest / Cheapest (owner 23:17)
                ok = ok and m["feeV"] == 1 and m["profs"] == 2
            if create:
                ok = ok and m["ssid"] == "BYTE-PC" and m["createBtn"]
            bad += not ok
            print("OK    " if ok else "FAIL  ", tag, w, h, mode, json.dumps(m))
            pg.screenshot(path=str(out / f"{tag}_{w}x{h}_{mode}.png"))
        c.close()
    b.close()
sys.exit(1 if bad else 0)
