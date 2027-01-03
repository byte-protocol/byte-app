// Test of the Connect page logic (ways -> round buttons, found devices, hotspot line, auto connect). Usage: node tools/connect_test.js
const assert = require("assert");
const { CNX } = require("../ui/connect.js");
if (typeof global.esc !== "function") global.esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);   // the app's helper (ui/app.js), used by wageHtml
let failures = 0;
const later = [];   // tests that end in a promise are counted once it settles
const test = (n, f) => { try { const r = f(); if (r && r.then) later.push(r.then(() => console.log("ok  ", n), (e) => { console.log("FAILED", n, e.message); failures++; })); else console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); failures++; } };

const paths = [
  { id: "wifi", present: true, device_on: true, allowed: true },
  { id: "mobile", present: true, device_on: true, allowed: false },
  { id: "bluetooth", present: true, device_on: true, allowed: false },
  { id: "sound", present: true, device_on: true, allowed: true },
  { id: "ultrasound", present: true, device_on: true, allowed: true },   // Sound on = both routes on (off wins, CNX.soundOn)
  { id: "lan", present: false, device_on: false, allowed: true },
  { id: "laser", present: true, device_on: true, allowed: false, title: "Laser", icon: "signal" },
];

// «Others join here» (owner 21.12.2026): the big Wi-Fi QR, why a password, the BYTE page
test("hotspotJoin: nothing while the own hotspot is closed", () => {
  assert.strictEqual(CNX.hotspotJoin(null, true), null);
  assert.strictEqual(CNX.hotspotJoin({ own: { on: false } }, true), null);
});
// The device's own hotspot (Windows Mobile Hotspot): the BYTE page for whoever joins as a switch (node captive_foreign)
test("portalSwitch: only on the device's own hotspot, never on BYTE's or Android's", () => {
  assert.strictEqual(CNX.portalSwitch(null, false), null);
  assert.strictEqual(CNX.portalSwitch({ own: { on: true, byte: true, ssid: "Password:96796707" }, welcome: { captive: true } }, false), null);
  assert.strictEqual(CNX.portalSwitch({ own: { on: true, byte: false, ssid: "Hotspot-24" } }, true), null);
  const off = CNX.portalSwitch({ own: { on: true, byte: false, ssid: "Hotspot-24", captive_foreign: false }, welcome: { on: true, captive: false } }, false);
  assert.strictEqual(off.on, false); assert.ok(/Off/.test(off.line) && /address/.test(off.line), off.line);
  const on = CNX.portalSwitch({ own: { on: true, byte: false, ssid: "Hotspot-24", captive_foreign: true }, welcome: { on: true, captive: true, forwarding: true } }, false);
  assert.strictEqual(on.on, true); assert.strictEqual(on.running, true); assert.ok(/by itself/.test(on.line) && /keep their names/.test(on.line), on.line);
  const stuck = CNX.portalSwitch({ own: { on: true, byte: false, captive_foreign: true }, welcome: { on: true, captive: false, captive_reason: "Port 53 on 192.168.137.1 cannot be bound" } }, false);
  assert.ok(/not running: Port 53/.test(stuck.line), stuck.line);
  const j = CNX.hotspotJoin({ own: { on: true, byte: false, ssid: "Hotspot-24", passphrase: "12345677" }, welcome: { on: true, url: "http://192.168.137.1:8480/", captive: false } }, false);
  assert.ok(/Switch on «BYTE page for whoever joins»/.test(j.page), j.page);
  // the PC 31.12.2026: the DNS catches the names, but Caddy holds port 80, so the page cannot open by itself (self_opening false)
  const held = { own: { on: true, byte: false, ssid: "Hotspot-24", passphrase: "12345677", captive_foreign: true },
    welcome: { on: true, url: "http://192.168.137.1:8480/", addr: "192.168.137.1", captive: true, self_opening: false, captive_reason: "The names point here, but port 80 on 192.168.137.1 is held by another program (the page sits on 8480); the systems' probes go to port 80, so the page does not open by itself here. Free port 80 on that address, or guests open http://192.168.137.1:8480/ themselves." } };
  const hj = CNX.hotspotJoin(held, false);
  assert.ok(!/by itself:/.test(hj.page) && /port 80/.test(hj.page) && /192\.168\.137\.1:8480/.test(hj.page), hj.page);
  const hp = CNX.portalSwitch(held, false);
  assert.strictEqual(hp.on, true); assert.strictEqual(hp.running, false); assert.ok(/names point here, but/.test(hp.line) && /port 80/.test(hp.line), hp.line);
  const old = CNX.hotspotJoin({ own: { on: true, byte: true, ssid: "BYTE-Mesh-E2F1", open: true }, welcome: { on: true, url: "http://192.168.72.1/", captive: true } }, false);
  assert.ok(/by itself:/.test(old.page), old.page);   // a node before 0.181 (no self_opening): captive alone counts
});
test("hotspotJoin: Android without root = random name and password, QR, the reason in plain words, the page to open", () => {
  const h = { root: false, own: { on: true, byte: true, ssid: "AndroidShare_7969", passphrase: "k3ywq8zt", open: false, qr: "WIFI:T:WPA;S:AndroidShare_7969;P:k3ywq8zt;;", addr: "192.168.200.160" },
    welcome: { on: true, url: "http://192.168.200.160:8480/", captive: false } };
  const j = CNX.hotspotJoin(h, true);
  assert.strictEqual(j.open, false); assert.strictEqual(j.pass, "k3ywq8zt"); assert.strictEqual(j.qr, "WIFI:T:WPA;S:AndroidShare_7969;P:k3ywq8zt;;");
  assert.ok(/random name and password/.test(j.why), j.why);
  assert.ok(/Then open http:\/\/192\.168\.200\.160:8480\//.test(j.page), j.page); assert.ok(/no internet by itself/.test(j.page));
});
test("hotspotJoin: root (open hotspot) = nopass QR and the page opens by itself", () => {
  const h = { root: true, own: { on: true, byte: true, ssid: "BYTE-Mesh-E2F1", passphrase: null, open: true }, welcome: { on: true, url: "http://192.168.200.160:8480/", captive: true } };
  const j = CNX.hotspotJoin(h, true);
  assert.strictEqual(j.open, true); assert.strictEqual(j.qr, "WIFI:T:nopass;S:BYTE-Mesh-E2F1;;");
  assert.ok(/Open, no password/.test(j.why)); assert.ok(/lands on the BYTE page by itself/.test(j.page)); assert.strictEqual(j.captive, true);
});
test("joinHtml: the password stands BIG, the address to open stands out (task 5b74)", () => {
  const hadWin = Object.prototype.hasOwnProperty.call(global, "window"), oldWin = global.window, hadIc = typeof global.ic === "function";
  global.window = { qrSvg: (t, n) => `<svg data-qr="${t}" data-n="${n}"></svg>` };
  if (!hadIc) global.ic = () => "";
  try {
  const h = { root: false, own: { on: true, byte: true, ssid: "AndroidShare_8846", passphrase: "k3ywq8zt", open: false, qr: "WIFI:T:WPA;S:AndroidShare_8846;P:k3ywq8zt;;" },
    welcome: { on: true, url: "http://192.168.200.160:8480/", captive: false } };
  const html = CNX.joinHtml(CNX.hotspotJoin(h, true), 240);
  assert.ok(html.includes('<b class="cn-join-pass">k3ywq8zt</b>'), html);
  assert.ok(html.includes('<b class="cn-ssid-txt">AndroidShare_8846</b>'), html);
  assert.ok(html.includes('<em class="cn-join-url">http://192.168.200.160:8480/</em>'), html);
  assert.ok(/Then open on the joined phone/.test(html) && /data-qr="WIFI:T:WPA;S:AndroidShare_8846;P:k3ywq8zt;;" data-n="240"/.test(html), html);
  const root = CNX.joinHtml(CNX.hotspotJoin({ root: true, own: { on: true, byte: true, ssid: "BYTE-Mesh-E2F1", open: true }, welcome: { on: true, url: "http://192.168.200.160:8480/", captive: true } }, true), 200);
  assert.ok(/open · no password/.test(root) && /lands on the BYTE page by itself/.test(root) && !/cn-join-pass/.test(root), root);
  assert.strictEqual(CNX.joinHtml(null, 240), "");
  } finally { if (hadWin) global.window = oldWin; else delete global.window; if (!hadIc) delete global.ic; }
});
test("hotspotJoin: a Wi-Fi Direct group «DIRECT-By-PW:48213977» (phone without root, 0.118) says the password is in the name", () => {
  const h = { root: false, own: { on: true, byte: true, ssid: "DIRECT-By-PW:48213977", passphrase: "48213977", open: false, p2p: true, addr: "192.168.49.1" },
    welcome: { on: true, url: "http://192.168.49.1:8480/", captive: false } };
  const j = CNX.hotspotJoin(h, true);
  assert.ok(/the number at the end of the name: 48213977/.test(j.why), j.why); assert.ok(/Then open http:\/\/192\.168\.49\.1:8480\//.test(j.page), j.page);
});
test("hotspotJoin: a «BYTE @name 12345678» name (0.191) says the password is the number at the end of the name", () => {
  const j = CNX.hotspotJoin({ root: false, own: { on: true, byte: true, ssid: "DIRECT-BYTE @glen482913 12345678", passphrase: "12345678", open: false, p2p: true, addr: "192.168.49.1" }, welcome: { on: true, url: "http://192.168.49.1:8480/" } }, true);
  assert.ok(/the number at the end of the name: 12345678/.test(j.why), j.why);
});
test("hotspotJoin: an older «Passwort:48213977» name (a device not yet updated) is still read", () => {
  const j = CNX.hotspotJoin({ own: { on: true, byte: true, ssid: "Passwort:48213977", passphrase: "48213977", open: false } });
  assert.ok(/the number at the end of the name: 48213977/.test(j.why), j.why);
});

test("nameToCome / PW_NAME: a closed hotspot says the «BYTE @name 12345678» name it will open under and the password at its end (0.191)", () => {
  const h = { own: { on: false, can: true, name: "BYTE @glen482913 12345678", nick: "@glen482913", p2p_name: "DIRECT-BYTE @glen482913 12345678" } };
  assert.deepStrictEqual(CNX.nameToCome(h, false), { ssid: "BYTE @glen482913 12345678", pass: "12345678" }, "a PC: the node's own.name");
  assert.deepStrictEqual(CNX.nameToCome(h, true), { ssid: "DIRECT-BYTE @glen482913 12345678", pass: "12345678" }, "Android: the group name");
  assert.strictEqual(CNX.nameToCome({ own: { on: true, ssid: "BYTE @glen482913 12345678" } }, false), null, "open already: the join block says it");
  assert.strictEqual(CNX.nameToCome({ own: { on: false, name: "BYTE-Mesh-E2F1", p2p_name: "DIRECT-BYTE 12345678" } }, false), null, "an open hotspot to come carries no password");
  assert.strictEqual(CNX.nameToCome({ own: { on: false, name: "BYTE-Cafe" } }, false), null, "the owner's own name");
  assert.strictEqual(CNX.nameToCome(null, false), null);
  for (const n of ["BYTE @glen482913 12345678", "DIRECT-BYTE @glen482913 12345678", "DIRECT-By-BYTE @x 12345678", "BYTE 12345678", "Password:12345678", "DIRECT-By-Password: 12345678", "PW:12345678", "Passwort 12345678", "BYTE pw 12345678"])
    assert.strictEqual(CNX.PW_NAME.exec(n)[1], "12345678", n);
  for (const n of ["BYTE-Mesh-0000", "BYTE @glen 1234567", "BYTE @glen 123456789", "Password 48213977", "Home"]) assert.strictEqual(CNX.PW_NAME.exec(n), null, n);
});
test("hotspotJoin: a «PW:48213977» name (Windows) says the password is in the name", () => {
  const h = { own: { on: true, byte: true, ssid: "PW:48213977", passphrase: "48213977", open: false, note: "Windows allows no open hotspot …" } };
  const j = CNX.hotspotJoin(h, false);
  assert.ok(/the number at the end of the name: 48213977/.test(j.why), j.why); assert.strictEqual(j.qr, "WIFI:T:WPA;S:PW\\:48213977;P:48213977;;"); assert.strictEqual(j.page, "");
});
test("Only present ways, sound + ultrasound are one button", () => {
  const t = CNX.tiles(paths, null, {});
  assert.deepStrictEqual(t.map((x) => x.id), ["mobile", "wifi", "bluetooth", "sound", "laser"]);
  assert.deepStrictEqual(t.find((x) => x.id === "sound").ids, ["sound", "ultrasound"]);
});
test("Traffic light: allowed + connected = on, not allowed = off, searching = wait", () => {
  const t = CNX.tiles(paths, null, { searching: true, connectedWays: new Set(["wifi"]) });
  const by = Object.fromEntries(t.map((x) => [x.id, x.state]));
  assert.strictEqual(by.wifi, "on"); assert.strictEqual(by.bluetooth, "off"); assert.strictEqual(by.sound, "wait");
});
test("Sound: the line comes from the sound search (what really works here), PC microphone without ultrasound is said plainly", () => {
  const SS = require("../ui/sound-search.js");
  const base = { on: true, mic: true, band: "auto", links: 0, heard: {}, agreed: {} };
  const deaf = CNX.tiles(paths, null, { searching: true, sound: { on: true, ...SS.ssLine({ ...base, ultra: false }) } }).find((x) => x.id === "sound");
  assert.strictEqual(deaf.state, "warn"); assert.match(deaf.line, /filters ultrasound/);
  const ph = CNX.tiles(paths, null, { searching: true, sound: { on: true, ...SS.ssLine({ ...base, ultra: true }) } }).find((x) => x.id === "sound");
  assert.strictEqual(ph.state, "searching"); assert.match(ph.line, /^Listening · calls every 30 s/);
  const linked = SS.ssLine({ ...base, ultra: true, links: 1 });
  assert.match(linked.line, /one quiet call every 10 min/);
  const p = SS.ssPlan({ ...base, links: 1, lastSend: 0 }, 1e6), q = SS.ssPlan({ ...base, links: 0, lastSend: 0 }, 1e6);
  assert.strictEqual(p.every, 600); assert.ok(p.level < q.level); assert.strictEqual(q.every, 30);
  assert.strictEqual(SS.ssPlan({ ...base, band: "auto", sent: 1 }, 0).band, "u17");
  assert.strictEqual(SS.ssPlan({ ...base, band: "auto", agreed: { k: { band: "u13", t: 1 } } }, 0).band, "u13");
  assert.strictEqual(SS.ssPlan({ ...base, band: "high", agreed: { k: { band: "u13", t: 1 } } }, 0).band, "high");
});
test("Switched off at the device = warn, with the reason in plain words", () => {
  const t = CNX.tiles([{ id: "bluetooth", present: true, device_on: false, allowed: true }], null, {});
  assert.strictEqual(t[0].state, "warn"); assert.strictEqual(t[0].line, "Bluetooth is off · tap to open settings");
  const c = CNX.tiles([{ id: "lan", present: true, device_on: false, allowed: false }], null, {});
  assert.strictEqual(c[0].state, "off"); assert.strictEqual(c[0].line, "No network cable plugged in");
});
test("Internet: online but not allowed says so, never a bare Off", () => {
  const t = CNX.tiles([{ id: "internet", present: true, device_on: true, allowed: false }], null, { online: true });
  assert.strictEqual(t[0].line, "Online · tap to let BYTE use it");
  const u = CNX.tiles([{ id: "internet", present: true, device_on: true, allowed: true }], null, { online: true });
  assert.strictEqual(u[0].state, "on"); assert.strictEqual(u[0].line, "Connected");
});
test("Hotspot tile only when the hotspot answers, groups right", () => {
  assert.ok(!CNX.tiles(paths, null).some((x) => x.id === "hotspot"));
  const t = CNX.tiles(paths, { enabled: true, present: true, role: "searching" });
  const h = t.find((x) => x.id === "hotspot");
  assert.strictEqual(h.state, "off"); assert.strictEqual(h.group, "direct"); assert.strictEqual(t.find((x) => x.id === "mobile").group, "net");
});
test("Way colours only from the real state (owner 22:04): switched on alone is never green", () => {
  const idle = CNX.tiles(paths, null, { searching: false, connectedWays: new Set() });
  assert.strictEqual(idle.find((x) => x.id === "wifi").state, "wait", "Wi-Fi on without a link: yellow, not green");
  const linked = CNX.tiles(paths, null, { connectedWays: new Set(["wifi"]), wayCounts: new Map([["wifi", 2]]) }).find((x) => x.id === "wifi");
  assert.strictEqual(linked.state, "on"); assert.strictEqual(linked.line, "Connected · 2 devices");
  const bt = [{ id: "bluetooth", present: true, device_on: true, allowed: true }];
  const look = CNX.tiles(bt, null, { ble: { running: true, phones: [], line: "Looking for BYTE devices over Bluetooth · none found yet" } }).find((x) => x.id === "bluetooth");
  assert.strictEqual(look.state, "wait"); assert.match(look.line, /none found yet/);
  const off = CNX.tiles([{ id: "bluetooth", present: true, device_on: false, allowed: true }], null, {}).find((x) => x.id === "bluetooth");
  assert.notStrictEqual(off.state, "on", "Bluetooth off at the device: never green");
});
test("Hotspot button = this device's own hotspot (owner 19:45), never the Wi-Fi it is on", () => {
  const O = (h) => CNX.ownHotspot(Object.assign({ enabled: true, present: true, host_class: "fixed_parallel" }, h));
  const staying = O({ role: "staying", ssid: "Phone A", own: { on: false, can: true } });
  assert.strictEqual(staying.state, "off"); assert.ok(!/Phone A/.test(staying.line), "the Wi-Fi it is on is not its hotspot");
  assert.strictEqual(O({ role: "hosting", own: { on: true, byte: true, ssid: "BYTE-Mesh-E2F1" } }).line, "Open as BYTE-Mesh-E2F1 · others join here");
  const win = O({ role: "searching", host_class: "none", own: { on: true, byte: false, ssid: "Hotspot-24" } });
  assert.strictEqual(win.state, "on"); assert.match(win.line, /Hotspot-24 · this device's own hotspot/);
  assert.strictEqual(O({ host_class: "none", own: { on: false, can: false } }).state, "na");
  assert.strictEqual(O({ own: { on: false, can: true, share: true } }).state, "wait");
  assert.strictEqual(O({ role: "hosting" }).state, "on");   // Android shell without "own"
});
test("Hotspot lines from the role", () => {
  const L = (h) => CNX.hotspotState(Object.assign({ enabled: true, present: true }, h)).line;
  assert.strictEqual(L({ role: "off", enabled: false }), "Off");
  assert.strictEqual(L({ role: "searching" }), "Looking for a BYTE hotspot");
  assert.strictEqual(L({ role: "searching", host_class: "none" }), "Cannot open a hotspot here · joins a BYTE hotspot nearby instead");
  assert.strictEqual(L({ role: "waiting", wait_s: 12 }), "Opening one in 12 s");
  assert.strictEqual(L({ role: "joined", ssid: "BYTE-Mesh-AB12" }), "Joined BYTE-Mesh-AB12");
  assert.strictEqual(L({ role: "hosting", host_ssid: "BYTE-Mesh-CD34" }), "Sharing BYTE-Mesh-CD34");
  assert.strictEqual(L({ role: "unavailable", present: false, reason: "No Wi-Fi" }), "Not possible on this device · No Wi-Fi");
  assert.strictEqual(CNX.hotspotState({ role: "unavailable", present: false }).state, "na");
});
test("Devices merged: scan nodes, links, chat neighbours (by name, no doubles)", () => {
  const nodes = [{ key: "k1", id: "n1", name: "Phone B", way: "wifi", bars: 3, connected: true, score: 5 }, { key: "k2", id: "n2", name: "Ultrabook", way: "bluetooth", bars: 2, connected: false, score: 3 }];
  const links = [{ to: "n1", kind: "wifi", rtt_ms: 9 }, { to: "n9abcdef", kind: "bluetooth", rtt_ms: 200 }];
  const chat = [{ adr: "a1", name: "Phone B", route: "wifi" }, { adr: "a2", name: "Phone D", route: "bluetooth" }];
  const d = CNX.devices(nodes, chat, links);
  assert.deepStrictEqual(d.map((x) => x.name), ["Phone B", "BYTE node n9abcd", "Ultrabook"]);
  assert.ok(d[0].canLink && !d[1].canLink);
  assert.deepStrictEqual([...CNX.connectedWays(d)].sort(), ["bluetooth", "wifi"]);
  // without a node on this device the chat neighbours are all there is
  assert.deepStrictEqual(CNX.devices([], chat, []).map((x) => x.name), ["Phone D", "Phone B"]);
});
test("PC 15.12. 17:11: 6 devices, never 10 (chat apps beside their nodes and a second app on the PC add nobody)", () => {
  const nodes = [{ key: "k1", id: "ff43342e", name: "BYTE-Oak34", way: "wifi", connected: true }, { key: "k2", id: "0298c2b8", name: "Ultrabook Air", way: "wifi", connected: true },
    { key: "k3", id: "fe9e1581", name: "BYTE-Glen15", way: "wifi", connected: true }];
  const links = [{ to: "0298c2b8", name: "BYTE-DuneC2", kind: "wifi" }, { to: "e91d2e75", name: "BYTE-Brook2E", kind: "bluetooth" }, { to: "ff43342e", name: "BYTE-Oak34", kind: "wifi" },
    { to: "fe9e1581", name: "BYTE-Glen15", kind: "wifi" }, { to: "8ca77eec", name: "BYTE-Coral7E", kind: "wifi" }];
  const chat = ["BYTE-E68B", "Ultrabook Air", "BYTE-0A11", "BYTE-5D09", "User", "Ambio-4ae7"].map((name, i) => ({ adr: "a" + i, name, node: "", route: "direct" }));
  const d = CNX.devices(nodes, chat, links);
  assert.strictEqual(d.filter((x) => x.connected).length, 5, d.map((x) => x.name).join(", "));   // 5 others + this PC = 6
});
test("Phone C 15.12. 18:35: a node between two links knows nobody, the chat apps around still count no device (task cab7)", () => {
  const chat = [{ adr: "a", name: "Ambio-4ae7", node: "", route: "wifi" }, { adr: "b", name: "BYTE-0A11", node: "", route: "wifi" }, { adr: "c", name: "BYTE-5D09", node: "", route: "bluetooth" }];
  assert.strictEqual(CNX.devices([], chat, [], [], null, true).filter((x) => x.connected).length, 0);
  assert.strictEqual(CNX.devices([], chat, [{ to: "ab12", name: "Genesis", kind: "wifi" }], [], null, true).filter((x) => x.connected).length, 1);
  // no node on this device (web app): the chat neighbours are all there is
  assert.strictEqual(CNX.devices([], chat, [], [], null, false).filter((x) => x.connected).length, 3);
});
test("Auto connect: best first, never more than 3 in total", () => {
  const n = (k, c, s, b) => ({ key: k, connected: c, score: s, bars: b });
  assert.deepStrictEqual(CNX.pick([n("a", false, 1, 4), n("b", false, 9, 1), n("c", false, 5, 2), n("d", false, 2, 2)], 3).map((x) => x.key), ["b", "c", "d"]);
  assert.deepStrictEqual(CNX.pick([n("a", true, 1, 4), n("b", true, 9, 1), n("c", false, 5, 2), n("d", false, 7, 2)], 3).map((x) => x.key), ["d"]);
  assert.deepStrictEqual(CNX.pick([n("a", true, 1, 4), n("b", true, 9, 1), n("c", true, 5, 2), n("d", false, 7, 2)], 3), []);
});
test("Node links in the real shape (name + kind, no to) count as connected, with their way", () => {
  const d = CNX.devices([], [], [{ name: "Genesis", kind: "bluetooth", rtt_ms: null, since: 40 }]);
  assert.strictEqual(d.length, 1); assert.strictEqual(d[0].name, "Genesis"); assert.ok(d[0].connected); assert.strictEqual(d[0].way, "bluetooth");
  const e = CNX.devices([{ key: "k", name: "Ultrabook", way: "bluetooth", connected: false }], [], [{ name: "Ultrabook", kind: "bluetooth" }]);
  assert.strictEqual(e.length, 1); assert.ok(e[0].connected);
  assert.ok(CNX.connectedWays(d).has("bluetooth"));
});
test("Alone: no links, nobody nearby, no chat neighbour", () => {
  assert.ok(CNX.alone(null, null, null));
  assert.ok(CNX.alone({ links: [] }, { nodes: [] }, []));
  assert.ok(!CNX.alone(null, { nodes: [{ key: "x" }] }, []));
  assert.ok(!CNX.alone(null, null, [{ adr: "a" }]));
});
test("Way switched off: its tile says Off, its chat neighbours and found nodes are no longer connected", () => {
  const off = [{ id: "wifi", present: true, device_on: true, allowed: false }, { id: "bluetooth", present: true, device_on: true, allowed: true }];
  const t = CNX.tiles(off, null, { connectedWays: new Set(["wifi"]) });
  const w = t.find((x) => x.id === "wifi");
  assert.strictEqual(w.state, "off"); assert.ok(/^Off/.test(w.line), w.line);
  const allowed = CNX.allowedTiles(t);
  const d = CNX.devices([{ key: "d", name: "Desktop", way: "wifi", connected: false, bars: 3 }], [{ adr: "a", name: "Desktop", route: "wifi" }], [], [], allowed);
  assert.strictEqual(d.filter((x) => x.connected).length, 0);
  assert.ok(!CNX.connectedWays(d).has("wifi"));
  // Wi-Fi off, cable on (PC 11.12.): the Phone B over the PC hotspot is still not connected
  const lanOn = [...off, { id: "lan", present: true, device_on: false, allowed: true }];
  const d2 = CNX.devices([], [{ adr: "a", name: "Ambio-4ae7" }], [], [], CNX.allowedTiles(CNX.tiles(lanOn, null, {})));
  assert.strictEqual(d2.filter((x) => x.connected).length, 0);
});
test("Silent neighbour: not connected, last seen X ago over the way it used", () => {
  const d = CNX.devices([], [], [], [{ to: "ab12", name: "Desktop", kind: "wifi", ago: 125 }]);
  assert.strictEqual(d.length, 1); assert.ok(!d[0].connected); assert.strictEqual(d[0].lastSeen, 125);
  assert.strictEqual(CNX.devLine(d[0]), "Disconnected · last seen 2 min ago over Wi-Fi");
  const e = CNX.devices([], [], [{ name: "Desktop", kind: "bluetooth", rtt_ms: 40 }], [{ to: "ab12", name: "Desktop", kind: "wifi", ago: 30 }]);
  assert.strictEqual(e.length, 1); assert.ok(e[0].connected);
  assert.strictEqual(CNX.devLine(e[0]), "Connected over Bluetooth · 40 ms");
  assert.strictEqual(CNX.ago(3), "just now"); assert.strictEqual(CNX.ago(42), "42 s ago"); assert.strictEqual(CNX.ago(7300), "2 h ago");
});
test("Scan node: current way from the node (via) and last seen", () => {
  const d = CNX.devices([{ key: "k", name: "Phone B", way: "wifi", via: "bluetooth", connected: true, last_seen: 0.4 }, { key: "m", name: "Mac", way: "wifi", connected: false, last_seen: 20 }], [], []);
  assert.strictEqual(d[0].way, "bluetooth"); assert.ok(d[0].connected);
  assert.strictEqual(d[1].lastSeen, 20);
});
test("One page: folded lines for the ways and the own device", () => {
  const t = CNX.tiles(paths, null, {});
  assert.strictEqual(CNX.waysLine(t), "Wi-Fi, Sound on · 3 off");
  assert.strictEqual(CNX.waysLine([]), "No ways found on this device");
  assert.strictEqual(CNX.waysLine(CNX.tiles([{ id: "wifi", present: true, device_on: true, allowed: false }], null, {})), "All off · tap to switch one on");
  assert.strictEqual(CNX.ownLine("PC-the owner", true, t), "PC-the owner · relaying for others · 2 of 5 ways on");
  assert.strictEqual(CNX.ownLine("", false, []), "This device · not relaying");
  assert.strictEqual(CNX.devFacts({ way: "bluetooth", connected: true, bars: 3, rtt: 40.2, id: "abcdef123456" }), "Bluetooth · signal 3 of 4 · 40 ms · id abcdef12");
  assert.strictEqual(CNX.devFacts({ way: "", connected: false, bars: 0 }), "No details yet");
});
// The page as the app draws it (connect.js in a small stand-in window): Home is the Connect page, one tab, exactly one Connect button
test("One device, one entry: a chat neighbour on a node already listed (other name) is merged into it", () => {
  const nodes = [{ key: "k1", id: "77aa55cc33ee", name: "Ultrabook", way: "bluetooth", connected: true, ways: [] }];
  const d = CNX.devices(nodes, [{ adr: "192.168.1.5:47471", name: "ultrabook", node: "77aa55cc33ee99", route: "wifi" }], [], [], null);
  assert.strictEqual(d.length, 1); assert.strictEqual(d[0].name, "Ultrabook");
});

test("Home and Connect are one page with exactly one Connect button", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ctx = {
    console, setTimeout, setInterval: () => 0, JSON, Math, String, Set, Map, Promise, Date,
    PAGES: {}, AFTER: {}, TITLES: { home: "Home" }, I: {}, innerWidth: 1280, innerHeight: 800,
    NAV: [["home", "Home", "home"], ["mesh", "Search", "su_lens"], ["start", "Wallet", "start"], ["explorer", "Explorer", "explorer"], ["settings", "Settings", "settings"]],
    S: { page: "home", settings: {}, chatNearby: [{ adr: "a", name: "Ambio-4ae7", route: "wifi" }],
      mesh: { name: "PC-the owner", links: [{ name: "Ultrabook", kind: "bluetooth", rtt_ms: 40 }], gone: [{ to: "ab12", name: "Phone D", kind: "wifi", ago: 125 }] } },
    ic: (n) => `<svg data-i="${n}"></svg>`, esc, deviceIcon: () => "pc", toast() {}, draw() {}, go() {}, meshRaw: async () => null,
    NB: { z: { on: true, nodes: [{ key: "k1", id: "n1", name: "Phone B", way: "wifi", bars: 2, connected: false, score: 1 }] }, bars: (n) => `<svg class="nb-bars">${n}</svg>`, blur() {} },
    Ways: { z: { paths: [{ id: "wifi", present: true, device_on: true, allowed: true }, { id: "bluetooth", present: true, device_on: true, allowed: true }, { id: "sound", present: true, device_on: true, allowed: false }] } },
    Hub: { add() {}, card: (x) => x, row: () => "", sw: (id, on) => `<button class="switch ${on ? "on" : ""}" id="${id}"></button>` },
    HM: { on: () => true, today: () => 0 }, netStatus: () => ({ line: "Connected · relaying for 1 node" }), isOnline: () => false,
    internetRoute: () => ({ text: "Internet directly" }), fmt: (x) => String(x), E: { name: "BYTE" },
  };
  ctx.window = ctx; ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/price.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/connect.js"), "utf8"), ctx);
  assert.ok(!ctx.NAV.some(([id]) => id === "connect"), "no own Connect tab");
  assert.strictEqual(typeof ctx.PAGES.home, "function");
  // buttons whose own label is Connect: the big one (Connect / Connecting / Connected) and any chip "Connect" (the old per-device chip)
  const count = (h) => (h.match(/class="connect-label"/g) || []).length + (h.match(/<button[^>]*>\s*Connect\s*<\/button>/g) || []).length;
  let h = ctx.PAGES.home();
  assert.strictEqual((h.match(/id="cn-go"/g) || []).length, 1);
  assert.strictEqual(count(h), 1, "exactly one Connect button");
  // Home: only the share ways (Hotspot, Bluetooth, Sound), no device list, no roles (owner 12.12. 06:13); the peers in the state line
  assert.ok(!/cn-share/.test(h) && !/data-cn-card=/.test(h), "Home = only Connect: «Share your connection» is the tab Earn (owner 12.12. 08:58)");
  // 0.51 (owner 15.12. «von scratch»): Relay is no tab any more, it opens from its card on Home
  assert.ok(!ctx.NAV.some(([id]) => id === "relay"), "no tab Relay/Earn");
  assert.strictEqual(ctx.TITLES.relay, "Relay for others");
  // draft ia-five-tabs: the Relay card left Home for the Earn tab; Home carries the Network card (a tap opens the Explorer) and the gear
  assert.ok(/class="glass hm-card hm-network/.test(h) && /data-push="explorer"/.test(h) && !/id="cn-earn-sw"/.test(h), "Home: the Network card opens the Explorer (the gear sits in the head since 1.1.2027 19:56), no relay switch");
  assert.ok(/cn-wdbox/.test(h) && /Internet over BYTE/.test(h), "Home: the card Internet over BYTE");
  let e = ctx.CN.settingsHtml();   // Settings › Ways to connect: one switch per way (0.51)
  assert.deepStrictEqual([...e.matchAll(/data-hm-row="([^"]+)"/g)].map((x) => x[1]), ["wifi", "sound", "bluetooth"], "Ways to connect: the ways of this device, one row each, no phone call (it just comes in)");
  assert.ok(!/data-cn-share=/.test(e) && !/data-hm-relay=/.test(e) && !/data-cn-rm=/.test(e) && !/id="cn-go"/.test(e) && !/cn-wdbox/.test(e), "no Relay column, no remove, no Connect button, no Internet over BYTE there");
  assert.ok(!/data-push="relay"/.test(e), "0b7f: no second entry to the Relay page here (its one place is the Home card)");
  assert.ok(!/data-cn-card=/.test(ctx.PAGES.relay()), "Relay page: rows, no old cards");
  assert.ok(/1 device connected/.test(h) && /PC-the owner/.test(h), "state line with the number of devices, the device name small (Ambio-4ae7 is the app of the found node Phone B, no second device, task d323)");
  assert.ok(!/id="cn-relay"/.test(h) && !/data-cn-dev=/.test(h), "Relay and the device chips are in Advanced");
  // Advanced: one round button per way (icons), devices as chips with way and real status, Host + Relay with earned and price
  ctx.CN.sheet = { kind: "adv" }; h = ctx.PAGES.home();
  assert.ok(/data-cn-sheet="wifi" aria-pressed="true"/.test(h) && /data-cn-way="bluetooth"/.test(h) && !/data-cn-way="hotspot"/.test(h), "every way to connect itself (Wi-Fi opens its sheet; the hotspot is a card on Home)");
  // no names of devices around (owner 15.12.2026 01:26): only how many are linked
  assert.ok(!/data-cn-dev=/.test(h) && !/Ultrabook: Connected/.test(h) && !/Phone D: Disconnected/.test(h), "no device names in Advanced");
  assert.ok(/BYTE devices? linked · nobody is listed by name/.test(h), "the number of linked devices");
  assert.ok(/id="cn-relay"/.test(h) && /Earned 0 · relay 1:1</.test(h), "default price 1:1 (owner 11.12. 21:41), amounts in byte units (owner 16.12. 11:05)");
  assert.strictEqual((h.match(/data-cn-relay="/g) || []).length, 0, "Relay is ONE switch, no way buttons (owner 19:21)");
  assert.strictEqual(count(h), 1, "still exactly one Connect button");
  ctx.S.mesh.relay = { on: true, ways: null, price: 0, choices: ["wifi", "lan", "hotspot", "bluetooth", "sound"], earned: 0,
    for: [{ id: "x", name: "Phone B", ways: ["bluetooth"], bytes: 2048, earned: 0, active: true }] };
  h = ctx.PAGES.home();
  assert.ok(/cn-for-chip[\s\S]*Phone B[\s\S]*2 kB/.test(h), "for whom it relays, with the amount");
  // details in a sheet: a found device offers "Link this one", never a second Connect
  ctx.CN.sheet = { kind: "dev", key: "k1" };
  h = ctx.PAGES.home();
  assert.ok(/class="glass cn-sheet"/.test(h) && /Link this one/.test(h));
  assert.strictEqual(count(h), 1, "still exactly one Connect button");
  ctx.CALL = { ok: true, button: () => '<button data-call="x">call</button>' };   // calls exist, still no call button here
  h = ctx.PAGES.home();
  assert.ok(!/data-call=/.test(h), "no call button on the Connect page (only confirmed contacts can be called)");
  ctx.CN.sheet = null;
  ctx.S.mesh.links = []; ctx.S.chatNearby = [];   // nobody connected: the big switch says Looking (default on), still the only one
  h = ctx.PAGES.home();
  assert.ok(/connect-label">Looking</.test(h)); assert.strictEqual(count(h), 1);
  assert.ok(/id="cn-go" role="switch" aria-checked="true"/.test(h) && /Connect to BYTE/.test(h), "the round button is the switch «Connect to BYTE», default on (owner 19:56)");
  assert.ok(!/id="cn-auto"/.test(h), "no second Connect switch next to the round button (owner 12.12. 00:11)");
  e = ctx.PAGES.relay();
  assert.ok(/hm-relaypage/.test(e) && !/data-cn-card="wifi"/.test(e) && /data-hm-row="wifi"/.test(ctx.CN.settingsHtml()), "Relay page without old cards; Wi-Fi as one row in Ways to connect");
  ctx.CN.sheet = { kind: "adv" }; h = ctx.PAGES.home();
  assert.ok(/id="cn-relay"/.test(h) && !/data-cn-relay=/.test(h), "the Relay switch (Advanced) is there also before connecting");
  ctx.CN.sheet = null;
});
test("Connected with: only real links; sound-only and placeholder peers (BYTE 0000) never count", () => {
  const sp = CNX.split([
    { name: "Ultrabook", way: "wifi", connected: true },
    { name: "BYTE 0000", way: "sound", connected: false },
    { name: "BYTE 3fa2", way: "wifi", connected: false },
    { name: "Phone D", way: "wifi", connected: false, lastSeen: 120 },
    { name: "Phone B", way: "wifi", connected: false },
  ]);
  assert.deepStrictEqual(sp.linked.map((d) => d.name), ["Ultrabook", "Phone D"]);
  assert.deepStrictEqual(sp.nearby.map((d) => d.name), ["Phone B"]);
  assert.ok(!CNX.ghost({ name: "BYTE 0000", way: "sound", connected: true }), "a real link over sound counts");
});
test("Relay ways: chosen apart from the connect ways, every way = null", () => {
  const P = (id, allowed, on) => ({ id, present: true, allowed, device_on: on });
  const tiles = CNX.tiles([P("wifi", true, true), P("bluetooth", true, true), P("lan", true, false), P("sms", true, true)], null, {});
  const all = CNX.relayTiles(tiles, null);
  assert.deepStrictEqual(all.map((t) => t.id), ["wifi", "lan", "bluetooth"], "no SMS");
  assert.deepStrictEqual(all.map((t) => t.state), ["on", "warn", "on"], "cable chosen but not plugged in = warn");
  const some = CNX.relayTiles(tiles, ["bluetooth"]);
  assert.deepStrictEqual(some.map((t) => [t.id, t.chosen, t.state]), [["wifi", false, "off"], ["lan", false, "off"], ["bluetooth", true, "on"]]);
  const ch = ["wifi", "lan", "hotspot", "bluetooth"];
  assert.deepStrictEqual(CNX.relayToggle(ch, null, "wifi"), ["lan", "hotspot", "bluetooth"]);
  assert.deepStrictEqual(CNX.relayToggle(ch, ["bluetooth"], "hotspot"), ["hotspot", "bluetooth"]);
  assert.strictEqual(CNX.relayToggle(ch, ["wifi", "lan", "hotspot"], "bluetooth"), null, "all again = every way");
  assert.deepStrictEqual(CNX.relayToggle(ch, ["bluetooth"], "bluetooth"), []);
  assert.strictEqual(CNX.wayIcon("bluetooth"), "bluetooth"); assert.strictEqual(CNX.wayIcon("esp32"), "wp_usb");
  assert.strictEqual(CNX.bytes(48213), "47 kB");
});
test("Internet small on top: via Wi-Fi / cable / mobile data, No internet; an older node falls back to online", () => {
  assert.strictEqual(CNX.inet({ internet: { up: true, via: "wifi" } }, false).line, "Internet: via Wi-Fi");
  assert.strictEqual(CNX.inet({ internet: { up: true, via: "cable" } }, false).line, "Internet: via cable");
  assert.strictEqual(CNX.inet({ internet: { up: true, via: "mobile" } }, false).line, "Internet: via mobile data");
  assert.strictEqual(CNX.inet({ internet: { up: false, via: null } }, true).line, "No internet", "the node knows better than the app");
  assert.strictEqual(CNX.inet({ name: "old" }, true).line, "Internet: on");
  assert.strictEqual(CNX.inet(null, false).line, "No internet");
});
test("With internet / Fully offline = internet_transport; older node: the internet route; neither: no choice", () => {
  assert.deepStrictEqual(CNX.transport({ internet_transport: false }, { allowed: true }), { known: true, on: false, node: true });
  assert.deepStrictEqual(CNX.transport({}, { allowed: true }), { known: true, on: true, node: false });
  assert.strictEqual(CNX.transport({}, null).known, false);
  assert.strictEqual(CNX.gatewayLine({ gateway: { reachable: true, name: "PC", via: "bluetooth" } }, true), "Internet gateway: PC over Bluetooth");
  assert.strictEqual(CNX.gatewayLine({ gateway: { reachable: false } }, true), "No internet gateway in reach", "owner 12.12. 00:11");
  assert.strictEqual(CNX.gatewayLine({ gateway: { reachable: true, name: "PC" } }, false), "Never use the internet · only nearby devices");
  assert.strictEqual(CNX.gatewayLine({}, true), "", "older node without gateway: no line");
  assert.strictEqual(CNX.gatewayLine({ gateway: { reachable: true, name: "PC", via: "wifi", usable: true, note: null } }, true), "Internet gateway: PC over Wi-Fi", "usable: the plain line");
  assert.strictEqual(CNX.gatewayLine({ gateway: { reachable: true, name: "PC", via: "wifi", usable: false, note: "Only 1 relay match your filter, 3 needed." } }, true),
    "Internet gateway: PC over Wi-Fi · not usable right now: Only 1 relay match your filter, 3 needed.", "12.12. 13:40: in reach but the Relays setting blocks every page");
  assert.strictEqual(CNX.gatewayLine({ gateway: { reachable: true, name: "PC", via: "wifi", usable: false } }, true),
    "Internet gateway: PC over Wi-Fi · not usable right now: the Relays setting cannot be met (Settings > Privacy)");
  assert.strictEqual(CNX.ownInet({ up: true, via: "Wi-Fi" }), "This device: Wi-Fi");
  assert.strictEqual(CNX.ownInet({ up: false, via: "" }), "This device: no internet");
});
test("Roles, exactly three (owner 22:24): Host = own sites and files, Relay, Share internet; the hotspot is no role", () => {
  const share = CNX.share({ exit: { active: true, price: 0 } });
  assert.deepStrictEqual(share, { known: true, on: true, price: 0, markup: 1, label: "1:1 + 1 %" }, "an old exit without markup shows the gateway default 1 %");
  assert.strictEqual(CNX.share({ exit: { active: true, free: true, markup: 0 } }).markup, 1, "the gateway is never free (owner 23:17)");
  assert.strictEqual(CNX.share({ exit: { active: true, free: false, markup: 7 } }).markup, 7);
  assert.strictEqual(CNX.roles(null, false, CNX.share({ exit: { active: true, free: false, markup: 3 } }), { up: true })[2].line, "Gateway · fee 3 % on top");
  assert.strictEqual(CNX.share({}).known, false);
  let r = CNX.roles({ present: true, role: "off", own: { on: false, can: true } }, false, CNX.share({ exit: { active: false } }), { up: true });
  assert.deepStrictEqual(r.map((x) => [x.id, x.state, x.line]), [["host", "off", "Nothing offered yet"], ["relay", "off", "Off"], ["share", "off", "Off"]]);
  assert.ok(r.every((x) => x.icon && x.why), "an icon and one sentence per role");
  assert.match(r[0].why, /sites and files, like a web host/); assert.ok(!/hotspot/i.test(r.map((x) => x.label + x.why).join(" ")), "the hotspot is no role");
  r = CNX.roles({ present: true, role: "hosting", own: { on: true, byte: true, ssid: "BYTE-PC", can: true } }, true, share, { up: false }, 2);
  assert.deepStrictEqual(r.slice(1).map((x) => [x.id, x.state, x.line]), [["relay", "on", "For 2 devices"], ["share", "warn", "On · no internet now"]]);
  r = CNX.roles(null, true, CNX.share(null), { up: true });
  assert.strictEqual(r[2].state, "na"); assert.strictEqual(r[2].line, "Needs the BYTE node");
});
test("Host sheet data: open hotspot QR without password, Windows password + note, suggested name", () => {
  let i = CNX.hostInfo({ present: true, own: { on: true, ssid: "BYTE-PC", can: true, open: true } });
  assert.strictEqual(i.qr, "WIFI:T:nopass;S:BYTE-PC;;"); assert.strictEqual(i.open, true);
  i = CNX.hostInfo({ present: true, own: { on: true, ssid: "BYTE-Mesh-C937", passphrase: "Hotspot-24", note: "Windows needs a password", can: true } });
  assert.strictEqual(i.qr, "WIFI:T:WPA;S:BYTE-Mesh-C937;P:Hotspot-24;;"); assert.strictEqual(i.pass, "Hotspot-24"); assert.strictEqual(i.open, false);
  assert.strictEqual(CNX.hostInfo({ own: { qr: "WIFI:T:WPA;S:x;P:y;;", ssid: "x" } }).qr, "WIFI:T:WPA;S:x;P:y;;", "the node's own QR wins");
  assert.strictEqual(CNX.wifiQr("a;b", ""), "WIFI:T:nopass;S:a\\;b;;");
  assert.strictEqual(CNX.hostName("PC the owner"), "BYTE-PC-the owner"); assert.strictEqual(CNX.hostName("BYTE-Phone B"), "BYTE-Phone B"); assert.strictEqual(CNX.hostName(""), "BYTE-Mesh");
});
test("Wi-Fi sheet: BYTE hotspots on top, then the connected one, then by signal; password only for secured non-BYTE", () => {
  const l = CNX.wifiList({ networks: [
    { ssid: "Home", signal: 90, secure: true, connected: true }, { ssid: "BYTE-Mesh-C937", signal: 40, secure: false, byte: true },
    { ssid: "Cafe", signal: 70, secure: false }, { ssid: "BYTE-Phone B", signal: 60, secure: true }, { ssid: "Cafe", signal: 20 }, { ssid: "" } ] });
  assert.deepStrictEqual(l.map((n) => n.ssid), ["BYTE-Phone B", "BYTE-Mesh-C937", "Home", "Cafe"]);
  assert.deepStrictEqual(l.map((n) => n.needPass), [false, false, true, false]);
  assert.strictEqual(l.find((n) => n.ssid === "Cafe").signal, 70, "same name: the stronger one");
  assert.deepStrictEqual(CNX.wifiList(null), []);
});
test("Home minimal (12.12. 06:13): Connect, Share your connection, Share internet; Advanced: ways, internet, roles; Wi-Fi, gateway fee and Host sheets", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const esc = (x) => String(x).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const ctx = {
    console, setTimeout, setInterval: () => 0, JSON, Math, String, Set, Map, Promise, Date, PAGES: {}, AFTER: {}, I: {}, TITLES: {}, NAV: [["home", "Home", "home"]],
    S: { page: "home", settings: {}, chatNearby: [], mesh: { name: "PC", links: [], gone: [], exit: { active: false, price: 0 },
      internet_transport: true, internet: { up: true, via: "cable" }, gateway: { reachable: true, name: "Ultrabook", via: "bluetooth" } } },
    ic: (n) => `<svg data-i="${n}"></svg>`, esc, deviceIcon: () => "pc", toast() {}, draw() {}, go() {}, meshRaw: async () => null,
    NB: { z: { on: true, nodes: [] }, blur() {} }, hostKind: () => "shell",
    Ways: { z: { paths: [{ id: "wifi", present: true, device_on: true, allowed: true }, { id: "internet", present: true, device_on: true, allowed: true },
      { id: "bluetooth", present: true, device_on: true, allowed: true }, { id: "sound", present: true, device_on: true, allowed: false }] } },
    Hub: { add() {}, card: (x) => x, row: () => "", sw: (id, on) => `<button class="switch ${on ? "on" : ""}" id="${id}"></button>` },
    HM: { on: () => true, today: () => 0 }, isOnline: () => true, fmt: (x) => String(x), E: { name: "BYTE" },
  };
  ctx.window = ctx; ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/connect.js"), "utf8"), ctx);
  ctx.Hotspot.z = { present: true, enabled: false, role: "off", own: { on: false, byte: false, ssid: "", can: true } };
  // Home, minimal (owner 12.12. 06:13): the Connect button, then «Share your connection» (Hotspot, Bluetooth, Sound) and ONE
  // «Share internet» switch with its hint; nothing else on the page, the rest is in the Advanced sheet
  let h = ctx.PAGES.home();
  // 0.51 (owner 15.12. «von scratch, einfacher»): Home = the circle + the two cards «Internet over BYTE» and «Relay for others»;
  // no gear, no Advanced sheet button, no relay slider anywhere but Settings > Privacy
  assert.ok(/id="cn-go"/.test(h) && /Connect to BYTE/.test(h) && !/data-cn-sheet="adv"/.test(h), "the big Connect button, no gear");
  assert.ok(/data-push="set_connection"/.test(h) && /ways? on/.test(h), "the ways strip leads to Settings › Ways to connect");
  assert.ok(/hm-network/.test(h) && /cn-wdbox/.test(h) && h.indexOf("cn-wdbox") < h.indexOf("hm-network"), "Internet over BYTE first, the Network card below (draft ia-five-tabs)");
  assert.ok(/Not on this device/.test(h), "without wholedevice.js: Not on this device");
  h = ctx.PAGES.relay();
  assert.ok(!/cn-pv/.test(h) && !/cn-pv/.test(ctx.PAGES.home()), "no relay slider on Home or Relay: only Settings > Privacy (owner 12.12. 09:17)");
  assert.ok(/Relay for others/.test(h) && /id="cn-earn-sw"/.test(h) && !/cn-wdbox/.test(h), "Relay page: the switch, never Internet over BYTE");
  let sh = ctx.CN.settingsHtml();
  // owner 15.12. 12:00: Wi-Fi without a switch (found by themselves in the same Wi-Fi), Hotspot = ONE switch «open your own hotspot»
  assert.ok(/data-hm-row="hotspot"/.test(sh) && /data-hm-relay="hotspot"/.test(sh) && /Open your own hotspot so others can connect to you/.test(sh) && !/data-cn-share=/.test(sh), "Ways to connect: the hotspot row = open your own hotspot");
  assert.ok(/data-hm-row="wifi"[\s\S]*?found by themselves[\s\S]*?class="hm-auto">Automatic</.test(sh) && !/data-way="wifi"/.test(sh), "Wi-Fi: no switch, a status line and «Automatic»");
  assert.ok(!/incoming|outgoing|eingehend|ausgehend/i.test(sh), "no in/out words");
  assert.ok(/data-hm-row="internet"/.test(sh) && /data-cn-way="internet"/.test(sh), "the internet as a way: With internet / Fully offline is its switch");
  assert.ok(!/cn-wdbox/.test(sh) && !/data-cn-bridge=/.test(sh), "Ways to connect: neither Internet over BYTE nor what the relay passes on");
  ctx.S.mesh.relay = { on: true, ways: null, markup: 1, choices: ["wifi", "hotspot", "bluetooth", "sound"] }; h = ctx.PAGES.relay();
  assert.ok(/id="cn-earn-sw"[^>]*aria-checked="true"/.test(h) && (h.match(/data-cn-bridge=/g) || []).length === 2, "Relay page: switch on, the choice BYTE only / BYTE + Internet");
  assert.ok(/data-cn-bridge="byte" role="radio" aria-checked="true"/.test(h) && /class="cn-feecard cn-relayfee"[^>]*data-cn-woff="100"/.test(h) && /class="cn-wage-in"[^>]*max="100"[^>]*value="1"/.test(h) && !/cn-wage-range/.test(h) && !/data-cn-sheet="share"/.test(h), "relaying, no gateway: BYTE only, ONE fee field (markup 1 = wage 101 % = fee +1 %, draft ia-five-tabs), no gateway fee");
  assert.ok(/cn-earn-nums/.test(h) && /Over every way/.test(h) && /data-cn-expert/.test(h) && !/data-hm-relay=/.test(h), "Relay page: today / 7 days / total, «Over every way» with Choose, no switch per way at first");
  // 0.107 (owner 23.12. 19:33): ONE number, one calm line «in 7 days · in total», no second big number, no Staking on the Relay page
  assert.ok((h.match(/cn-num-main/g) || []).length === 1 && /cn-earn-line[^>]*><small>[^<]* in 7 days · [^<]* in total</.test(h) && !/cn-num-sub/.test(h), "one main number and one calm line: " + (h.match(/cn-earn-nums[^]{0,400}/) || [""])[0]);
  assert.ok(!/>Staking</.test(h) && !/hm-sec hm-flow/.test(h), "no staking row and no card of its own for «passed on» on the Relay page");
  assert.ok(!/data-cn-price="/.test(h) && !/data-cn-rm="/.test(h), "wage per way only when asked for");
  ctx.localStorage = { getItem: (k) => (k === "byte.earn.expert" ? "1" : null), setItem() {} }; h = ctx.PAGES.relay();
  assert.ok(/data-hm-relay="wifi"/.test(h) && !/data-hm-relay="hotspot"/.test(h) && /data-cn-price="wifi"/.test(h), "after Choose: one relay switch and the wage per way, the hotspot only in Ways to connect");
  // 0.107: the way's wage pill shows a number only for an OWN wage; the same as the main wage = the icon alone (tap = set one)
  assert.ok(/class="cn-price cn-price-same" data-cn-price="wifi"[^>]*same as your wage/.test(h) && !/<span>101 %<\/span>/.test(h), "same wage: no «101 %» repeated on every way: " + (h.match(/cn-price[^>]{0,160}/) || [""])[0]);
  ctx.S.mesh.relay.way_wage = { wifi: 150 }; h = ctx.PAGES.relay();
  assert.ok(/class="cn-price " data-cn-price="wifi"[^>]*>[^]*?<span>150 %<\/span>/.test(h), "an own wage over Wi-Fi shows its number");
  delete ctx.S.mesh.relay.way_wage;
  delete ctx.localStorage; h = ctx.PAGES.relay();
  assert.ok(/On · .* earned today/.test(ctx.CN.relayLine()), "one line on the Home card");
  ctx.S.mesh.exit = { active: true, markup: 1, price: 101 }; h = ctx.PAGES.relay();
  assert.ok(/data-cn-bridge="inet" role="radio" aria-checked="true"/.test(h) && /data-cn-sheet="share"/.test(h) && /1 %/.test(h), "BYTE + Internet: relay and gateway, the gateway fee in percent on the Relay page");
  assert.ok(/with internet/.test(ctx.CN.relayLine()), "the Home card says with internet");
  ctx.window.WD = { z: { use: false }, nowLabel: () => "Off", slot: () => '<div class="glass hm-card" id="wd-slot">Internet over BYTE</div>' }; h = ctx.PAGES.relay();
  assert.ok(!/wd-slot/.test(h) && /cn-wdbox[\s\S]*wd-slot/.test(ctx.PAGES.home()) && !/Not on this device/.test(ctx.PAGES.home()), "«Internet over BYTE» on Home, the slot replaces «Not on this device»");
  delete ctx.window.WD; ctx.S.mesh.exit = { active: false, price: 0 };
  delete ctx.S.mesh.relay; h = ctx.PAGES.relay();
  assert.ok(!/data-cn-mode=/.test(h) && !/data-cn-role=/.test(h) && !/data-cn-way="wifi"/.test(h) && !/data-cn-sheet="wifi"/.test(h), "no internet choice, roles or Wi-Fi on the Relay page");
  assert.ok(!/Share my internet/.test(h) && !/id="cn-share"/.test(h), "no second «Share my internet»");
  ctx.localStorage = { getItem: () => "0", setItem() {} };   // not connected: the circle is off
  h = ctx.PAGES.home();
  assert.ok(/Off · tap the circle/.test(h) && !/data-cn-share=/.test(h), "Home: not connected, the circle says so");
  h = ctx.PAGES.relay();
  assert.ok(/Connect on Home first/.test(h) && /data-go="home"/.test(h), "Relay before connecting: says to connect on Home first");
  delete ctx.localStorage;
  // Advanced: every way, devices, With internet / Fully offline + gateway line, Host and Relay
  ctx.CN.sheet = { kind: "adv" }; h = ctx.PAGES.home();
  assert.ok(/class="cn-inet"[^>]*>This device: cable</.test(h), "own internet small in the Internet head of Advanced");
  assert.strictEqual((h.match(/data-cn-mode=/g) || []).length, 2, "With internet / Fully offline exactly once");
  assert.ok(/data-cn-mode="1" role="radio" aria-checked="true"/.test(h) && /Never use the internet/.test(h), "With internet chosen");
  assert.ok(/Internet gateway: Ultrabook over Bluetooth/.test(h));
  assert.ok(!/data-cn-way="internet"/.test(h), "no Internet ball: the internet is chosen once");
  assert.ok(/data-cn-sheet="wifi"/.test(h), "Wi-Fi way opens its sheet");
  assert.ok(/data-go="hosting"/.test(h) && /data-cn-role="relay"/.test(h) && !/data-cn-role="share"/.test(h), "Host and Relay; Share internet is on Home");
  assert.ok(!/data-cn-way="hotspot"/.test(h) && !/data-cn-share="hotspot"/.test(h), "the hotspot not in Advanced: its card is on Earn");
  ctx.S.mesh.internet_transport = false;
  h = ctx.PAGES.home();
  assert.ok(/data-cn-mode="0" role="radio" aria-checked="true"/.test(h) && /Never use the internet · only nearby devices/.test(h) && !/Gateway: Ultrabook/.test(h));
  // older node: no internet_transport / gateway: the choice follows the internet route, no gateway line
  delete ctx.S.mesh.internet_transport; delete ctx.S.mesh.gateway; delete ctx.S.mesh.internet;
  h = ctx.PAGES.home();
  assert.ok(/data-cn-mode="1" role="radio" aria-checked="true"/.test(h) && !/class="cn-gw[ "]/.test(h) && /This device: online/.test(h));
  // Wi-Fi sheet on Android: no list yet, said plainly; its switch stays reachable
  ctx.CN.sheet = { kind: "wifi" }; ctx.CN.wifi = { na: true };
  h = ctx.PAGES.home();
  assert.ok(/id="cn-wifi-sw"/.test(h) && /not on this device yet/.test(h));
  ctx.CN.wifi = { list: CNX.wifiList({ networks: [{ ssid: "Home", signal: 80, secure: true }, { ssid: "BYTE-PC", signal: 50 }] }), pick: "Home" };
  h = ctx.PAGES.home();
  assert.ok(h.indexOf("BYTE-PC") < h.indexOf(">Home<") && /id="cn-pass"/.test(h), "BYTE first, password field for the secured one");
  // Gateway fee sheet (owner 23:17/23:18): fee slider default 1 % on top, Fastest / Cheapest; the switch stays on Home only
  ctx.CN.sheet = { kind: "share" }; ctx.S.mesh.exit = { active: true, free: true, markup: 0, price: 0 };
  h = ctx.PAGES.relay();
  assert.ok(/class="cn-wage-in"[^>]*value="1"[^>]*id="cn-fee"/.test(h) && /1:1 \+ 1 %/.test(h) && /never taken off/.test(h) && /data-cn-wage="fee"/.test(h) && !/type="range"/.test(h), "fee field (0.182: the same number field, two decimals), default 1 %");
  // Fastest / Cheapest is the OWN way to the internet: since 0.114 in the sheet «Internet over BYTE» (ui/wholedevice.js), not here
  // (owner 25.12.2026 13:28, task 5b74: «you mix two things, my way to the internet does not belong there»)
  assert.ok(!/data-cn-prof=/.test(h) && !/Your own way to the internet/.test(h), "the Gateway-fee sheet is only the fee");
  ctx.document = { addEventListener() {}, getElementById: () => null, querySelector: () => null, createElement: () => ({ style: {} }), body: { appendChild() {} } };
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/wholedevice.js"), "utf8"), ctx);
  let r = ctx.WD.routeHtml();
  assert.ok(/Your way to the internet/.test(r) && /data-wd-prof="fast"/.test(r) && /data-wd-prof="cheapest" role="radio" aria-checked="true"/.test(r), "Internet over BYTE: fastest or cheapest, default cheapest");
  ctx.S.settings.profile = "fast"; r = ctx.WD.routeHtml();
  assert.ok(/data-wd-prof="fast" role="radio" aria-checked="true"/.test(r), "fast chosen");
  ctx.WD.z = { supported: true, installed: true, use: false, mode: "app", effective: "off", why: "" }; ctx.WD.open = true;
  assert.ok(/data-wd-prof="fast" role="radio" aria-checked="true"/.test(ctx.WD.sheet()), "the sheet carries the route choice");
  ctx.S.mesh.exit = { active: false, price: 0 }; ctx.S.settings.profile = "cheapest";
  // Host sheet: name prefilled BYTE-<device>, open without password, Create hotspot
  ctx.CN.sheet = { kind: "host" };
  h = ctx.PAGES.home();
  assert.ok(/id="cn-ssid" value="BYTE-PC"/.test(h) && /Open, no password: BYTE encrypts everything itself/.test(h) && /data-cn-host="1"/.test(h));
  ctx.Hotspot.z = { present: true, enabled: true, role: "hosting", own: { on: true, byte: true, ssid: "BYTE-PC", can: true, passphrase: "Hotspot-24", note: "Windows" } };
  ctx.qrSvg = (t) => `<svg data-qr="${esc(t)}"></svg>`;
  h = ctx.PAGES.home();
  assert.ok(/Hotspot-24/.test(h) && /data-qr="WIFI:T:WPA;S:BYTE-PC;P:Hotspot-24;;"/.test(h) && /data-cn-host="0"/.test(h), "password, QR with password, Close");
  assert.ok(/class="cn-ssid-txt">BYTE-PC</.test(h), "Host sheet: the name wraps and is selectable (cn-ssid-txt), never cut");
  // 0.191 (owner 1.1.2027 15:38): a closed hotspot says the «BYTE @name 12345678» name it will open under and the password at its end; no forms, no free name field
  ctx.Hotspot.z = { present: true, enabled: true, role: "searching", own: { on: false, can: true, name: "BYTE @glen482913 12345678", nick: "@glen482913", p2p_name: "DIRECT-BYTE @glen482913 12345678" } };
  h = ctx.PAGES.home();
  assert.ok(/Opens as <b class="cn-code">BYTE @glen482913 12345678<\/b>/.test(h) && /the password is the number at the end of the name: <b class="cn-code">12345678<\/b>/.test(h), "closed: the name to come and its password");
  assert.ok(!/id="cn-ssid"/.test(h) && /data-cn-host="1"/.test(h) && !/data-cn-pwform/.test(h), "no free name field, no forms; Create hotspot stays");
  assert.ok(!/Open, no password/.test(h), "closed with a password-carrying name: never «Open, no password» (Motorola 30.12.2026 21:33)");
  ctx.Hotspot.z = { present: true, enabled: true, role: "hosting", own: { on: true, byte: true, can: true, ssid: "BYTE @glen482913 12345678", passphrase: "12345678", open: false, nick: "@glen482913" } };
  h = ctx.PAGES.home();
  assert.ok(/data-cn-host="0"/.test(h) && !/data-cn-pwform/.test(h) && /the number at the end of the name: 12345678/.test(h), "open: Close, the join block names the password at the end");
  ctx.Hotspot.z = { present: true, enabled: true, role: "hosting", own: { on: true, byte: true, ssid: "BYTE-Mesh-E2F1", can: true, open: true } };
  assert.ok(!/data-cn-pwform/.test(ctx.PAGES.home()) && /no password/.test(ctx.PAGES.home()), "an open hotspot (no password in the name) says so");
  ctx.Hotspot.z = { present: true, enabled: true, role: "hosting", own: { on: true, byte: true, ssid: "BYTE-PC", can: true, passphrase: "Hotspot-24", note: "Windows" } };   // back to the state the checks below expect
  h = ctx.PAGES.home();
  // Ways to connect, own hotspot open: the Wi-Fi name stands on its own line (wraps, one tap copies), the line has no name to cut (owner 12.12. 13:34)
  const keepSheet = ctx.CN.sheet, keepRelay = ctx.S.mesh.relay; ctx.CN.sheet = null; ctx.S.mesh.relay = { on: true, ways: null, markup: 0, choices: ["hotspot", "wifi"] };
  const ssidCard = (ctx.CN.settingsHtml().match(/<div class="hm-way s-[a-z]+" data-hm-row="hotspot"[\s\S]*?<\/div>/) || [""])[0];
  assert.ok(/<button class="cn-ssid" data-cn-copy="BYTE-PC"[^>]*><svg[\s\S]*?<\/svg><span>BYTE-PC<\/span><\/button>/.test(ssidCard), "Ways to connect: the hotspot row shows the SSID in its own copy button");
  assert.ok(/<small title="[^"]*">Open as BYTE-PC · others connect to you<\/small>/.test(ssidCard), "the line says it is open and others connect to you");
  ctx.S.mesh.relay = keepRelay;
  assert.strictEqual(CNX.ownHotspot({ role: "hosting", own: { on: true, byte: true, ssid: "BYTE-Mesh-E2F1" } }).ssid, "BYTE-Mesh-E2F1", "ownHotspot carries the SSID as its own field");
  ctx.CN.sheet = keepSheet;
  // Android shell: the phone's own hotspot (no name field), Wi-Fi list not here yet
  ctx.BYTEHost = { hotspot: () => "{}" }; ctx.Hotspot.z = { present: true, enabled: false, role: "off" };
  h = ctx.PAGES.home();
  assert.ok(!/id="cn-ssid"/.test(h) && /Hotspot of this phone/.test(h) && /data-cn-host="1"/.test(h));
  assert.strictEqual(ctx.CN.wifiHere(), false);
  // First start (owner 12.12. 08:41): ONE question, Yes and 1 % chosen, Continue; without an answer nothing relays
  const saved = [];
  ctx.CN.sheet = null; ctx.S.mesh.relay = { on: false, ways: null, markup: 1 };
  ctx.localStorage = { getItem: () => null, setItem: (k, v) => saved.push([k, v]) };
  ctx.MeshNode = { settings: async (d) => { saved.push(["node", JSON.stringify(d)]); return null; } };
  h = ctx.PAGES.home();
  assert.ok(/Pass data on and earn BYTE\?/.test(h) && /data-cn-fyes="1" role="radio" aria-checked="true"/.test(h) && /data-cn-wage="first"[\s\S]*?class="cn-wage-in"[^>]*value="100"/.test(h) && /id="cn-first-go"/.test(h), "the question: Yes and the wage slider at 100 % = 1:1 (0.25), Continue");
  assert.ok(/data-cn-wage="first"[\s\S]*?data-cn-wset="100" [^>]*><svg[\s\S]*?<span>1:1<\/span>/.test(h) && /class="chip cn-wage-chip on" data-cn-wset="100"/.test(h) && /data-cn-wset="0"/.test(h) && !/cn-marks/.test(h) && !/\bcents?\b|USD|\$/i.test(h.replace(/<svg[^>]*><\/svg>/g, "")), "the wage field shows 100 with the chip 1:1 lit and the chip Free (0.182: no slider, no marks)");
  return ctx.CN.firstGo().then(() => {
    assert.deepStrictEqual(saved.filter((x) => x[0] === "node").map((x) => JSON.parse(x[1])), [{ pause_relay: false, exit: { active: true }, relay_free: false, wage_bp: 10000, wage: 100, markup: 0 }], "Continue = relay on at 1:1 (wage 100 %, 0.25; basis points since 0.182; the node knows `wage` since 0.76) and the internet shared (owner 21.12. 17:36: Internet on from the factory)");
    assert.ok(saved.some((x) => x[0] === "byte.cn.relayAsked" && x[1] === "1"), "asked once");
    assert.ok(/also their way to the internet/.test(h) && /websites see your address/.test(h), "the question says plainly that the internet is shared too");
    delete ctx.localStorage; delete ctx.S.mesh.relay;
  });
});
test("Relay for others › Internet is ON by default (owner 21.12.2026 17:36); a saved «BYTE only» stays", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const calls = [];
  const ctx = {
    console, setTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, PAGES: {}, AFTER: {}, I: {}, TITLES: {}, NAV: [],
    S: { page: "home", settings: {}, chatNearby: [], mesh: { name: "PC", links: [], gone: [], exit: { active: false, price: 0 }, relay: { on: false, ways: null } } },
    ic: (n) => `<svg data-i="${n}"></svg>`, esc: (x) => String(x), deviceIcon: () => "pc", toast() {}, draw() {}, go() {}, save() {},
    meshRaw: async (p, d) => { calls.push([p, d]); return null; },
    MeshNode: { settings: async (d) => { calls.push(["settings", d]); return null; }, status: async () => null },
    NB: { z: { on: true, nodes: [] }, blur() {} }, hostKind: () => "shell", nodeCount: () => 0, netStatus: () => ({ line: "" }), earnedTodayMesh: () => 0,
    Ways: { z: { paths: [] } }, Hub: { add() {}, card: (x) => x, row: () => "", sw: () => "" }, isOnline: () => true, fmt: (x) => String(x), E: { name: "BYTE" },
    localStorage: { getItem: () => null, setItem() {} },
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, body: { classList: { add() {}, remove() {} } } },
  };
  ctx.$ = () => null;
  ctx.window = ctx; ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/connect.js"), "utf8"), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/home.js"), "utf8") + ";window.HM = HM;", ctx);   // a top-level const is not a property of the context
  // task 909d (finding T1): the switches never send `exit` any more; the node keeps the choice (factory on) and serves it
  // only while relaying is on (Node.exit_on). Off and on again = the same state as before.
  const exitCalls = () => calls.filter((c) => c[0] === "/exit" || (c[0] === "settings" && c[1].exit));
  // (1) the Home card switch: relay on, the gateway untouched (the node's default is ON)
  ctx.S.settings = {}; ctx.S.mesh.exit.active = true; ctx.S.settings.share = false;
  return ctx.HM.toggle().then(() => {
    const d = calls.find((c) => c[0] === "settings")[1];
    assert.strictEqual(JSON.stringify(d), JSON.stringify({ pause_relay: false }), "card on = relay on, nothing about the gateway");   // JSON: objects of another vm realm
    assert.strictEqual(ctx.S.settings.shareInternet, undefined, "the card switch records no internet choice of its own");
    // (2) the big switch on the Relay page on: pause_relay false only
    calls.length = 0; ctx.S.settings = {}; ctx.S.mesh.exit.active = true; ctx.S.mesh.relay = { on: false, ways: null };
    return ctx.CN.setEarn(true);
  }).then(() => {
    assert.strictEqual(exitCalls().length, 0, "setEarn(on) never touches the gateway: " + JSON.stringify(calls));
    assert.strictEqual(JSON.stringify(calls.find((c) => c[0] === "settings")[1]), JSON.stringify({ pause_relay: false }));
    // (3) off: pause_relay true only; no «BYTE only» saved for good (until 0.105 setShare(false) did that)
    calls.length = 0; ctx.S.settings = {}; ctx.S.mesh.exit.active = true; ctx.S.mesh.relay = { on: true, ways: null };
    return ctx.CN.setEarn(false);
  }).then(() => {
    assert.strictEqual(exitCalls().length, 0, "setEarn(off) never touches the gateway: " + JSON.stringify(calls));
    assert.strictEqual(JSON.stringify(calls.find((c) => c[0] === "settings")[1]), JSON.stringify({ pause_relay: true }));
    assert.strictEqual(ctx.S.settings.shareInternet, undefined, "off saves no BYTE only");
    // (4) the owner chose «BYTE only» once (node exit.active false): the switches leave it so
    calls.length = 0; ctx.S.settings = { shareInternet: false, share: false }; ctx.S.mesh.exit.active = false; ctx.S.mesh.relay = { on: false, ways: null };
    return ctx.HM.toggle();
  }).then(() => {
    assert.strictEqual(JSON.stringify(calls.find((c) => c[0] === "settings")[1]), JSON.stringify({ pause_relay: false }), "saved BYTE only: the card turns on the relay only");
    calls.length = 0; ctx.S.mesh.relay = { on: false, ways: null };
    return ctx.CN.setEarn(true);
  }).then(() => {
    assert.strictEqual(exitCalls().length, 0, "setEarn with a saved BYTE only never switches the internet on: " + JSON.stringify(calls));
    // (5) a tap on «BYTE only» / «BYTE + Internet» is the one place that sets the gateway
    calls.length = 0; ctx.S.mesh.relay = { on: true, ways: null }; ctx.S.mesh.exit.active = true;
    return ctx.CN.setBridge("byte");
  }).then(() => {
    assert.deepStrictEqual(exitCalls().map((c) => (c[0] === "/exit" ? c[1].on : c[1].exit.active)), [false, false], "BYTE only: the gateway off (/exit, then settings as the fallback of a stub)");
    assert.strictEqual(ctx.S.settings.shareInternet, false, "the choice is mirrored for a device without a node");
    assert.strictEqual(ctx.HM.inetDefault(), false);
    ctx.S.settings = {}; assert.strictEqual(ctx.HM.inetDefault(), true);
    ctx.S.settings = { shareInternet: true }; assert.strictEqual(ctx.HM.inetDefault(), true);
  });
});
test("Home card line and the relay sheet per way (task 909d: T3 one unit, T8 one slider, countLine fits a phone)", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const ctx = {
    console, setTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, PAGES: {}, AFTER: {}, I: {}, TITLES: {}, NAV: [],
    S: { page: "home", settings: {}, chatNearby: [], mesh: { name: "PC", links: [], gone: [], mesh: [1, 2, 3, 4, 5], exit: { active: true, markup: 1, price: 101 }, relay: { on: true, ways: null, wage: 100, way_wage: { wifi: 120 }, choices: ["wifi", "bluetooth"] } } },
    ic: (n) => `<svg data-i="${n}"></svg>`, esc: (x) => String(x), deviceIcon: () => "pc", toast() {}, draw() {}, go() {}, save() {},
    meshRaw: async () => null, MeshNode: { settings: async () => null, status: async () => null },
    NB: { z: { on: true, nodes: [] }, blur() {} }, hostKind: () => "shell", nodeCount: () => 2, netStatus: () => ({ line: "" }), earnedTodayMesh: () => 0,
    Ways: { z: { paths: [{ id: "wifi", present: true, device_on: true, allowed: true }, { id: "bluetooth", present: true, device_on: true, allowed: true }] } },
    Hub: { add() {}, card: (x) => x, row: () => "", sw: () => "" }, isOnline: () => true, fmt: (x) => String(x), E: { name: "BYTE" },
    EARN: { today: () => 123456, week: () => 0, total: () => 0 }, fmtShort: (u) => "1.23 kB", fmtFull: (u) => "1,234.56",
    HM: { on: () => true, today: () => 0, inetDefault: () => true },
    localStorage: { getItem: () => null, setItem() {} },
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, body: { classList: { add() {}, remove() {} } } },
  };
  ctx.$ = () => null; ctx.window = ctx; ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/connect.js"), "utf8"), ctx);
  ctx.Hotspot.z = { present: true, enabled: false, role: "off", own: { on: false, byte: false, ssid: "", can: true } };
  assert.strictEqual(ctx.CN.relayLine(), "On · 1.23 kB earned today · with internet", "the Home card: the unit once (it read «0 B BYTE earned today»)");
  assert.strictEqual(ctx.CN.countLine(2), "2 direct · 5 in BYTE", "short enough for a 360 px phone");
  assert.strictEqual(ctx.CN.countLine(5), "5 devices connected");
  // task 0f63: «mesh» counts this device too; with every other device linked directly there is no second number
  assert.strictEqual(ctx.CN.countLine(4), "4 devices connected", "5 in the map = this device + 4 direct links");
  assert.strictEqual(ctx.CN.countLine(3), "3 direct · 5 in BYTE", "one device in BYTE is reached over others");
  // 0.106 (task f4c1): the card line in two rows (arrays spread into this realm: deepStrictEqual compares prototypes), the build line in two rows, the Devices sheet with numbers, ways, own devices
  // 0.110 (task b235): a third row for rounds nobody certifies, empty while the rounds run (the card filters empty rows)
  assert.deepStrictEqual([...ctx.CN.relayLines()], ["On · 1.23 kB earned today", "BYTE + Internet", ""], "two rows on the Home card, the stuck row empty");
  ctx.S.mesh.rounds = { stuck: 12, stuck_warn: 4, round_s: 600 };
  assert.deepStrictEqual([...ctx.CN.relayLines()], ["On · 1.23 kB earned today", "BYTE + Internet", "No round paid for 2 h"], "the stuck row past four rounds");
  ctx.S.mesh.rounds = { stuck: 5, stuck_warn: 4, round_s: 60 };   // lab rounds: 5 min, below one hour
  assert.strictEqual(ctx.CN.stuckLine(), "5 rounds not paid", "below one hour the count");
  ctx.S.mesh.rounds = { stuck: 3, stuck_warn: 4 };
  assert.strictEqual(ctx.CN.stuckLine(), "", "within the warn limit nothing");
  assert.deepStrictEqual([...CNX.buildRows("PC", "Version 0.106 · build abc1234/def5678 · 2026-12-23")], ["PC · v0.106", "build abc1234/def5678 · 2026-12-23"]);
  assert.deepStrictEqual([...CNX.buildRows("PC", "")], ["PC"]);
  ctx.S.mesh.links = [{ name: "X", to: "a", kind: "wifi", way: "wifi", rtt_ms: 38, kbit: 2000 }, { name: "Y", to: "b", kind: "internet", way: "internet", rtt_ms: 210, kbit: 500 }];
  ctx.S.mesh.net = { nodes: 6, relays: 4, exits: 2 };
  const ps = CNX.peerSummary(ctx.S.mesh, 2);
  assert.strictEqual(ps.total, 6); assert.strictEqual(ps.relays, 4); assert.strictEqual(ps.exits, 2); assert.strictEqual(ps.q, "good");
  assert.deepStrictEqual([...ps.ways.map((w) => [w.id, w.n, w.rtt, w.q])], [["internet", 1, 210, "ok"], ["wifi", 1, 38, "good"]]);
  assert.strictEqual(CNX.peerSummary({ mesh: [1, 2, 3], links: [] }, 1).relays, null, "an older node without net: relays unknown");
  const own = CNX.ownRows({ devices: [{ name: "Mac", os: "linux", self: false, online: false }, { name: "Phone", os: "android", self: true, online: true }, { name: "PC", os: "windows", online: true }] });
  assert.deepStrictEqual([...own.map((d) => [d.name, d.icon, d.self, d.online])], [["Phone", "phone", true, true], ["PC", "ultrabook", false, true], ["Mac", "ultrabook", false, false]]);
  ctx.OD = { s: { devices: [{ name: "PC", os: "windows", online: true }] } };
  ctx.CN.sheet = { kind: "peers" };
  const ph = ctx.CN.sheetHtml();
  assert.ok(/hm-pstats/.test(ph) && />2<\/b><small>direct/.test(ph) && />6<\/b><small>in BYTE/.test(ph) && />4<\/b><small>relays/.test(ph), "three numbers: " + ph);
  assert.ok(/Wi-Fi<\/b><small><i class="hm-pdot"><\/i>38 ms/.test(ph) && /q-ok/.test(ph), "ways with quality and ms");
  assert.ok(/hm-pdev s-on[^]*?>PC<\/b><small>online/.test(ph), "own device by name");
  assert.ok(!/>X</.test(ph) && !/>Y</.test(ph) && !/nobody is listed by name/.test(ph), "no stranger's name, no placeholder sentence");
  assert.ok(/2 exits to the internet in reach/.test(ph) && /only your own devices are named/.test(ph));
  ctx.OD = { s: { devices: [] } };
  assert.ok(/data-push="adddevice"/.test(ctx.CN.sheetHtml()), "no group yet: the way to add own devices");
  ctx.S.mesh.links = []; ctx.S.mesh.net = null; ctx.CN.sheet = null;
  // the wage sheet of one way: the ONE slider control, the way's own wage, «Same as your wage», no pill grid
  ctx.CN.sheet = { kind: "price", id: "wifi" };
  let h = ctx.CN.sheetHtml();
  assert.ok(/Wage over Wi-Fi/.test(h) && /data-cn-wage="way"/.test(h) && /class="cn-wage-in"[^>]*value="120"/.test(h) && /data-cn-wset="0"/.test(h) && /data-cn-wset="100"/.test(h), "the field with the chips Free and 1:1, at the way's own wage 120 %");
  assert.ok(!/cn-step/.test(h) && !/data-cn-step/.test(h), "no pills 50 % … 150 %");
  assert.ok(/data-cn-wsame/.test(h) && /your wage is 1:1/.test(h), "own wage: a way back to the general wage");
  assert.ok(!/BYTE for every byte/.test(h), "byte units in the sheet");
  ctx.CN.sheet = { kind: "price", id: "bluetooth", start: true };
  h = ctx.CN.sheetHtml();
  assert.ok(/class="cn-wage-in"[^>]*value="100"/.test(h) && !/data-cn-wsame/.test(h) && /Same as your wage · move it/.test(h), "a way without its own wage: the general wage, no reset button");
  assert.ok(/data-cn-wstart/.test(h) && /Start relaying over Bluetooth/.test(h), "start mode: one button starts the way");
});
test("Share your connection: every round switch = relay over this way (owner 12.12. 07:13), the hotspot device relays and earns", () => {
  const t = (id, allowed) => ({ id, allowed, state: allowed ? "on" : "off" });
  assert.strictEqual(CNX.shareOn(t("bluetooth", true), null, true), true, "older node without relay ways: the way switch as before");
  assert.strictEqual(CNX.shareOn(t("bluetooth", true), { on: true, ways: null }, true), true, "relay over every way");
  assert.strictEqual(CNX.shareOn(t("bluetooth", true), { on: true, ways: ["hotspot"] }, true), false, "Bluetooth not among the relay ways");
  assert.strictEqual(CNX.shareOn(t("hotspot", true), { on: true, ways: ["hotspot"] }, true), true, "own hotspot open + relay over it");
  assert.strictEqual(CNX.shareOn(t("hotspot", false), { on: true, ways: ["hotspot"] }, true), false, "hotspot closed: nothing to share");
  assert.strictEqual(CNX.shareOn(t("call", true), { on: false, ways: null }, true), false, "relay switch off: no way relays");
  assert.strictEqual(CNX.shareOn(t("call", true), { on: true, ways: ["call"] }, false), false, "this device is no node right now");
  assert.deepStrictEqual(CNX.relayToggle(["wifi", "hotspot", "bluetooth", "sound", "call"], null, "sound"), ["wifi", "hotspot", "bluetooth", "call"], "switching one way off from «every way»");
  assert.strictEqual(CNX.relayToggle(["hotspot", "call"], ["hotspot"], "call"), null, "all chosen again = every way");
});
test("Add connection (owner 12.12. 08:19): hotspot first and suggested, cards added one by one, removable, price per way only in BYTE", () => {
  const T = (id, state = "on", allowed = true) => ({ id, label: id, state, allowed });
  const tiles = [T("wifi"), T("hotspot", "off", false), T("bluetooth"), T("sound", "off", false), T("call", "na"), T("internet"), T("sms")];
  assert.deepStrictEqual(CNX.cardIds(tiles, null, null), ["hotspot", "wifi", "call", "sound", "bluetooth"], "the standard ways are always cards, the hotspot first (owner 10:27), Bluetooth last (14.12.)");
  assert.deepStrictEqual(CNX.cardIds(tiles, ["usb"], null), ["hotspot", "wifi", "call", "sound", "bluetooth"], "a special way this device does not have gets no card");
  assert.deepStrictEqual(CNX.cardIds(tiles.concat([T("usb")]), ["usb"], null), ["hotspot", "wifi", "call", "sound", "bluetooth", "usb"], "an added special way comes after the fixed ones");
  assert.deepStrictEqual(CNX.cardIds(tiles.concat([T("radio")]), [], { on: true, ways: ["radio", "internet"] }), ["hotspot", "wifi", "call", "sound", "bluetooth", "radio"], "an explicit relay way always has a card (nothing relays unseen)");
  assert.deepStrictEqual(CNX.cardIds(tiles, ["call"], null), ["hotspot", "wifi", "call", "sound", "bluetooth"], "a special way this device cannot use has no card");
  assert.deepStrictEqual(CNX.addable(tiles.concat([T("usb")]), ["hotspot"]).map((t) => t.id), ["usb"], "Add connection lists only special ways (never the fixed ones, internet or SMS)");
  assert.ok(CNX.cardIds(tiles, null, null).includes("call") && CNX.cardIds([T("wifi")], null, null).includes("call"), "Phone call always a card, also where the node has no phone way yet (owner 10:29: «coming soon»)");
  const mac = [T("hotspot", "na", false), T("bluetooth")]; mac[0].line = "The Wi-Fi chip cannot open a hotspot, this device only joins.";
  assert.deepStrictEqual(CNX.cardIds(mac, null, null), ["hotspot", "call", "bluetooth"], "the hotspot card stays where the chip has no hotspot mode, greyed with its reason");
  assert.deepStrictEqual(CNX.addable(mac, []).map((t) => t.id), []);
  const r = { on: true, ways: null, markup: 2, way_markup: { hotspot: 10 } };
  assert.deepStrictEqual([CNX.wayPrice(r, "hotspot").text, CNX.wayPrice(r, "bluetooth").text], ["110 %", "102 %"], "relay wage per way as the one percentage (100 % = 1:1), else the general one (owner 10:27, 12.12. 10:57)");
  assert.strictEqual(CNX.wayPrice({ free: true, markup: 0 }, "wifi").text, "0 %", "a free relay: 0 % as the wage (0 = free), the word «free» never in the pill");
  assert.strictEqual(CNX.wayPrice(null, "wifi"), null, "older node: no price on the card");
  const w = { on: true, ways: null, wage: 50, way_wage: { hotspot: 120 } };   // node 0.76: the wage itself (task 7bad, W27)
  assert.deepStrictEqual([CNX.wayPrice(w, "hotspot").text, CNX.wayPrice(w, "wifi").text, CNX.wageOf(w)], ["120 %", "50 %", 50], "wage below 1:1 from the node (owner 12.12. 10:57: half comes back)");
  assert.deepStrictEqual(CNX.wageBody(50), { relay_free: false, wage_bp: 5000, wage: 50, markup: 0 }, "the wage goes to the node as it is: basis points (0.182), the percent (0.76) and the markup (an old node reads 1:1)");
  assert.deepStrictEqual(CNX.wageBody(0), { relay_free: true }, "0 % = the switch Free");
  assert.ok(/never lose/.test(CNX.wageSentence(50)) && !/never lose/.test(CNX.wageSentence(100)) && !/never lose/.test(CNX.wageSentence(0)), "below 1:1 the wage sentence says you earn less and never lose (22.12., task 04fa)");
  // the one short line under the slider itself (0.97, task e4bf; 0.113: who pays it, no «never a loss»), live with the slider
  // amounts in byte units (owner 16.12. 11:05): «1 B for every byte», never «1 BYTE» (task 909d, finding T7)
  assert.strictEqual(CNX.wageLine(100), "1 B for every byte through you · the sender pays it");
  assert.strictEqual(CNX.wageLine(50), "0.5 B for every byte through you · the sender pays it");
  assert.ok(!/loss|1:1/.test(CNX.wageLine(80)));
  assert.strictEqual(CNX.wageLine(150), "1.5 B for every byte through you · the sender pays it");
  assert.ok(/^Free/.test(CNX.wageLine(0)) && !/loss/.test(CNX.wageLine(0)));
  assert.ok(!/\d BYTE/.test(CNX.wageSentence(100)) && /1 B for every byte/.test(CNX.wageSentence(100)), "the sheet sentence in byte units too");
  assert.ok(/data-cn-wline/.test(CNX.wageHtml("main", 100, "Your wage")) && /1 B for every byte through you/.test(CNX.wageHtml("main", 100, "Your wage")), "the Relay page field carries the line");
  // 0.182 (task ce08, owner 31.12.2026 23:34): steps of 0.01 %, a number field with − / +, the ceiling 200 %
  assert.strictEqual(CNX.WAGE_MAX, 200, "the ceiling: twice 1:1 (500 until 0.181)");
  assert.deepStrictEqual([CNX.wageRound(100.054), CNX.wageRound(100.055), CNX.wageRound(-3), CNX.wageRound(999), CNX.wageRound("abc"), CNX.wageRound("100,5")], [100.05, 100.06, 0, 200, 0, 100], "two decimals, 0 to 200; a comma is not a decimal point (type=number never gives one)");
  assert.deepStrictEqual([CNX.wageText(100.05), CNX.wageText(100.5), CNX.wageText(0.1), CNX.wageText(100), CNX.wageText(0), CNX.wageText(200)], ["100.05 %", "100.5 %", "0.1 %", "1:1", "Free", "200 %"]);
  assert.deepStrictEqual([CNX.wageNum(100.05), CNX.wageNum(100), CNX.wageNum(0.5), CNX.wageBp(100.05), CNX.wageBp(0.01), CNX.wageBp(200)], ["100.05", "100", "0.5", 10005, 1, 20000]);
  assert.deepStrictEqual(CNX.wageBody(100.05), { relay_free: false, wage_bp: 10005, wage: 100, markup: 0 }, "100.05 %: 10005 bp for a node of 0.182, 100 % for an older one");
  assert.deepStrictEqual(CNX.wageBody(100.5), { relay_free: false, wage_bp: 10050, wage: 101, markup: 1 }, "100.5 % rounds to 101 % for an older node");
  assert.deepStrictEqual(CNX.wageBody(0.004), { relay_free: true }, "below 0.005 % it is 0 = Free");
  const fine = { on: true, wage_bp: 10005, wage: 100, way_wage_bp: { hotspot: 10550 }, way_wage: { hotspot: 106 } };   // node 0.182
  assert.deepStrictEqual([CNX.wageOf(fine), CNX.wayPrice(fine, "hotspot").text, CNX.wayPrice(fine, "wifi").text, CNX.wageOfWay(fine, "wifi")], [100.05, "105.5 %", "100.05 %", null], "the basis points win over the rounded percent");
  assert.deepStrictEqual([CNX.wageOf({ wage: 107 }), CNX.wageOf({ markup: 7 }), CNX.wageOf({ free: true, wage_bp: 10005 })], [107, 107, 0], "a node of 0.76 (wage) and one before (markup) read as before");
  assert.strictEqual(CNX.wageLine(100.05), "1.0005 B for every byte through you · the sender pays it");
  assert.strictEqual(CNX.wageLine(0.5), "0.005 B for every byte through you · the sender pays it");
  assert.deepStrictEqual([CNX.holdStep(1), CNX.holdStep(12), CNX.holdStep(13), CNX.holdStep(30), CNX.holdStep(31)], [0.1, 0.1, 1, 1, 10], "held − / +: a tenth, then whole, then ten percent");
  const wh = CNX.wageHtml("main", 100.05, "Your wage");
  assert.ok(/class="cn-wage-in"[^>]*type="number"[^>]*inputmode="decimal"[^>]*min="0"[^>]*max="200"[^>]*step="0.01"[^>]*value="100.05"/.test(wh), "the number field: two decimals, typed straight in, 0 to 200");
  assert.ok(/data-cn-wstep="-1"/.test(wh) && /data-cn-wstep="1"/.test(wh) && /Hold to run/.test(wh) && !/type="range"/.test(wh) && !/cn-marks/.test(wh), "− / + with the hold hint, no slider, no marks");
  assert.ok(/data-cn-wset="0"[^>]*>[\s\S]*?<span>Free<\/span>/.test(wh) && /data-cn-wset="100"[^>]*>[\s\S]*?<span>1:1<\/span>/.test(wh) && !/cn-wage-chip on/.test(wh), "the chips Free and 1:1, none lit at 100.05 %");
  assert.ok(/1\.0005 B for every byte/.test(wh), "the line under the field follows the fine wage");
  // a node of whole percent (no wage_bp in its status, e.g. 0.183; owner 1.1.2027 01:36: the PC nagged at every tap): the field steps by 1 %, rounds, says so once
  assert.deepStrictEqual([CNX.coarse({ wage: 101 }), CNX.coarse({ wage: 101, wage_bp: 10100 }), CNX.coarse(null), CNX.coarseFee({ exit: { markup: 1 } }), CNX.coarseFee({ exit: { markup: 1, markup_bp: 100 } }), CNX.coarseFee({})], [true, false, false, true, false, false]);
  assert.deepStrictEqual([CNX.wageRound(101.1, 200, 1), CNX.wageRound(101.5, 200, 1), CNX.wageRound(101.1, 200, 0.01), CNX.wageRound(101.1)], [101, 102, 101.1, 101.1], "grain 1 rounds to whole percent");
  const ch = CNX.wageHtml("main", 101, "Your wage", { coarse: true });
  assert.ok(/data-cn-wgrain="1"/.test(ch) && /step="1"/.test(ch) && /inputmode="numeric"/.test(ch) && /Whole percent on this node/.test(ch) && /value="101"/.test(ch), "coarse field: step 1, the hint line");
  assert.ok(/data-cn-wgrain="0.01"/.test(wh) && !/Whole percent/.test(wh), "the fine field has no such hint");
  const fh = CNX.wageHtml("fee", 1.5, "Your fee on top", { fee: true, max: 100, id: "cn-fee", chips: [[1, "mesh", "1 % · default"]] });
  assert.ok(/cn-wage cn-fee"/.test(fh) && /max="100"[^>]*step="0.01"[^>]*value="1.5"[^>]*id="cn-fee"/.test(fh) && /1:1 \+ 1\.5 % on top · who surfs pays it/.test(fh) && /data-cn-wset="1"/.test(fh), "the gateway fee: the same field, 0 to 100 % on top, its own line");
  assert.deepStrictEqual([CNX.share({ exit: { active: true, free: false, markup_bp: 150, markup: 2 } }).markup, CNX.share({ exit: { active: true, free: false, markup_bp: 150, markup: 2 } }).label, CNX.share({ exit: { active: true, free: false, markup: 7 } }).label], [1.5, "1:1 + 1.5 %", "1:1 + 7 %"], "the fee from a node of 0.182 (basis points) and from an older one");
  assert.strictEqual(CNX.roles(null, false, CNX.share({ exit: { active: true, free: false, markup_bp: 25 } }), { up: true })[2].line, "Gateway · fee 0.25 % on top");
  const PR = require("../ui/price.js").PRICE;
  assert.deepStrictEqual([PR.MAX, PR.clamp(1.555), PR.clamp(500), PR.of({ exit: { markup_bp: 150, free: false } }, "internet"), PR.label({ free: false, markup: 0.5 }), PR.body("internet", { markup: 1.5 })],
    [100, 1.56, 100, { free: false, markup: 1.5 }, "1:1 + 0.5 %", { exit: { active: true, markup: 2, markup_bp: 150 } }], "ui/price.js: two decimals, ceiling 100 % on top, basis points in the body");
  assert.deepStrictEqual([PR.wageLabel(100), PR.wageLabel(0), PR.fromRate(150), PR.rateText(110)], ["1:1", "Free", { free: false, markup: 50 }, "1.1 BYTE per byte (1:1 + 10 %)"], "without window.UNIT the legacy unit (100 = 1:1) as before");
  // Hosting: what visitors pay (0.182, owner 1.1.2027 00:42): the same field, 1:1 by default, 0 = free, the node's host block
  assert.deepStrictEqual([CNX.hostOf(null), CNX.hostOf({}), CNX.hostOf({ host: { rate: 100, sites: 0 } }), CNX.hostOf({ host: { wage_bp: 10005, wage: 100, free: false } }), CNX.hostOf({ host: { wage_bp: 10005, free: true } }), CNX.hostOf({ host: { wage: 50 } })],
    [100, 100, 100, 100.05, 0, 50], "the price from the node: basis points first, free = 0, an older node 1:1");
  assert.deepStrictEqual([CNX.hostKnown(null), CNX.hostKnown({ host: { rate: 100 } }), CNX.hostKnown({ host: { wage_bp: 10000 } })], [false, false, true], "only a node of 0.182 takes the setting");
  assert.deepStrictEqual([CNX.hostBody(100.05), CNX.hostBody(0), CNX.hostBody(250)], [{ host: { free: false, wage_bp: 10005, wage: 100 } }, { host: { free: true } }, { host: { free: false, wage_bp: 20000, wage: 200 } }], "the body: basis points and the rounded percent, 0 = free, the ceiling 200 %");
  assert.strictEqual(CNX.hostLine(100), "1 B for every byte of your pages a visitor fetches (1:1) · the visitor pays it");
  assert.strictEqual(CNX.hostLine(100.05), "1.0005 B for every byte of your pages a visitor fetches · the visitor pays it");
  assert.ok(/^Free/.test(CNX.hostLine(0)) && /relays on the way still charge the visitor/.test(CNX.hostLine(0)), "free: honest about the relays (the site carrying them is the follow-up)");
  const hh = CNX.wageHtml("host", 100, "Per byte of your pages", { host: true });
  assert.ok(/cn-wage cn-host"/.test(hh) && /value="100"/.test(hh) && /max="200"/.test(hh) && /of your pages a visitor fetches/.test(hh) && /data-cn-wset="0"/.test(hh) && /cn-wage-chip on" data-cn-wset="100"/.test(hh), "the host field: the same control with its own line, 1:1 lit");
  assert.deepStrictEqual([require("../ui/price.js").PRICE.wageLabel(0), require("../ui/price.js").PRICE.wageLabel(100), require("../ui/price.js").PRICE.wageLabel(50)], ["Free", "1:1", "50 %"]);
  assert.strictEqual(CNX.PRICE_STEPS, undefined, "no pill grid of wages any more: one slider (owner 12.12. 10:57, task 909d)");
  assert.ok(!/cent|free|\$|USD/i.test(CNX.pctText(1)) && CNX.pctText(1) === "1 %");
});
test("Mobile data / Internet say what the node's internet way can do (owner 21.12.2026 18:35: no «Connection restricted» on a phone with mobile data)", () => {
  const mob = [{ id: "mobile", present: true, device_on: true, allowed: true }];
  // no meeting point known: the line names what is missing instead of «Searching» forever
  const none = CNX.tiles(mob, null, { searching: true, p2p: { on: true, meet: [], meet_ok: {}, nat: "unknown" } }).find((x) => x.id === "mobile");
  assert.strictEqual(none.state, "wait"); assert.match(none.line, /no meeting point yet/);
  // a meeting point answers and both NATs are hard: the data goes through it
  const hard = CNX.inetWayLine({ on: true, meet: ["198.51.100.4:47001"], meet_ok: { "198.51.100.4:47001": 1 }, nat: "hard" });
  assert.strictEqual(hard.state, "wait"); assert.match(hard.line, /through the meeting point/);
  assert.match(CNX.inetWayLine({ on: true, meet: ["198.51.100.4:47001"], meet_ok: {}, nat: "unknown" }).line, /1 meeting point known, none answering/);
  // the node's internet way is off («Fully offline»): a warning, not a search
  assert.strictEqual(CNX.inetWayLine({ on: false }).state, "warn");
  // a live internet link wins over every line
  const linked = CNX.tiles(mob, null, { connectedWays: new Set(["mobile"]), p2p: { on: true, meet: [] } }).find((x) => x.id === "mobile");
  assert.strictEqual(linked.state, "on"); assert.match(linked.line, /Connected · 1 device/);
  // without a node (older build, no p2p in /api/status) the old «Searching» stays
  assert.strictEqual(CNX.tiles(mob, null, { searching: true }).find((x) => x.id === "mobile").line, "Searching");
});

Promise.all(later).then(() => process.exit(failures ? 1 : 0));

// 0.37 (task 6e35): a way holds «connected» for a minute (no blinking dot when a neighbour is reported by turns), the row line
test("A way stays connected for 60 s after its last link (owner 14.12. 20:55: the Wi-Fi dot blinked with every scan round)", () => {
  const hold = new Map();
  assert.deepStrictEqual([...CNX.holdWays(new Set(["wifi"]), hold, 1000)], ["wifi"]);
  assert.deepStrictEqual([...CNX.holdWays(new Set(["bluetooth"]), hold, 21000)].sort(), ["bluetooth", "wifi"], "20 s later the neighbour is reported over Bluetooth: Wi-Fi stays on");
  assert.deepStrictEqual([...CNX.holdWays(new Set([]), hold, 62000)], ["bluetooth"], "Wi-Fi was last seen at 1 s: gone after 60 s, Bluetooth (21 s) still holds");
  assert.deepStrictEqual([...CNX.holdWays(new Set([]), hold, 90000)], [], "nothing seen for a minute: nothing connected");
  const t = CNX.tiles(paths, null, { searching: true, connectedWays: CNX.holdWays(new Set(), new Map([["wifi", 5000]]), 10000) });
  assert.strictEqual(t.find((x) => x.id === "wifi").state, "on", "searching, but Wi-Fi was linked 5 s ago: still green, not yellow");
});
test("Row line of Settings > Connection: what the way does, and that others route through you and you earn (owner 14.12. 20:54/20:57)", () => {
  const wifi = { id: "wifi", state: "on", line: "Connected · 2 devices" }, hot = { id: "hotspot", state: "on", line: "Open as BYTE-PC · others join here" };
  assert.strictEqual(CNX.rowLine(wifi, true), "Connected · 2 devices · others route through you · you earn");
  assert.strictEqual(CNX.rowLine(wifi, false), "Connected · 2 devices");
  assert.strictEqual(CNX.rowLine({ id: "bluetooth", state: "off", line: "Off · tap to let BYTE use it" }, false), "Off");
  assert.strictEqual(CNX.rowLine(hot, true, "BYTE-PC"), "Your network · others join and route through you · you earn");
  assert.strictEqual(CNX.rowLine(hot, false), "Off · switch Relay on to open your network for others");
  assert.strictEqual(CNX.rowLine({ id: "call", state: "na", line: "Coming soon on this device" }, false), "Coming soon on this device");
  assert.ok(!/share/i.test(CNX.rowLine(wifi, true) + CNX.rowLine(hot, true, "x")), "never «share»: relaying is not sharing the Wi-Fi itself");
});
test("Locked hotspot says why (owner 15.12.2026: PC Hotspot-24, Ultrabook never joins), a phone's own hotspot opening shows its reason", () => {
  const L = CNX.ownHotspot({ enabled: false, present: true, host_class: "none", locked: "the Ultrabook must never join a BYTE network",
    own: { on: false, byte: false, can: false, locked: "the Ultrabook must never join a BYTE network", line: "Locked on this device: the Ultrabook must never join a BYTE network" } });
  assert.strictEqual(L.state, "locked");
  // the row keeps one short sentence, the owner's whole reason is `why` (sheet and toast): the long text was cut (task 4c8f)
  assert.strictEqual(L.line, "Locked by the owner on this device · tap for the reason");
  assert.strictEqual(L.why, "Locked on this device: the Ultrabook must never join a BYTE network");
  const P = CNX.ownHotspot({ enabled: true, present: true, host_class: "none", locked: "Hotspot-24 is the PC's own hotspot",
    own: { on: true, byte: false, ssid: "Hotspot-24", locked: "Hotspot-24 is the PC's own hotspot" } });
  assert.ok(P.on && P.state === "locked" && /Hotspot-24 is the PC's own hotspot/.test(P.why), "on, and locked with the reason");
  assert.strictEqual(CNX.rowLine({ id: "hotspot", state: "locked", line: L.line }, false), L.line);
  // Android: the own hotspot is opening or failed: the line is the phone's reason, never a silent off
  const A = CNX.ownHotspot({ enabled: true, present: true, host_class: "random", own: { on: false, share: true, can: true, line: "Switch off the phone's own hotspot or tethering, then BYTE can open its hotspot." } });
  assert.ok(A.state === "wait" && /tethering/.test(A.line));
});
test("Hotspot next to the Wi-Fi only where the chip can (owner 15.12.2026): never costs the Wi-Fi, one line why", () => {
  const NO_AP = "This device's Wi-Fi chip cannot open a hotspot. BYTE only joins and your Wi-Fi stays as it is.";
  const NO_PAR = "This device's Wi-Fi chip cannot stay on your Wi-Fi and open a hotspot at the same time, so BYTE keeps your Wi-Fi.";
  // Ultrabook: locked, and the chip (Broadcom wl) cannot open any hotspot: both reasons on the switch
  const M = CNX.ownHotspot({ enabled: false, present: true, host_class: "none", parallel: false, why: NO_AP, locked: "the Ultrabook must never join a BYTE network",
    own: { on: false, can: false, locked: "the Ultrabook must never join a BYTE network" } });
  assert.strictEqual(M.line, "Locked by the owner on this device · tap for the reason");
  assert.strictEqual(M.why, "Locked on this device: the Ultrabook must never join a BYTE network · " + NO_AP);
  // no lock, chip without AP: the chip's line instead of a generic one
  assert.strictEqual(CNX.ownHotspot({ enabled: true, present: true, host_class: "none", why: NO_AP, own: { on: false, can: false } }).line, NO_AP);
  // switched on next to a Wi-Fi the chip cannot keep: not «Opening …» forever, but na with the reason
  const B = CNX.ownHotspot({ enabled: true, present: true, host_class: "fixed_exclusive", parallel: false, why: NO_PAR, ssid: "Home",
    own: { on: false, share: true, can: true, blocked: true, line: NO_PAR } });
  assert.ok(B.state === "na" && B.blocked && B.share && B.line === NO_PAR, JSON.stringify(B));
  // a chip that can do both: opening, no block
  const C = CNX.ownHotspot({ enabled: true, present: true, host_class: "fixed_parallel", parallel: true, ssid: "Home", own: { on: false, share: true, can: true, line: "Opening your own hotspot BYTE-Mesh-E2F1." } });
  assert.ok(C.state === "wait" && /Opening/.test(C.line));
});
test("4c8f: «Passed on in total» carries the unit once (it read «25.35 MB BYTE earned net»), the hero reads EARN like the Home card", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const ctx = {
    console, setTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, PAGES: {}, AFTER: {}, I: {}, TITLES: {}, NAV: [],
    S: { page: "relay", settings: {}, chatNearby: [], mesh: { name: "PC", links: [], gone: [], mesh: [1, 2], exit: { active: true, markup: 1, price: 101 }, relay: { on: true, ways: null, wage: 100, choices: ["wifi"], live: { bytes: 23900000, requests: 138, rate: 0, open: 0 }, income: { earned: 2745459770, forwarded: 209237559, net: 2536222211 } } } },
    ic: (n) => `<svg data-i="${n}"></svg>`, esc: (x) => String(x), deviceIcon: () => "pc", toast() {}, draw() {}, go() {}, save() {},
    meshRaw: async () => null, MeshNode: { settings: async () => null, status: async () => null },
    NB: { z: { on: true, nodes: [] }, blur() {} }, hostKind: () => "shell", nodeCount: () => 2, netStatus: () => ({ line: "" }), earnedTodayMesh: () => 0,
    Ways: { z: { paths: [] } }, Hub: { add() {}, card: (x) => x, row: () => "", sw: () => "" }, isOnline: () => true, fmt: (x) => String(x), E: { name: "BYTE" },
    EARN: { today: () => "157000000000000000891000", week: () => "1", total: () => "2" }, fmtShort: (u) => (String(u) === "157000000000000000891000" ? "1.57 ZB" : "25.36 MB"), fmtFull: (u) => "1,234.56",
    HM: { on: () => true, today: () => 0, inetDefault: () => true }, localStorage: { getItem: () => null, setItem() {} },
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, body: { classList: { add() {}, remove() {} } } },
  };
  ctx.$ = () => null; ctx.window = ctx; ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/connect.js"), "utf8"), ctx);
  ctx.Hotspot.z = { present: true, enabled: false, role: "off", own: { on: false, byte: false, ssid: "", can: true } };
  const flow = ctx.CN.flowHtml(ctx.S.mesh.relay, "BYTE");
  assert.ok(flow.includes("22.8 MB in 138 requests · 25.36 MB earned net"), "unit once: " + flow);
  assert.ok(!/MB BYTE/.test(flow), "no «MB BYTE»");
  const page = ctx.CN.page("earn");
  assert.ok(page.includes("<b>1.57 ZB</b><small>earned today</small>"), "the hero shows EARN.today (one source with «Earned from»): " + (page.match(/cn-num-main[^]{0,200}/) || [""])[0]);
  assert.ok(/data-cn-earndet aria-expanded="false"/.test(page) && /id="cn-earn-det" hidden>/.test(page) && page.indexOf("Passed on in total") > page.indexOf('id="cn-earn-det"'), "0.107: the fold «Details» is closed and holds «passed on»");
  // the relay role alone when the node tells it apart (EARN.roleToday): the Home card and the hero agree
  ctx.EARN.roleToday = () => "891000"; ctx.EARN.roleWeek = () => "1"; ctx.EARN.roleTotal = () => "2";
  const p2 = ctx.CN.page("earn");
  assert.ok(p2.includes("<b>25.36 MB</b><small>earned today</small>"), "the hero reads EARN.roleToday when it exists: " + (p2.match(/cn-num-main[^]{0,200}/) || [""])[0]);
  assert.ok(/On · 25.36 MB earned today/.test(ctx.CN.relayLine()), "the Home card reads the same number: " + ctx.CN.relayLine());
  ctx.localStorage = { getItem: (k) => (k === "byte.earn.details" ? "1" : null), setItem() {} };
  assert.ok(/data-cn-earndet aria-expanded="true"/.test(ctx.CN.page("earn")) && !/id="cn-earn-det" hidden>/.test(ctx.CN.page("earn")), "opened once on this device: the fold stays open");
});

