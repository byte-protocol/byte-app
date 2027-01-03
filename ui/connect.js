// BYTE app · Home = the one page to connect (since 0.6 Home and Connect are one page, one tab, one Connect button).
// Fits one screen without scrolling (phone, Phone B, desktop), two stages:
// owner 11.12. 19:21/19:23: two parts. (1) Connect to devices (BYTE network, free, direct): one round button per direct way
// (Wi-Fi/LAN, hotspot, Bluetooth, sound, USB/ESP32, stick; tap = BYTE may use it to search and connect), under it
//     "Connected with": the devices as small chips with way and real status (connected · ms / last seen X ago). No call button:
//     a connected or relaying device is no contact (calls only with confirmed contacts, own area).
// (2) Relay: ONE switch, «Relay data for others and earn from it: calls, messages, internet» (any data over several hops,
//     paid per relay, default 1:1 + 0 % or free, ui/price.js), for whom it relays right now. No relay-way choice on the page (node relay_ways stays
//     in the API, byte-mesh docs/RELAY-WAYS.md); the hotspot is only a way to connect, never under Relay.
// owner 11.12. 19:56: on top ONE big switch «Connect · all ways automatically» (default on: BYTE picks the way that reaches
// the other side); the single ways stay on this page as small switches with status. owner 19:45: the hotspot button is
// THIS device's own hotspot (it opens one so others can join), on/off with its own status; the Wi-Fi it is on is Wi-Fi.
// Details only on a tap, in a sheet over the page: a device, "You" (earnings, internet, self-test, hotspot QR, Advanced), the ways,
// Wi-Fi (networks nearby), the own hotspot.
// Connect = join as a node if relaying was off, then try every allowed way at once (look around, hotspot search, chat neighbours)
// and connect by itself to the best nodes. The old pages (Settings > Connection, Devices, Nearby) stay reachable as "Advanced".
// owner 11.12. 21:19-21:51 (0.6 evening): the normal internet only SMALL on top («Internet: via Wi-Fi» / «No internet») with the
// switch «Share my internet» next to it (gateway; the own internet is never used for oneself in BYTE, only passed on). In the hero
// the clear choice «With internet / Fully offline» (node internet_transport) and whether a gateway is in reach («Gateway: PC over
// Bluetooth» / «No gateway in reach»); «Internet» is also one more small way switch under the ways (same value). The relay part is
// now «Roles», exactly three (owner 22:24), each with an icon and one sentence: Host = offer own web sites and files (like a web
// host, e.g. gartenwelt.byte; tap = Hosting page), Relay = data of others runs on through me, Share internet = gateway. The hotspot
// is only a way, NO role: tapping the hotspot way opens its sheet (name BYTE-…, open without password or the system password +
// note, QR, «Get BYTE here»).
// Tapping Wi-Fi opens a sheet: its switch on top, Wi-Fi networks nearby (BYTE hotspots first), tap = join, a password only for a
// secured non-BYTE network. Unselected way icons have a clear rim and full-colour icon (light theme, 21:19). On Android the
// cards of this page have no backdrop blur (the WebView drew a grey box in the top left of «Connect to devices», 21:48).
// Node fields (all optional, an older node lacks them): /status internet {up, via}, internet_transport, gateway {reachable, name,
// via}, exit {active, price}; POST /settings {internet_transport}, POST /exit {on}; /hotspot own {on, byte, ssid, can, share,
// open, passphrase, qr, note}, POST /hotspot {share, ssid}; GET /wifi/scan, POST /wifi/join {ssid, passphrase}.
// owner 12.12. 00:11 («doppelt gemoppelt», he barely understood the page): every function exactly ONCE, in this order:
// (1) the big round Connect button with its status (the circle is the switch, no second switch), (2) Internet once: With
// internet / Fully offline + «Internet gateway: …» / «No internet gateway in reach», this device's own internet small in the
// card head (the old internet bar with «Share my internet» is gone, sharing is the role Share internet), (3) Connect to devices
// (no Internet ball any more), (4) the three roles. The header shows no shield / globe / dot on Home (app.js header()).
// Runs after nearby.js (uses $, ic, esc, I, PAGES, AFTER, S, draw, go, toast, meshRaw, Core, Chat, HM, NB, Ways, Hub, Connection, deviceIcon).
// The pure parts (CNX) have no DOM and are tested with node: node tools/connect_test.js
"use strict";

