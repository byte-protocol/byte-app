// BYTE app · My devices: which devices belong to me, by signed pairing with the owner wallet (docs/OWN-DEVICES.md).
// Runs after app.js (uses $, ic, esc, PAGES, AFTER, TITLES, S, draw, go, toast, meshRaw). The node (byte-mesh, mesh/owndevices.py)
// keeps and synchronises the signed certificates; this file only shows them and carries the two confirmations.
"use strict";

TITLES.owndevices = "My devices";

const OD = {
  s: null, timer: 0, busy: false, inv: null, sureLeave: false,
  ICON: { windows: "laptop", linux: "laptop", darwin: "laptop", android: "phone" },
  async load() {
    let r = null;
    try { r = await meshRaw("/own"); } catch (e) { /* node not reachable */ }
    this.s = r && !r.error ? r : { offline: true };
    const typing = document.activeElement && document.activeElement.id === "od-code";   // do not redraw under the typing hand
    if ((S.page === "owndevices" || S.page === "adddevice") && !typing) draw(true);
    return this.s;
  },
  start() { if (!this.timer) this.timer = setInterval(() => { if (S.page === "owndevices" || S.page === "adddevice") this.load(); else { clearInterval(this.timer); this.timer = 0; } }, 2000); },
  async act(path, data) {
    this.busy = true;
    try { const r = await meshRaw("/own/" + path, data); if (r && r.error) toast(r.error); else if (r) this.s = r; } catch (e) { toast("Could not reach the other device"); }
    this.busy = false; draw(true);
  },
  // Invitation for a device that is not nearby yet: QR (joins without a second click) or short code (you still confirm here)
  async invite(qr) {
    try { const r = await meshRaw("/own/invite", { qr }); if (r && r.error) toast(r.error); else if (r) { this.inv = r; setTimeout(() => { if (OD.inv === r) { OD.inv = null; if (S.page === "owndevices" || S.page === "adddevice") draw(true); } }, r.expires_in * 1000); } } catch (e) { toast("Could not create the invitation"); }
    if (document.activeElement) document.activeElement.blur();    // the card with the clicked button is not refreshed softly
    draw(true);
  },
  // Audit 6373 D5 (task 3812): a scanned or pasted code joined at once, and the join hands chat, contacts, the internet-way
  // secret and the first checkpoint to the inviter. Now one question first that NAMES the inviting device (node
  // POST /api/own/preview reads the code without joining; the QR text carries the inviter's device id, the typed short code
  // goes to every neighbour), then the join as before (joinNow).
  ask: null,   // { text, p } = the code and the node's preview while the question is open
  async join(text) {
    if (!text.trim()) return toast("Enter the code or the text of the QR code first");
    let p = null;
    try { p = await meshRaw("/own/preview", { text }); } catch (e) { p = null; }
    if (p && p.error) return toast(p.error);
    if (!p) {   // an older node without the preview: the question still names what the code itself says
      const m = /^(?:byte-own:1:|byte:\/\/own\/1\/)([0-9a-f]{64})/i.exec(text.trim());
      p = m ? { kind: "qr", device: m[1], short: m[1].slice(0, 8), name: "" } : { kind: "code" };
    }
    this.ask = { text, p };
    if (document.activeElement) document.activeElement.blur();
    draw(true);
  },
  askText() {
    const p = this.ask.p;
    const who = p.kind === "qr" ? `<b>${esc(p.name || "BYTE device")}</b>${p.short ? ` (${esc(p.short)})` : ""}${p.reachable === false ? ", not reachable right now" : ""}`
      : `<b>the neighbour that made this code</b>${p.neighbors ? ` (${p.neighbors} nearby)` : ""}`;
    return `Join the devices of ${who}?`;
  },
  async joinNow(text) {
    this.ask = null; this.busy = true;
    try { const r = await meshRaw("/own/join", { text }); if (r && r.error) toast(r.error); else if (r) { this.s = r; toast("Asked. Confirm on the other device if it shows a request."); } } catch (e) { toast("Could not reach the other device"); }
    this.busy = false; draw(true);
  },
  // Devices that belong to me and are reachable right now (used by the connection test)
  async mine() { const s = await this.load(); return s && s.devices ? s.devices : []; },
  row(icon, title, sub, right, id) {
    return `<div class="glass card"><div class="row"><div class="tile quiet">${ic(icon)}</div><div class="t"><b>${esc(title)}</b><small>${sub}</small></div>${right || ""}</div></div>`;
  },
};