test("0.171 start nodes over Tor (task a03b): the Internet tile names the start node, Tor's state, or what to start", () => {
  const peers = [{ host: "abc.onion", port: 8481, kind: "internet", start: true }];
  const inet = [{ id: "internet", present: true, device_on: true, allowed: true }];
  const p2p = { on: true, meet: [], meet_ok: {}, nat: "unknown" };
  // no Tor anywhere: the line says what to start, on a phone Orbot
  const none = CNX.tiles(inet, null, { searching: true, p2p, tor: { available: false, own: false }, startPeers: peers, links: [] }).find((x) => x.id === "internet");
  assert.strictEqual(none.state, "wait"); assert.match(none.line, /need Tor: start Orbot/);
  // the node's own tor is still bootstrapping
  assert.match(CNX.inetWayLine(p2p, { available: false, own: true }, peers, []).line, /Tor is starting/);
  // Tor found, dialing
  assert.match(CNX.inetWayLine(p2p, { available: true, own: true, socks: "127.0.0.1:55202" }, peers, []).line, /Tor found \(127\.0\.0\.1:55202\) · dialing 1 start node$/);
  // linked over the onion address: green, with the start node's name
  const linked = CNX.inetWayLine(p2p, { available: true }, peers, [{ address: "abc.onion:8481", name: "BYTE-PearlF9", kind: "internet" }]);
  assert.strictEqual(linked.state, "on"); assert.match(linked.line, /linked to a start node over Tor \(BYTE-PearlF9\)/);
  // a meeting point is known: the old line stays unless the onion link is up
  assert.match(CNX.inetWayLine({ on: true, meet: ["1.2.3.4:47001"], meet_ok: {}, nat: "unknown" }, { available: true }, peers, []).line, /1 meeting point known/);
  // no start list (an older node or a lab): nothing changes
  assert.match(CNX.inetWayLine(p2p, null, [], []).line, /no meeting point yet/);
  assert.strictEqual(CNX.startNodeLine(null, [], []), null);
});