// ---- Pure parts: ways -> tiles, found devices, hotspot status, whom to connect to -------------------------------
const CNX = {
  // One tile per way; ids = the route ids of the device that belong to it (sound + ultrasound are one tile, USB + ESP32 too)
  TILES: [
    { id: "internet", ids: ["internet"], label: "Internet", icon: "mesh", group: "net" },
    { id: "mobile", ids: ["mobile", "cellular"], label: "Mobile", icon: "wp_signal", group: "net" },
    { id: "sms", ids: ["sms", "phone"], label: "SMS", icon: "chat", group: "net" },
    { id: "wifi", ids: ["wifi"], label: "Wi-Fi", icon: "wp_wifi", group: "direct" },
    { id: "lan", ids: ["lan"], label: "Cable", icon: "wp_network", group: "direct" },
    { id: "hotspot", ids: [], label: "Hotspot", icon: "cn_hotspot", group: "direct" },
    { id: "bluetooth", ids: ["bluetooth"], label: "Bluetooth", icon: "bluetooth", group: "direct" },
    { id: "sound", ids: ["sound", "ultrasound"], label: "Sound", icon: "mic", group: "direct" },
    { id: "call", ids: ["call"], label: "Phone call", icon: "call", group: "direct" },   // BYTE over a voice call (ui/phone-call.js)
    { id: "usb", ids: ["usb", "esp32"], label: "USB", icon: "wp_usb", group: "direct" },
    { id: "radio", ids: ["radio"], label: "Radio", icon: "rt_radio", group: "direct" },
    { id: "stick", ids: [], label: "USB stick", icon: "wp_usb", group: "direct" },
  ],
  ICON: { wifi: "wp_wifi", network: "wp_network", signal: "wp_signal", usb: "wp_usb", bluetooth: "bluetooth", mic: "mic" },
  GROUPS: [["net", "Internet & mobile"], ["direct", "Direct to devices"]],
  // Ways the device answers with, by the link kind of the node (wifi/lan share the kind "wifi")
  WAY_OF: { wifi: "wifi", lan: "lan", bluetooth: "bluetooth", sound: "sound", ultrasound: "sound", nearby: "sound", radio: "radio", esp32: "usb", usb: "usb", mobile: "mobile", internet: "internet", hotspot: "hotspot", direct: "wifi", call: "call" },
  WAY_TITLE: { wifi: "Wi-Fi", lan: "Cable", bluetooth: "Bluetooth", sound: "Sound", radio: "Radio", usb: "USB", mobile: "Mobile data", internet: "Internet", hotspot: "Hotspot", sms: "SMS", call: "Phone call" },

  // Why a way cannot work right now, in plain words with what to do (shown instead of a bare "off")
  OFF_WHY: {
    lan: "No network cable plugged in", wifi: "Wi-Fi is off · tap to open settings", bluetooth: "Bluetooth is off · tap to open settings",
    mobile: "No mobile data right now · check SIM or settings", internet: "No internet right now", sound: "No speaker or microphone found",
    usb: "Nothing plugged in · connect a BYTE board by USB", radio: "No radio module plugged in",
  },
  // Ways whose fix is a switch in the system settings: a tap there opens them (a missing cable needs a hand, not a setting)
  SETTINGS_FIX: ["wifi", "bluetooth", "mobile"],
  // Sound and ultrasound are one way (owner 15.12.2026 13:52: Sound off, the phones whistled on, because «ultrasound» was
  // still on and the sound search counts both): it is on only while every route of it this device has is on, off wins;
  // its switches always set both together (paths.js Ways.toggle). Default off, only an explicit tap on Sound starts it.
  SOUND_IDS: ["sound", "ultrasound"],
  soundOn(paths) {
    const ps = (paths || []).filter((p) => p && this.SOUND_IDS.includes(p.id) && p.present !== false);
    return ps.length > 0 && ps.every((p) => p.allowed);
  },

  // Internet / Mobile data while no device is linked over it: what the node's internet way (p2p of /api/status) can do now.
  // Two devices behind mobile carriers only meet at a BYTE node that is reachable from the internet (a meeting point); the
  // line says so plainly instead of searching forever.
  // Start nodes over Tor (0.171, byte-mesh docs/START-NODES.md): a device with no link yet dials the published .onion start
  // nodes through Tor; the line says whether Tor is there (Orbot on Android, the tor daemon or Tor Browser on a computer).
  startNodeLine(tor, startPeers, links) {
    const peers = Array.isArray(startPeers) ? startPeers : [];
    if (!peers.length) return null;
    const onion = (links || []).find((l) => l && l.open !== false && /\.onion(:\d+)?$/i.test(String(l.address || "")));
    if (onion) return { state: "on", line: `On · linked to a start node over Tor${onion.name ? " (" + onion.name + ")" : ""}` };
    if (tor && tor.own && !tor.available) return { state: "wait", line: "On · Tor is starting, then the start nodes are dialed" };
    if (tor && tor.available) return { state: "wait", line: `On · Tor found (${tor.socks}) · dialing ${peers.length} start node${peers.length === 1 ? "" : "s"}` };
    return { state: "wait", line: "On · the start nodes need Tor: start Orbot (Android) or the tor daemon / Tor Browser (computer)" };
  },
  inetWayLine(p, tor, startPeers, links) {
    if (!p || p.on === false) return { state: "warn", line: "On · the node makes no internet links (\u00abNever use the internet\u00bb is set)" };
    // A live link over the internet already (not the onion start node, that one names itself below): connected, no Tor or
    // meeting-point advice. Phone D (phone B) 1.1.2027 14:47 was linked over the internet, yet its Mobile row said «the start
    // nodes need Tor: start Orbot …»: internet links count for the tile «internet», a phone only has «Mobile» (task 8c04)
    const live = (links || []).filter((l) => l && l.open !== false && (l.kind === "internet" || l.way === "internet") && !/\.onion(:\d+)?$/i.test(String(l.address || "")));
    if (live.length) return { state: "on", line: `Connected over the internet · ${live.length} ${live.length === 1 ? "device" : "devices"}` };
    const sn = this.startNodeLine(tor, startPeers, links);
    if (sn && (sn.state === "on" || !(p.meet || []).length)) return sn;   // a start node is the first meeting place; meeting points come after a link
    const meets = (p.meet || []).length, answering = Object.keys(p.meet_ok || {}).length;
    if (!meets) return { state: "wait", line: "On · no meeting point yet: devices meet at a BYTE node that is reachable from the internet" };
    if (!answering) return { state: "wait", line: `On · ${meets} meeting point${meets === 1 ? "" : "s"} known, none answering yet` };
    if (p.nat === "hard") return { state: "wait", line: "On · the mobile network blocks direct links, data goes through the meeting point" };
    return { state: "wait", line: "On · looking for BYTE devices over the internet" };
  },
  // paths: Ways.z.paths · hot: Hotspot.z (or null) · ctx: { searching, connectedWays: Set of tile ids with a connected device, online, p2p }
  // Returns [{id, label, icon, group, state: on|wait|warn|off|na, line, ids}] – only ways the device has (present), hotspot only when its API answers
  tiles(paths, hot, ctx = {}) {
    const list = (paths || []).filter((p) => p && p.present === true);
    const used = new Set(), out = [];
    const known = new Set(this.TILES.flatMap((t) => t.ids));
    for (const t of this.TILES) {
      if (t.id === "hotspot") { if (hot) out.push(this.hotspotTile(t, hot)); continue; }
      if (t.id === "stick") { if (ctx.stick) out.push(this.stickTile(t, ctx.stick)); continue; }
      // Phone call: the node's way (/api/phone, ui/phone-call.js PCX.tile), shown on every device the node answers for
      if (t.id === "call") { const pt = ctx.phone && typeof PCX !== "undefined" ? PCX.tile(ctx.phone) : null; if (pt) out.push(pt); continue; }
      const ps = list.filter((p) => t.ids.includes(p.id));
      if (!ps.length) continue;
      ps.forEach((p) => used.add(p.id));
      out.push(this.wayTile(t, ps, ctx));
    }
    // Routes this app does not know yet (a new build of the device): still shown, with their own title and icon
    for (const p of list) {
      if (used.has(p.id) || known.has(p.id) || p.id === "hotspot") continue;
      out.push(this.wayTile({ id: p.id, ids: [p.id], label: p.title || p.id, icon: this.ICON[p.icon] || "mesh", group: "direct" }, [p], ctx));
    }
    return out;
  },
  wayTile(t, ps, ctx) {
    const allowed = t.id === "sound" ? this.soundOn(ps) : ps.some((p) => p.allowed), deviceOn = ps.some((p) => p.device_on);
    const network = ["wifi", "lan", "mobile", "internet"].includes(t.id);   // for these "on at the device" means: connected to that network
    let state, line;
    const off = !deviceOn && t.id !== "sms" && !(t.id === "internet" && ctx.online);
    if (off) { state = allowed ? "warn" : "off"; line = this.OFF_WHY[t.id] || "Not ready on this device"; }
    else if (!allowed) { state = "off"; line = t.id === "internet" ? "Online · tap to let BYTE use it" : "Off · tap to let BYTE use it"; }
    // Colours only from the real node state (owner 22:04): green = a live link over this way (with the number of devices),
    // yellow = switched on and looking, grey = off, red/warn = a fault. "Switched on" alone is never green.
    else if (ctx.connectedWays && ctx.connectedWays.has(t.id)) { const n = (ctx.wayCounts && ctx.wayCounts.get(t.id)) || 1; state = "on"; line = `Connected · ${n} ${n === 1 ? "device" : "devices"}`; }
    else if (t.id === "internet" && ctx.online) { state = "on"; line = "Connected"; }
    // The node or the Android shell says itself how a way stands (Bluetooth LE: "Looking for BYTE devices over Bluetooth · none found yet")
    else if (ps.find((p) => p.line)) { const p = ps.find((x) => x.line); state = p.line_state || "wait"; line = p.line; }
    else if (t.id === "bluetooth" && ctx.ble && ctx.ble.line) { state = (ctx.ble.phones || []).some((x) => x.ok_s != null && x.ok_s < 60) ? "on" : ctx.ble.running ? "wait" : "warn"; line = this.plainBle(ctx.ble.line); }   // heard is not linked: green only after a greeting
    // Sound: the sound search (sound-search.js) listens in every band and calls now and then; it says itself what really works here
    else if (t.id === "sound") { const ss = ctx.sound || (typeof window !== "undefined" && window.SoundSearch && window.SoundSearch.status()); state = ss && ss.on ? ss.state : "wait"; line = ss && ss.on ? ss.line : "Starting the sound search …"; }
    // Internet and mobile data: the node's internet way says itself what is possible right now (meeting points, kind of
    // NAT; /api/status p2p, docs/INTERNET-P2P.md) instead of a bare «Searching» (owner 21.12.2026 18:35)
    else if ((t.id === "mobile" || t.id === "internet") && ctx.p2p) { const r = this.inetWayLine(ctx.p2p, ctx.tor, ctx.startPeers, ctx.links); state = r.state; line = r.line; }
    else if (ctx.searching) { state = "wait"; line = "Searching"; }
    else { state = "wait"; line = network ? "On · no BYTE device over this way yet" : "On · looking, no BYTE device yet"; }
    return { id: t.id, label: t.label, icon: t.icon, group: t.group, ids: ps.map((p) => p.id), state, line, allowed };
  },
  // The node's Bluetooth LE line without its library name: «(no bleak on this device)» said nothing to the owner (the laptop,
  // task 909d, G8); the technical note stays in expert mode
  plainBle(line) {
    const s = String(line || "");
    if (typeof Hub !== "undefined" && Hub.expert()) return s;
    return s.replace(/\s*\(no bleak on this device\)/i, " · this computer has no Bluetooth LE support for BYTE").replace(/\s*\((?:BYTE_BLE_AUTO=0|not in tests)\)/i, "");
  },
  hotspotTile(t, h) {
    const st = this.ownHotspot(h);
    return { id: "hotspot", label: t.label, icon: t.icon, group: t.group, ids: [], state: st.state, line: st.line, allowed: st.on, hotspot: true, ssid: st.ssid || "", byte: !!st.byte };
  },
  // The hotspot button = THIS device's own hotspot (others join it), never the Wi-Fi it is on (that is Wi-Fi).
  // Node: h.own {on, byte, ssid, can, share}; Android shell without "own": hosting = on.
  ownHotspot(h) {
    if (!h) return { state: "na", on: false, line: "" };
    const o = h.own || { on: h.role === "hosting", byte: h.role === "hosting", ssid: h.host_ssid, can: h.present !== false && h.host_class !== "none" };
    // locked by the owner on this device (node hotspot.json "lock", owner 15.12.2026: PC = Hotspot-24, Laptop never joins):
    // the switch says why instead of staying silent (a tap answers with the same reason)
    const lock = o.locked || h.locked;
    // h.why (node 15.12.2026): what the Wi-Fi chip itself cannot do (no hotspot at all, or not next to the Wi-Fi it is on)
    // the row carries one short sentence; the owner's whole reason (hotspot.json, written for the owner) stands in the
    // sheet and in the toast of a tap (`why`): the long text was cut on the PC and the laptop (task 4c8f, P9/M14)
    if (lock) return { state: "locked", on: !!o.on, byte: !!o.byte, ssid: o.ssid || "", locked: lock, line: "Locked by the owner on this device · tap for the reason",
      why: `Locked on this device: ${lock}` + (h.why && !o.on && h.parallel !== true ? ` · ${h.why}` : "") };
    if (o.on) return { state: "on", on: true, byte: !!o.byte, ssid: o.ssid || "", line: o.byte ? `Open as ${o.ssid || "BYTE hotspot"} · others join here` : `Open as ${o.ssid} · this device's own hotspot` };
    if (h.present === false || !o.can) return { state: "na", on: false, line: h.why || ("This device cannot open its own hotspot" + (h.reason ? ` · ${h.reason}` : "")) };
    // switched on, but opening it would cost the Wi-Fi this device is on: it stays on the Wi-Fi and says why (never sacrificed)
    if (o.share && o.blocked) return { state: "na", on: false, share: true, blocked: true, line: o.line || h.reason || "" };
    if (o.share) return { state: "wait", on: false, share: true, line: o.line && o.line !== "Closed" ? o.line : "Opening your own hotspot …" };
    return { state: "off", on: false, line: "Closed · tap to open your own hotspot for others" };
  },
  // USB stick way (node /stick, docs/SNEAKERNET.md in byte-mesh): messages carried on a stick, no network. The node writes the line.
  stickTile(t, k) {
    const state = !k.on ? "off" : k.present ? "on" : "warn";
    return { id: "stick", label: t.label, icon: t.icon, group: t.group, ids: [], state, line: k.line || (k.present ? "USB stick ready" : "No USB stick plugged in"), allowed: !!k.on, stick: true };
  },
  // One short status line from the role of the hotspot (fixed contract of /hotspot and BYTEHost.hotspot())
  hotspotState(h) {
    if (!h) return { state: "na", line: "" };
    const name = h.ssid || h.host_ssid || "BYTE-Mesh";
    if (h.present === false || h.role === "unavailable") return { state: "na", line: "Not possible on this device" + (h.reason ? ` · ${h.reason}` : "") };
    if (!h.enabled || h.role === "off") return { state: "off", line: "Off" };
    switch (h.role) {
      case "searching": return { state: "wait", line: h.host_class === "none" ? "Cannot open a hotspot here · joins a BYTE hotspot nearby instead" : "Looking for a BYTE hotspot" };
      case "waiting": return { state: "wait", line: h.wait_s > 0 ? `Opening one in ${Math.round(h.wait_s)} s` : "Opening one now" };
      case "joined": return { state: "on", line: `Joined ${h.ssid || name}` };
      case "hosting": return { state: "on", line: `Sharing ${h.host_ssid || name}` };
      case "staying": return { state: "on", line: h.ssid ? `On ${h.ssid} with BYTE devices` : "On a Wi-Fi with BYTE devices" };
      default: return { state: "wait", line: "Looking for a BYTE hotspot" };
    }
  },

  // Everyone found, merged by name: nodes of the scan (can be connected / disconnected), chat neighbours, open mesh links
  // nodes: NB.z.nodes · chat: S.chatNearby [{adr,name,node,route}] · links: S.mesh.links [{to,kind,kbit,rtt_ms}]
  // gone: S.mesh.gone [{to,name,kind,ago}] (link closed: "last seen X ago") · allowed: Set of tile ids BYTE may use (null = all)
  // hasNode: this device runs a node (its links are the connections; the chat apps around add nobody, task cab7)
  // Connected only from what is alive now: a way switched off never counts, a silent neighbour shows when it was last seen.
  devices(nodes, chat, links, gone, allowed, hasNode) {
    const out = [], byName = new Map(), byId = new Map();
    const ok = (w) => !allowed || !w || allowed.has(w);
    const add = (d) => { out.push(d); if (d.name) byName.set(d.name.toLowerCase(), d); if (d.id) byId.set(d.id, d); };
    for (const n of nodes || []) {
      if (n.muted) continue;
      const w = this.WAY_OF[n.via || n.way] || n.via || n.way || "";
      const lastSeen = !n.connected && typeof n.last_seen === "number" ? n.last_seen : null;
      if (!n.connected && !ok(w) && lastSeen == null) continue;   // only found over a way that is off now
      add({ key: n.key, id: n.id || null, name: n.name || "BYTE device", way: w, wayTitle: n.way_title || "", bars: n.connected || ok(w) ? n.bars || 0 : 0, connected: !!n.connected, score: n.score || 0, rtt: n.rtt_ms || null, canLink: !!n.key, lastSeen });
    }
    // Chat neighbours answered within the last seconds: reachable directly, so they count as connected
    // The node knows devices (found or linked): a chat neighbour without a node id is the app beside one of those nodes under
    // its own name (Phone C «BYTE-E68B» = node «BYTE-Oak34», Phone B «Ambio-4ae7» = «BYTE-Coral7E»), or a second app on this very
    // device; it adds no device. The PC counted 10 for 6 devices (owner 15.12.2026 17:11, task d323).
    // Phone C 15.12. 18:35 (task cab7): between two links the node knew nobody for a moment and the chat apps around
    // (Phone B «Ambio-4ae7», Phone A «BYTE-0A11», Phone A «BYTE-5D09») counted instead: 1, 3, 4, 1 devices within seconds. With a
    // node on this device only its links are connections.
    const nodeKnows = hasNode || (nodes || []).some((n) => n && !n.muted) || (links || []).some((l) => l && (l.to || l.name));
    for (const c of chat || []) {
      if (!c || !c.name) continue;
      if (!ok(this.WAY_OF[c.route || "wifi"])) continue;   // the chat finds its neighbours over Wi-Fi / cable: off means not reachable
      // one device, one entry: same name, or the chat runs next to a node we already list (its beacon names that node)
      const same = byName.get(c.name.toLowerCase()) || (c.node && out.find((d) => d.id && (String(d.id).startsWith(String(c.node).slice(0, 12)) || String(c.node).startsWith(String(d.id).slice(0, 12)))));
      if (same) { if (c.route) same.chat = true; continue; }
      if (nodeKnows && !c.node) continue;
      add({ key: null, id: c.node || c.adr || null, name: c.name, way: this.WAY_OF[c.route || "wifi"] || c.route || "wifi", wayTitle: "", bars: 3, connected: true, chat: true, score: 0, rtt: null, canLink: false });
    }
    // Open links of the node ({name, kind, rtt_ms, since}; "to" only in some versions): the surest sign of a connection
    for (const l of links || []) {
      if (!l || !(l.to || l.name)) continue;
      const same = (l.name && byName.get(l.name.toLowerCase())) || (l.to && out.find((d) => d.id && (String(d.id).startsWith(l.to) || String(l.to).startsWith(d.id))));
      const way = this.WAY_OF[l.way || l.kind] || l.way || l.kind || "";   // l.way: hotspot / wifi / bluetooth (node 0.6+)
      if (same) { same.connected = true; same.lastSeen = null; if (way) same.way = way; continue; }
      add({ key: null, id: l.to || null, name: l.name || `BYTE node ${String(l.to).slice(0, 6)}`, way, wayTitle: "", bars: this.barsOf(l.rtt_ms), connected: true, score: 0, rtt: l.rtt_ms || null, canLink: false });
    }
    // Link closed (way off, out of range, no sign of life): not connected, "last seen X ago" over the way it last used
    for (const g of gone || []) {
      if (!g || !g.name || g.ago > 3600) continue;
      const way = this.WAY_OF[g.kind] || g.kind || "";
      const same = byName.get(g.name.toLowerCase()) || (g.to && out.find((d) => d.id && String(d.id).startsWith(g.to)));
      if (same) { if (!same.connected && same.lastSeen == null) { same.lastSeen = g.ago; if (way) same.way = way; } continue; }
      add({ key: null, id: g.to || null, name: g.name, way, wayTitle: "", bars: 0, connected: false, score: -1, rtt: null, canLink: false, lastSeen: g.ago });
    }
    // Connected first, then the strongest
    return out.sort((a, b) => (b.connected - a.connected) || (b.score - a.score) || (b.bars - a.bars) || a.name.localeCompare(b.name));
  },
  // How many BYTE devices this one is linked with, never which (no list of who is around, 15.12.2026)
  peerCount(n) { return n ? `${n} BYTE ${n === 1 ? "device" : "devices"} linked · nobody is listed by name` : "Nobody connected yet"; },
  // The Devices sheet behind the Home pill (0.106, task f4c1; owner 23.12.: «when you click on it only garbage appears»): counts
  // and ways, never a stranger's name (owner 15.12.2026 01:26); only the owner's own devices (docs/OWN-DEVICES.md) are named.
  // Quality = the measured round trip of the best link of a way.
  quality(rtt) { return rtt == null ? null : rtt < 120 ? "good" : rtt < 500 ? "ok" : "slow"; },
  peerWays(links) {
    const m = new Map();
    for (const l of links || []) {
      const id = this.WAY_OF[l.way || l.kind] || "wifi";
      const e = m.get(id) || { id, label: this.WAY_TITLE[id] || id, icon: this.wayIcon(id), n: 0, rtt: null, kbit: 0 };
      e.n++; if (l.rtt_ms != null && (e.rtt == null || l.rtt_ms < e.rtt)) e.rtt = Math.round(l.rtt_ms); e.kbit += +l.kbit || 0; m.set(id, e);
    }
    return [...m.values()].map((e) => Object.assign(e, { q: this.quality(e.rtt) })).sort((a, b) => b.n - a.n || a.label.localeCompare(b.label));
  },
  // The numbers of the sheet: direct links, devices in BYTE (the node's topology, this device included), relays passing data
  // on and exits to the internet (status `net` since 0.106; an older node has only the names list `mesh`: relays/exits unknown)
  peerSummary(mesh, direct) {
    const m = mesh || {}, net = m.net || {}, names = Array.isArray(m.mesh) ? m.mesh.length : 0;
    const ways = this.peerWays(m.links), rtts = ways.map((w) => w.rtt).filter((x) => x != null);
    return { direct, total: Math.max(names, net.nodes || 0, direct ? direct + 1 : 0), relays: net.relays != null ? net.relays : null,
      exits: net.exits != null ? net.exits : null, ways, q: rtts.length ? this.quality(Math.min(...rtts)) : null };
  },
  // Own devices for the sheet (node /own: name, os, self, online): this device first, then the ones online
  ownRows(od) {
    const l = od && Array.isArray(od.devices) ? od.devices : [];
    return l.map((d) => ({ name: d.name || "Device", icon: d.os === "android" ? "phone" : "laptop", self: !!d.self, online: !!d.online, chip: d.chip === true ? true : d.chip === false ? false : null }))
      .sort((a, b) => (b.self - a.self) || (b.online - a.online) || a.name.localeCompare(b.name));
  },
  // The build line under the cards in two rows (0.106): «name · v0.106» and «build app/mesh · date»; one row was cut on a
  // 360 px phone («… · 2026-1…»)
  buildRows(name, build) {
    const p = String(build || "").replace(/^Version /, "v").split(" · ");
    const rows = [[name, p[0]].filter(Boolean).join(" · ")];
    if (p.length > 1) rows.push(p.slice(1).join(" · "));
    return rows.filter(Boolean);
  },
  // "just now", "12 s ago", "4 min ago", "2 h ago"
  ago(s) { if (s == null) return ""; s = Math.max(0, Math.round(s)); return s < 5 ? "just now" : s < 60 ? `${s} s ago` : s < 3600 ? `${Math.round(s / 60)} min ago` : `${Math.round(s / 3600)} h ago`; },
  // Line under a device: the way it is reachable over right now, or when it was last seen
  devLine(d) {
    const way = this.WAY_TITLE[d.way] || d.wayTitle || d.way || "";
    if (d.connected) return `Connected over ${way || "BYTE"}${d.rtt ? ` · ${Math.round(d.rtt)} ms` : ""}`;
    if (d.lastSeen != null) return `Disconnected · last seen ${this.ago(d.lastSeen)}${way ? ` over ${way}` : ""}`;
    return way ? `Nearby over ${way}` : "Nearby";
  },
  // Tile ids BYTE may use (from the tiles): a way switched off never shows a device as connected
  // (Wi-Fi off and cable on: a neighbour over Wi-Fi is not connected; only a device without Wi-Fi counts the cable for it)
  allowedTiles(tiles) {
    if (!tiles) return null;
    const a = new Set(tiles.filter((t) => t.allowed).map((t) => t.id));
    if (!tiles.some((t) => t.id === "wifi") && a.has("lan")) a.add("wifi");
    return a;
  },
  barsOf(rtt) { if (!rtt) return 3; return rtt < 30 ? 4 : rtt < 120 ? 3 : rtt < 400 ? 2 : 1; },
  // Whom to connect to by itself: not connected yet, best first (score, then signal), at most `max` connections in total
  pick(nodes, max = 3) {
    const l = (nodes || []).filter((n) => n && n.key && !n.muted);
    const have = l.filter((n) => n.connected).length;
    return l.filter((n) => !n.connected).sort((a, b) => ((b.score || 0) - (a.score || 0)) || ((b.bars || 0) - (a.bars || 0)) || ((a.rtt_ms || 1e9) - (b.rtt_ms || 1e9))).slice(0, Math.max(0, max - have));
  },
  // No connection at all: no mesh link, nobody found nearby, no chat neighbour
  alone(mesh, nb, chat) {
    return !((mesh && (mesh.links || []).length) || (nb && (nb.nodes || []).length) || (chat || []).length);
  },
  BAND_SHORT: { auto: "auto", u19: "19k", u17: "17k", u13: "13k", high: "2k" },
  // Icon of a way (for the device chips)
  wayIcon(w) { const t = this.TILES.find((x) => x.id === w || x.ids.includes(w)); return t ? t.icon : "mesh"; },
  bytes(n) { n = Number(n) || 0; return n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} kB` : `${(n / 1048576).toFixed(1)} MB`; },
  // Relay part: one round button per way this device can relay over (the connect ways without SMS / USB stick), chosen apart
  // from the connect ways. ways = relay ways of the node (null = every way). state: on = chosen and usable, warn = chosen but
  // that way is off for connecting, off = not chosen
  relayTiles(tiles, ways) {
    return (tiles || []).filter((t) => !["sms", "stick"].includes(t.id) && t.state !== "na").map((t) => {
      const chosen = ways == null || ways.includes(t.id), usable = t.allowed && t.state !== "off" && t.line !== this.OFF_WHY[t.id];
      return { id: t.id, label: t.label, icon: t.icon, chosen, state: !chosen ? "off" : usable ? "on" : "warn",
        line: !chosen ? "Not relaying over this way" : usable ? "Others can pass through you here" : "Chosen · this way is off for connecting" };
    });
  },
  // Relay ways after a tap on one (all = every way the node knows): from "every way" the list becomes explicit, all again = null
  // A round switch under «Share your connection» = relay over this way (owner 12.12. 07:12/07:13): on only when the way
  // runs here (the hotspot: this device's own hotspot is open), the relay is on and the way is among its relay ways (null =
  // every way). The hotspot device then relays for its clients and earns (byte-mesh mesh/hub.py). An older node without
  // relay ways: the way switch as before.
  shareOn(t, relay, relaying) {
    if (!t) return false;
    if (!relay) return !!t.allowed;
    return !!t.allowed && relaying !== false && relay.on !== false && (relay.ways == null || relay.ways.includes(t.id));
  },
  // Status line of a connection row (0.37, owner 14.12. 20:54/20:57): what the way does for this device and, when the
  // relay runs over it, that others route through you and you earn. Nothing here says «share»: relaying over Wi-Fi is
  // not sharing the Wi-Fi itself; you use it and others route through you at the same time. The hotspot is the one way
  // where you open the network and others join.
  rowLine(t, on, ssid) {
    if (!t) return "";
    if (t.state === "na") return t.line || "Not on this device";
    const earn = "others route through you · you earn";
    if (t.id === "hotspot" && t.state === "locked") return t.line;
    if (t.id === "hotspot") return on ? (ssid ? `Your network · others join and route through you · you earn` : t.line || `Opening your network · ${earn}`) : "Off · switch Relay on to open your network for others";
    const base = t.line && !/^(Off|Not)\b/.test(t.line) ? t.line : "";
    return on ? `${base || "On"} · ${earn}` : base || "Off";
  },
  // A way stays «connected» for `ms` after the last sign of a link over it (0.37, owner 14.12. 20:55: the Wi-Fi dot in
  // Settings > Connection blinked, because the node reported the neighbour E68B by turns over Wi-Fi and Bluetooth with
  // every scan round, ~20 s). `hold` = Map way -> last time seen; `now` in ms. Returns the same Set, filled up.
  holdWays(set, hold, now, ms = 60000) {
    for (const w of set) hold.set(w, now);
    for (const [w, t] of hold) { if (now - t <= ms) set.add(w); else hold.delete(w); }
    return set;
  },
  relayToggle(all, ways, id) {
    const cur = ways == null ? all.slice() : ways.slice(), i = cur.indexOf(id);
    if (i >= 0) cur.splice(i, 1); else cur.push(id);
    return all.length && all.every((w) => cur.includes(w)) ? null : all.filter((w) => cur.includes(w)).concat(cur.filter((w) => !all.includes(w)));
  },
  // ---- «Share your connection» as cards (owner 12.12. 08:19): the hotspot first and suggested, every other way hidden
  // behind «Add connection» (a list of the ways this device has), one card per connection, each switchable, removable and
  // with its own relay price in BYTE. The word is «connection», never «device». The cards are the ways the owner added
  // (app: byte.cn.cards) plus every way the node relays over by an explicit list (so nothing relays unseen behind a card).
  // Order (owner 14.12. 10:43): Hotspot, Wi-Fi and Phone call first, Bluetooth last
  CARD_WAYS: ["hotspot", "wifi", "call", "lan", "sound", "bluetooth", "usb", "radio"],
  // added: ids the owner added (null = never chosen: the hotspot is the suggested one) · relay: node relay state
  // owner 12.12. 10:27: the standard ways are ALWAYS cards, one under the other, each with its switch and price: Hotspot,
  // Wi-Fi, Cable, Bluetooth, Sound (FIXED, those this device has; one it cannot use is greyed with the reason). «Add
  // connection» below only for special ones (Phone call, USB/ESP32, radio …), added by the owner or relaying explicitly.
  // 10:29: plus «Phone call» (data as tones through a normal call, the same modem as Sound), always shown: where the
  // node has no phone way yet the card says «coming soon» (CN.cardTiles)
  FIXED: ["hotspot", "wifi", "call", "lan", "sound", "bluetooth"],
  cardIds(tiles, added, relay) {
    const all = new Set((tiles || []).filter((t) => this.CARD_WAYS.includes(t.id)).map((t) => t.id));
    const usable = new Set((tiles || []).filter((t) => t.state !== "na" && all.has(t.id)).map((t) => t.id));
    const explicit = relay && Array.isArray(relay.ways) && relay.on !== false ? relay.ways : [];
    const extra = [...new Set((added || []).concat(explicit))].filter((id) => !this.FIXED.includes(id) && usable.has(id));
    return this.FIXED.filter((id) => all.has(id) || id === "call").concat(extra);
  },
  // «Add connection»: every way of this device that has no card yet, in the fixed order. A way the device has but cannot
  // share (state na, e.g. a Wi-Fi chip without hotspot mode: Laptop Broadcom wl, owner 12.12. 08:42) stays in the list,
  // greyed with its reason, so it never just vanishes.
  addable(tiles, ids) {
    return this.CARD_WAYS.filter((id) => !this.FIXED.includes(id)).map((id) => (tiles || []).find((t) => t.id === id)).filter((t) => t && !ids.includes(t.id));
  },
  // Relay wage of one way in percent of the bytes passed on (node relay.way_wage, else the general relay.wage; a node
  // before 0.76 sends markup/way_markup = 1:1 + m %); a free relay shows 0 %. The sheet per way uses the ONE wage control
  // (wageHtml) since task 909d; the pill grid 50 % … 150 % of 0.13 is gone (owner 12.12. 10:57: one slider with marks).
  wageOfWay(relay, id) {
    if (relay.way_wage_bp) return relay.way_wage_bp[id] != null ? CNX.wageRound(+relay.way_wage_bp[id] / 100) : null;   // node 0.182: basis points
    if (relay.way_wage) return relay.way_wage[id] != null ? CNX.wageRound(+relay.way_wage[id]) : null;
    const wm = relay.way_markup || {};
    return wm[id] != null ? 100 + +wm[id] : null;
  },
  wayPrice(relay, id) {
    if (!relay) return null;
    const own = this.wageOfWay(relay, id), w = own != null ? own : this.wageOf(Object.assign({}, relay, { free: false }));
    const rate = relay.free ? 0 : w;
    return { wage: w, rate, own: own != null, text: relay.free ? "0 %" : this.wageText(w) };   // the pill: the wage, 0 % when free
  },
  // ---- THE RULE SINCE 0.197 (owner 1.1.2027 19:12/19:13, task 0d96, byte-mesh pricing «price:fee»): the receiver gets 100 %, a relay
  // gets ONLY its fee, a percentage of what runs through it (of the bytes; of the amount of a payment), the sender pays it on top.
  // A new device asks 1 %, 0 = Free, at most 100 %. The node says which rule its network follows (status `price_rule`, relay.rule);
  // CNX.fee() reads it: the words below say «Your fee», «1 %» and never «1:1» there. A network before 0.197 keeps the words of its
  // rule (below): «Your relay wage», 100 % = 1:1, up to 200 %.
  fee() { try { const m = typeof S !== "undefined" && S && S.mesh; return !!m && (m.price_rule === "fee" || (m.relay && m.relay.rule === "fee")); } catch (e) { return false; } },
  FEE_MAX: 100,       // «price:fee»: a fee above the data itself is a toll (byte-mesh pricing.FEE_MAX)
  FEE_DEFAULT: 1,     // «price:fee»: the fee of a new device (byte-mesh pricing.FEE_DEFAULT)
  wageMax() { return CNX.fee() ? CNX.FEE_MAX : CNX.WAGE_MAX; },
  // ---- The relay wage as ONE percentage of the bytes passed on (owner 12.12. 10:57, again 14.12. 10:43): 0 = Free, 100 % = 1:1
  // (1 BYTE for every byte), 50 % = half. The node knows `wage` since 0.76 (byte-mesh mesh/pricing.py, task 7bad); the body
  // carries the same price as `markup` too, so a node before 0.76 (only «1:1 + markup») keeps understanding it: there 1-99 %
  // become 1:1, and the app says so (setWage, relay.wage unknown).
  // 0.182 (task ce08, owner 31.12.2026 23:34): steps of 0.01 % («100.05 %»), the body carries `wage_bp` (basis points,
  // 10005 = 100.05 %; node pricing.BP) next to the rounded `wage`, so a node before 0.182 still reads the whole percent.
  // Ceiling 200 % = twice 1:1 (WAGE_MAX; 500 until 0.181, the node took 1100): more than double is a toll, not a wage, and
  // the route choice never picks such a relay while any other is in reach; the gateway fee goes to 100 % on top, the same 200 %.
  WAGE_MAX: 200,
  WAGE_STEP: 0.1,   // one tap on − / +; typed: 0.01
  // held − / +: runs every 100 ms, a tenth of a percent at first, whole percent after 1.2 s, ten percent after 3 s
  holdStep(n) { return n <= 12 ? 0.1 : n <= 30 ? 1 : 10; },
  // a wage in percent with two decimals, 0 to `max` (WAGE_MAX)
  wageRound(v, max, grain, min) { let n = Math.round((parseFloat(v) || 0) * 100) / 100; if (grain >= 1) n = Math.round(n); return Math.max(min || 0, Math.min(max || CNX.wageMax(), isFinite(n) ? n : 0)); },
  // A node that knows only whole percent (before basis points: no `wage_bp` in its status; the PC's 0.183 node, owner 1.1.2027
  // 01:36: every tap gave 101.1, the node kept 101 and the app nagged «Steps finer than 1 %» each time): the field then steps
  // by whole percent and rounds what is typed, says so in one line, and never nags. `coarse(r)` for the relay block, `coarseFee` for the exit.
  coarse(relay) { return !!relay && relay.wage_bp === undefined; },
  coarseFee(mesh) { const e = mesh && mesh.exit; return !!e && typeof e === "object" && e.markup_bp === undefined && e.markup !== undefined; },
  COARSE_LINE: "Whole percent on this node · steps of 0.01 % come with the next node version",
  wageBp(w) { return Math.round(CNX.wageRound(w) * 100); },
  // the number as typed/shown: «100», «100.05», «0.5» (no trailing zeros)
  wageNum(w, max) { return CNX.wageRound(w, max).toFixed(2).replace(/\.?0+$/, ""); },
  // The wage control (0.182; owner 31.12.2026 23:34: a number field with − / + instead of the coarse slider): the number is
  // typed straight into the field (two decimals), − / + step a tenth of a percent and run faster while held (holdStep), the
  // chips Free and 1:1 set the two marks, one line under it says what a byte brings. One HTML, one binding (CN.bindWage), used
  // in the first-run question, on the Relay page, in the sheet per way and (o.fee) for the gateway fee on top.
  wageHtml(id, w, label, o) {
    o = o || {};
    const grain = o.coarse ? 1 : 0.01, max = o.max || CNX.wageMax(), v = CNX.wageRound(w, max, grain), icon = typeof ic === "function" ? ic : () => "";
    // the chips: Free and the mark of the rule (price:fee: «1 % · default»; before 0.197: «1:1»)
    const chips = o.chips || (CNX.fee() && !o.host ? [[0, "block", "Free"], [CNX.FEE_DEFAULT, "cn_earn", "1 % · default"]] : [[0, "block", "Free"], [100, "cn_earn", "1:1"]]);
    const line = o.fee ? CNX.feeLine(v) : o.host ? CNX.hostLine(v) : CNX.wageLine(v);
    return `<div class="cn-field cn-wage ${o.fee ? "cn-fee" : o.host ? "cn-host" : ""}" data-cn-wage="${id}" data-cn-wmax="${max}" data-cn-wgrain="${grain}"><small>${esc(label || (CNX.fee() ? "Your fee" : "Your relay wage"))}</small>
      <div class="cn-wage-row"><button type="button" class="cn-wage-step" data-cn-wstep="-1" aria-label="Less · hold to run" title="Hold to run" ${o.disabled ? "disabled" : ""}>−</button>
        <label class="cn-wage-box"><input class="cn-wage-in" type="number" inputmode="${o.coarse ? "numeric" : "decimal"}" min="0" max="${max}" step="${grain}" value="${CNX.wageNum(v, max)}"${o.id ? ` id="${o.id}"` : ""} aria-label="${esc(o.aria || "Relay wage in percent of the bytes you pass on, two decimals")}" ${o.disabled ? "disabled" : ""}><span class="cn-wage-unit" aria-hidden="true">%</span></label>
        <button type="button" class="cn-wage-step" data-cn-wstep="1" aria-label="More · hold to run" title="Hold to run" ${o.disabled ? "disabled" : ""}>+</button></div>
      ${chips.length ? `<div class="cn-wage-chips">${chips.map(([val, ico, lab]) => `<button type="button" class="chip cn-wage-chip ${v === val ? "on" : ""}" data-cn-wset="${val}" ${o.disabled ? "disabled" : ""}>${icon(ico)}<span>${esc(lab)}</span></button>`).join("")}</div>` : ""}
      <small class="cn-wage-line" data-cn-wline>${esc(line)}</small>${o.coarse ? `<small class="cn-wage-line cn-wage-coarse">${esc(CNX.COARSE_LINE)}</small>` : ""}</div>`;
  },
  // the line under the gateway fee: price:fee = the fee of the bytes, nothing underneath; before 0.197 what sits on top of 1:1; who pays it
  feeLine(m) { return CNX.fee() ? `${CNX.wageNum(m, 100)} % of the bytes · who surfs pays it, nothing else` : `1:1 + ${CNX.wageNum(m, 100)} % on top · who surfs pays it`; },
  // ---- The fee card (draft 1.1.2027, owner 14:09 «users do not read 100.1 % as a fee of 0.1 %»): ONE plain number = the
  // part on top of 1:1 («Your fee +0.1 %», − / + in steps of 0.1, typed 0.01), under it an example with a real amount
  // («For every 1 GB you relay you earn ≈ 1.001 GB»: the network rule pays a relay its whole wage, 1:1 + fee, for every
  // byte, the sender pays it), the ratio as one small side line («1:1 + 0.1 % · 100.1 %»). The same card for the hosting
  // price (o.host: «Visitors pay you …», «You pay visitors …», «Free»; a minus price = the site pays its visitors, which the
  // node does not take yet: the draft shows it, CNX.hostBody refuses it). No box inside the card: the number stands free.
  // The input holds the fee (wage − 100) for the relay and the price itself for hosting (data-cn-woff), CN.bindWage reads it.
  FEE_EXAMPLE_BYTES: 1e9,   // the example relays 1 GB
  HOST_EXAMPLE_VISIT: 200e3, HOST_EXAMPLE_VISITS: 1000,   // a visit fetches 200 kB of pages; the example counts 1,000 visits
  // an amount in byte units with up to four decimals («1.0005 GB», «200 kB», «0 B»): fmtAmount rounds to two, which would
  // hide a fee of 0.1 % in the example; BYTE amounts count in bytes (1 B = 1 BYTE, ui/unit.js)
  exampleAmount(bytes) {
    let v = Math.abs(Number(bytes) || 0), i = 0; const U = ["B", "kB", "MB", "GB", "TB", "PB", "EB"];
    while (v >= 1000 && i < U.length - 1) { v /= 1000; i++; }
    const t = (Math.round(v * 10000) / 10000).toFixed(4).replace(/\.?0+$/, "");   // four places: a fee of 0.05 % reads 1.0005 GB, not 1 GB
    return `${t} ${U[i]}`;
  },
  feeSign(f) { return f > 0 ? "+" : f < 0 ? "−" : "±"; },
  // the relay's example and side line for a wage w (percent of the bytes, 100 = 1:1)
  feeExample(w) {
    w = CNX.wageRound(w);
    if (w <= 0) return "Free · you earn nothing for what runs through you";
    // price:fee (task 0d96): a relay earns only its fee, amount × fee («For every 1 GB you relay you earn 10 MB (1 %)», owner 1.1.2027 21:17);
    // before it, the network paid 1:1 plus the wage, and the example says what that network really pays
    if (CNX.fee()) return `For every ${CNX.exampleAmount(CNX.FEE_EXAMPLE_BYTES)} you relay you earn ${CNX.exampleAmount(CNX.FEE_EXAMPLE_BYTES * w / 100)} (${CNX.wageNum(w)} %)`;
    return `For every ${CNX.exampleAmount(CNX.FEE_EXAMPLE_BYTES)} you relay you earn ≈ ${CNX.exampleAmount(CNX.FEE_EXAMPLE_BYTES * w / 100)}`;
  },
  feeSide(w) {
    w = CNX.wageRound(w); const f = Math.round((w - 100) * 100) / 100;
    if (w <= 0) return "0 % of the bytes · the sender pays the other relays";
    if (CNX.fee()) return `${CNX.wageNum(w)} % of the bytes · the sender pays it on top · whoever serves the data gets 100 %`;   // price:fee
    return `1:1 ${f === 0 ? "" : `${f > 0 ? "+" : "−"} ${CNX.wageNum(Math.abs(f))} % `}· ${CNX.wageNum(w)} % of the bytes · the sender pays it`;
  },
  // hosting: the price in percent of the bytes a visitor fetches (minus = the site pays the visitor, draft only)
  hostExample(w) {
    w = CNX.wageRound(w, CNX.WAGE_MAX, 0, -CNX.WAGE_MAX);
    const per = CNX.HOST_EXAMPLE_VISIT * Math.abs(w) / 100, many = per * CNX.HOST_EXAMPLE_VISITS;
    if (w === 0) return `Free · ${CNX.HOST_EXAMPLE_VISITS.toLocaleString("en")} visits cost you nothing and bring nothing`;
    return `${CNX.HOST_EXAMPLE_VISITS.toLocaleString("en")} visits of ${CNX.exampleAmount(CNX.HOST_EXAMPLE_VISIT)} each: ≈ ${CNX.exampleAmount(many)} ${w > 0 ? "for you" : "paid by you"}`;
  },
  hostMain(w) {
    w = CNX.wageRound(w, CNX.WAGE_MAX, 0, -CNX.WAGE_MAX);
    const per = CNX.exampleAmount(CNX.HOST_EXAMPLE_VISIT * Math.abs(w) / 100);
    return w > 0 ? `Visitors pay you ≈ ${per} per visit` : w < 0 ? `You pay visitors ≈ ${per} per visit` : "Free";
  },
  hostSide(w) {
    w = CNX.wageRound(w, CNX.WAGE_MAX, 0, -CNX.WAGE_MAX);
    if (w === 0) return "0 % of the bytes · relays on the way still charge the visitor";
    const per = (Math.abs(w) / 100).toFixed(4).replace(/\.?0+$/, "");
    return `${per} B for every byte of your pages${w === 100 ? " (1:1)" : ""} · ${CNX.wageNum(Math.abs(w))} % of the bytes${w < 0 ? " · needs a newer node" : ""}`;
  },
  feeCardHtml(id, w, o) {
    o = o || {};
    const host = !!o.host;
    let feeB = false; try { feeB = !host && localStorage.getItem("byte.ia.fee") === "b"; } catch (e) { feeB = false; }   // variant B: the whole wage as the number
    // hosting stops at 0 (Free): a site that pays its visitors is the choice «Visitors get paid» of ui/visitpay.js (task 2b3b)
    const feeRule = !host && CNX.fee();   // price:fee (task 0d96): the number IS the fee, nothing sits underneath
    const grain = o.coarse ? 1 : 0.01, max = o.max || (host ? CNX.WAGE_MAX : CNX.wageMax()), min = 0, off = host || feeB || feeRule ? 0 : 100;
    const v = CNX.wageRound(w, max, grain, min), shown = Math.round((v - off) * 100) / 100, icon = typeof ic === "function" ? ic : () => "";
    const chips = o.chips || (host ? [[50, "cn_earn", "Half"], [100, "cn_earn", "1:1"], [200, "cn_earn", "Double"]]
      : feeRule ? [[0, "block", "Free"], [CNX.FEE_DEFAULT, "cn_earn", "1 % · default"]] : [[0, "block", "Free"], [100, "cn_earn", "1:1 · no fee"]]);
    const main = host ? CNX.hostMain(v) : "", ex = host ? CNX.hostExample(v) : CNX.feeExample(v), side = host ? CNX.hostSide(v) : CNX.feeSide(v);
    const num = CNX.wageNum(Math.abs(shown), max), dis = o.disabled ? "disabled" : "";
    return `<div class="cn-feecard ${host ? "cn-host" : "cn-relayfee"}" data-cn-wage="${id}" data-cn-wmax="${max}" data-cn-wmin="${min}" data-cn-wgrain="${grain}" data-cn-woff="${off}">
      ${host ? `<b class="cn-fee-main" data-cn-wmain>${esc(main)}</b>` : `<small class="cn-fee-label">${feeB ? "Your wage · 100 % = 1:1" : "Your fee"}</small>`}
      <div class="cn-wage-row cn-fee-row"><button type="button" class="cn-wage-step" data-cn-wstep="-1" aria-label="Less · hold to run" title="Hold to run" ${dis}>−</button>
        <label class="cn-fee-big"><span class="cn-fee-sign" data-cn-wsign>${feeB || feeRule ? "" : CNX.feeSign(shown)}</span><input class="cn-wage-in" type="number" inputmode="${o.coarse ? "numeric" : "decimal"}" min="${min - off}" max="${max - off}" step="${grain}" value="${shown < 0 ? "-" : ""}${num}"${o.id ? ` id="${o.id}"` : ""} aria-label="${esc(o.aria || (host ? "What visitors pay in percent of the bytes your pages send, minus = you pay them" : feeRule ? "Your fee in percent of the bytes you pass on, two decimals" : "Your fee on top of 1:1 in percent of the bytes you pass on, two decimals"))}" ${dis}><span class="cn-wage-unit" aria-hidden="true">%</span></label>
        <button type="button" class="cn-wage-step" data-cn-wstep="1" aria-label="More · hold to run" title="Hold to run" ${dis}>+</button></div>
      <b class="cn-fee-example" data-cn-wex>${esc(ex)}</b>
      <small class="cn-wage-line cn-fee-side" data-cn-wline>${esc(side)}</small>
      <div class="cn-wage-chips">${chips.map(([val, ico, lab]) => `<button type="button" class="chip cn-wage-chip ${v === val ? "on" : ""}" data-cn-wset="${val}" ${dis}>${icon(ico)}<span>${esc(lab)}</span></button>`).join("")}</div>
      ${o.coarse ? `<small class="cn-wage-line cn-wage-coarse">${esc(CNX.COARSE_LINE)}</small>` : ""}</div>`;
  },
  // ---- Hosting: what visitors pay per byte of the own pages (0.182, owner 1.1.2027 00:42): the same unit, field and ceiling as
  // the relay wage; node status `host` {wage_bp, wage, free, rate}, 1:1 by default (a visitor pays as many BYTE as the page
  // sends bytes), 0 = free. A negative price (the site pays each visitor) is «Visitors get paid», ui/visitpay.js. Not yet: the site carrying the relay
  // fees at 0 or below, pay once per content hash, the bot guards.
  hostOf(mesh) {
    const h = mesh && mesh.host;
    if (!h) return 100; if (h.free) return 0;
    if (h.wage_bp !== undefined) return CNX.wageRound(+h.wage_bp / 100);
    return h.wage !== undefined ? CNX.wageRound(h.wage) : 100;
  },
  hostKnown(mesh) { return !!(mesh && mesh.host && mesh.host.wage_bp !== undefined); },   // a node of 0.182 takes the setting
  hostBody(w) {
    w = CNX.wageRound(w);
    return { host: w <= 0 ? { free: true } : { free: false, wage_bp: CNX.wageBp(w), wage: Math.round(w) } };
  },
  hostLine(w) {
    w = CNX.wageRound(w);
    if (w <= 0) return "Free · your pages cost a visitor nothing · relays on the way still charge the visitor";
    const per = (w / 100).toFixed(4).replace(/\.?0+$/, "");
    return `${per} B for every byte of your pages a visitor fetches${w === 100 ? " (1:1)" : ""} · the visitor pays it`;
  },
  // The one short line under the slider (0.97, task e4bf; owner 16.12. 11:12: at most one plain sentence about the wage):
  // what one relayed byte brings and who pays it. The sender pays every relay its wage on top of the next hop (byte-mesh
  // test_relay_wage_floor), so a relay never pays anything itself, whatever the wage. Until 0.112 the line said «less than
  // 1:1, never a loss» below 100 %; owner 25.12.2026 12:39 read «never a loss» as a hidden rule one should be able to set
  // («What is this never a loss? Shouldn't one be able to set it?»). There is no such rule: the slider is the whole setting.
  // Live with the slider (CN.bindWage). Amounts read in byte units everywhere (B, kB, MB … owner 16.12.2026 11:05,
  // ui/unit.js): «1 B for every byte», never «1 BYTE» (task 909d)
  wageLine(w) {
    w = CNX.wageRound(w);
    if (w <= 0) return "Free · you ask nothing for what runs through you";
    const per = (w / 100).toFixed(4).replace(/\.?0+$/, "");   // 100.05 % = 1.0005 B for every byte; 1 % = 0.01 B
    if (CNX.fee()) return `${CNX.wageNum(w)} % of everything through you · ${per} B per byte · the sender pays it on top`;
    return `${per} B for every byte through you · the sender pays it`;
  },
  // the wage the node holds: `wage_bp` (0.182, basis points), else `wage` (0.76), else 1:1 + `markup`
  wageOf(relay) {
    if (!relay) return 100; if (relay.free) return 0;
    if (relay.wage_bp !== undefined) return CNX.wageRound(+relay.wage_bp / 100);
    return relay.wage !== undefined ? CNX.wageRound(relay.wage) : CNX.wageRound(100 + Math.max(0, Math.round(+(relay.markup || 0))));
  },
  wageText(w) { w = CNX.wageRound(w); return w <= 0 ? "Free" : w === 100 && !CNX.fee() ? "1:1" : `${CNX.wageNum(w)} %`; },
  // POST /api/settings: the basis points for a node of 0.182, the rounded percent for one of 0.76, the markup for an older one
  wageBody(w) {
    w = CNX.wageRound(w);
    if (w <= 0) return { relay_free: true };
    const whole = Math.round(w);
    return { relay_free: false, wage_bp: CNX.wageBp(w), wage: whole, markup: Math.max(0, whole - 100) };
  },
  wageSentence(w) {
    w = CNX.wageRound(w);
    if (w <= 0) return "Free: you ask nothing for what runs through you.";
    const per = (w / 100).toFixed(4).replace(/\.?0+$/, "");
    // price:fee (task 0d96): the fee of everything, the receiver keeps 100 %
    if (CNX.fee()) return `You get ${CNX.wageNum(w)} % of everything that runs through you: ${per} B per byte, ${CNX.wageNum(w)} % of every payment. The sender pays it on top, the receiver gets 100 %.`;
    // below 1:1 the relay only earns less: the sender pays every relay its wage on top of the next hop (byte-mesh test_relay_wage_floor)
    return `You get ${per} B for every byte that runs through you${w === 100 ? " (1:1)" : ""}. A payment passing through: ${per} B.${w < 100 ? " Below 1:1 you earn less, you never lose BYTE." : ""}`;
  },
  // What this device is a bridge for (owner 12.12. 09:20, words like Tor 09:19): «off», «byte» = relay (messages, files,
  // calls, pages of others in the BYTE network), «inet» = relay and also gateway (the exit to the internet, Share
  // internet). A gateway is always a relay too.
  bridge(relay, share, relaying) {
    const r = relay ? relay.on !== false && relaying !== false : relaying !== false;
    return !r ? "off" : share && share.on ? "inet" : "byte";
  },
  BRIDGE: [["off", "Off", "block", "Nothing runs through you"], ["byte", "BYTE only", "share", "Messages, files, calls and pages of others pass through you, encrypted"],
    ["inet", "BYTE + Internet", "mesh", "Others also reach the internet through you · websites see your address"]],   // owner 14.12. 18:02: say it plainly
  // The relay wage in percent on top of 1:1 (1 BYTE per relayed byte), owner 12.12. 10:27
  pctText(m) { return `${CNX.wageNum(m, 100)} %`; },
  // the one plain sentence under the wage (owner 12.12. 10:12): what the owner really gets, and what a payment passing through
  // costs (a payment is a small packet: one byte per relay, byte-mesh pricing.PAY_UNITS, owner 09:55)
  byteText(rate) { return `${(rate / window.UNIT.per).toFixed(2).replace(/\.?0+$/, "")} BYTE`; },   // a rate is units per byte (the network's unit, task 44bc)
  // "Connected with" shows only real links (connected now, or a closed link: last seen); found-only devices are "nearby".
  // A device heard only over sound, or with a placeholder name ("BYTE 0000", "BYTE 3fa2": a sound beacon, no node behind it yet),
  // is no peer at all until a real link stands (owner 11.12. 18:57: «BYTE 0000 over sound» looked connected on the Laptop).
  ghost(d) { return !d.connected && (d.way === "sound" || /^BYTE( node)? [0-9a-f]{4,6}$/i.test(d.name || "")); },
  split(devs) {
    const real = (devs || []).filter((d) => !this.ghost(d));
    return { linked: real.filter((d) => d.connected || d.lastSeen != null), nearby: real.filter((d) => !d.connected && d.lastSeen == null) };
  },
  connectedWays(devs) { return new Set((devs || []).filter((d) => d.connected && d.way).map((d) => d.way)); },
  wayCounts(devs) { const m = new Map(); for (const d of devs || []) if (d.connected && d.way) m.set(d.way, (m.get(d.way) || 0) + 1); return m; },
  // Folded "Ways" line: which ways BYTE may use right now, e.g. "Wi-Fi, Bluetooth on · 2 off"
  waysLine(tiles) {
    const l = (tiles || []).filter((t) => t.state !== "na");
    if (!l.length) return "No ways found on this device";
    const on = l.filter((t) => t.allowed).map((t) => t.label), off = l.length - on.length;
    if (!on.length) return "All off · tap to switch one on";
    return `${on.join(", ")} on` + (off ? ` · ${off} off` : "");
  },
  // The own device in one line: name, relaying or not, how many ways are on
  ownLine(name, relaying, tiles) {
    const l = (tiles || []).filter((t) => t.state !== "na"), on = l.filter((t) => t.allowed).length;
    return [name || "This device", relaying ? "relaying for others" : "not relaying", l.length ? `${on} of ${l.length} ${l.length === 1 ? "way" : "ways"} on` : ""].filter(Boolean).join(" · ");
  },
  // Unfolded device: the way, signal, delay, chat, short id
  devFacts(d) {
    return [this.WAY_TITLE[d.way] || d.wayTitle || d.way, d.connected || d.bars ? `signal ${d.bars} of 4` : "", d.rtt ? `${Math.round(d.rtt)} ms` : "",
      d.chat ? "chat reachable" : "", d.id ? `id ${String(d.id).slice(0, 8)}` : ""].filter(Boolean).join(" · ") || "No details yet";
  },

  // ---- Internet = one transport among many (owner 11.12. 21:21-21:46) --------------------------------------------
  // The own internet is never used for oneself in BYTE, only passed on (Share my internet = gateway). Node fields
  // (/api/status): internet {up, via: wifi|cable|mobile|null}, internet_transport bool, gateway {reachable, name, via},
  // exit {active, price}. An older node lacks them: the UI falls back to what it knows (online, the "internet" route).
  INET_VIA: { wifi: "Wi-Fi", cable: "cable", lan: "cable", mobile: "mobile data" },
  // Own internet: {up, via, line "Internet: via Wi-Fi" / "No internet"}
  inet(mesh, online) {
    const i = mesh && mesh.internet;
    const up = i && typeof i.up === "boolean" ? i.up : !!online;
    const via = up && i ? this.INET_VIA[i.via] || "" : "";
    return { up, via, line: !up ? "No internet" : via ? `Internet: via ${via}` : "Internet: on" };
  },
  // «Connect to the network: With internet / Fully offline» = node internet_transport. inetPath = the "internet" route
  // of the device (older node: the same choice is that route's switch). known = false: neither is there, no choice shown.
  transport(mesh, inetPath) {
    if (mesh && typeof mesh.internet_transport === "boolean") return { known: true, on: mesh.internet_transport, node: true };
    if (inetPath) return { known: true, on: !!inetPath.allowed, node: false };
    return { known: false, on: true, node: false };
  },
  // "Internet gateway: PC over Bluetooth" / "No internet gateway in reach" (owner 12.12. 00:11: say which gateway);
  // fully offline says so; an older node without gateway = ""
  gatewayLine(mesh, transportOn) {
    if (!transportOn) return "Never use the internet · only nearby devices";
    const g = mesh && mesh.gateway;
    if (!g || typeof g !== "object") return "";
    if (!g.reachable) return "No internet gateway in reach";
    const way = this.WAY_TITLE[g.via] || g.via || "";
    const line = `Internet gateway: ${g.name || "a BYTE device"}${way ? ` over ${way}` : ""}`;
    // the node sees a gateway but the Relays setting cannot be met right now (12.12. 13:40: "in reach" while every
    // page failed): say so here, with the node's reason, instead of a line that looks fine
    if (g.usable === false) return `${line} · not usable right now: ${g.note || "the Relays setting cannot be met (Settings > Privacy)"}`;
    return line;
  },
  // This device's own internet, small in the head of the Internet card: "This device: Wi-Fi" / "This device: no internet"
  ownInet(inet) { return !inet.up ? "This device: no internet" : `This device: ${inet.via || "online"}`; },
  // Share my internet (this device = gateway): node exit.active. known = false without a node (nothing to switch)
  share(mesh) {
    const e = mesh && mesh.exit;
    const GW = typeof PRICE !== "undefined" ? PRICE.GATEWAY : 1;   // ui/price.js: 1 % on top by default
    if (!e || typeof e !== "object") return { known: false, on: false, price: 0, markup: GW };
    // the gateway fee: never free (owner 23:17); an exit still free from the old default shows the default 1 %; a node of
    // 0.182 sends `markup_bp` (basis points, two decimals), an older one the whole percent `markup`
    const raw = e.markup_bp !== undefined ? +e.markup_bp / 100 : e.markup;
    const markup = e.free || raw === undefined ? GW : CNX.wageRound(raw, 100);
    return { known: true, on: !!e.active, price: e.price || 0, markup, label: CNX.fee() ? `${CNX.wageNum(markup, 100)} %` : `1:1 + ${CNX.wageNum(markup, 100)} %` };
  },
  // ---- Roles (owner 22:24, exactly three): Host = offer own web sites and files (like a web host, e.g. gartenwelt.byte),
  // Relay = data of others runs on through me, Share internet = gateway. The hotspot is only a way to connect, NO role. --
  // hot: Hotspot.z · relayOn: bool · share: CNX.share(...) · inet: CNX.inet(...)
  roles(hot, relayOn, share, inet, relayFor = 0) {
    const sites = typeof HO !== "undefined" && HO.sites ? (HO.sites() || []).length : 0;
    const host = { id: "host", label: "Host", icon: "ho_host", on: sites > 0, state: sites ? "on" : "off",
      line: sites ? `${sites} ${sites === 1 ? "site" : "sites"} offered` : "Nothing offered yet",
      why: "Offer your own sites and files, like a web host", eg: "e.g. gartenwelt.byte" };
    const relay = { id: "relay", label: "Relay", icon: "share", on: !!relayOn, state: relayOn ? "on" : "off", line: !relayOn ? "Off" : relayFor ? `For ${relayFor} ${relayFor === 1 ? "device" : "devices"}` : "On · earning",
      why: "Calls, messages, internet of others run on through you; you earn", eg: "to the next device or to a site" };
    const sh = { id: "share", label: "Share internet", icon: "mesh", on: share.on, state: !share.known ? "na" : share.on ? (inet.up ? "on" : "warn") : "off",
      line: !share.known ? "Needs the BYTE node" : share.on ? (inet.up ? `Gateway · fee ${CNX.wageNum(share.markup, 100)} % on top` : "On · no internet now") : "Off",
      why: "Pass your internet on to others as a gateway, for a fee on top", eg: "your own internet is never used for yourself in BYTE" };
    return [host, relay, sh];
  },
  // The own hotspot for the Host sheet: name, open or with password, QR text (own.qr, else a Wi-Fi QR from name + password)
  hostInfo(hot) {
    const o = (hot && hot.own) || {};
    const ssid = o.ssid || (hot && hot.host_ssid) || "";
    const pass = o.passphrase || "";
    const open = !pass && o.open !== false;
    const qr = o.qr || (ssid ? this.wifiQr(ssid, pass) : "");
    return { ssid, pass, open, qr, note: o.note || "", on: !!o.on, can: !!(hot && hot.present !== false && (o.can || o.on)) };
  },
  // ---- «Others join here» (Settings › Ways to connect, owner 21.12.2026 18:26-18:39): while the own hotspot is open, ONE big
  // Wi-Fi QR code the other phone scans with its camera, the plain reason when a password is needed (Android gives an app
  // hotspot a random name and password that no app may change; a «PW:48213977» name carries its password), and the page
  // every guest should open: the node's welcome page (what BYTE is, the app, the internet only through BYTE, never directly).
  // h: Hotspot.z · android: the shell does the hotspot · null while no own hotspot is open.
  // A name that carries its password (node hotspot.PW_NAME, HotspotManager.PW_NAME): «BYTE @name 12345678» / «BYTE 12345678» (0.191,
  // also behind DIRECT- of a Wi-Fi Direct group) and the older «Password:…» (0.150-0.190), «PW:…», «Passwort:…» / «Passwort …», «BYTE pw …»
  PW_NAME: /(?:BYTE(?: @\S+)? |Password: ?|PW: ?|Passwort: ?|Passwort |BYTE pw )(\d{8})(?!\d)/,
  // The name a closed hotspot will open under where a password is a must (0.191): on Android the node's own.p2p_name («DIRECT-BYTE
  // @name 12345678»), elsewhere own.name when it carries a password; null where the hotspot would be open or the owner named it
  nameToCome(h, android) {
    const o = (h && h.own) || {};
    if (o.on) return null;
    const ssid = String(android ? o.p2p_name || "" : o.name || "");
    const m = this.PW_NAME.exec(ssid);
    return m ? { ssid, pass: m[1] } : null;
  },
  hotspotJoin(h, android) {
    if (!h || !h.own || !h.own.on) return null;
    const o = h.own, ssid = String(o.ssid || ""), pass = String(o.passphrase || ""), open = !pass && o.open !== false;
    const qr = o.qr || this.wifiQr(ssid, pass);
    const w = h.welcome && h.welcome.on && h.welcome.url ? h.welcome : null;
    const root = !!h.root, byte = !!o.byte, inName = CNX.PW_NAME.exec(ssid);   // also DIRECT-By-Password:… (Wi-Fi Direct group, no root), older «PW:…»/«Passwort …»/«BYTE pw …»
    let why;
    if (inName) why = `The password is the number at the end of the name: ${inName[1]}. BYTE encrypts everything itself.`;
    else if (open) why = "Open, no password: BYTE encrypts everything itself.";
    else if (android && byte && !root) why = "Android picks this random name and password, no app may change them. The other phone scans the code or types the password.";
    else if (!pass) why = "This hotspot needs a password; it could not be read here.";
    else why = (o.note ? `${o.note} ` : "") + `Join with the password ${pass} or scan the code.`;
    // captive = the node's DNS catches every name; self_opening (0.181) = AND the page answers on port 80 (the systems' probes go
    // there; itself or through a forwarder of the system, 0.182), so it really opens by itself; a node before 0.181 sends no self_opening: captive alone counts then
    const captive = !!(w && w.captive && (w.self_opening === undefined || w.self_opening));
    const held = !!(w && w.captive && w.self_opening === false);
    const page = !w ? "" : captive ? `Whoever joins lands on the BYTE page by itself: what BYTE is, the app, and the internet only through BYTE.`
      : held ? `${w.captive_reason || `Port 80 on ${w.addr || "the hotspot address"} is held by another program, so the page does not open by itself.`} Guests open ${w.url}.`
      : byte || android ? `Then open ${w.url} on the joined phone: the BYTE page with the app. This hotspot gives no internet by itself.`
      : `Then open ${w.url} on the joined phone: the BYTE page with the app. Switch on «BYTE page for whoever joins» below and it opens by itself.`;
    return { ssid, pass, open, qr, why, page, url: w ? w.url : "", captive, root, android: !!android };
  },
  // The portal switch of the device's own hotspot that BYTE does not switch (Windows Mobile Hotspot; owner's decision 31.12.2026
  // 22:04: PCs show the BYTE page to whoever joins, too): null on BYTE's own hotspots (they always carry the portal) and on
  // Android (the app's hotspot is BYTE's). on = the owner's choice (node hotspot.json captive_foreign), running = the node's
  // captive DNS really runs, line = one sentence for the row.
  portalSwitch(h, android) {
    if (!h || !h.own || !h.own.on || h.own.byte || android) return null;
    const on = !!h.own.captive_foreign, w = h.welcome || {}, running = !!w.captive && (w.self_opening === undefined || w.self_opening);
    const line = !on ? "Off · whoever joins opens the BYTE page by its address and keeps the internet of this hotspot"
      : running ? `On · whoever joins without the app lands on the BYTE page by itself${w.forwarding ? "; your linked BYTE devices keep their names" : ""}`
      : w.captive ? `On · the names point here, but ${w.captive_reason || "port 80 is held by another program: the page does not open by itself"}`
      : `On, but not running: ${w.captive_reason || "the captive DNS could not start"}`;
    return { on, running, line, forwarding: !!w.forwarding };
  },
  // The block itself, in Settings › Ways to connect and in the Hotspot sheet on Home (owner 25.12.2026, task 5b74: on phone E
  // he read «AndroidShare_8846» and no password; whoever stands next to the phone reads it from the screen): the Wi-Fi QR,
  // the name, the PASSWORD BIG, the reason in one sentence, and the one step a guest takes next: nothing (the BYTE page
  // opens by itself where the captive portal runs: Linux hostapd, Android with root) or «open this address».
  joinHtml(jn, size) {
    if (!jn || typeof window === "undefined" || !window.qrSvg) return "";
    const pw = jn.open ? `<small>open · no password</small>` : `<small>Password</small><b class="cn-join-pass">${esc(jn.pass || "?")}</b>`;
    const page = !jn.url ? "" : `<div class="cn-qr cn-join-page"><div class="cn-qr-code">${window.qrSvg(jn.url, 110)}</div><div class="t">${jn.captive
      ? `<b>${ic("cn_hotspot")} Whoever joins lands on the BYTE page by itself</b><small>what BYTE is, the app, the internet only through BYTE</small>`
      : `<b>${ic("cn_hotspot")} Then open on the joined phone</b><em class="cn-join-url">${esc(jn.url)}</em><small>the BYTE page with the app · this hotspot gives no internet by itself</small>`}</div></div>`;
    return `<div class="cn-join-qr" aria-label="${esc(`Wi-Fi code for ${jn.ssid}`)}">${window.qrSvg(jn.qr, size || 240)}</div>
          <p class="cn-join-ssid"><small>Wi-Fi</small><b class="cn-ssid-txt">${esc(jn.ssid)}</b>${pw}</p>
          <p class="cn-facts">${esc(jn.why)}</p>${page}`;
  },
  wifiQr(ssid, pass) {
    const e = (s) => String(s).replace(/([\\;,:"])/g, "\\$1");
    return pass ? `WIFI:T:WPA;S:${e(ssid)};P:${e(pass)};;` : `WIFI:T:nopass;S:${e(ssid)};;`;
  },
  // Suggested name for a new own hotspot: BYTE-<device name>, letters, digits and dashes only, at most 32 bytes
  hostName(name) {
    const n = String(name || "").normalize("NFKD").replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 20);
    return n ? (/^byte/i.test(n) ? n : `BYTE-${n}`) : "BYTE-Mesh";
  },
  // Wi-Fi networks nearby (node /api/wifi/scan): BYTE hotspots on top, then the one connected, then by signal;
  // a password is asked only for a secured network that is no BYTE hotspot (BYTE hotspots are open, BYTE encrypts itself)
  wifiList(r) {
    const l = (r && Array.isArray(r.networks) ? r.networks : []).filter((n) => n && n.ssid);
    const seen = new Map();
    for (const n of l) { const k = n.ssid; if (!seen.has(k) || (n.signal || 0) > (seen.get(k).signal || 0)) seen.set(k, n); }
    return [...seen.values()].map((n) => ({ ssid: n.ssid, signal: Number(n.signal) || 0, secure: !!n.secure, byte: !!n.byte || /^BYTE[-_ ]/i.test(n.ssid), connected: !!n.connected }))
      .map((n) => Object.assign(n, { needPass: n.secure && !n.byte, bars: n.signal >= 75 ? 4 : n.signal >= 50 ? 3 : n.signal >= 25 ? 2 : 1 }))
      .sort((a, b) => (b.byte - a.byte) || (b.connected - a.connected) || (b.signal - a.signal) || a.ssid.localeCompare(b.ssid));
  },
};

if (typeof module !== "undefined") module.exports = { CNX };

if (typeof window !== "undefined" && typeof PAGES !== "undefined") {
  Object.assign(I, {
    cn_connect: '<circle cx="5.5" cy="12" r="2.3"/><circle cx="18.5" cy="6" r="2.3"/><circle cx="18.5" cy="18" r="2.3"/><path d="M7.6 11 16.4 7M7.6 13l8.8 4"/>',
    cn_earn: '<ellipse cx="12" cy="6.2" rx="7" ry="2.7"/><path d="M5 6.2v5.4c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7V6.2M5 11.6V17c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7v-5.4"/>',   // Earn: a stack of coins
    cn_hotspot: '<circle cx="12" cy="12" r="1.8" fill="currentColor"/><path d="M8.6 15.4a4.8 4.8 0 0 1 0-6.8M15.4 8.6a4.8 4.8 0 0 1 0 6.8M5.8 18.2a8.8 8.8 0 0 1 0-12.4M18.2 5.8a8.8 8.8 0 0 1 0 12.4"/>',
  });
  // One tab: Home is the Connect page (no own "Connect" entry in the navigation any more)

  // Hotspot: Android asks the shell (BYTEHost.hotspot), the desktop asks the node (/hotspot). Same answer shape on both.
  window.Hotspot = {
    z: null,
    android() { return !!(window.BYTEHost && window.BYTEHost.hotspot); },
    ok(r) { return r && !r.error && typeof r.role === "string" ? r : null; },
    parse(t) { try { return typeof t === "string" ? JSON.parse(t) : t; } catch (e) { return null; } },
    async load() {
      let r = null;
      try { r = this.android() ? this.parse(window.BYTEHost.hotspot()) : await meshRaw("/hotspot"); } catch (e) { /* no hotspot on this device */ }
      this.z = this.ok(r);
      if (this.z && this.android() && this.z.own && this.z.own.on) {   // the node serves the welcome page on the phone's hotspot
        try { const n = await meshRaw("/hotspot"); if (n && n.welcome) this.z.welcome = n.welcome; } catch (e) { /* no node */ }
      }
      return this.z;
    },
    // the owner's lock (node hotspot.json "lock"): every tap says why, nothing is switched
    locked() { const st = CNX.ownHotspot(this.z); if (st.state === "locked") { toast(st.why || st.line); return true; } return false; },
    async set(on) {
      if (this.locked()) return draw(true);
      let r = null;
      try {
        if (this.android()) { r = this.parse(window.BYTEHost.setHotspot(!!on)); if (!this.ok(r)) { await new Promise((k) => setTimeout(k, 400)); r = null; } }
        else r = await meshRaw("/hotspot", { enabled: !!on });
      } catch (e) { toast("Could not switch the hotspot"); }
      if (r && r.error) toast(r.error);
      if (this.ok(r)) this.z = r; else await this.load();
      // Desktop: the route list knows the hotspot too, keep its switch the same
      const p = typeof Ways !== "undefined" && Ways.z && (Ways.z.paths || []).find((x) => x.id === "hotspot");
      if (p && p.allowed !== !!on) await Ways.toggle("hotspot", !!on);
      draw(true);
    },
    // The own hotspot switch. Desktop: node share (open now / keep closed). Android: the shell's hotspot switch.
    // A hotspot that runs under another name (the owner's Windows Mobile Hotspot) is never switched by BYTE.
    async own() {
      if (this.locked()) return draw(true);
      const st = CNX.ownHotspot(this.z);
      if (st.on && !st.byte) return toast("This hotspot is switched in the device's own settings, BYTE leaves it as it is");
      if (st.state === "na") return toast(st.line);
      const want = !(st.on || st.share);   // a hotspot that is still opening: a tap closes it again
      let r = null;
      if (this.android()) {
        // the phone's own hotspot, also while it is on a Wi-Fi (before 0.44 the tap only set «search for BYTE hotspots»,
        // which was on already, and a phone on a Wi-Fi never opened one: the switch stayed off without a word, 15.12.)
        if (!window.BYTEHost.setHotspotShare) return this.set(want);
        try { r = this.parse(window.BYTEHost.setHotspotShare(want)); } catch (e) { r = null; }
        if (this.ok(r)) this.z = r; else await this.load();
        const now = CNX.ownHotspot(this.z);
        if (want && !now.on) toast(now.line || "Opening your own hotspot …");
        return draw(true);
      }
      try { r = await meshRaw("/hotspot", { share: want }); } catch (e) { toast("Could not switch the hotspot"); }
      if (r && r.error) toast(r.error);
      if (this.ok(r)) this.z = r; else await this.load();
      draw(true);
    },
    // Host sheet «Create hotspot»: open the own hotspot under the chosen name (node: POST /hotspot {share, ssid});
    // Android opens the shell's hotspot (its name is the phone's own). Close = share false.
    async create(on, ssid) {
      if (this.locked()) return draw(true);
      const st = CNX.ownHotspot(this.z);
      if (st.on && !st.byte) return toast("This hotspot is switched in the device's own settings, BYTE leaves it as it is");
      if (this.android()) { if (window.BYTEHost.setHotspotShare && !!on !== !!(st.on || st.share)) return this.own(); if (!window.BYTEHost.setHotspotShare) return this.set(!!on); return; }
      let r = null;
      try { r = await meshRaw("/hotspot", on ? (ssid ? { share: true, ssid } : { share: true }) : { share: false }); } catch (e) { /* below */ }
      if (r && r.error) toast(`Hotspot: ${r.error}`); else if (!this.ok(r)) toast("Could not switch the hotspot");
      if (this.ok(r)) this.z = r; else await this.load();
      draw(true);
    },
    // The portal on the device's own hotspot (not BYTE's, e.g. the Windows Mobile Hotspot): node POST /hotspot {captive_foreign}
    async setCaptiveForeign(on) {
      let r = null;
      try { r = await meshRaw("/hotspot", { captive_foreign: !!on }); } catch (e) { /* below */ }
      if (r && r.error) toast(`BYTE page: ${r.error}`); else if (!this.ok(r)) toast("Could not switch the BYTE page for guests");
      if (this.ok(r)) this.z = r; else await this.load();
      draw(true);
    },
    // quiet (the auto-connect every 30 s): scan only, never a permission prompt (owner 30.12.2026: ask where it is used)
    async search(quiet) {
      let r = null;
      const fn = quiet && window.BYTEHost && window.BYTEHost.hotspotScan ? "hotspotScan" : "hotspotSearch";
      try { r = this.android() ? (window.BYTEHost[fn] ? this.parse(window.BYTEHost[fn]()) : null) : await meshRaw("/hotspot/search", {}); } catch (e) { /* next time */ }
      if (this.ok(r)) this.z = r;
    },
  };

  // USB stick: the node finds plugged-in sticks itself; tap = switch on, sync now (stick in) or switch off (no stick)
  window.Stick = {
    z: null,
    async load() { let r = null; try { r = await meshRaw("/stick"); } catch (e) { /* older node without the USB stick way */ } this.z = r && typeof r.line === "string" ? r : null; return this.z; },
    async tap() {
      const k = this.z; let r = null;
      try {
        if (!k || !k.on) r = await meshRaw("/stick", { on: true });
        else if (k.present) { r = await meshRaw("/stick/sync", {}); if (r && r.line) toast(r.line); }
        else r = await meshRaw("/stick", { on: false });
      } catch (e) { toast("USB stick: could not reach the node"); }
      await this.load(); draw(true);
    },
  };

  const CN = window.CN = {
    busy: 0, sig: "", sheet: null,
    paths() { return (typeof Ways !== "undefined" && Ways.z && Ways.z.paths) || []; },
    devices() {
      const paths = this.paths(), tiles = paths.length ? CNX.tiles(paths, null, {}) : null;
      return CNX.devices(NB.z && NB.z.nodes, S.chatNearby, S.mesh && S.mesh.links, S.mesh && S.mesh.gone, CNX.allowedTiles(tiles), !!(S.mesh && Array.isArray(S.mesh.links)));
    },
    searching() { return !!(this.busy || (NB.z && NB.z.on && NB.z.scanning) || (Hotspot.z && ["searching", "waiting"].includes(Hotspot.z.role))); },
    tiles() {
      const devs = this.devices(), cw = CNX.connectedWays(devs);
      // the open links of the node count by their kind too (two Wi-Fi links = Wi-Fi is connected, whatever the scan says),
      // and a way holds its «connected» for a minute (no blinking dot when a neighbour is reported by turns, 0.37)
      for (const l of (S.mesh && S.mesh.links) || []) { const w = CNX.WAY_OF[l.way || l.kind]; if (w) cw.add(w); }
      CNX.holdWays(cw, this.wayHold || (this.wayHold = new Map()), Date.now());
      return CNX.tiles(this.paths(), Hotspot.z, { searching: this.searching(), connectedWays: cw, wayCounts: CNX.wayCounts(devs), ble: NB.z && NB.z.ble, online: typeof isOnline === "function" && isOnline(), p2p: S.mesh && S.mesh.p2p, tor: S.mesh && S.mesh.tor, startPeers: S.mesh && S.mesh.start_peers, links: S.mesh && S.mesh.links, stick: Stick.z, phone: window.PhoneCall ? PhoneCall.z : null });
    },
    alone() { return CNX.alone(S.mesh, NB.z, S.chatNearby); },
    relaying() { return typeof HM !== "undefined" && HM.on(); },
    // THE big round Connect button «Connect · all ways automatically» (owner 19:56; since 12.12. the circle itself is the
    // switch, no second switch next to it), default on, kept per device.
    // On: every way of this device may be used, BYTE looks around now and again by itself until it is connected.
    // Off: no searching by itself, only the ways switched on below are used.
    auto() { try { return localStorage.getItem("byte.cn.auto") !== "0"; } catch (e) { return true; } },
    async setAuto(on) {
      try { localStorage.setItem("byte.cn.auto", on ? "1" : "0"); } catch (e) { /* kept for this run */ }
      draw(true);
      if (!on) return toast("Automatic off · BYTE uses only the ways you switch on");
      // never Sound: it whistles through the room, only its own switch turns it on (owner 15.12.2026 13:52)
      for (const t of this.tiles().filter((x) => x.group === "direct" && !x.allowed && !x.hotspot && !x.stick && x.id !== "sound" && x.state !== "na")) {
        for (const p of t.ids) await Ways.toggle(p, true);
      }
      if (typeof NB !== "undefined") await NB.syncWays();
      return this.connect();
    },
    // THE Connect button: join as a node if relaying was switched off, then try every allowed way at once and connect by itself
    // to the best (max 3). Pressed again while connected: looks for more.
    async connect(quiet) {
      if (this.busy) return;
      this.busy = Date.now(); NB.blur(); draw(true);
      const tried = new Set();
      try {
        // relaying is never switched on here (owner 12.12. 08:31/08:41): only the owner's answer to the first-start question,
        // a connection card or the Relay role in Advanced do it
        if (NB.z || S.mesh) { if (!(NB.z && NB.z.on)) await NB.set(true); NB.scan(); }
        if (Hotspot.z && Hotspot.z.enabled) await Hotspot.search(quiet);
        const c = await Chat.nearby(); if (c) S.chatNearby = c;
        for (const wait of [2500, 4000, 5000]) {
          await new Promise((k) => setTimeout(k, wait));
          await NB.load(); await Hotspot.load();
          const c2 = await Chat.nearby(); if (c2) S.chatNearby = c2;
          for (const n of CNX.pick(NB.z && NB.z.nodes, 3)) if (!tried.has(n.key)) { tried.add(n.key); await NB.link(n.key, true); }   // each one once per tap
          const m = await MeshNode.status(); if (m) S.mesh = m;   // links and "last seen" from the node, not from the last 3 s round
          draw(true);
          if (this.devices().some((d) => d.connected) && !CNX.pick(NB.z && NB.z.nodes, 3).some((n) => !tried.has(n.key))) break;
        }
      } finally { this.busy = 0; draw(true); }
      const n = this.devices().filter((d) => d.connected).length;
      if (!quiet) toast(n ? `Connected to ${n} ${n === 1 ? "device" : "devices"}` : "Nobody found yet. BYTE keeps looking.");
    },
    // ---- Internet as one way among many, Share my internet, Relay (owner 11.12. 21:21-21:50) ----
    inetPath() { return this.paths().find((p) => p && p.id === "internet" && p.present === true) || null; },
    inet() { return CNX.inet(S.mesh, typeof isOnline === "function" && isOnline()); },
    transport() { return CNX.transport(S.mesh, this.inetPath()); },
    // With internet / Fully offline: node internet_transport; an older node: the "internet" route switch
    async setTransport(on) {
      const tr = this.transport();
      if (!tr.known) return toast("This device has no internet way to switch");
      if (tr.node) { const m = await MeshNode.settings({ internet_transport: !!on }); if (m && m.name) S.mesh = m; else if (S.mesh) S.mesh.internet_transport = !!on; }
      else await Ways.toggle("internet", !!on);
      toast(on ? "With internet · the internet is one more way to reach BYTE devices" : "Never use the internet · only nearby devices, nothing of yours runs over the internet");
      draw(true);
    },
    // Share my internet = this device is a gateway for others (node POST /exit {on}; an older node: settings exit.active)
    async setShare(on) {
      if (!S.mesh) return toast("Sharing the internet needs the BYTE node on this device");
      let m = null;
      const fee = CNX.share(S.mesh).markup, markup = Math.round(fee), markup_bp = Math.round(fee * 100);   // the gateway is never free (owner 23:17): the fee goes along (basis points for a node of 0.182, whole percent for an older one)
      try { m = await meshRaw("/exit", { on: !!on, markup, markup_bp }); } catch (e) { m = null; }
      if (!m || m.error) m = await MeshNode.settings({ exit: { active: !!on, markup, markup_bp, free: false } });
      if (m && m.name) S.mesh = m; else { const s = await MeshNode.status(); if (s) S.mesh = s; }
      S.settings.shareInternet = !!on; if (typeof save === "function") save();
      if (on && !this.inet().up) toast("Sharing is on · it starts as soon as this device has internet");
      draw(true);
    },
    // Earn: Off / BYTE only / BYTE + Internet (owner 12.12. 09:20); the gateway needs the relay, off stops both. A tap on
    // «BYTE only» or «BYTE + Internet» is the owner's saved choice (settings.shareInternet, HM.inetDefault)
    async setBridge(mode) {
      const sh = CNX.share(S.mesh);
      if (mode === "off") { if (sh.on) await this.setShare(false); await this.setRelay(false); }
      else { if (!this.relayOn()) await this.setRelay(true); if ((mode === "inet") !== !!sh.on) await this.setShare(mode === "inet"); }
      toast(mode === "off" ? "Off · nothing runs through you" : mode === "byte" ? "Relay on · BYTE only" : "Relay and gateway on · BYTE + Internet");
      draw(true);
    },
    // The gateway fee on top (the number field in the Share internet sheet, 0.182: two decimals, up to 100 % on top); sharing stays as it is
    async setGwFee(v) {
      const fee = CNX.wageRound(v, 100), markup = Math.round(fee), markup_bp = Math.round(fee * 100); this.gwFee = null;
      if (!S.mesh) return toast("The gateway fee needs the BYTE node on this device");
      let m = null;
      try { m = await meshRaw("/exit", { on: CNX.share(S.mesh).on, markup, markup_bp }); } catch (e) { m = null; }
      if (!m || m.error) m = await MeshNode.settings({ exit: { markup, markup_bp, free: false } });
      if (m && m.name) S.mesh = m;
      S.settings.internetMarkup = fee; if (typeof save === "function") save();
      draw(true);
    },
    // Fastest or cheapest route for the own surfing (node settings profile, route_selection.PROFILES)
    async setProfile(p) {
      S.settings.profile = p; if (typeof save === "function") save();
      if (S.mesh) { const m = await MeshNode.settings({ profile: p }); if (m && m.name) S.mesh = m; }
      draw(true);
    },
    // Relay on/off without touching the internet sharing; the own price (1:1 + markup or free, ui/price.js) stays as it is
    async setRelay(on) {
      if (!S.mesh) return HM.toggle();
      S.settings.share = !!on; if (typeof save === "function") save();
      const m = await MeshNode.settings({ pause_relay: !on }); if (m && m.name) S.mesh = m;
      draw(true);
    },
    // Wi-Fi sheet: networks nearby (node /wifi/scan), tap = join (node /wifi/join); not on Android yet
    wifi: null,
    wifiHere() { return !(typeof Hotspot !== "undefined" && Hotspot.android()) && (typeof hostKind !== "function" || hostKind() === "shell"); },
    async wifiScan() {
      if (!this.wifiHere()) { this.wifi = { na: true }; return draw(true); }
      this.wifi = Object.assign({}, this.wifi || {}, { loading: true }); draw(true);
      let r = null;
      try { r = await meshRaw("/wifi/scan"); } catch (e) { r = null; }
      this.wifi = r && Array.isArray(r.networks) ? { list: CNX.wifiList(r), at: Date.now() } : { na: true, why: r && r.error };
      draw(true);
    },
    async wifiJoin(ssid, pass) {
      const n = ((this.wifi && this.wifi.list) || []).find((x) => x.ssid === ssid);
      if (n && n.needPass && !pass) { if (this.wifi.pick !== ssid) this.wifi.passVal = ""; this.wifi.pick = ssid; return draw(true); }
      this.wifi.joining = ssid; draw(true);
      let r = null;
      try { r = await meshRaw("/wifi/join", pass ? { ssid, passphrase: pass } : { ssid }); } catch (e) { r = null; }
      this.wifi.joining = null;
      if (r && r.ok) { toast(`Connected to ${ssid}`); this.wifi.pick = null; this.wifi.passVal = ""; } else toast(`Could not join ${ssid}${r && r.error ? ` · ${r.error}` : ""}`);
      await Ways.refresh(false); return this.wifiScan();
    },
    async tap(id) {
      NB.blur();
      if (id === "hotspot") { this.sheet = { kind: "host" }; return draw(true); }   // the own hotspot: name, open, QR (a way, no role)
      if (id === "stick") return Stick.tap();
      if (id === "internet") return this.setTransport(!this.transport().on);
      const t = this.tiles().find((x) => x.id === id);
      if (!t) return;
      const on = !t.allowed;
      for (const p of t.ids) await Ways.toggle(p, on);
      // A way that cannot work right now: say why in plain words, open the system setting where that is the fix
      if (on && t.line === CNX.OFF_WHY[t.id]) { toast(t.line); if (CNX.SETTINGS_FIX.includes(t.id)) Ways.call("settings", { id: t.ids[0] }); }
      if (typeof NB !== "undefined") await NB.syncWays();
      // the node closes the links of a way switched off at once: read its real state now, not at the next round
      const m = await MeshNode.status(); if (m) S.mesh = m;
      if (typeof NB !== "undefined") await NB.load();
      const c = await Chat.nearby(); if (c) S.chatNearby = c;
      draw(true);
    },
    status(devs) {
      const sp = CNX.split(devs), n = sp.linked.filter((d) => d.connected).length, f = sp.nearby.length;
      if (n) return `Connected to ${n} ${n === 1 ? "device" : "devices"}` + (f ? ` · ${f} more nearby` : "");
      if (this.searching()) return "Looking for BYTE devices …";
      if (!this.tiles().some((t) => t.allowed)) return "Switch on a way below";
      if (!this.auto()) return f ? `${f} found · tap one to link` : "Automatic off · only the ways you switch on";
      return f ? `${f} found · linking` : "Looking now and again · nobody found yet";
    },
    // ---- The page: (1) Connect over (ways) + You + Connected with, (2) Relay (own ways, for whom, earned). No scrolling:
    // icons instead of text, every detail in a sheet over the page (the "i" of the ways, a device, "You").
    relay() { return (S.mesh && S.mesh.relay) || null; },
    relayOn() { const r = this.relay(); return r ? !!r.on && this.relaying() : this.relaying(); },
    relayWays() { const r = this.relay(); return r ? r.ways : null; },
    async relayTap(id) {
      const r = this.relay();
      if (!r) return toast("Relay ways need the BYTE node on this device");
      const ways = CNX.relayToggle(r.choices || [], r.ways, id);
      const m = await MeshNode.settings({ relay_ways: ways }); if (m && m.name) S.mesh = m;
      draw(true);
    },
    ball(t, kind) {
      const name = `${t.label}: ${t.line}`, on = kind === "relay" ? t.chosen : t.allowed;
      const act = kind === "way" && (t.id === "wifi" || t.id === "call") ? `data-cn-sheet="${t.id}"` : `data-cn-${kind}="${esc(t.id)}"`;   // Wi-Fi / Phone call: tap = its sheet
      const b = `<button class="cn-way s-${t.state}" ${act} aria-pressed="${!!on}" aria-label="${esc(name)}" title="${esc(name)}" ${t.state === "na" ? "disabled" : ""}>
        <span class="cn-ball">${ic(t.icon)}<i class="cn-dot"></i></span><b>${esc(t.label)}</b></button>`;
      // Sound: the band choice sits right at the switch (small badge, tap = Auto / Ultrasound / High / Medium / Audible)
      const band = kind === "way" && t.id === "sound" ? this.soundBand() : null;
      return band ? `<span class="cn-way-wrap">${b}<button class="cn-band" data-cn-sheet="sound" aria-label="Sound band: ${esc(band.label)}" title="Sound band: ${esc(band.label)}">${esc(band.short)}</button></span>` : b;
    },
    // Band of the sound search (ui/sound-search.js window.SoundSearch, docs/SOUND-SEARCH.md), null without it
    soundBand() {
      const ss = typeof window !== "undefined" && window.SoundSearch;
      if (!ss || !ss.choices) return null;
      const id = (ss.status() || {}).band || "auto", c = ss.choices.find((x) => x.id === id) || ss.choices[0];
      return { id, label: c.label, short: CNX.BAND_SHORT[id] || c.label.slice(0, 4) };
    },
    // One device as a small chip: status dot, way icon, name, delay or "last seen". No call button here (owner 11.12. 17:31):
    // connected or relaying is no contact; calls only with confirmed contacts in their own area.
    chip(d) {
      const k = String(d.key || d.id || d.name), st = d.connected ? "on" : d.lastSeen != null ? "seen" : "near";
      const wt = d.connected ? CNX.WAY_TITLE[d.way] || "" : "";   // the way it runs over, in words: Hotspot, Bluetooth, Wi-Fi
      const tail = d.connected ? [wt, d.rtt ? `${Math.round(d.rtt)} ms` : ""].filter(Boolean).join(" · ") : d.lastSeen != null ? CNX.ago(d.lastSeen) : "";
      return `<div class="cn-peer s-${st}" data-cn-dev="${esc(k)}" role="button" tabindex="0" title="${esc(`${d.name}: ${CNX.devLine(d)}`)}">
        <i class="cn-pdot"></i>${ic(CNX.wayIcon(d.way))}<b>${esc(d.name)}</b>${tail ? `<small>${esc(tail)}</small>` : ""}</div>`;
    },
    // For whom this device relays right now: small chips with the way and the amount
    forChip(e) {
      const w = (e.ways || []).find((x) => x !== "wifi" || (e.ways || []).length === 1) || "";
      return `<span class="cn-peer cn-for-chip s-${e.active ? "on" : "seen"}" title="${esc(`${e.name}: ${CNX.bytes(e.bytes)} relayed${e.earned ? `, ${fmtByte(e.earned)} earned` : ""}`)}">
        <i class="cn-pdot"></i>${ic(CNX.wayIcon(w))}<b>${esc(e.name || "BYTE device")}</b><small>${esc(CNX.bytes(e.bytes))}</small></span>`;
    },
    sheetHtml() {
      const s = this.sheet; if (!s) return "";
      let title = "", body = "";
      if (s.kind === "dev") {
        const d = this.devices().find((x) => String(x.key || x.id || x.name) === s.key);
        if (!d) { this.sheet = null; return ""; }
        const act = d.canLink ? `<button class="chip ${d.connected ? "" : "on"}" data-cn-link="${esc(d.key)}" data-on="${d.connected ? 0 : 1}">${d.connected ? "Disconnect" : "Link this one"}</button>` : "";
        title = `${ic(deviceIcon(d.name))}${esc(d.name)}`;
        body = `<p>${esc(CNX.devLine(d))}</p><p class="cn-facts">${esc(CNX.devFacts(d))}</p><div class="cn-sheet-acts">${act}</div>`;
      } else if (s.kind === "ways") {
        title = `${ic("cn_connect")}Ways`;
        const rows = (l) => l.map((t) => `<div class="cn-line s-${t.state}"><i class="cn-pdot"></i>${ic(t.icon)}<b>${esc(t.label)}</b><small>${esc(t.line)}</small></div>`).join("");
        const tiles = this.tiles();
        body = `<h4>Connect to devices</h4>${rows(tiles.filter((t) => t.group === "direct"))}<h4>Internet and mobile (Settings › Ways to connect)</h4>${rows(tiles.filter((t) => t.group !== "direct"))}`;
      } else if (s.kind === "call") {
        // Phone call way: switch, whom to call (contact with its number or a typed number), Call to connect, status, hang up
        const ph = window.PhoneCall ? window.PhoneCall.sheet() : { title: `${ic("call")}Phone call`, body: "" };
        title = ph.title; body = ph.body;
      } else if (s.kind === "sound") {
        const ss = window.SoundSearch, cur = this.soundBand();
        if (!ss || !cur) { this.sheet = null; return ""; }
        const st = ss.status() || {};
        title = `${ic("mic")}Sound band`;
        body = `<p class="cn-facts">${esc(st.line || "")}</p><div class="cn-bands">${ss.choices.map((c) => `<button class="chip ${c.id === cur.id ? "on" : ""}" data-cn-band="${esc(c.id)}" aria-pressed="${c.id === cur.id}"><b>${esc(c.label)}</b><small>${esc(c.hint)}</small></button>`).join("")}</div>`;
      } else if (s.kind === "me") {
        const name = (S.mesh && S.mesh.name) || (S.state && S.state.name) || "This device";
        const build = typeof buildLine === "function" ? buildLine(typeof UP !== "undefined" ? UP.s : null) : "";
        title = `${ic("settings")}${esc(name)}`;
        body = this.me() + (build ? `<p class="cn-facts">${esc(build)}</p>` : "");
      } else if (s.kind === "wifi") {
        // Wi-Fi way: its switch on top (BYTE may use Wi-Fi), the networks nearby under it (BYTE hotspots marked, on top)
        const t = this.tiles().find((x) => x.id === "wifi");
        title = `${ic("wp_wifi")}Wi-Fi`;
        const sw = t ? `<div class="cn-sw-row s-${t.state}"><i class="cn-pdot"></i><span><b>Use Wi-Fi for BYTE</b><small>${esc(t.line)}</small></span>${Hub.sw("cn-wifi-sw", !!t.allowed, "Use Wi-Fi for BYTE")}</div>` : "";
        const w = this.wifi || {};
        let list;
        if (w.na) list = `<p class="cn-facts">${esc(w.why ? `Wi-Fi list: ${w.why}` : "Choosing a Wi-Fi is not on this device yet · use the device's own Wi-Fi settings")}</p>
          ${t ? `<div class="cn-sheet-acts"><button class="chip" data-cn-wifi-settings>${ic("settings")} Wi-Fi settings</button></div>` : ""}`;
        else if (!w.list) list = `<p class="cn-facts">Looking for Wi-Fi networks …</p>`;
        else if (!w.list.length) list = `<p class="cn-facts">No Wi-Fi network in reach</p>`;
        else list = `<div class="cn-wlist">${w.list.map((n) => {
          const pick = w.pick === n.ssid, busy = w.joining === n.ssid;
          const tags = (n.byte ? `<em class="cn-tag byte">BYTE</em>` : "") + (n.connected ? `<em class="cn-tag on">connected</em>` : "") + (n.needPass ? ic("lock") : "");
          return `<div class="cn-wnet ${n.connected ? "on" : ""} ${n.byte ? "byte" : ""}"><button class="cn-wrow" data-cn-join="${esc(n.ssid)}" ${n.connected || busy ? "disabled" : ""} aria-label="${esc(`Join ${n.ssid}`)}">
            <span class="cn-bars b${n.bars}">${ic("wp_wifi")}</span><b>${esc(n.ssid)}</b>${tags}<small>${busy ? "Joining …" : n.connected ? "" : "Join"}</small></button>
            ${pick ? `<form class="cn-pass" data-cn-passform="${esc(n.ssid)}"><input type="password" id="cn-pass" value="${esc(w.passVal || "")}" placeholder="Password" autocomplete="off" aria-label="${esc(`Password for ${n.ssid}`)}"><button class="chip on" type="submit">Join</button></form>` : ""}</div>`;
        }).join("")}</div>`;
        body = `${sw}<h4 class="cn-h4">Wi-Fi networks nearby${w.list ? `<button class="cn-mini" data-cn-rescan ${w.loading ? "disabled" : ""}>${w.loading ? "…" : "Scan again"}</button>` : ""}</h4>${list}`;
      } else if (s.kind === "host") {
        // Host = this device's own hotspot (owner 21:50): name, open (BYTE encrypts itself) or the password it has, QR for others
        const h = Hotspot.z, info = CNX.hostInfo(h), st = CNX.ownHotspot(h);
        const name = (S.mesh && S.mesh.name) || (S.state && S.state.name) || "";
        const ssid = info.ssid || (this.hostSsid != null ? this.hostSsid : CNX.hostName(name));   // what was typed survives a redraw
        title = `${ic("cn_hotspot")}Hotspot · your own`;
        const wl = h && h.welcome && h.welcome.on && h.welcome.url;
        const jn = st.on ? CNX.hotspotJoin(h, Hotspot.android()) : null;   // open: the same block as «Others join here» (password big, the step)
        const can = st.state !== "na";
        // closed, the name will carry the password (0.191: «BYTE @name 12345678», the node's own.p2p_name on Android, own.name elsewhere)
        const willBe = CNX.nameToCome(h, Hotspot.android());
        const lock = info.pass ? `<p class="cn-facts">${ic("lock")} Password <b class="cn-code">${esc(info.pass)}</b>${info.note ? ` · ${esc(info.note)}` : ""}</p>`
          : willBe ? `<p class="cn-facts">${ic("lock")} Opens as <b class="cn-code">${esc(willBe.ssid)}</b> · the password is the number at the end of the name: <b class="cn-code">${esc(willBe.pass)}</b> · BYTE encrypts everything itself</p>`
          : `<p class="cn-facts">Open, no password: BYTE encrypts everything itself${info.note ? ` · ${esc(info.note)}` : ""}</p>`;
        const nameRow = st.on || !can || Hotspot.android() ? `<p class="cn-ssid-p"><b class="cn-ssid-txt">${esc(st.on ? ssid : can ? "Hotspot of this phone" : "")}</b></p>`
          : `<label class="cn-field"><small>Name of the hotspot</small><input id="cn-ssid" value="${esc(ssid)}" maxlength="32" autocomplete="off" spellcheck="false"></label>`;
        const act = !can ? "" : st.on && st.byte ? `<button class="chip" data-cn-host="0">Close hotspot</button>` : st.on ? "" : `<button class="chip on" data-cn-host="1">${ic("cn_hotspot")} Create hotspot</button>`;
        const forms = "";
        // joining BYTE hotspots of others by itself (Hotspot.enabled): its one place since 0.51 is this sheet
        const join = h && h.present !== false ? `<div class="cn-sw-row s-${h.enabled ? "on" : "off"}"><span><b>Join BYTE hotspots nearby</b><small>by itself, when another device opens one</small></span><button class="switch ${h.enabled ? "on" : ""}" data-cn-use="hotspot" role="switch" aria-checked="${!!h.enabled}" aria-label="Join BYTE hotspots nearby"></button></div>` : "";
        // the device's own hotspot (not BYTE's): the BYTE page for whoever joins, as a switch (node captive_foreign, CNX.portalSwitch)
        const ps = CNX.portalSwitch(h, Hotspot.android());
        const portal = ps ? `<div class="cn-sw-row s-${ps.on ? "on" : "off"}"><span><b>BYTE page for whoever joins</b><small>${esc(ps.line)}</small></span><button class="switch ${ps.on ? "on" : ""}" data-cn-portal="${ps.on ? "0" : "1"}" role="switch" aria-checked="${ps.on}" aria-label="BYTE page for whoever joins"></button></div>` : "";
        body = jn ? `<div class="cn-join">${CNX.joinHtml(jn, 200)}</div>${forms}${can ? `<div class="cn-sheet-acts">${act}</div>` : ""}${portal}${join}`
          : `<p class="cn-facts">${esc(st.why || st.line || "Open a hotspot so other devices can join you directly, no router needed")}</p>${willBe ? "" : nameRow}${forms}${can ? lock : ""}
          ${can ? `<div class="cn-sheet-acts">${act}</div>` : ""}${join}`;
      } else if (s.kind === "share") {
        // Gateway fee (owner 23:17/23:18): the fee on top (default 1 %, never free). The switch «Share internet» itself is on
        // Home only (every function once, 12.12. 06:13). Fastest/Cheapest for the OWN surfing lived here until 0.113; since 0.114
        // it is in the sheet «Internet over BYTE» (ui/wholedevice.js), owner 25.12.2026 13:28: «my way to the internet does not belong here».
        const sh = CNX.share(S.mesh);
        const fee = this.gwFee != null ? this.gwFee : sh.markup;
        title = `${ic("mesh")}Gateway fee`;
        const sw = sh.known ? "" : `<p class="cn-facts">Sharing the internet needs the BYTE node on this device</p>`;
        // 0.182: the same number field as the wage (two decimals, − / + run while held), 0 to 100 % on top
        body = `${sw}${CNX.wageHtml("fee", fee, CNX.fee() ? "Your fee" : "Your fee on top", { fee: true, max: 100, id: "cn-fee", disabled: !sh.known, coarse: CNX.coarseFee(S.mesh), aria: CNX.fee() ? "Gateway fee in percent of the bytes, two decimals" : "Gateway fee on top in percent, two decimals",
            chips: [[1, "mesh", "1 % · default"]] })}
          <p class="cn-facts">${CNX.fee() ? "You get your fee of the bytes and nothing else. Who surfs pays everything: your fee and every relay in between." : "The fee is added on top of 1:1, never taken off. Who surfs pays everything, your fee and every relay in between."}</p>`;
      } else if (s.kind === "add") {
        // «Add connection»: the ways this device has and that have no card yet; tap = start it, it becomes a card
        const tiles = this.tiles(), l = CNX.addable(tiles, this.cardTiles(tiles).map((t) => t.id));
        title = `${ic("plus")}Add connection`;
        body = `<div class="cn-balls cn-add">${l.map((t) => t.state === "na"
          ? `<button class="cn-way s-na" data-cn-na="${esc(t.id)}" aria-label="${esc(`${t.label}: ${t.line}`)}" title="${esc(t.line)}"><span class="cn-ball">${ic(t.icon)}<i class="cn-dot"></i></span><b>${esc(t.label)}</b><small>Not here</small></button>`
          : `<button class="cn-way s-${CNX.shareOn(t, this.relay(), this.relaying()) ? "on" : t.state === "warn" ? "warn" : "off"}" data-cn-add="${esc(t.id)}" aria-label="${esc(`Add ${t.label}`)}" title="${esc(t.line || t.label)}">
          <span class="cn-ball">${ic(t.icon)}<i class="cn-dot"></i></span><b>${esc(t.label)}</b></button>`).join("") || `<p>Every connection of this device is added</p>`}</div>
          ${l.filter((t) => t.state === "na").map((t) => `<p class="cn-facts">${ic(t.icon)} ${esc(t.label)}: ${esc(t.line)}</p>`).join("")}`;
      } else if (s.kind === "price") {
        // Relay wage of ONE way: the same −/+ slider as the Relay page (owner 12.12. 10:57: one control, marks 0 Free and
        // 100 % 1:1; task 909d replaced the pill grid). Moving it sets the way's own wage; «Same as your wage» drops it.
        const all = s.id === "all", t = all ? { icon: "share", label: "Relay" } : this.tiles().find((x) => x.id === s.id), pr = CNX.wayPrice(this.relay(), s.id);
        if (!t || !pr) { this.sheet = null; return ""; }
        const general = CNX.wageOf(Object.assign({}, this.relay(), { free: false }));
        title = `${ic(t.icon)}${esc(all ? "Your wage" : `Wage over ${t.label}`)}`;
        body = `${CNX.wageHtml("way", this.relay().free ? 0 : pr.wage, all ? "Your wage" : `Your wage over ${t.label}`, { coarse: CNX.coarse(this.relay()) })}
          ${!all && pr.own ? `<p class="cn-facts">Own wage for this way · your wage is ${esc(CNX.wageText(general))}</p><div class="cn-sheet-acts"><button class="chip" data-cn-wsame>Same as your wage</button></div>` : all ? "" : `<p class="cn-facts">Same as your wage · move it for an own wage over ${esc(t.label)}</p>`}
          ${s.start ? `<div class="cn-sheet-acts"><button class="chip on" data-cn-wstart>Start relaying over ${esc(t.label)}</button></div>` : ""}`;
      } else if (s.kind === "adv") {
        title = `${ic("settings")}Advanced`;
        body = this.advHtml();
      } else if (s.kind === "peers") {
        title = `${ic("nb_nearby")}Devices`;
        // no names of devices around (owner 15.12.2026 01:26: a list of who is nearby destroys the anonymity): numbers, ways
        // with their quality and the own devices by name (0.106, task f4c1; before: one sentence «2 BYTE devices linked · nobody is listed by name»)
        const sp = CNX.split(this.devices()), n = sp.linked.filter((d) => d.connected).length;
        body = this.peersHtml(CNX.peerSummary(S.mesh, n), CNX.ownRows(typeof OD !== "undefined" ? OD.s : null));
      }
      return `<div class="cn-sheet-back" data-cn-close></div><div class="glass cn-sheet" role="dialog"><div class="cn-sheet-head"><b>${title}</b><button class="cn-x" data-cn-close aria-label="Close">×</button></div><div class="cn-sheet-body">${body}</div></div>`;
    },
    // Details of the own device (sheet «This device» in Advanced): earnings and price, internet, self-test
    me() {
      const inet = typeof internetRoute === "function" ? internetRoute().text : "";
      const today = typeof HM !== "undefined" && typeof fmt === "function" ? `${fmt(HM.today())} earned today` : "Prices for relaying";
      const z = typeof Connection !== "undefined" ? Connection.z : null;
      const test = z ? `<div class="row"><div class="tile quiet">${ic("tool")}</div><div class="t"><b>${esc(Connection.title(z.status))}</b><small>${esc((z.missing || [])[0] || "Reachability and permissions checked")}</small></div><button class="chip ${z.repair ? "on" : ""}" data-repair ${Connection.running ? "disabled" : ""}>${Connection.running ? "Running …" : Connection.label()}</button></div>` : "";
      return `<div class="row" data-push="earn" style="cursor:pointer"><div class="tile quiet">${ic("start")}</div><div class="t"><b>Prices</b><small>${esc(today)}</small></div>${ic("arrow")}</div>
        ${inet ? `<div class="row"><div class="tile quiet">${ic("mesh")}</div><div class="t"><b>Internet</b><small>${esc(inet)}</small></div></div>` : ""}${test}`;
    },
    // ---- Home, minimal (owner 12.12. 06:13, «far too many buttons»): (1) THE big round «Connect to BYTE» button with its
    // state and the number of peers, (2) only once this device is in BYTE: «Share your connection» = a few round switches
    // (Hotspot, Bluetooth, Sound, Phone call when the node has it), each = relay over this way on/off (12.12. 07:13), and ONE switch
    // «Share internet» (gateway) with the hint that others without internet go online only through you; the «BYTE app only /
    // Whole device» choice of wholedevice.js sits small under it. Everything else (all ways, devices, With internet / Fully
    // offline, Host, Relay and its price, the gateway fee, this device) is in the sheet «Advanced» (the round gear on the
    // hero), every function exactly once. No scrolling on Home.
    // Advanced «Other ways» = the ways this device connects itself over; the hotspot and the call have their card and sheet
    ADV_HIDE: ["hotspot", "call"],
    // The connections the owner added under «Share your connection» (null = never chosen: the hotspot is suggested)
    added() { try { const v = JSON.parse(localStorage.getItem("byte.cn.cards") || "null"); return Array.isArray(v) ? v : null; } catch (e) { return null; } },
    setAdded(l) { try { localStorage.setItem("byte.cn.cards", JSON.stringify(l)); } catch (e) { /* kept for this run */ } this.addedRun = l; },
    addedNow() { const a = this.added(); return a != null ? a : this.addedRun || null; },
    cardTiles(tiles) {
      const ids = CNX.cardIds(tiles, this.addedNow(), this.relay());
      const soon = { id: "call", label: "Phone call", icon: "call", group: "direct", ids: [], state: "na", line: "Coming soon on this device", allowed: false };
      return ids.map((id) => tiles.find((t) => t.id === id) || (id === "call" ? soon : null)).filter(Boolean);
    },
    // Add one connection: it gets a card and starts (relay over this way on, the way itself on)
    async addCard(id) {
      const tiles = this.tiles(), ids = CNX.cardIds(tiles, this.addedNow(), this.relay());
      this.setAdded([...new Set(ids.concat([id]))]);
      this.sheet = null;
      const t = tiles.find((x) => x.id === id);
      if (t && !CNX.shareOn(t, this.relay(), this.relaying())) return this.shareTap(id);   // opens its price, then starts
      draw(true);
    },
    // Remove a card: relaying over this way stops, the card goes back into «Add connection»
    async removeCard(id) {
      const tiles = this.tiles(), t = tiles.find((x) => x.id === id);
      this.setAdded(CNX.cardIds(tiles, this.addedNow(), this.relay()).filter((x) => x !== id));
      if (t && CNX.shareOn(t, this.relay(), this.relaying())) return this.shareTap(id, true);
      draw(true);
    },
    // Wage of one way (sheet «price»): node relay_way_wage {way: percent}; the general wage again = null. `keep` leaves
    // the sheet open (the slider moved); without it the sheet closes, and in start mode the way starts (task 909d).
    async setWayPrice(id, w, keep) {
      const r = this.relay(); if (!r || !id) return;
      const start = !!(this.sheet && this.sheet.start);
      w = CNX.wageRound(w);
      if (id === "all") { const res = await MeshNode.settings(CNX.wageBody(w)); if (res && res.name) S.mesh = res; }
      else {
        const v = w === CNX.wageOf(Object.assign({}, r, { free: false })) ? null : w;
        // basis points for a node of 0.182, whole percent for 0.76, a markup for an older one
        const body = r.wage_bp !== undefined ? { relay_way_wage_bp: { [id]: v == null ? null : CNX.wageBp(v) } }
          : r.wage !== undefined ? { relay_way_wage: { [id]: v == null ? null : Math.round(v) } } : { relay_way_markup: { [id]: v == null ? null : Math.max(0, Math.round(v) - 100) } };
        const res = await MeshNode.settings(body);
        if (res && res.name) S.mesh = res;
      }
      if (keep) return draw(true);
      this.sheet = null;
      if (start) return this.shareTap(id, true);   // chosen while switching on: now it starts
      draw(true);
    },
    // ---- First start (owner 12.12. 08:41): ONE question «Pass data on and earn BYTE?», Yes and 1 % chosen, one tap on
    // Continue takes it; No is one tap away, everything can be changed later. Without an answer this device never relays
    // (the node's factory setting is off: byte-mesh relayways.DEFAULT_ON). Asked once per app install (byte.cn.relayAsked).
    // Yes = BYTE + Internet (owner 21.12.2026 17:36: Internet on from the factory, byte-mesh pricing.GATEWAY_DEFAULT_ON); the
    // question says so plainly; «BYTE only» is one tap away on the Relay page and stays once chosen (HM.inetDefault).
    asked() { try { return localStorage.getItem("byte.cn.relayAsked") === "1"; } catch (e) { return true; } },
    firstAsk() { return !this.asked() && !!this.relay(); },
    first: null,
    // The wage in the question is the ONE field of Earn: price:fee (0.197) 1 % preselected (0 Free / up to 100 %); a network before
    // 0.197: 100 % = 1:1 preselected (0 Free / up to 200 %, owner 12.12. 10:57; 0.25)
    firstState() { if (!this.first) this.first = { yes: true, w: CNX.fee() ? CNX.FEE_DEFAULT : 100 }; return this.first; },
    async firstGo() {
      const f = this.firstState();
      // Yes = exactly what the question says: relay AND their way to the internet (task 909d: until 0.105 the app's own
      // default shareInternet:false went to the node here and a fresh device answered Yes and got «BYTE only»)
      const body = f.yes ? Object.assign({ pause_relay: false, exit: { active: true } }, CNX.wageBody(f.w)) : { pause_relay: true };
      const m = await MeshNode.settings(body); if (m && m.name) S.mesh = m;
      S.settings.share = !!f.yes; if (typeof save === "function") save();
      try { localStorage.setItem("byte.cn.relayAsked", "1"); } catch (e) { /* asked again next start */ }
      this.first = null; this.sheet = null;
      toast(f.yes ? `Relay on · wage ${CNX.wageText(f.w)}` : "Relay off · the switch stays on Home");
      draw(true);
    },
    firstHtml() {
      const f = this.firstState();
      const wage = CNX.wageHtml("first", f.w, undefined, { coarse: CNX.coarse(this.relay()) });
      return `<div class="cn-sheet-back"></div><div class="glass cn-sheet cn-first" role="dialog" aria-label="Pass data on and earn BYTE?">
        <div class="cn-sheet-head"><b>${ic("share")}Pass data on and earn BYTE?</b></div>
        <div class="cn-sheet-body">
          <div class="cn-mode cn-yesno" role="radiogroup" aria-label="Relay">
            <button class="${f.yes ? "on" : ""}" data-cn-fyes="1" role="radio" aria-checked="${f.yes}">${ic("share")}<span>Yes</span></button>
            <button class="${f.yes ? "" : "on"}" data-cn-fyes="0" role="radio" aria-checked="${!f.yes}">${ic("block")}<span>No</span></button></div>
          ${f.yes ? wage : ""}
          <p class="cn-facts">${f.yes ? "Encrypted data of others runs through you, also their way to the internet · websites see your address, like an open Wi-Fi · you earn BYTE" : "Nothing runs through you"} · change it any time on Home</p>
          <button class="chip on cn-first-go" id="cn-first-go">Continue</button></div></div>`;
    },
    shareTiles(tiles) { return CNX.CARD_WAYS.map((id) => (tiles || []).find((t) => t.id === id)).filter((t) => t && t.state !== "na"); },
    // The big button: on = in BYTE (looks for devices by itself), «Connected» only with a live link
    // tiles: the ways of this moment (page() has them already); fix: the way whose system switch is the cure (tap = its settings)
    hero(n, tiles) {
      const auto = this.auto(), look = auto && !n, why = look ? this.offWhy(tiles) : null;
      return { cls: !auto && !n ? "" : n ? "on live" : why ? "on" : this.searching() ? "on wait" : "on", label: n ? "Connected" : why ? "Wi-Fi off" : look ? "Looking" : "Off",
        line: n ? this.countLine(n) : !auto ? "Off · tap the circle" : why ? why : this.searching() ? "Looking for devices …" : "Nobody in reach yet", fix: why ? "wifi" : null };
    },
    // Why nobody can be found although the circle is on: the radio that finds neighbours is switched off at the device.
    // Phone C, 1.1.2027 13:06: Wi-Fi switched off in the quick settings; the home said «Looking for devices …» / «Nobody in
    // reach yet» for an hour while the node could not look anywhere (no cable, Bluetooth off), only the Wi-Fi tile in the ways
    // sheet knew. Said here when Wi-Fi is wanted but off and no other way has a live link; a tap on the line opens the setting.
    offWhy(tiles) {
      const t = tiles || this.tiles();
      if (t.some((x) => x.id !== "hotspot" && x.state === "on")) return null;
      const w = t.find((x) => x.id === "wifi" && x.allowed && x.line === CNX.OFF_WHY.wifi);
      return w ? "Wi-Fi is off · turn it on to find devices" : null;
    },
    // «2 devices connected» on the Phone A-Phone A while 6 were in BYTE (owner 16.12. 11:16): the number counts direct links only,
    // so it says so, and adds the devices the node knows in the whole network (status «mesh», this device included)
    // «in BYTE», not «in the network»: the pill was cut on a 360 px phone («5 in the net…», phone A, task 909d)
    // The second number only when someone in BYTE is NOT linked directly: «mesh» holds this device too, so before, the pill
    // always read «N direct · N+1 in BYTE» («1 direct · 2 in BYTE» with two devices) and the short form came only while the
    // map was still filling (task 0f63, 1.1.2027)
    countLine(n) {
      const all = S.mesh && Array.isArray(S.mesh.mesh) ? S.mesh.mesh.length : 0;
      return all - 1 > n ? `${n} direct · ${all} in BYTE` : `${n} ${n === 1 ? "device" : "devices"} connected`;
    },
    // Every round switch = relay over this way on/off (owner 12.12. 07:13: Hotspot, Bluetooth, Sound, Phone call). On: the way
    // runs (the hotspot opens) and others reach BYTE through this device over it, it relays and earns (1:1 + markup or free);
    // off: no relaying over this way (the hotspot closes; Bluetooth, Sound and Call stay usable for this device itself).
    // One card per connection (owner 12.12. 08:19): round icon (hotspot: tap = name and QR, call: tap = whom to call), name and
    // state, its relay price in BYTE (tap = choose), the switch (relay over this way on/off) and remove.
    shareCard(t, ex = true) {
      // One row per connection (0.37, owner 14.12. 20:56/20:57): round icon with the dot, name and status line, then TWO
      // switches: «Use» = this device connects over it (the device way, Ways), «Relay» = others route through you over it,
      // you earn (the relay way of the node). The wage per connection only behind «More».
      const on = CNX.shareOn(t, this.relay(), this.relaying()), st = t.state === "na" ? "na" : on ? t.state : "off";
      const pr = t.state === "na" || !ex ? null : CNX.wayPrice(this.relay(), t.id);
      // Hotspot on: the Wi-Fi name (SSID) stands on its own line that wraps and is never cut, one tap copies it
      const ssid = t.id === "hotspot" && on && t.ssid ? String(t.ssid) : "";
      const line = CNX.rowLine(t, on, ssid);
      const ssidRow = ssid ? `<button class="cn-ssid" data-cn-copy="${esc(ssid)}" aria-label="${esc(`Wi-Fi name ${ssid} · tap to copy`)}" title="Wi-Fi name · tap to copy">${ic("wp_wifi")}<span>${esc(ssid)}</span></button>` : "";
      const open = t.id === "hotspot" && Hotspot.z && CNX.ownHotspot(Hotspot.z).on ? "host" : t.id === "call" && window.PhoneCall ? "call" : "";
      const use = this.useOf(t), r = this.relay();
      const canRelay = t.state !== "na" && (!r || !Array.isArray(r.choices) || !r.choices.length || r.choices.includes(t.id));
      const name = `${t.label}: relay ${on ? "on" : "off"}${pr ? ` · ${pr.text} per byte` : ""}`;
      const useBtn = use ? `<button class="switch ${use.on ? "on" : ""}" ${use.attr} role="switch" aria-checked="${use.on}" aria-label="${esc(`Use ${t.label}: ${use.on ? "on" : "off"} · this device connects over it`)}" title="${esc(`Use · this device connects over ${t.label}`)}" ${use.can ? "" : "disabled"}></button>`
        : `<span class="cn-sw-none" title="${esc(t.id === "call" ? "Calls come in when the relay over them is on" : "Always on")}" aria-hidden="true">–</span>`;
      return `<div class="cn-card s-${st}" data-cn-card="${esc(t.id)}">
        <${open ? `button data-cn-sheet="${open}" aria-label="${esc(`${t.label} details`)}"` : "span"} class="cn-ball">${ic(t.icon)}<i class="cn-dot"></i></${open ? "button" : "span"}>
        <span class="t"><b>${esc(t.label)}</b><span class="cn-tl">${pr ? `<button class="cn-price" data-cn-price="${esc(t.id)}" aria-label="${esc(`Relay wage over ${t.label}: ${pr.text}`)}">${ic("cn_earn")}<span>${esc(pr.text)}</span></button>` : ""}<small title="${esc(line)}">${esc(line)}</small></span>${ssidRow}</span>
        <span class="cn-sw2">${useBtn}<button class="switch ${on ? "on" : ""}" data-cn-share="${esc(t.id)}" role="switch" aria-checked="${on}" aria-label="${esc(name)}" title="${esc(`Relay · others route through you over ${t.label}, you earn`)}" ${canRelay ? "" : "disabled"}></button></span>
        ${CNX.FIXED.includes(t.id) || !ex ? "" : `<button class="cn-rm" data-cn-rm="${esc(t.id)}" aria-label="${esc(`Remove ${t.label}`)}" title="Remove">${ic("close")}</button>`}</div>`;
    },
    // The «Use» switch of a row: the device way behind the tile (ui/paths.js Ways.z, saved on the device), for the hotspot
    // «find BYTE hotspots and open one» (Hotspot.enabled). null = no own switch (a phone call just comes in).
    useOf(t) {
      if (t.id === "hotspot") { const h = typeof Hotspot !== "undefined" && Hotspot.z; return h ? { on: !!h.enabled, attr: 'data-cn-use="hotspot"', can: h.present !== false } : null; }
      const ps = (typeof Ways !== "undefined" && Ways.z && Ways.z.paths) || [], ids = t.ids || [];
      const p = ps.find((x) => ids.includes(x.id) && x.present) || ps.find((x) => ids.includes(x.id));
      return p ? { on: t.id === "sound" ? CNX.soundOn(ps) : !!p.allowed, attr: `data-way="${esc(p.id)}"`, can: !!p.present || p.id === "wifi", path: p } : null;
    },
    // All rows of Settings > Connection: the fixed connections, then every other way of this device (in the fixed order),
    // then the network ways (Internet, Mobile) that can be used or relayed; under Mobile its monthly limit (Ways.limitRow)
    connTiles(tiles) {
      const cards = this.cardTiles(tiles), ids = cards.map((t) => t.id);
      const more = CNX.addable(tiles, ids), seen = new Set(ids.concat(more.map((t) => t.id)));
      const rest = tiles.filter((t) => !seen.has(t.id) && t.state !== "na" && (this.useOf(t) || (this.relay() && (this.relay().choices || []).includes(t.id))));
      return cards.concat(more, rest);
    },
    connRows(tiles) {
      const ex = this.expert();
      return this.connTiles(tiles).map((t) => {
        const u = this.useOf(t), p = u && u.path, W = typeof Ways !== "undefined" ? Ways : null;
        const limit = p && p.cost && p.allowed && W ? W.limitRow(p) : "";
        const offAtDevice = p && p.present && !p.device_on && ["wifi", "bluetooth", "mobile"].includes(p.id);
        const hint = offAtDevice ? `<div class="row cn-row-hint"><div class="t"><small>This is switched off on the device itself.</small></div><button class="chip" data-way-settings="${esc(p.id)}">Open settings</button></div>` : "";
        return this.shareCard(t, ex) + limit + hint;
      });
    },
    // Settings > Connection: expert things (wage per connection, remove, gateway fee, the old Prices page) behind «More» (owner 14.12.)
    expert() { try { return localStorage.getItem("byte.earn.expert") === "1"; } catch (e) { return false; } },
    setExpert(on) { try { localStorage.setItem("byte.earn.expert", on ? "1" : "0"); } catch (e) { /* no storage: stays as drawn */ } draw(true); },
    // The big switch on Earn and the Home card: relaying on or off, nothing else (task 909d). What runs through you (BYTE
    // only / BYTE + Internet) is the node's saved choice (`exit.active`, factory on: owner 21.12.2026 17:36) and only
    // works while relaying is on (Node.exit_on), so off and on again brings the same state back. Until 0.105 «off» also
    // saved «BYTE only» for good (setShare(false)) and «on» re-decided from the app's own default: a fresh device lost
    // its gateway with the first tap on the switch.
    async setEarn(on) {
      if (!S.mesh) return HM.toggle();
      await this.setRelay(!!on);
      const b = CNX.bridge(this.relay(), CNX.share(S.mesh), this.relaying());
      toast(b === "off" ? "Off · nothing runs through you" : b === "byte" ? "Relay on · BYTE only" : "Relay and gateway on · BYTE + Internet");
      draw(true);
    },
    // The wage control (CNX.wageHtml, 0.182): the number typed (two decimals, Enter or leaving the field confirms, ↑/↓ step),
    // − / + a tenth of a percent, held they run and speed up (CNX.holdStep), the chips set Free / 1:1. `live(v)` on every
    // change, `commit(v)` once the hand lets go (debounced 350 ms after a step, 700 ms after typing, at once on Enter/blur/chip).
    bindWage(id, live, commit) {
      const root = document.querySelector(`[data-cn-wage="${id}"]`); if (!root) return;
      const inp = root.querySelector(".cn-wage-in"), line = root.querySelector("[data-cn-wline]"), max = +root.dataset.cnWmax || CNX.WAGE_MAX;
      const grain = +root.dataset.cnWgrain || 0.01, tap = grain >= 1 ? 1 : CNX.WAGE_STEP;   // a node of whole percent: taps of 1 %, held 1 then 10
      // the fee card (CNX.feeCardHtml): the input shows the wage minus `off` (the fee on top of 1:1), may go below 0 down to `min`
      // (hosting draft), and carries an example line, a main sentence and a sign next to the number
      const fee = root.classList.contains("cn-feecard"), host = root.classList.contains("cn-host"), off = +root.dataset.cnWoff || 0, min = +root.dataset.cnWmin || 0;
      const ex = root.querySelector("[data-cn-wex]"), mainEl = root.querySelector("[data-cn-wmain]"), sign = root.querySelector("[data-cn-wsign]");
      const lineOf = fee ? (host ? CNX.hostSide : CNX.feeSide) : root.classList.contains("cn-fee") ? CNX.feeLine : root.classList.contains("cn-host") ? CNX.hostLine : CNX.wageLine;
      const round = (v) => CNX.wageRound(v, max, grain, min), fromInput = (t) => round((parseFloat(t) || 0) + off);
      const extras = (v) => { if (ex) ex.textContent = host ? CNX.hostExample(v) : CNX.feeExample(v); if (mainEl) mainEl.textContent = CNX.hostMain(v); if (sign) sign.textContent = off ? CNX.feeSign(Math.round((v - off) * 100) / 100) : ""; };
      let timer = 0, cur = inp ? fromInput(inp.value) : 0;
      const show = (v) => { if (inp) { const d = Math.round((v - off) * 100) / 100; inp.value = (d < 0 ? "-" : "") + CNX.wageNum(Math.abs(d), max); } if (line) line.textContent = lineOf(v); extras(v); root.querySelectorAll("[data-cn-wset]").forEach((c) => c.classList.toggle("on", +c.dataset.cnWset === v)); };
      const set = (v, now, quiet) => { cur = round(v); if (!quiet) show(cur); else { if (line) line.textContent = lineOf(cur); extras(cur); root.querySelectorAll("[data-cn-wset]").forEach((c) => c.classList.toggle("on", +c.dataset.cnWset === cur)); }
        live && live(cur); clearTimeout(timer); if (now) commit && commit(cur); else timer = setTimeout(() => commit && commit(cur), quiet ? 700 : 350); return cur; };
      if (inp) {
        inp.oninput = () => { if (inp.value === "" || inp.value === "-") return; set(fromInput(inp.value), false, true); };   // typing: the field keeps the keystrokes, the line follows
        inp.onchange = () => set(fromInput(inp.value), true);
        inp.onkeydown = (ev) => {
          if (ev.key === "Enter") { ev.preventDefault(); set(fromInput(inp.value), true); inp.blur(); }
          else if (ev.key === "ArrowUp" || ev.key === "ArrowDown") { ev.preventDefault(); set(cur + (ev.key === "ArrowUp" ? 1 : -1) * tap); }
        };
        inp.onblur = () => { if (inp.value === "") show(cur); };
      }
      // − / +: a tap = a tenth of a percent; held, it runs every 100 ms and speeds up (0.1 → 1 → 10 per tick, snapped to the step)
      root.querySelectorAll("[data-cn-wstep]").forEach((b) => {
        const d = +b.dataset.cnWstep; let hold = 0, rep = 0, n = 0;
        const step = (s) => set(s >= 1 ? Math.round((cur + d * s) / s) * s : cur + d * s);
        b.onclick = (ev) => { if (rep) { rep = 0; ev.preventDefault(); return; } step(tap); };
        const down = (ev) => { if (ev.button) return; n = 0; clearTimeout(hold); hold = setTimeout(function go() { rep = 1; n++; step(Math.max(tap, CNX.holdStep(n))); hold = setTimeout(go, 100); }, 450); };
        const up = () => { clearTimeout(hold); hold = 0; };
        b.onpointerdown = down; b.onpointerup = up; b.onpointerleave = up; b.onpointercancel = up;
        b.oncontextmenu = (ev) => ev.preventDefault();   // a long press is the run, not the context menu (Android)
      });
      root.querySelectorAll("[data-cn-wset]").forEach((c) => (c.onclick = () => set(c.dataset.cnWset, true)));
    },
    // The one wage field (0 Free, 100 % = 1:1, up to 200 %): told to the node as its free switch / wage (CNX.wageBody)
    async setWage(v) {
      const w = CNX.wageRound(v);
      if (!S.mesh) return toast("The relay wage needs the BYTE node on this device");
      const r = this.relay(), body = CNX.wageBody(w), old = r && r.wage === undefined;   // a node of whole percent: the field itself steps and rounds by 1 % (CNX.coarse), no nagging
      if (old && w > 0 && w < 100) toast("Less than 1:1 needs BYTE 0.76 on this device · set to 1:1 (100 %)");
      const m = await MeshNode.settings(body); if (m && m.name) S.mesh = m;
      if (S.settings) { S.settings.relayFree = !!body.relay_free; if (body.markup !== undefined) S.settings.relayMarkup = body.markup; if (typeof save === "function") save(); }
      draw(true);
    },
    // The number of relays (privacy) is set only in Settings > Privacy, one value for every connection in and out: chat,
    // calls, files, browser (owner 12.12. 09:16/09:17); no slider on Home or Earn, no quick choice anywhere else.
    async shareTap(id, priced) {
      if (typeof NB !== "undefined") NB.blur();
      const t = this.shareTiles(this.tiles()).find((x) => x.id === id), r = this.relay();
      if (!t) return;
      if (id === "hotspot" && t.state === "locked") { toast(CNX.ownHotspot(Hotspot.z).why || t.line); return draw(true); }
      // switching relaying over a way on: its price in BYTE in the same step (sheet «price», a tap on a step starts it)
      if (r && !priced && !CNX.shareOn(t, r, this.relaying())) { this.sheet = { kind: "price", id, start: true }; return draw(true); }
      if (!r) {   // older node: the way switch as before
        if (id === "hotspot") return Hotspot.own();
        if (id === "call" && window.PhoneCall) { this.sheet = { kind: "call" }; return draw(true); }
        return this.tap(id);
      }
      const on = !CNX.shareOn(t, r, this.relaying());
      if (on && !this.relayOn()) await this.setRelay(true);
      if (on !== !!t.allowed) {   // the way itself: open/close the own hotspot; switch Bluetooth, Sound, Call on (off stays for this device)
        if (id === "hotspot") await Hotspot.own();
        else if (on && id === "call" && window.PhoneCall) await PhoneCall.toggle();
        else if (on) await this.tap(id);
      }
      const r2 = this.relay() || r, has = r2.ways == null || r2.ways.includes(id);
      if (has !== on) { const m = await MeshNode.settings({ relay_ways: CNX.relayToggle(r2.choices || [], r2.ways, id) }); if (m && m.name) S.mesh = m; }
      toast(on ? `Relay over ${t.label} on · you earn for what runs through you` : `Relay over ${t.label} off`);
      draw(true);
    },
    // Home = only Connect (the big button with its state, the gear Advanced); the tab Earn (page("earn")) = what you earn,
    // ONE switch and ONE wage slider (owner 14.12. 16:25/16:33); what you share (BYTE only / BYTE + Internet) and over which
    // connections sits in Settings > Connection (settingsHtml). The first-start question and every sheet open over every page.
    // The choice BYTE only / BYTE + Internet with the gateway fee (Settings > Connection, card «Share your connection»)
    bridgeHtml(share, inet) {
      const b = CNX.bridge(this.relay(), share, this.relaying()), pr = CNX.wayPrice(this.relay(), "all");
      const cur = CNX.BRIDGE.find((x) => x[0] === b);
      const gw = CNX.pctText(share.markup);
      void pr;
      // Off is the big switch of the card (owner 14.12.): here only the two kinds of sharing
      return `<div class="cn-mode cn-bridge" role="radiogroup" aria-label="Share">${CNX.BRIDGE.filter(([id]) => id !== "off").map(([id, l, i]) =>
        `<button class="${b === id ? "on" : ""}" data-cn-bridge="${id}" role="radio" aria-checked="${b === id}" ${id === "inet" && !share.known ? "disabled" : ""}>${ic(i)}<span>${l}</span></button>`).join("")}</div>
        <small class="cn-hint cn-bhint">${esc(cur[3])}${b === "inet" && !inet.up ? " · starts with internet here" : ""}</small>
        ${b === "inet" ? `<div class="cn-fees"><span>Gateway fee</span>
          <button class="cn-price" data-cn-sheet="share" aria-label="${esc(`Gateway fee ${gw} on top`)}" title="Gateway fee">${ic("mesh")}<span>${esc(gw)}</span></button></div>` : ""}`;
    },
    // One line for the Settings overview: what this device shares and whether it gets internet over BYTE
    setLine() {
      const b = CNX.bridge(this.relay(), CNX.share(S.mesh), this.relaying());
      const sh = b === "off" ? "Sharing off" : b === "inet" ? "Sharing BYTE + Internet" : "Sharing BYTE only";
      const wd = window.WD && WD.z ? ` · Internet over BYTE: ${WD.nowLabel(WD.z)}` : "";
      return sh + wd;
    },
    // ---- 0.51 (owner 15.12. «von scratch, einfacher»): every function in ONE place, one switch per row, one sentence each.
    //   Home     = the connect circle + two cards: «Internet over BYTE» (I use) and «Relay for others» (others use me, I earn)
    //   Relay    = (from its Home card) what you earned, the switch, the wage, what runs through you, over which ways
    //   Settings › Ways to connect = the ways THIS device connects over, one switch each (no Use/Relay table any more)
    // A row: round icon with its state dot, name + one line, one switch. kind "use" = this device connects over it,
    // kind "relay" = others reach BYTE through you over it.
    wayRow(t, kind) {
      const r = this.relay();
      let on, attr, can = t.state !== "na", line = t.line, right = null;
      if (kind === "relay") {
        on = CNX.shareOn(t, r, this.relaying());
        attr = CNX.CARD_WAYS.includes(t.id) ? `data-hm-relay="${esc(t.id)}"` : `data-cn-relay="${esc(t.id)}"`;
        can = can && (!r || !Array.isArray(r.choices) || !r.choices.length || r.choices.includes(t.id));
        // a way this device cannot use right now says why (Phone call on phone D read a bare grey «Off», task 8c04)
        line = !can ? (t.line || "Not on this device") : on ? "Others reach BYTE through you over it" : "Off";
      } else if (t.id === "wifi") {
        // Wi-Fi (owner 15.12. 12:00): no switch, no «in/out». In a Wi-Fi, BYTE devices in the same Wi-Fi are found by
        // themselves; the row only says what is (the icon opens the networks nearby)
        const p = (this.useOf(t) || {}).path || {};
        on = !!p.allowed;
        line = p.present && !p.device_on ? "Wi-Fi is off on this device" : t.state === "on" ? "Connected · BYTE devices in the same Wi-Fi are found by themselves"
          : "BYTE devices in the same Wi-Fi are found by themselves";
        right = `<span class="hm-auto">Automatic</span>`;
      } else if (t.id === "hotspot") {
        // Hotspot (owner 15.12. 12:00): ONE switch = open your own hotspot so others connect to you (useful without
        // internet); others connect through you, so it relays over it. The owner's lock (PC, Laptop) is kept and says why.
        const st = CNX.ownHotspot(Hotspot.z);
        on = !!(st.on || st.share); attr = `data-hm-relay="hotspot"`; can = st.state !== "na";
        line = st.state === "locked" ? st.line : st.on ? `Open as ${st.ssid || "BYTE hotspot"} · others connect to you` : st.share ? st.line
          : "Open your own hotspot so others can connect to you · also without internet";
      } else {
        const u = this.useOf(t);
        if (t.id === "internet" && this.transport().known) { on = this.transport().on; attr = `data-cn-way="internet"`; }
        else if (u) { on = u.on; attr = u.attr; can = can && u.can; }
        else return "";
        if (t.id === "internet") line = on ? (/^Internet gateway:/.test(CNX.gatewayLine(S.mesh, true)) ? CNX.gatewayLine(S.mesh, true) : "BYTE also reaches devices over the internet") : "Off · BYTE stays fully offline";   // the gateway line of the old Advanced sheet
        else line = String(line || "").replace(/ · tap to let BYTE use it$/, "");   // the switch says that
      }
      const ssid = t.id === "hotspot" && kind === "use" && on && t.ssid ? String(t.ssid) : "";
      // a way the device cannot offer (no cable plugged in, no Bluetooth LE here) shows its switch OFF: the saved wish was
      // drawn as ON next to «not plugged in» (the laptop 23.12.2026, task 4c8f, M13); the wish itself stays saved
      const u0 = kind === "use" ? this.useOf(t) : null, offAtDevice = !!(u0 && u0.path && u0.path.present && !u0.path.device_on && t.id !== "hotspot");
      if (!can || offAtDevice) on = false;
      const st = !can || offAtDevice ? "na" : on ? (t.state === "na" ? "off" : t.state) : "off";
      const pr = kind === "relay" && this.expert() && can ? CNX.wayPrice(r, t.id) : null;
      const open = t.id === "hotspot" && Hotspot.z ? "host" : t.id === "call" && window.PhoneCall ? "call" : t.id === "wifi" ? "wifi" : t.id === "sound" && kind === "use" && this.soundBand() ? "sound" : "";
      const ball = `<span class="cn-ball">${ic(t.icon)}<i class="cn-dot"></i></span>`;
      const what = kind === "relay" ? `Relay over ${t.label}` : t.id === "hotspot" ? "Open your own hotspot" : `Use ${t.label}`;
      const sw = right || `<button class="switch ${on ? "on" : ""}" ${attr} role="switch" aria-checked="${!!on}" aria-label="${esc(`${what}: ${on ? "on" : "off"}`)}" ${can ? "" : "disabled"}></button>`;
      return `<div class="hm-way s-${st}" data-hm-row="${esc(t.id)}">
        ${open ? `<button class="hm-wayball" data-cn-sheet="${open}" aria-label="${esc(`${t.label} details`)}">${ball}</button>` : `<span class="hm-wayball">${ball}</span>`}
        <span class="t"><b>${esc(t.label)}</b><small title="${esc(line)}">${esc(line)}</small>${ssid ? `<button class="cn-ssid" data-cn-copy="${esc(ssid)}" aria-label="${esc(`Wi-Fi name ${ssid} · tap to copy`)}">${ic("wp_wifi")}<span>${esc(ssid)}</span></button>` : ""}</span>
        ${pr ? `<button class="cn-price ${pr.own ? "" : "cn-price-same"}" data-cn-price="${esc(t.id)}" aria-label="${esc(pr.own ? `Relay wage over ${t.label}: ${pr.text}` : `Relay wage over ${t.label}: same as your wage · tap for an own one`)}" title="${esc(pr.own ? `Own wage over ${t.label}` : "Same as your wage")}">${ic("cn_earn")}${pr.own ? `<span>${esc(pr.text)}</span>` : ""}</button>` : ""}
        ${sw}</div>`;
    },
    // Wi-Fi has no switch any more (owner 15.12. 12:00): a device whose Wi-Fi way was off gets it on once, quietly
    async wifiAuto() {
      if (this.wifiAutoDone || typeof Ways === "undefined" || !Ways.z) return;
      const p = (Ways.z.paths || []).find((x) => x.id === "wifi");
      this.wifiAutoDone = true;
      if (p && p.present && !p.allowed) { await Ways.toggle("wifi", true); if (typeof NB !== "undefined") await NB.syncWays(); draw(true); }
    },
    // Settings › Ways to connect: the ways this device connects over (one switch each), its mobile limit, a hint when the
    // device itself has the way off. Relaying over a way is on the Relay page, internet over BYTE on Home.
    settingsHtml() {
      const tiles = this.tiles();
      const rows = this.connTiles(tiles).filter((t) => t.id !== "call").map((t) => {
        const html = this.wayRow(t, "use"); if (!html) return "";
        const u = this.useOf(t), p = u && u.path, W = typeof Ways !== "undefined" ? Ways : null;
        const limit = p && p.cost && p.allowed && W ? W.limitRow(p) : "";
        const offAtDevice = p && p.present && !p.device_on && ["wifi", "bluetooth", "mobile"].includes(p.id);
        return html + limit + (offAtDevice ? `<div class="row cn-row-hint"><div class="t"><small>This is switched off on the device itself.</small></div><button class="chip" data-way-settings="${esc(p.id)}">Open settings</button></div>` : "");
      }).filter(Boolean);
      // «Others join here» while the own hotspot is open: the big Wi-Fi QR, the reason for a password, the BYTE page (owner 21.12.2026)
      const jn = CNX.hotspotJoin(Hotspot.z, Hotspot.android());
      const join = jn && window.qrSvg ? `<section class="glass hm-sec cn-join"><div class="hm-sec-h">${ic("qr")}<b>Others join here</b></div>${CNX.joinHtml(jn, 240)}</section>` : "";
      // draft 1.1.2027 (owner 14:39): two headed parts. «How I connect» = the ways this device reaches other BYTE devices
      // (nothing to set: every way that is on is used); «Share with others» = the own hotspot (others connect to you) and
      // the internet sharing (others reach the internet through you, the gateway), both from the same tiles
      const share = rows.filter((h) => /data-hm-relay="hotspot"|data-cn-relay="hotspot"/.test(h)), mine = rows.filter((h) => !share.includes(h));
      const b = CNX.bridge(this.relay(), CNX.share(S.mesh), this.relaying());
      const inetRow = `<div class="hm-row"><span class="hm-ball ${b === "inet" ? "on" : ""}">${ic("mesh")}</span><span class="t"><b>Share my internet</b><small>${b === "inet" ? "On · others reach the internet through you · websites see your address" : b === "byte" ? "Off · only BYTE data of others passes through you" : "Off · relaying is off (Earn › Relay)"}</small></span><button class="chip" data-go="earn" data-en-relay="1">${ic("cn_earn", "i")} Earn › Relay</button></div>`;
      return `<div class="hm hm-set">
        <section class="glass hm-sec"><div class="hm-sec-h">${ic("cn_connect")}<b>How I connect</b></div>
          <small class="hm-hint">The ways this device reaches other BYTE devices · every way that is on is used, nothing to set.</small>
          <div class="hm-ways">${mine.join("") || `<span class="cn-none">No connection on this device</span>`}</div></section>
        <section class="glass hm-sec"><div class="hm-sec-h">${ic("share")}<b>Share with others</b></div>
          <small class="hm-hint">Others connect to you, or reach the internet through you.</small>
          <div class="hm-ways">${share.join("")}${inetRow}</div></section>
        ${join}
        ${this.firstAsk() ? "" : this.sheetHtml()}</div>`;
    },
    // One line: is this device a relay right now (Home card, Settings link)
    relayLine() {
      if (!this.relay() && !S.mesh) return "Needs the BYTE node on this device";
      const b = CNX.bridge(this.relay(), CNX.share(S.mesh), this.relaying());
      if (b === "off") return "Off · nothing runs through you";
      // fmtShort carries the unit (B, kB, MB …) since 0.65: no second «BYTE» behind it (the card read «0 B BYTE earned today»; task 909d, T3, G7)
      const today = typeof EARN !== "undefined" ? (EARN.roleToday ? EARN.roleToday(S.mesh) : EARN.today(S.mesh)) : 0;   // the relay role alone (0.107): the stake earns in the Wallet
      const short = typeof fmtShort === "function" ? fmtShort(today, 9) : String(today);
      return `On · ${short} earned today${b === "inet" ? " · with internet" : ""}`;
    },
    // Home card «Internet over BYTE»: the node's whole-device state (ui/wholedevice.js WD.slot draws it and keeps it fresh)
    inetCard() {
      const wd = window.WD ? WD.slot() : "";
      return `<div class="cn-wdbox hm-wdbox">${wd || `<div class="glass hm-card s-na"><span class="hm-open" style="cursor:default"><span class="hm-ball">${ic("mesh")}</span><span class="t"><b>Internet over BYTE</b><small>${window.WD ? "Not available on this node yet" : "Not on this device"}</small></span></span></div>`}</div>`;
    },
    // The Devices sheet (0.106): three round numbers, the ways with their quality, the own devices by name, one line of facts;
    // glass and round, an icon before every word. Nobody else is named (owner 15.12.2026 01:26).
    peersHtml(p, own) {
      const num = (v) => (v == null ? "—" : typeof fmtCount === "function" ? fmtCount(v) : String(v));
      const stat = (icon, v, l, on) => `<div class="hm-pstat ${on ? "s-on" : ""}"><span class="hm-mini ${on ? "s-on" : ""}">${ic(icon)}</span><b>${num(v)}</b><small>${l}</small></div>`;
      const stats = `<div class="hm-pstats">${stat("cn_connect", p.direct, "direct", p.direct > 0)}${stat("nb_nearby", p.total, "in BYTE", p.total > 1)}${stat("share", p.relays, p.relays === 1 ? "relay" : "relays", p.relays > 0)}</div>`;
      const ways = p.ways.length ? `<div class="hm-pways">${p.ways.map((w) => `<span class="hm-pway q-${w.q || "none"}" title="${esc(`${w.label}: ${w.n} ${w.n === 1 ? "link" : "links"}${w.rtt != null ? ` · ${w.rtt} ms` : ""}`)}"><span class="hm-mini s-on">${ic(w.icon)}</span><b>${esc(w.label)}</b><small><i class="hm-pdot"></i>${w.n > 1 ? `${w.n} · ` : ""}${w.rtt != null ? `${w.rtt} ms` : "linked"}</small></span>`).join("")}</div>`
        : `<p class="cn-facts">${this.offWhy() || (this.searching() ? "Looking for devices …" : "No direct link right now")}</p>`;
      const mine = own.length ? `<div class="hm-pown">${own.map((d) => `<span class="hm-pdev ${d.online ? "s-on" : ""}"><span class="hm-mini ${d.online ? "s-on" : ""}">${ic(d.icon)}</span><b>${esc(d.name)}</b><small>${d.self ? "this device" : d.online ? "online" : "offline"}${d.chip === true ? " · chip" : d.chip === false ? " · no chip" : ""}</small></span>`).join("")}</div>`
        : `<button class="chip hm-padd" data-push="adddevice">${ic("plus")}<span>Add your other devices</span></button>`;
      const inet = p.exits != null ? `<p class="cn-facts">${ic("mesh")}<span>${p.exits ? `${p.exits} ${p.exits === 1 ? "exit" : "exits"} to the internet in reach` : "No exit to the internet in reach"}</span></p>` : "";
      return `<div class="hm-peers">${stats}<h4>Linked over</h4>${ways}<h4>Your devices</h4>${mine}${inet}<p class="cn-facts">${ic("shield")}<span>Others stay nameless here · only your own devices are named</span></p></div>`;
    },
    // The card line in two rows (0.106, task f4c1): «On · 21.09 kB earned today» and under it what runs through you, in the
    // words of the Relay page chips; one row read «… earned today · with…» on a 360 px phone (phone A, 23.12.)
    relayLines() {
      if (!this.relay() && !S.mesh) return [this.relayLine(), ""];
      const b = CNX.bridge(this.relay(), CNX.share(S.mesh), this.relaying());
      if (b === "off") return [this.relayLine(), ""];
      const today = typeof EARN !== "undefined" ? (EARN.roleToday ? EARN.roleToday(S.mesh) : EARN.today(S.mesh)) : 0;   // the relay role alone (0.107): the stake earns in the Wallet
      const short = typeof fmtShort === "function" ? fmtShort(today, 9) : String(today);
      // the number holds the relay reward of this device's chip place (the 80 % relay share of the round reward); the owner
      // 25.12.2026 22:35 («Is Round Reward always from the relay?», task 16d3) and 23:54 (task d441: the same word as in History)
      const rw = (S.mesh && S.mesh.earn && S.mesh.earn.reward && S.mesh.earn.reward.today) || 0, hasRw = /[1-9]/.test(String(rw).split(".")[0] || "");
      return [`On · ${short} earned today`, `${b === "inet" ? "BYTE + Internet" : "BYTE only"}${hasRw ? " · incl. relay reward" : ""}`, this.stuckLine()];
    },
    // rounds nobody certifies (0.110, task b235; owner 24.12.: «Rounds should not get stuck»): the node counts
    // the rounds since the last certificate (rounds.stuck); past rounds.stuck_warn (4) the card says so in the warn
    // colour, because no relay or stake reward is paid anywhere until the chip places certify again (23./24.12.: 17 h unseen)
    stuck() { const r = (S.mesh && S.mesh.rounds) || {}; const n = Number(r.stuck) || 0; return n > (Number(r.stuck_warn) || 4) ? n : 0; },
    stuckLine() {
      const n = this.stuck(); if (!n) return "";
      const h = Math.round(n * ((((S.mesh || {}).rounds || {}).round_s) || 600) / 3600);
      return h >= 1 ? `No round paid for ${h} h` : `${n} rounds not paid`;
    },
    // Home card «Network» (draft 1.1.2027): the round the network is in, how many devices this node sees, the relays passing
    // data on; a tap opens the Explorer (until this draft reached from the Wallet). Numbers from the node's status only.
    networkCard() {
      const m = S.mesh || {}, r = m.rounds || {}, round = Number(r.round) || 0;
      const devs = Array.isArray(m.mesh) ? m.mesh.length : 0, relays = Array.isArray(m.links) ? m.links.filter((l) => l && l.relay).length : null;
      const num = (v) => (typeof fmtCount === "function" ? fmtCount(v) : String(v));
      const parts = round ? [`Round ${num(round)}`] : [];
      if (devs) parts.push(`${num(devs)} ${devs === 1 ? "device" : "devices"} in BYTE`);
      if (relays) parts.push(`${num(relays)} ${relays === 1 ? "relay" : "relays"}`);
      const line = parts.length ? parts.join(" · ") : m.name ? "Rounds, payments, accounts, the map" : "Needs the BYTE node on this device";
      return `<div class="glass hm-card hm-network ${round ? "s-on" : "s-off"}">
        <button class="hm-open" data-push="explorer" aria-label="Network · Explorer"><span class="hm-ball">${ic("explorer")}</span>
          <span class="t"><b>Network</b><small>${esc(line)}</small></span>${ic("arrow")}</button></div>`;
    },
    relayCard() {
      const b = CNX.bridge(this.relay(), CNX.share(S.mesh), this.relaying()), on = b !== "off";
      return `<div class="glass hm-card hm-relay s-${on ? "on" : "off"}${on && this.stuck() ? " s-stuck" : ""}">
        <button class="hm-open" data-push="relay" aria-label="Relay for others · details"><span class="hm-ball">${ic("share")}</span>
          <span class="t"><b>Relay for others</b><small>${on ? this.relayLines().filter(Boolean).map((x) => esc(x)).join("<br>") : "Pass on encrypted data of others and earn BYTE"}</small></span>${ic("arrow")}</button>
        <button class="switch ${on ? "on" : ""}" id="cn-earn-sw" role="switch" aria-checked="${on}" aria-label="Relay for others"></button></div>`;
    },
    page(which) {
      const earn = which === "earn";
      const devs = this.devices(), tiles = this.tiles(), sp = CNX.split(devs), n = sp.linked.filter((d) => d.connected).length;
      const h = this.hero(n, tiles), inBYTE = this.auto() || n > 0;
      const name = (S.mesh && S.mesh.name) || (S.state && S.state.name) || "This device";
      const build = typeof buildLine === "function" ? buildLine(typeof UP !== "undefined" ? UP.s : null) : "";
      const share = CNX.share(S.mesh), inet = this.inet();
      const over = this.firstAsk() ? this.firstHtml() : this.sheetHtml();
      if (!earn) {
        // Home: the circle (tap = in BYTE on/off, the pill = who is connected, the strip = which ways), then the two cards
        const ways = tiles.filter((t) => t.allowed && t.group === "direct" && t.state !== "na");
        // draft 1.1.2027 (branch ia-five-tabs): Settings is no tab on a phone, the round gear at the top right of Home opens it;
        // the Relay card moved to the Earn tab (ui/earn.js), the Network card (round, devices, a tap = the Explorer) took its place
        return `<div class="hm hm-home ${n ? "linked" : ""} ${inBYTE ? "in" : "out"}">
          <section class="glass hm-top">
            <div class="connect-frame cn-frame"><button class="connect ${h.cls}" id="cn-go" role="switch" aria-checked="${this.auto()}" aria-label="Connect to BYTE">
              <span class="connect-ring"></span>${ic("cn_connect")}<b class="connect-label">${h.label}</b></button></div>
            <span class="hm-topt"><b class="cn-title">${n ? "You are in BYTE" : "Connect to BYTE"}</b>
            <button class="cn-state ${n ? "on" : ""}" ${h.fix ? `data-cn-fix="${h.fix}"` : 'data-cn-sheet="peers"'} aria-label="${esc(h.fix ? h.line : `${h.line} · devices`)}"><i></i><span role="status">${esc(h.line)}</span></button>
            <button class="hm-waysline" data-push="set_connection" aria-label="Ways to connect">${ways.slice(0, 6).map((t) => `<span class="hm-mini s-${t.state}" title="${esc(`${t.label}: ${t.line}`)}">${ic(t.icon)}</span>`).join("")}<small>${ways.length ? `${ways.length} ${ways.length === 1 ? "way" : "ways"} on` : "Choose ways to connect"}</small>${ic("arrow")}</button></span>
          </section>
          ${this.inetCard()}
          ${this.networkCard()}
          <small class="cn-build hm-build" title="${esc(build)}">${CNX.buildRows(name, build).map((x) => `<span>${esc(x)}</span>`).join("")}</small>
          ${over}</div>`;
      }
      // Relay (0.107, owner 23.12.2026 19:33 «a mess, where all the numbers are»): ONE number, what the relay role
      // earned today (relaying net + gateway + hosting + the chip place's round reward, EARN.roleToday; the stake earns in
      // the Wallet), one calm line «7 days · in total», and everything else folded behind «Details» (the sources it adds
      // up from, what runs through you right now and in total); then the switch with the wage, what runs through you, the ways
      const unit = typeof E !== "undefined" ? E.name : "BYTE";
      const E0 = typeof EARN !== "undefined" ? EARN : null;
      const pick = (k, k2) => (E0 ? (E0[k] ? E0[k](S.mesh) : E0[k2](S.mesh)) : 0);
      const today = pick("roleToday", "today"), week = pick("roleWeek", "week"), total = pick("roleTotal", "total");
      const full = (v) => (typeof fmtFull === "function" ? fmtFull(v) : String(v)), shortOf = (v, n) => (typeof fmtShort === "function" ? fmtShort(v, n) : full(v));
      const numEl = (v, l, kind) => `<button class="cn-num cn-num-${kind}" data-cn-full="${esc(`${full(v)} ${unit} ${l}`)}" title="${esc(`${full(v)} ${unit}`)}" aria-label="${esc(`${full(v)} ${unit} ${l}`)}"><b>${esc(shortOf(v, 14))}</b><small>${l}</small></button>`;
      const r = this.relay(), b = CNX.bridge(r, share, this.relaying()), on = b !== "off";
      const w = CNX.wageOf(r), fors = (r && r.for) || [];
      const det = this.earnDetails();
      const srcRows = typeof Earnings !== "undefined" && Earnings.rowsHtml ? Earnings.rowsHtml(S.mesh, { skip: ["stake"] }) : "";
      const flow = this.flowHtml(r, unit);
      const hero = `<section class="glass hm-sec hm-earn">
          <div class="cn-earn-nums">${numEl(today, "earned today", "main")}
            <button class="cn-num cn-earn-line" data-cn-full="${esc(`${full(week)} ${unit} in 7 days · ${full(total)} ${unit} in total`)}" aria-label="${esc(`${full(week)} ${unit} in 7 days, ${full(total)} ${unit} in total`)}"><small>${esc(shortOf(week, 11))} in 7 days · ${esc(shortOf(total, 11))} in total</small></button></div>
          ${srcRows || flow ? `<button class="cn-mini cn-earn-more ${det ? "on" : ""}" data-cn-earndet aria-expanded="${det}" aria-controls="cn-earn-det">${ic("hs_down")}<span>Details</span></button>
          <div class="cn-earn-det" id="cn-earn-det" ${det ? "" : "hidden"}>${srcRows}${flow}${srcRows ? `<small class="hm-hint">Together: the number on top · your stake earns in the Wallet</small>` : ""}</div>` : ""}</section>`;
      const main = `<section class="glass hm-sec">
          <div class="hm-row"><span class="hm-ball ${on ? "on" : ""}">${ic("share")}</span><span class="t"><b>Relay for others</b><small>${on ? "Encrypted data of others runs through you" : "Off · nothing runs through you"}</small></span>
            <button class="switch ${on ? "on" : ""}" id="cn-earn-sw" role="switch" aria-checked="${on}" aria-label="Relay for others"></button></div>
          ${!inBYTE ? `<button class="cn-hint cn-later-hint" data-go="home">${ic("cn_connect")}Connect on Home first · then others can use your connections</button>` : ""}
          ${on && r ? CNX.feeCardHtml("main", w, { coarse: CNX.coarse(r) }) : ""}
        </section>`;
      const what = on && r ? `<section class="glass hm-sec"><div class="hm-sec-h">${ic("mesh")}<b>What runs through you</b></div>${this.bridgeHtml(share, inet)}</section>` : "";
      // over which ways: every way by default; one switch per way (and its wage) only after «Choose» (owner 15.12. 12:00:
      // no in/out per way on the first view). The hotspot is no row here: opening it is its switch in Ways to connect.
      const ex = this.expert(), all = !r || r.ways == null;
      // only ways the node can relay over (relayways.WAYS = r.choices): SMS stood here as a dead grey «Off» row (task 8c04)
      const relayable = (t) => !r || !Array.isArray(r.choices) || !r.choices.length || r.choices.includes(t.id);
      const rows = on && ex ? this.connTiles(tiles).filter((t) => t.id !== "hotspot" && relayable(t)).map((t) => this.wayRow(t, "relay")).filter(Boolean) : [];
      const ways = on ? `<section class="glass hm-sec"><div class="hm-sec-h">${ic("cn_connect")}<b>${ex ? "Over these ways · relay for others" : "Over every way"}</b><button class="cn-mini cn-more ${ex ? "on" : ""}" data-cn-expert aria-pressed="${ex}">${ex ? "Done" : "Advanced"}</button></div>
          ${ex ? `<small class="hm-hint">Which of the ways this device connects over may carry data of others, and the wage per way · how YOU connect is set under Settings › Ways to connect</small><div class="hm-ways">${rows.join("") || `<span class="cn-none">No connection on this device</span>`}</div>` : `<small class="hm-hint">${all ? "Data of others runs over every way this device connects over (Wi-Fi, hotspot, Bluetooth, cable, internet) · nothing to set" : "Only the ways chosen under Advanced carry data of others"}</small>`}
          ${fors.length ? `<div class="cn-peers cn-for"><span class="cn-for-h">Relaying for</span>${fors.map((e) => this.forChip(e)).join("")}</div>` : ""}</section>` : "";
      return `<div class="hm hm-relaypage">${hero}${main}${what}${ways}${over}</div>`;
    },
    // What the relay passed on (owner 23.12.2026, task 451b): in total (data, requests, the net earnings) and right now
    // (the rate of the last seconds, transfers running). From the node's relay.live and relay.income (counters.forwarded, e4bf).
    // Two rows inside the «Details» fold of the Relay page since 0.107 (no card of their own)
    flowHtml(r, unit) {
      const lv = r && r.live;
      if (!lv) return "";
      const inc = r.income || {}, net = Number(inc.net) || 0;
      const rate = Number(lv.rate) || 0, open = Number(lv.open) || 0;
      const now = rate > 0 || open > 0
        ? `${rate > 0 ? `${CNX.bytes(rate)}/s` : "Waiting for data"} · ${open} ${open === 1 ? "transfer" : "transfers"} running`
        : "Nothing runs through you right now";
      const tot = lv.bytes > 0 ? `${CNX.bytes(lv.bytes)} in ${lv.requests} ${lv.requests === 1 ? "request" : "requests"}` : "Nothing passed on yet";
      // fmtShort carries the unit (B, kB, MB …, 0.65): no second «BYTE» behind it (it read «25.35 MB BYTE earned net»; task 4c8f, P12 / M2 / R3 / W7)
      const earned = typeof fmtShort === "function" ? fmtShort(net, 11) : `${net} ${unit}`;
      return `<div class="hm-flow">
          <div class="hm-row"><span class="hm-ball ${rate > 0 || open > 0 ? "on" : ""}">${ic("share")}</span><span class="t"><b>Right now</b><small id="hm-flow-now">${esc(now)}</small></span></div>
          <div class="hm-row"><span class="hm-ball">${ic("mesh")}</span><span class="t"><b>Passed on in total</b><small>${esc(tot)}${net > 0 ? ` · ${esc(earned)} earned net` : ""}</small></span></div></div>`;
    },
    // the «Details» fold of the Relay page (sources, passed on): closed unless opened once on this device (0.107)
    earnDetails() { try { return localStorage.getItem("byte.earn.details") === "1"; } catch (e) { return false; } },
    toggleEarnDetails() {
      const v = !this.earnDetails();
      try { localStorage.setItem("byte.earn.details", v ? "1" : "0"); } catch (e) { /* display only */ }
      const d = document.getElementById("cn-earn-det"), b = document.querySelector("[data-cn-earndet]");
      if (d) d.hidden = !v;
      if (b) { b.setAttribute("aria-expanded", String(v)); b.classList.toggle("on", v); }
    },
    // Advanced (the gear on Home): the other ways (Wi-Fi, cable, USB …; the share ways are on Home), the devices, With internet / Fully offline, Host and Relay, the gateway fee,
    // this device and the old settings page. A sheet opened from here comes back here on close.
    advHtml() {
      const devs = this.devices(), tiles = this.tiles(), sp = CNX.split(devs);
      const r = this.relay(), on = this.relayOn(), fors = (r && r.for) || [];
      const price = typeof PRICE === "undefined" ? "" : r && (r.wage !== undefined || r.price !== undefined) ? PRICE.wageLabel(r.free ? 0 : r.wage !== undefined ? r.wage : r.price)
        : PRICE.label(r && r.markup !== undefined ? { free: r.free, markup: r.markup } : PRICE.of(S.mesh, "relay", S.settings));   // the wage or Free (ui/price.js)
      const tr = this.transport(), gw = CNX.gatewayLine(S.mesh, tr.on), inet = this.inet(), share = CNX.share(S.mesh);
      const roles = CNX.roles(Hotspot.z, on, share, inet, fors.filter((e) => e.active).length).filter((x) => x.id !== "share");   // Share internet is on Home
      const role = (x) => `<button class="cn-role s-${x.state}" ${x.id === "host" ? `data-go="hosting"` : `data-cn-role="${x.id}" role="switch" aria-checked="${x.on}" id="cn-relay"`}
          aria-label="${esc(`${x.label}: ${x.why} · ${x.line}`)}" title="${esc(`${x.label}: ${x.why} (${x.eg}) · ${x.line}`)}"><span class="cn-ball">${ic(x.icon)}<i class="cn-dot"></i></span><b>${esc(x.label)}</b><small>${esc(x.line)}</small></button>`;
      return `<h4 class="cn-h4">Other ways<button class="cn-mini" data-cn-sheet="ways">Details</button></h4>
        <div class="cn-balls">${tiles.filter((t) => t.group === "direct" && !this.ADV_HIDE.includes(t.id)).map((t) => this.ball(t, "way")).join("") || `<span class="cn-none">No ways found on this device</span>`}</div>
        <h4>Devices</h4><div class="cn-peers"><span class="cn-none">${esc(CNX.peerCount(sp.linked.length))}</span></div>
        <h4 class="cn-h4">Internet<small class="cn-inet">${esc(CNX.ownInet(inet))}</small></h4>
        ${tr.known ? `<div class="cn-mode" role="radiogroup" aria-label="Internet">
          <button class="${tr.on ? "on" : ""}" data-cn-mode="1" role="radio" aria-checked="${tr.on}">${ic("mesh")}<span>With internet</span></button>
          <button class="${tr.on ? "" : "on"}" data-cn-mode="0" role="radio" aria-checked="${!tr.on}">${ic("offline")}<span>Never use the internet</span></button></div>
        <small class="cn-gw">${tr.on ? "Relays hide who pays whom, but over the internet your provider still sees that you use BYTE." : "Only nearby devices: Wi-Fi, hotspot, Bluetooth, cable. No payment, page or relay of yours runs over the internet."}</small>` : ""}
        ${gw ? `<small class="cn-gw ${/^Internet gateway:/.test(gw) ? "on" : ""}">${esc(gw)}</small>` : ""}
        <h4 class="cn-h4">Roles<small class="cn-earn">${esc(`Earned ${fmt(typeof HM !== "undefined" ? HM.today() : 0)} · relay ${price}`)}</small></h4>
        <div class="cn-role-row cn-role-2">${roles.map(role).join("")}</div>
        ${on && fors.length ? `<div class="cn-peers cn-for"><span class="cn-for-h">Relaying for</span>${fors.map((e) => this.forChip(e)).join("")}</div>` : ""}
        <div class="cn-sheet-acts cn-adv-acts">
          <button class="chip" data-cn-sheet="share">${ic("mesh")} Gateway fee</button>
          <button class="chip" data-cn-sheet="me">${ic(deviceIcon((S.mesh && S.mesh.name) || ""))} This device</button>
          <button class="chip" data-go="set_connection">${ic("settings")} All settings</button></div>`;
    },
  };

  // Home is the Connect page (one tab). An old link to "connect" lands on Home.
  PAGES.home = () => CN.page("home");
  // Relay for others: no tab since 0.51, it opens from its card on Home (and the link in Settings › Ways to connect)
  PAGES.relay = () => CN.page("earn");
  TITLES.relay = "Relay for others";
  TITLES.earn = "Prices";   // the older detail page (relay and gateway price), one level deeper
  AFTER.home = () => {
    const g = $("#cn-go"); if (g) g.onclick = () => CN.setAuto(!CN.auto());
    document.querySelectorAll("[data-cn-way]").forEach((b) => (b.onclick = () => CN.tap(b.dataset.cnWay)));
    document.querySelectorAll("[data-cn-relay]").forEach((b) => (b.onclick = () => CN.relayTap(b.dataset.cnRelay)));
    const ed = $("[data-cn-earndet]"); if (ed) ed.onclick = () => CN.toggleEarnDetails();
    document.querySelectorAll("[data-cn-link]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); NB.link(b.dataset.cnLink, b.dataset.on === "1"); }));
    // a sheet opened from Advanced comes back to Advanced on close
    const from = () => (CN.sheet && (CN.sheet.kind === "adv" || CN.sheet.from) ? "adv" : null);
    document.querySelectorAll("[data-cn-dev]").forEach((r) => (r.onclick = () => { CN.sheet = { kind: "dev", key: r.dataset.cnDev, from: from() }; draw(true); }));
    document.querySelectorAll("[data-cn-sheet]").forEach((b) => (b.onclick = () => { const k = b.dataset.cnSheet; CN.sheet = { kind: k, from: k === "adv" ? null : from() }; if (k === "peers" && typeof OD !== "undefined") { OD.load().then(() => { if (CN.sheet && CN.sheet.kind === "peers") draw(true); }); draw(true); } else if (k === "wifi") { CN.wifi = null; CN.wifiScan(); } else if (k === "call" && window.PhoneCall) { PhoneCall.load().then(() => { if (typeof CT !== "undefined") CT.load(); draw(true); }); draw(true); } else draw(true); }));
    document.querySelectorAll("[data-cn-band]").forEach((b) => (b.onclick = () => { if (window.SoundSearch) window.SoundSearch.setBand(b.dataset.cnBand); draw(true); }));
    // the pill names a system switch as the cure (Wi-Fi off): a tap opens that setting, as a tap on the way's tile does
    document.querySelectorAll("[data-cn-fix]").forEach((b) => (b.onclick = () => { const id = b.dataset.cnFix; toast(CNX.OFF_WHY[id] || ""); if (typeof Ways !== "undefined" && Ways.call) Ways.call("settings", { id }); }));
    document.querySelectorAll("[data-cn-close]").forEach((b) => (b.onclick = () => { CN.sheet = CN.sheet && CN.sheet.from ? { kind: CN.sheet.from } : null; CN.hostSsid = null; draw(true); }));
    document.querySelectorAll("[data-cn-role]").forEach((b) => (b.onclick = () => {
      if (b.dataset.cnRole === "relay") return CN.setRelay(!CN.relayOn());
      if (b.dataset.cnRole === "share") { CN.sheet = { kind: "share" }; return draw(true); }   // the gateway sheet: switch, fee, fast/cheap
    }));
    document.querySelectorAll("[data-cn-hot]").forEach((b) => (b.onclick = () => Hotspot.own()));
    document.querySelectorAll("[data-cn-share]").forEach((b) => (b.onclick = () => CN.shareTap(b.dataset.cnShare)));
    document.querySelectorAll("[data-hm-relay]").forEach((b) => (b.onclick = () => CN.shareTap(b.dataset.hmRelay, true)));   // one tap = on/off, the wage per way has its own chip
    document.querySelectorAll('[data-cn-use="hotspot"]').forEach((b) => (b.onclick = () => Hotspot.set(!(Hotspot.z && Hotspot.z.enabled))));
    document.querySelectorAll("[data-cn-na]").forEach((b) => (b.onclick = () => toast(b.title)));
    document.querySelectorAll("[data-cn-add]").forEach((b) => (b.onclick = () => CN.addCard(b.dataset.cnAdd)));
    document.querySelectorAll("[data-cn-rm]").forEach((b) => (b.onclick = () => CN.removeCard(b.dataset.cnRm)));
    document.querySelectorAll("[data-cn-price]").forEach((b) => (b.onclick = () => { CN.sheet = { kind: "price", id: b.dataset.cnPrice }; draw(true); }));
    document.querySelectorAll("[data-cn-fyes]").forEach((b) => (b.onclick = () => { CN.firstState().yes = b.dataset.cnFyes === "1"; draw(true); }));
    CN.bindWage("first", (v) => { CN.firstState().w = v; }, (v) => { CN.firstState().w = v; });
    const fg = $("#cn-first-go"); if (fg) fg.onclick = () => CN.firstGo();
    // the wage sheet of one way: the slider sets the way's wage and stays open; «Same as your wage» drops the own wage; «Start …» closes and starts the way
    CN.bindWage("way", null, (v) => CN.setWayPrice(CN.sheet && CN.sheet.id, v, true));
    const wsame = $("[data-cn-wsame]"); if (wsame) wsame.onclick = () => CN.setWayPrice(CN.sheet && CN.sheet.id, CNX.wageOf(Object.assign({}, CN.relay(), { free: false })), true);
    const wstart = $("[data-cn-wstart]"); if (wstart) wstart.onclick = () => { const rg = document.querySelector('[data-cn-wage="way"] .cn-wage-in'); CN.setWayPrice(CN.sheet && CN.sheet.id, rg ? rg.value : CNX.wageOf(CN.relay())); };
    const ssw = $("#cn-share-sw"); if (ssw) ssw.onclick = () => CN.setShare(!CNX.share(S.mesh).on);
    document.querySelectorAll("[data-cn-bridge]").forEach((b) => (b.onclick = () => CN.setBridge(b.dataset.cnBridge)));
    const esw = $("#cn-earn-sw"); if (esw) esw.onclick = () => CN.setEarn(!esw.classList.contains("on"));
    CN.bindWage("main", null, (v) => CN.setWage(v));
    document.querySelectorAll("[data-cn-expert]").forEach((b) => (b.onclick = () => CN.setExpert(!CN.expert())));
    CN.bindWage("fee", (v) => { CN.gwFee = v; }, (v) => CN.setGwFee(v));   // the gateway fee on top: the same number field (0.182)
    document.querySelectorAll("[data-cn-prof]").forEach((b) => (b.onclick = () => CN.setProfile(b.dataset.cnProf)));
    document.querySelectorAll("[data-cn-mode]").forEach((b) => (b.onclick = () => { const on = b.dataset.cnMode === "1"; if (on !== CN.transport().on) CN.setTransport(on); }));
    const ws = $("#cn-wifi-sw"); if (ws) ws.onclick = () => CN.tap("wifi");
    const wset = $("[data-cn-wifi-settings]"); if (wset) wset.onclick = () => Ways.call("settings", { id: "wifi" });
    const rs = $("[data-cn-rescan]"); if (rs) rs.onclick = () => CN.wifiScan();
    document.querySelectorAll("[data-cn-join]").forEach((b) => (b.onclick = () => CN.wifiJoin(b.dataset.cnJoin)));
    document.querySelectorAll("[data-cn-passform]").forEach((f) => (f.onsubmit = (e) => { e.preventDefault(); const i = f.querySelector("input"); CN.wifiJoin(f.dataset.cnPassform, i ? i.value : ""); }));
    const pi = $("#cn-pass"); if (pi) { pi.oninput = () => { if (CN.wifi) CN.wifi.passVal = pi.value; }; if (document.activeElement !== pi && !pi.value) pi.focus(); }
    const si = $("#cn-ssid"); if (si) si.oninput = () => { CN.hostSsid = si.value; };
    document.querySelectorAll("[data-cn-copy]").forEach((b) => (b.onclick = async () => { const v = b.dataset.cnCopy; try { await navigator.clipboard.writeText(v); toast(`Copied ${v}`); } catch (e) { toast(v); } }));
    document.querySelectorAll("[data-cn-host]").forEach((b) => (b.onclick = () => { const i = $("#cn-ssid"); Hotspot.create(b.dataset.cnHost === "1", i && i.value.trim() ? i.value.trim().slice(0, 32) : ""); }));
    document.querySelectorAll("[data-cn-portal]").forEach((b) => (b.onclick = () => Hotspot.setCaptiveForeign(b.dataset.cnPortal === "1")));
    if (typeof Connection !== "undefined") Connection.bind();
    if (window.PhoneCall) PhoneCall.bind();
    CN.wifiAuto();
  };
  AFTER.relay = () => AFTER.home();

  PAGES.connect = () => { setTimeout(() => go("home", { noHistory: true })); return ""; };

  // Settings > Connection: one beginner switch for the hotspot, the same state as the tile on Home
  if (false) Hub.add("connection", 15, () => (Hotspot.z && Hotspot.z.present !== false ? Hub.card(`<div class="row"><div class="tile quiet">${ic("cn_hotspot")}</div><div class="t"><b>Find each other automatically (hotspot)</b><small>${esc(CNX.hotspotState(Hotspot.z).line)}</small></div>${Hub.sw("s-hotspot", !!Hotspot.z.enabled, "Find each other automatically (hotspot)")}</div>`) : ""),
    () => { const b = $("#s-hotspot"); if (b) b.onclick = () => Hotspot.set(!Hotspot.z.enabled); });
  // Settings > Connection: the simple way first
  // (0.25, task 9158: no «Connect to the network» row here, Home is the tab; no second hotspot switch, the Hotspot card below is the one place)
  // Settings > Connection: «Internet over BYTE» (receive) and «Share your connection» (what and over which connections),
  // moved here from Earn (owner 14.12. 16:25/16:33); the same sheets and clicks as on Earn
  Hub.add("connection", 12, () => CN.settingsHtml(), () => AFTER.home());   // before the ways (paths.js, 20)

  // Which shell runs the page (android / shell / browser): the CSS leaves the backdrop blur out on Android (grey box, 21:48)
  try { document.documentElement.dataset.host = typeof hostKind === "function" ? hostKind() : "browser"; } catch (e) { /* no DOM */ }
  window.addEventListener("DOMContentLoaded", () => {
    Hotspot.load(); Stick.load();
    // Live while Home or Earn is open: ways, scan, hotspot and chat neighbours; redraw only on a real change
    setInterval(async () => {
      const here = S.page === "home" || S.page === "relay" || S.page === "set_connection";   // Home, the tab Earn, Settings > Connection (its cards)
      CN.tick = (CN.tick || 0) + 1;
      if (!here && CN.tick % 4) return;   // elsewhere: the hotspot every 12 s
      await Hotspot.load();
      if (!here) return;
      await Promise.all([NB.load(), Ways.refresh(false), Stick.load()]);
      const m = await MeshNode.status(); if (m) S.mesh = m;   // links and "last seen" live, not from the 3 s app round
      // Automatic: not connected -> look around again by itself every 30 s (quietly)
      if (CN.auto() && !CN.busy && CN.tick % 10 === 0 && !CN.devices().some((d) => d.connected)) CN.connect(true);
      const m2 = S.mesh || {};
      const sig = JSON.stringify([CN.tiles(), CN.devices(), Hotspot.z, CN.busy > 0, CN.relaying(), CN.relay() && CN.relay().ways, CN.relay() && CN.relay().on, CN.relay() && CN.relay().live && [CN.relay().live.rate, CN.relay().live.open, CN.relay().live.requests], CN.auto(), m2.internet, m2.internet_transport, m2.gateway, m2.exit]);
      // never redraw under a finger that types (Wi-Fi password, hotspot name): the next round catches up
      const typing = document.activeElement && document.activeElement.tagName === "INPUT" && document.activeElement.closest(".cn-sheet");
      if (sig !== CN.sig && !typing) { CN.sig = sig; draw(true); }
    }, 3000);
  });
}