// Add device: pairing by QR code or short code (no list of devices nearby since 15.12.2026)
TITLES.adddevice = "Add device";
PAGES.adddevice = () => {
  const s = OD.s;
  if (!s) { OD.load(); return `<div class="center" style="margin-top:40px"><h2>Loading …</h2></div>`; }
  if (s.offline) return `<div class="glass card"><div class="empty">The BYTE node of this device is not running, so it cannot find other devices. Switch on “Run as node” in Settings.</div></div>`;
  const out = [];
  // the question before a join (audit 6373 D5, task 3812): who gets this device, and what the join shares
  if (OD.ask) out.push(`<div class="glass card"><b>${OD.askText()}</b><br><small>Only if it is your own other device. This device will share chat, contacts and the first checkpoint with that device group, and that device can add or remove your devices.</small><div class="row" style="gap:8px;margin-top:10px"><button class="chip on" data-od-join-yes>Join</button><button class="chip" data-od-join-no>Cancel</button></div></div>`);
  s.requests.forEach((r) => out.push(`<div class="glass card"><b>${esc(r.name)} wants to join your devices</b><br><small>Check that ${esc(r.name)} shows the same number: <b style="font-size:1.4em;letter-spacing:2px">${r.code}</b></small><div class="row" style="gap:8px;margin-top:10px"><button class="chip on" data-od-accept="${r.id}">Yes, it is mine</button><button class="chip" data-od-no="${r.id}">No</button></div></div>`));
  s.waiting.forEach((w) => out.push(`<div class="glass card"><b>Confirm on the other device</b><br><small>It shows the number <b style="font-size:1.4em;letter-spacing:2px">${w.code}</b> and asks whether it is yours.</small><div class="row" style="margin-top:10px"><button class="chip" data-od-no="${w.id}">Cancel</button></div></div>`));
  // no list of devices nearby (owner 15.12.2026 01:26: it shows who is around): an own device pairs by QR code or short code
  out.push(`<div class="glass card"><h2>Pair with code</h2><small>Here show a QR code or a short code, on the other device enter it under “Enter a code”.</small><div class="row" style="gap:8px;margin-top:10px"><button class="chip on" data-od-inv="1">Show QR code</button><button class="chip" data-od-inv="0">Show short code</button></div>${OD.inv ? (OD.inv.qr ? `<div class="center" style="margin:10px 0"><div id="od-qr" style="background:#fff;padding:12px;border-radius:20px;line-height:0;display:inline-block"></div><br><small>Valid for 5 minutes, works once.</small><br><small style="word-break:break-all;user-select:all">${esc(OD.inv.text)}</small></div>` : `<div class="center" style="margin:10px 0"><b style="font-size:1.8em;letter-spacing:3px">${esc(OD.inv.code)}</b><br><small>Valid for 5 minutes. You confirm the request here.</small></div>`) : ""}</div>`);
  out.push(`<div class="glass card"><h2>Enter a code</h2><small>This device was invited from your other device: type the short code or paste the text of the QR code.</small><div class="row" style="gap:8px;margin-top:10px"><input id="od-code" placeholder="ABCD-EFGH" autocapitalize="characters" style="flex:1"><button class="chip on" data-od-join>Join</button></div></div>`);
  return out.join("");
};
// what a device can do in the network, in one line: every relaying device is drawn as a relay and earns its fees
// (owner 16.12.2026 13:52 «Any device may relay», 25.12.2026 23:59 «all relays recognised and used at random»,
// node 0.128); the round reward goes to verified chips only. Node `/api/own` says `chip` true / false / null (null =
// nothing known here yet). owner 25.12.2026 (task 16d3): «six devices connected, but only 1 relay» — the list said
// «Reachable» and nothing about the chip; since 0.128 the chip no longer limits the chain.
OD.chipText = (d) => d.chip === true ? "Verified chip · relays and earns fees, gets the round reward"
  : d.chip === false ? "No verified chip · relays and earns fees, no round reward"
  : "Chip not checked here yet";