// 0.188 (phone C, 1.1.2027 13:06, task 8713): Wi-Fi switched off in the quick settings, the circle said «Looking» and the pill
// «Nobody in reach yet» for an hour while the node could not look anywhere. The pill now names the cure and opens the setting.
test("Home pill says «Wi-Fi is off» when the radio is off and nothing else is linked (not while another way has a link)", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const mk = (paths, links) => {
    const ctx = {
      console, setTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, PAGES: {}, AFTER: {}, I: {}, TITLES: {}, NAV: [],
      S: { page: "home", settings: {}, chatNearby: [], mesh: { name: "Phone C", links: links || [], gone: [], mesh: ["Phone C"], exit: { active: false }, relay: { on: true, ways: null, wage: 100 }, rounds: {} } },
      ic: (n) => `<svg data-i="${n}"></svg>`, esc: (x) => String(x), deviceIcon: () => "phone", toast() {}, draw() {}, go() {}, save() {},
      meshRaw: async () => null, MeshNode: { settings: async () => null, status: async () => null },
      NB: { z: { on: true, nodes: [], scanning: false }, blur() {} }, hostKind: () => "android", nodeCount: () => 1, netStatus: () => ({ line: "" }), earnedTodayMesh: () => 0,
      Ways: { z: { paths } }, Hub: { add() {}, card: (x) => x, row: () => "", sw: () => "" }, isOnline: () => false, fmt: (x) => String(x), E: { name: "BYTE" },
      EARN: { today: () => 0, week: () => 0, total: () => 0 }, fmtShort: (u) => "0 B", fmtFull: (u) => "0",
      HM: { on: () => true, today: () => 0, inetDefault: () => true }, localStorage: { getItem: () => null, setItem() {} },
      document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, body: { classList: { add() {}, remove() {} } } },
    };
    ctx.$ = () => null; ctx.window = ctx; ctx.window.addEventListener = () => {};
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/connect.js"), "utf8"), ctx);
    ctx.Hotspot.z = { present: true, enabled: true, role: "hosting", own: { on: true, byte: true, ssid: "AndroidShare_1234", can: true } };   // phone C opened its own hotspot, nobody joined
    return ctx;
  };
  const wifiOff = [{ id: "wifi", present: true, device_on: false, allowed: true }, { id: "bluetooth", present: true, device_on: false, allowed: true }, { id: "mobile", present: true, device_on: true, allowed: false }];
  let c = mk(wifiOff);
  let h = c.CN.hero(0, c.CN.tiles());
  assert.strictEqual(h.line, "Wi-Fi is off · turn it on to find devices", "the pill names the cause, not «Nobody in reach yet»");
  assert.strictEqual(h.label, "Wi-Fi off"); assert.strictEqual(h.fix, "wifi");
  let page = c.CN.page("home");
  assert.ok(page.includes('data-cn-fix="wifi"') && !page.includes('data-cn-sheet="peers"'), "the pill is the tap that opens the Wi-Fi setting, not the Devices sheet");
  assert.ok(page.includes("Wi-Fi is off · turn it on to find devices"), "on the home");
  assert.ok(c.CN.peersHtml({ direct: 0, total: 1, relays: 0, ways: [] }, []).includes("Wi-Fi is off"), "the Devices sheet says it too");
  // Wi-Fi on, nothing found yet: the old words
  c = mk([{ id: "wifi", present: true, device_on: true, allowed: true }]);
  h = c.CN.hero(0, c.CN.tiles());
  assert.strictEqual(h.line, "Nobody in reach yet"); assert.strictEqual(h.label, "Looking"); assert.strictEqual(h.fix, null);
  assert.ok(c.CN.page("home").includes('data-cn-sheet="peers"'), "the pill opens the Devices sheet as before");
  // Wi-Fi off but a cable link is live: no Wi-Fi hint (the count speaks)
  c = mk([{ id: "wifi", present: true, device_on: false, allowed: true }, { id: "lan", present: true, device_on: true, allowed: true }], [{ name: "PC", kind: "lan", way: "lan" }]);
  assert.strictEqual(c.CN.offWhy(c.CN.tiles()), null, "a live link over another way: nothing to cure");
  // Wi-Fi off and not wanted (switched off for BYTE): no hint either, the owner chose so
  c = mk([{ id: "wifi", present: true, device_on: false, allowed: false }]);
  assert.strictEqual(c.CN.offWhy(c.CN.tiles()), null);
});

// Task 8c04 (1.1.2027 14:47, phone D): linked over the internet (3 direct, the PC among them over the internet), yet the
// Mobile row said «On · the start nodes need Tor: start Orbot (Android) …». A phone has no tile «internet», its internet
// links never made Mobile green, and the Tor advice came although nothing had to be dialed.
test("Mobile/Internet row: a live internet link = connected, no Tor or meeting-point advice (task 8c04)", () => {
  const peers = [{ host: "abc.onion", port: 8481, kind: "internet", start: true }];
  const p2p = { on: true, meet: [], meet_ok: {}, nat: "unknown" };
  const links = [{ name: "BYTE-Delta7A", kind: "internet", way: "internet", address: "10.88.0.200:8481" }];
  const r = CNX.inetWayLine(p2p, { available: false, own: false }, peers, links);
  assert.strictEqual(r.state, "on"); assert.strictEqual(r.line, "Connected over the internet · 1 device");
  assert.doesNotMatch(r.line, /Tor|Orbot/);
  const two = CNX.inetWayLine({ on: true, meet: ["1.2.3.4:47001"], meet_ok: {}, nat: "unknown" }, null, [], links.concat([{ name: "X", kind: "internet" }]));
  assert.strictEqual(two.line, "Connected over the internet · 2 devices");
  // the phone's tile «Mobile» (no «internet» tile on Android) turns green with it
  const mob = [{ id: "mobile", present: true, device_on: true, allowed: true }];
  const t = CNX.tiles(mob, null, { p2p, tor: { available: false, own: false }, startPeers: peers, links }).find((x) => x.id === "mobile");
  assert.strictEqual(t.state, "on"); assert.doesNotMatch(t.line, /Orbot/);
  // a closed link or the onion start node does not count here (the onion one names itself)
  assert.match(CNX.inetWayLine(p2p, { available: false, own: false }, peers, [{ kind: "internet", open: false }]).line, /need Tor/);
  assert.match(CNX.inetWayLine(p2p, { available: true }, peers, [{ address: "abc.onion:8481", name: "BYTE-PearlF9", kind: "internet" }]).line, /start node over Tor/);
  // «Fully offline» still wins
  assert.strictEqual(CNX.inetWayLine({ on: false }, null, [], links).state, "warn");
});