PAGES.owndevices = () => {
  const s = OD.s;
  if (!s) { OD.load(); return `<div class="center" style="margin-top:40px"><h2>Loading …</h2></div>`; }
  if (s.offline) return `<div class="glass card"><div class="empty">The BYTE node of this device is not running, so it cannot find your other devices. Switch on “Run as node” in Settings.</div></div>`;
  const out = [];
  s.requests.forEach((r) => out.push(`<div class="glass card"><b>${esc(r.name)} wants to join your devices</b><br><small>Check that ${esc(r.name)} shows the same number: <b style="font-size:1.4em;letter-spacing:2px">${r.code}</b></small><div class="row" style="gap:8px;margin-top:10px"><button class="chip on" data-od-accept="${r.id}">Yes, it is mine</button><button class="chip" data-od-no="${r.id}">No</button></div></div>`));
  s.waiting.forEach((w) => out.push(`<div class="glass card"><b>Confirm on the other device</b><br><small>It shows the number <b style="font-size:1.4em;letter-spacing:2px">${w.code}</b> and asks whether it is yours.</small><div class="row" style="margin-top:10px"><button class="chip" data-od-no="${w.id}">Cancel</button></div></div>`));
  // the group is TRUST, not money (wallet audit 22.12.2026, task eedf; owner 25.12.2026 22:35 «ist die Gruppe eine
  // gemeinsame Wallet?», task 16d3): every device keeps its own key, balance and stake; the group is named after the
  // first device's account. The card said «one wallet» and «Wallet of this group» before, which read like shared money.
  const root = (s.devices || []).find((d) => d.root), me = (s.devices || []).find((d) => d.self);
  out.push(`<div class="glass card"><small>Your devices · paired by signature, no key leaves a device</small><br><small><b>Not one wallet:</b> every device keeps its own key, balance and stake. The group shares trust (first checkpoint, chat, direct links), never money.</small>${root ? `<br><small>Group of <b>${esc(root.name)}</b> (first device${s.root === false && me ? " · it alone adds and removes devices, this device can leave by itself" : ""})</small>` : ""}</div>`);
  if (!s.devices.length) out.push(`<div class="glass card"><div class="empty">No device is paired yet. Add one below.</div></div>`);
  s.devices.forEach((d) => out.push(OD.row(OD.ICON[d.os] || "phone", d.name + (d.self ? " (this device)" : ""),
    `<span style="color:${d.online ? "var(--pos)" : "var(--text2)"}">${d.online ? "Reachable now" : "Not reachable right now"}</span>${d.root ? ` · <span class="pill" style="display:inline-flex">First device</span>` : ""}<br>${esc(OD.chipText(d))}`,
    d.self ? "" : s.root ? `<button class="chip" data-od-remove="${d.id}">Remove</button>` : "")));
  // not the first device: this device may leave on its own (POST /api/own/leave), one question in plain words first
  if (s.root === false && me && s.devices.length > 1) out.push(OD.sureLeave
    ? `<div class="glass card"><b>Leave this group?</b><br><small>This device stops counting as one of your devices and loses the group's shared ways. Its own key and balance stay here. You can pair it again any time.</small><div class="row" style="gap:8px;margin-top:10px"><button class="chip on" data-od-leave-yes>Leave</button><button class="chip" data-od-leave-no>Stay</button></div></div>`
    : `<div class="center" style="margin:6px 0"><button class="chip" data-od-leave>Leave this group</button></div>`);
  // Always visible, any number of devices per profile: the Add device page pairs by QR code or short code
  out.push(`<div class="center" style="margin:16px 0"><button class="chip on" id="od-add" style="padding:12px 22px;font-size:16px">${ic("plus")} Add device</button></div>`);  return out.join("");
};
const afterDevices = () => {
  OD.start();
  const add = document.getElementById("od-add"); if (add) add.onclick = () => go("adddevice");
  document.querySelectorAll("[data-od-inv]").forEach((b) => (b.onclick = () => OD.invite(b.dataset.odInv === "1")));
  document.querySelectorAll("[data-od-join]").forEach((b) => (b.onclick = () => OD.join(document.getElementById("od-code").value)));
  document.querySelectorAll("[data-od-join-yes]").forEach((b) => (b.onclick = () => { if (OD.ask) OD.joinNow(OD.ask.text); }));
  document.querySelectorAll("[data-od-join-no]").forEach((b) => (b.onclick = () => { OD.ask = null; toast("Not joined."); draw(true); }));
  if (OD.inv && OD.inv.qr && window.qrSvg && document.getElementById("od-qr")) document.getElementById("od-qr").innerHTML = window.qrSvg(OD.inv.text, 168);
  document.querySelectorAll("[data-od-ask]").forEach((b) => (b.onclick = () => OD.act("ask", { to: b.dataset.odAsk })));
  document.querySelectorAll("[data-od-accept]").forEach((b) => (b.onclick = () => OD.act("accept", { id: b.dataset.odAccept })));
  document.querySelectorAll("[data-od-no]").forEach((b) => (b.onclick = () => OD.act("decline", { id: b.dataset.odNo })));
  document.querySelectorAll("[data-od-remove]").forEach((b) => (b.onclick = () => OD.act("remove", { id: b.dataset.odRemove })));   // a 400 of the node shows its text (OD.act)
  document.querySelectorAll("[data-od-leave]").forEach((b) => (b.onclick = () => { OD.sureLeave = true; draw(true); }));
  document.querySelectorAll("[data-od-leave-no]").forEach((b) => (b.onclick = () => { OD.sureLeave = false; draw(true); }));
  document.querySelectorAll("[data-od-leave-yes]").forEach((b) => (b.onclick = () => { OD.sureLeave = false; OD.act("leave", {}); }));
};
AFTER.owndevices = afterDevices; AFTER.adddevice = afterDevices;

// Entry in Settings, without touching app.js
Hub.add("devices", 10, () => `<div class="glass card hub-card"><div class="row" data-od-open style="cursor:pointer"><div class="tile">${ic("laptop")}</div><div class="t"><b>My devices</b><small>Your phone, laptop and PC as one BYTE: same contacts and chat</small></div>${ic("arrow")}</div><div class="row" data-od-add style="cursor:pointer"><div class="tile quiet">${ic("plus")}</div><div class="t"><b>Add device</b><small>With a QR code or a short code</small></div>${ic("arrow")}</div></div>`,
  () => {
    document.querySelectorAll("[data-od-open]").forEach((b) => (b.onclick = () => { OD.s = null; go("owndevices"); }));
    document.querySelectorAll("[data-od-add]").forEach((b) => (b.onclick = () => { OD.s = null; go("adddevice"); }));
  });