// Task 8c04: Relay for others › Over these ways (after «Choose») listed SMS as a grey «Off» row (the node cannot relay over
// SMS: relayways.WAYS) and Phone call as a bare grey «Off» on a phone without that way.
test("Relay › Over these ways: only ways the node can relay over, an unusable way says why (task 8c04)", () => {
  const vm = require("vm"), fs = require("fs"), path = require("path");
  const paths = [{ id: "wifi", present: true, device_on: true, allowed: true }, { id: "sms", present: true, device_on: true, allowed: false },
    { id: "bluetooth", present: true, device_on: false, allowed: false }, { id: "mobile", present: true, device_on: true, allowed: true }];
  const ctx = {
    console, setTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, PAGES: {}, AFTER: {}, I: {}, TITLES: {}, NAV: [],
    S: { page: "relay", settings: {}, chatNearby: [], mesh: { name: "Phone D", links: [], gone: [], mesh: ["Phone D"], exit: { active: false }, rounds: {},
      relay: { on: true, ways: null, wage: 100, choices: ["wifi", "lan", "hotspot", "bluetooth", "sound", "call", "usb", "radio", "internet", "mobile"] } } },
    ic: (n) => `<svg data-i="${n}"></svg>`, esc: (x) => String(x), deviceIcon: () => "phone", toast() {}, draw() {}, go() {}, save() {},
    meshRaw: async () => null, MeshNode: { settings: async () => null, status: async () => null },
    NB: { z: { on: true, nodes: [], scanning: false }, blur() {} }, hostKind: () => "android", nodeCount: () => 1, netStatus: () => ({ line: "" }), earnedTodayMesh: () => 0,
    Ways: { z: { paths } }, Hub: { add() {}, card: (x) => x, row: () => "", sw: () => "", expert: () => false }, isOnline: () => true, fmt: (x) => String(x), E: { name: "BYTE" },
    EARN: { today: () => 0, week: () => 0, total: () => 0 }, fmtShort: (u) => "0 B", fmtFull: (u) => "0",
    HM: { on: () => true, today: () => 0, inetDefault: () => true }, localStorage: { getItem: (k) => (k === "byte.earn.expert" ? "1" : null), setItem() {} },
    document: { querySelector: () => null, querySelectorAll: () => [], getElementById: () => null, addEventListener() {}, body: { classList: { add() {}, remove() {} } } },
  };
  ctx.$ = () => null; ctx.window = ctx; ctx.window.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/connect.js"), "utf8"), ctx);
  const page = ctx.CN.page("earn");
  const ways = page.slice(page.indexOf("Over these ways"));
  assert.ok(ways.includes('data-hm-row="wifi"') && ways.includes('data-hm-row="mobile"'), "the relayable ways are listed");
  assert.ok(!ways.includes('data-hm-row="sms"'), "SMS is no relay way: no dead row");
  assert.ok(!ways.includes('data-hm-row="hotspot"'), "the hotspot opens in Ways to connect, not here");
  // a way that cannot be used says why instead of a bare «Off»
  const row = ctx.CN.wayRow({ id: "call", label: "Phone call", icon: "call", state: "na", line: "Coming soon on this device" }, "relay");
  assert.ok(row.includes("Coming soon on this device") && row.includes("disabled"), row);
});

// THE RULE SINCE 0.197 (owner 1.1.2027 19:12/19:13, task 0d96, byte-mesh pricing «price:fee»): the receiver gets 100 %, a relay gets
// ONLY its fee. The node says `price_rule: "fee"`; the words follow: «Your fee», «1 % · default», never «1:1», ceiling 100 %, the
// gateway fee without a 1:1 underneath, the first-run question preselects 1 %. A network before 0.197 keeps its words (tests above).
test("price:fee (task 0d96): fee words, 1 % default, no 1:1, ceiling 100 %, gateway fee alone", () => {
  const PR = require("../ui/price.js").PRICE;
  const had = global.S;
  global.S = { mesh: { price_rule: "fee", exit: { active: true, markup_bp: 100, markup: 1, price: 1000000 }, relay: { on: true, wage_bp: 100, wage: 1, rule: "fee" } } };
  try {
    assert.ok(CNX.fee() && PR.fee(), "both read the rule from the node status");
    assert.strictEqual(CNX.wageMax(), 100, "a fee above the data itself is a toll");
    assert.strictEqual(CNX.wageRound(150), 100, "clamped to 100 %");
    assert.deepStrictEqual([CNX.wageText(1), CNX.wageText(100), CNX.wageText(0), CNX.wageText(2.5)], ["1 %", "100 %", "Free", "2.5 %"], "never «1:1»");
    assert.ok(/1 % of everything through you · 0\.01 B per byte · the sender pays it on top/.test(CNX.wageLine(1)), CNX.wageLine(1));
    assert.ok(/You get 1 % of everything that runs through you: 0\.01 B per byte, 1 % of every payment\. The sender pays it on top, the receiver gets 100 %\./.test(CNX.wageSentence(1)), CNX.wageSentence(1));
    assert.strictEqual(CNX.wageOf(global.S.mesh.relay), 1, "the node's 1 % read as 1 %");
    const h = CNX.wageHtml("way", 1);
    assert.ok(/<small>Your fee<\/small>/.test(h) && /data-cn-wset="1"[^>]*>[\s\S]*?<span>1 % · default<\/span>/.test(h) && !/1:1/.test(h) && /max="100"/.test(h), h.slice(0, 400));
    assert.ok(/cn-wage-chip on" data-cn-wset="1"/.test(h), "the default chip is on at 1 %");
    assert.strictEqual(CNX.feeLine(1), "1 % of the bytes · who surfs pays it, nothing else");
    // the fee card of the five-tab app (CNX.feeCardHtml): the number IS the fee, no 1:1 underneath, no sign, chips Free / 1 % · default
    const fc = CNX.feeCardHtml("relay", 1);
    assert.ok(/data-cn-woff="0"/.test(fc) && /data-cn-wmax="100"/.test(fc) && /value="1"/.test(fc) && /data-cn-wsign><\/span>/.test(fc) && !/1:1/.test(fc), fc.slice(0, 500));
    assert.ok(/<span>1 % · default<\/span>/.test(fc) && /cn-wage-chip on" data-cn-wset="1"/.test(fc), "the default chip 1 % is on");
    assert.ok(/^For every 1 GB you relay you earn 10 MB \(1 %\)$/.test(CNX.feeExample(1)), CNX.feeExample(1));   // price:fee: amount × fee (owner 1.1.2027 21:17)
    assert.strictEqual(CNX.feeSide(1), "1 % of the bytes · the sender pays it on top · whoever serves the data gets 100 %");
    assert.deepStrictEqual(CNX.share(global.S.mesh).label, "1 %", "the gateway: its fee, no 1:1 underneath");
    assert.strictEqual(CNX.hostLine(100), "1 B for every byte of your pages a visitor fetches (1:1) · the visitor pays it", "the host is the receiver: 1:1 stays 1:1");
    assert.deepStrictEqual(CNX.wageBody(1), { relay_free: false, wage_bp: 100, wage: 1, markup: 0 }, "1 % goes to the node as 100 bp");
    assert.deepStrictEqual([PR.wageLabel(100), PR.wageLabel(1), PR.label({ free: false, markup: 1 }), PR.fromRate(1), PR.rate({ free: false, markup: 1 })],
                           ["100 %", "1 %", "1 %", { free: false, markup: 1 }, 1], "ui/price.js: a rate is the fee itself (window.UNIT absent: 100 units = 1 BYTE here)");
    // the first-run question preselects 1 % (CN lives in the page script: read through a vm context like the tests above)
    const vm = require("vm"), fs = require("fs"), path = require("path");
    const ctx = { console, setTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, PAGES: {}, AFTER: {}, I: {}, TITLES: {}, NAV: [],
      S: global.S, ic: () => "", esc: (x) => String(x), toast() {}, draw() {}, go() {}, save() {}, meshRaw: async () => null,
      MeshNode: { settings: async () => null, status: async () => null }, localStorage: { getItem: () => null, setItem() {} }, document: { addEventListener() {} },
      NB: { z: { on: true, nodes: [] }, blur() {} }, hostKind: () => "shell", nodeCount: () => 2, netStatus: () => ({ line: "" }), earnedTodayMesh: () => 0,
      Ways: { z: { paths: [] } }, Hub: { add() {}, card: (x) => x, row: () => "", sw: () => "" }, isOnline: () => true, fmt: (x) => String(x), E: { name: "BYTE" }, $: () => null };
    ctx.window = ctx; ctx.window.addEventListener = () => {};
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/connect.js"), "utf8"), ctx);
    assert.strictEqual(ctx.CN.firstState().w, 1, "the first-run question preselects 1 %");
    assert.ok(/value="1"/.test(ctx.CN.firstHtml()) && /1 % · default/.test(ctx.CN.firstHtml()) && !/1:1/.test(ctx.CN.firstHtml()), "the question shows 1 %");
  } finally {
    if (had === undefined) delete global.S; else global.S = had;
  }
  assert.ok(!CNX.fee(), "without the node's rule: the words of the networks before 0.197 (tests above)");
});
