// BYTE app · Contacts: confirmed contacts, friend requests, profile of a contact (Call, Chat), own profile (name, picture).
// The node decides (byte-mesh mesh/contacts.py, docs/CONTACTS.md): calls and chat only between contacts who both said yes;
// the node refuses calls of others itself. A request goes with a code (QR / invitation / short code) or to a BYTE name
// (@name): nobody types an id or a key. There is no list of people nearby (owner 15.12.2026 01:26: it shows who is around
// and destroys the anonymity). A request shows its real state until the other side confirmed it (owner 15.12. 01:24:
// never «sent» when it did not arrive): underway with the reason, delivered, failed with the reason; the node keeps trying.
// Own devices (My devices) count as contacts and are marked «own device».
// Runs after app.js and call.js (uses $, ic, I, esc, PAGES, AFTER, TITLES, S, draw, go, toast, meshRaw, CALL, CNX if present).
"use strict";

Object.assign(I, {
  contacts: '<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><circle cx="17" cy="9" r="2.4"/><path d="M15.5 14.2A4.5 4.5 0 0 1 21 18.5"/>',
  block: '<circle cx="12" cy="12" r="8.5"/><path d="M6 6l12 12"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M13.5 6.5l4 4"/>',
});
TITLES.contacts = "Contacts";
TITLES.cprofile = "";
TITLES.myprofile = "My profile";
TITLES.addcontact = "Add contact";

const CT = {
  s: null, timer: 0, inv: null,
  WAY: { wifi: "Wi-Fi", hotspot: "Hotspot", lan: "Cable", bluetooth: "Bluetooth", nearby: "Sound", radio: "Radio", internet: "Internet", mesh: "Over the mesh", call: "Phone" },
  async load() {
    let r = null;
    try { r = await meshRaw("/contacts"); } catch (e) { /* node not reachable */ }
    this.s = r && !r.error ? r : { offline: true };
    const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (["contacts", "cprofile", "myprofile", "addcontact", "set_privacy"].includes(S.page) && !typing) draw(true);
    return this.s;
  },
  start() { if (!this.timer) this.timer = setInterval(() => { if (["contacts", "cprofile", "addcontact"].includes(S.page)) this.load(); else { clearInterval(this.timer); this.timer = 0; } }, 2500); },
  async act(path, data, ok) {
    try {
      const r = await meshRaw("/contacts/" + path, data);
      // a stranger's request costs its price (owner 14.12. 18:50): the node says so, the dialog asks before paying
      if (r && r.error && path === "request" && !data.pay && /costs \d+ BYTE/.test(r.error)) return FR.ask(data);
      if (r && r.error) toast(r.error); else if (r) { this.s = r; if (r.request) toast(this.reqText(r.request)); else if (r.answer) toast(this.ansText(r.answer)); else if (this.stuck(path, data)) toast(this.ansText(this.stuck(path, data))); else if (ok) toast(ok); }
    } catch (e) { toast("The node did not answer"); }
    draw(true);
  },
  async invite(qr) {
    try { const r = await meshRaw("/contacts/invite", { qr }); if (r && r.error) toast(r.error); else if (r) this.inv = r; } catch (e) { toast("Could not create the code"); }
    draw(true);
  },
  // The real state of my request in one sentence (the node's `request` / `send`): never «sent» before it arrived
  // the node's note may start with «Not delivered» itself («Not delivered within 7 days: …»): said once (task c716)
  failed(n, dflt) { const t = String(n || ""); return /^not delivered/i.test(t) ? t : `Not delivered: ${t || dflt}`; },
  reqText(q) {
    if (!q) return "";
    if (q.state === "accepted") return "You are contacts now";
    if (q.state === "declined") return "This person declined";
    if (q.state === "delivered") return "Delivered: waiting for the answer";
    if (q.state === "failed") return this.failed(q.note, "no way to this device");
    return `Underway, not delivered yet: ${q.note || "no way to this device right now"} · BYTE keeps trying`;
  },
  // Outgoing request row: the state line and what can be done (send with the relays that ARE reachable, try now)
  outRow(c) {
    const q = c.send || {}, pv = q.privacy || {}, n = pv.possible ? +pv.possible.relays : null;
    const line = !c.send ? "Request sent · waiting" : q.state === "delivered" ? "Delivered · waiting for the answer"
      : q.state === "failed" ? this.failed(q.note, "") : `Underway, not delivered yet · ${q.note || "looking for a way"}`;
    const acts = q.state === "underway" ? (n != null ? `<button class="chip on" data-ct-retry="${esc(c.id)}" data-ct-relays="${n}" title="${esc((pv.possible.level && pv.possible.level.text) || "")}">Send with ${n} relay${n === 1 ? "" : "s"}</button>`
      : `<button class="chip" data-ct-retry="${esc(c.id)}">Try now</button>`) : "";
    return `<div class="row ct-req ct-out-row">${this.avatar(c, 40)}<div class="t"><b>${esc(c.name)}</b><small class="ct-out ct-out-${esc(q.state || "sent")}">${esc(line)}</small></div><div class="ct-out-acts">${acts}<button class="chip" data-ct-withdraw="${esc(c.id)}">Withdraw</button></div></div>`;
  },
  // My yes / no that did not go out yet (the node's outbox `answer {type, state, note, privacy?}` on the card, task 6246):
  // shown with the real reason and «Try now» / «Send with X relays» (POST /contacts/retry), the node also tries by itself
  ansText(a) {
    if (!a || a.state === "sent") return "Sent";
    return a.state === "failed" ? `Not sent: ${a.note || "no way to this device"}` : `Not sent yet: ${a.note || "no way to this device right now"} · BYTE keeps trying`;
  },
  ansRow(c) {
    const a = c.answer || {}, pv = a.privacy || {}, n = pv.possible ? +pv.possible.relays : null;
    const what = a.type === "contact_decline" ? "Your no" : "Your yes";
    const line = a.state === "failed" ? `${what} did not reach them: ${a.note || ""}` : `${what} is not there yet · ${a.note || "looking for a way"}`;
    const act = n != null ? `<button class="chip on" data-ct-retry="${esc(c.id)}" data-ct-relays="${n}" title="${esc((pv.possible.level && pv.possible.level.text) || "")}">Send with ${n} relay${n === 1 ? "" : "s"}</button>`
      : `<button class="chip" data-ct-retry="${esc(c.id)}">Try now</button>`;
    return `<div class="row ct-req ct-ans-row">${this.avatar(c, 40)}<div class="t"><b>${esc(c.name)}</b><small class="ct-ans ct-ans-${esc(a.state || "underway")}">${esc(line)}</small></div><div class="ct-out-acts">${act}</div></div>`;
  },
  // after Accept / Decline: my answer that is still in the outbox (never «Now a contact» while the yes did not go out)
  stuck(path, data) {
    if (!["accept", "decline"].includes(path) || !data || !data.id) return null;
    const c = this.answers().find((x) => x.id === data.id);
    return c ? c.answer : null;
  },
  answers() { const s = this.s || {}; return [...(s.contacts || []), ...(s.declined || [])].filter((c) => c.answer && c.answer.state !== "sent"); },
  // the contacts without this device itself (task 4c8f, G19 / P7 / M4: the PC listed «BYTE-Brook06 · online» = itself under
  // Send, New chat and in the chat list, so one could pay or write to oneself); the node leaves it out since 4c8f too
  isMe(id) { return !!(typeof DN !== "undefined" && DN.isMe ? DN.isMe(id) : S.mesh && S.mesh.id && id === S.mesh.id); },
  others(list) { return (list || []).filter((c) => c && !this.isMe(c.id)); },
  // one word for an own device of the group next to its way (New chat, chat list): «own device · Wi-Fi»
  sub(c) { const way = c.online ? this.via(c) : "offline"; return c.own ? `own device · ${way}` : way; },
  find(id) { const s = this.s || {}; return [...(s.contacts || []), ...(s.incoming || []), ...(s.outgoing || [])].find((c) => c.id === id); },
  // Round picture: the contact's own image, else the first letter on the app colours
  avatar(c, size = 56) {
    const st = `width:${size}px;height:${size}px`;
    if (c && c.pic && /^data:image\//.test(c.pic)) return `<span class="ct-av" style="${st}"><img src="${esc(c.pic)}" alt=""></span>`;
    const l = ((c && c.name) || "?").trim().charAt(0).toUpperCase() || "?";
    return `<span class="ct-av ct-letter" style="${st};font-size:${Math.round(size * 0.42)}px">${esc(l)}</span>`;
  },
  // «Wi-Fi» / «Bluetooth» / «Hotspot» for a direct link, «via PC» over relays: the way shown at the tile
  via(c) {
    const r = c.route || [];
    if (r.length > 1) return "via " + r.slice(0, -1).map((h) => h.name).join(" → ");
    return this.ways(c).filter((w) => w !== this.WAY.call)[0] || "online";
  },
  // Route hop by hop: Me → PC (Hotspot) → Laptop (Wi-Fi)
  route(c) {
    const r = c.route || [];
    if (!r.length) return "";
    return "Route: Me" + r.map((h) => ` → ${esc(h.name)} <small>(${esc(this.WAY[h.way] || h.way)})</small>`).join("");
  },
  ways(c) { return (c.ways || []).map((w) => this.WAY[w] || (typeof CNX !== "undefined" && CNX.WAY_TITLE[CNX.WAY_OF[w] || w]) || w); },
  loading() { this.load(); return `<div class="center" style="margin-top:40px"><h2>Loading …</h2></div>`; },
  offline() { return `<div class="glass card"><div class="empty">The BYTE node of this device is not running, so there are no contacts here. Switch on “Run as node” in Settings.</div></div>`; },
};

// ---- Draft 1.1.2027 (branch ia-five-tabs, owner 14:11-14:15): a contact request carries a short FIRST MESSAGE (paid with
// the request, it replaces a separate «messages from strangers»). Accept = contact, Decline = no contact and the sender cannot
// ask again; the fee was paid when the request was sent and stays with you either way (docs/CONTACTS.md, as today). A
// picture for the owner only: the node has no first message yet (byte-mesh: the request body would carry `text`, at most
// a few hundred bytes, encrypted to the recipient like the request itself). Shown while localStorage byte.proto.request = 1.
CT.proto = () => { try { return localStorage.getItem("byte.proto.request") === "1"; } catch (e) { return false; } };
CT.protoRequest = () => `<div class="row ct-req ct-req-msg" data-proto-request>${CT.avatar({ name: "Mara" }, 40)}<div class="t"><b>Mara</b><small>wants to be a contact · paid ${esc(typeof fmtShort === "function" ? fmtShort(String(12 * UNIT.per)) : "12 B")} to ask · you keep it either way</small>
    <span class="ct-first">${ic("chat")}<span>Hi, we met at the repair café on Saturday. You mentioned the solar charger, I have the part you were looking for.</span></span></div>
    <button class="chip on ct-ic" data-proto-accept aria-label="Accept" title="Accept">${ic("check")}</button><button class="chip ct-ic" data-proto-decline aria-label="Decline" title="Decline · they cannot ask again">${ic("close")}</button></div>`;
// ---- Contacts: own profile, requests, the confirmed contacts (round tiles), add ---------------------------------------
PAGES.contacts = () => {
  const s = CT.s;
  if (!s) return CT.loading();
  if (s.offline) return CT.offline();
  const p = s.profile || {}, out = [];
  out.push(`<div class="glass card ct-me"><div class="row" data-ct-me style="cursor:pointer">${CT.avatar(p, 44)}<div class="t"><b>${esc(p.name || "Me")}</b><small>My profile · tap to edit</small></div>${ic("edit")}</div></div>`);
  const req = (s.incoming || []).map((c) => `<div class="row ct-req">${CT.avatar(c, 40)}<div class="t"><b>${esc(c.name)}</b><small>${c.code ? "Used your code · " : ""}wants to be a contact</small>${FR.paid(c)}</div>
      <button class="chip on ct-ic" data-ct-accept="${esc(c.id)}" aria-label="Accept" title="Accept">${ic("check")}</button><button class="chip ct-ic" data-ct-decline="${esc(c.id)}" aria-label="Decline" title="Decline">${ic("close")}</button><button class="chip ct-ic" data-ct-block="${esc(c.id)}" aria-label="Block" title="Block">${ic("block")}</button></div>`)
    .concat((s.outgoing || []).map((c) => CT.outRow(c)));
  if (CT.proto()) req.unshift(CT.protoRequest());
  if (req.length) out.push(`<div class="glass card"><h2>Requests</h2>${req.join("")}</div>`);
  // declined (their next requests stay out) and blocked: one tap allows again
  const no = [...(s.declined || []), ...(s.blocked || [])].map((c) => `<div class="row ct-req">${CT.avatar(c, 40)}<div class="t"><b>${esc(c.name)}</b><small>${c.state === "blocked" ? "Blocked" : c.by === "them" ? "Declined your request" : "You declined"}</small></div><button class="chip" data-ct-unblock="${esc(c.id)}">${c.by === "them" ? "Remove" : "Allow again"}</button></div>`);
  if (no.length) out.push(`<div class="glass card"><h2>Declined and blocked</h2>${no.join("")}</div>`);
  const list = CT.others(s.contacts);
  out.push(`<div class="glass card"><h2>Contacts${list.length ? ` <small>${list.length}</small>` : ""}</h2>${list.length ? `<div class="who ct-grid">${list.map((c) =>
    `<div class="ct-cell"><button class="device" data-ct-open="${esc(c.id)}"><span class="ct-wrap">${CT.avatar(c, 56)}<i class="ct-dot ${c.online ? "on" : ""}"></i></span>${esc(c.name)}<small>${c.online ? esc(CT.via(c)) : c.own ? "own device · offline" : "offline"}</small></button>${c.online ? `<button class="chip on ct-call" data-call="${esc(c.id)}" data-call-name="${esc(c.name)}" aria-label="Call ${esc(c.name)}" title="Call">${ic("call")} Call</button>` : ""}</div>`).join("")}</div>`
    : `<div class="empty">No contacts yet<small>Add a contact by invitation, QR code or @name. Calls and chat work only between contacts who both said yes.</small></div>`}
    <div class="center" style="margin-top:8px"><button class="chip on" data-go="addcontact">${ic("plus", "i")} Add contact</button></div></div>`);
  return out.join("");
};

// ---- Add: my code (QR / short), enter a code; no list of people nearby (owner 15.12. 01:26) ---------------------------
PAGES.addcontact = () => {
  const s = CT.s;
  if (!s) return CT.loading();
  if (s.offline) return CT.offline();
  const inv = CT.inv ? (CT.inv.qr ? `<div class="center" style="margin:10px 0"><div id="ct-qr" style="background:#fff;padding:12px;border-radius:20px;line-height:0;display:inline-block"></div><br><small>Let the other device scan it. Valid 10 minutes, works once: you both become contacts.</small></div>`
    : `<div class="center" style="margin:10px 0"><b style="font-size:1.8em;letter-spacing:3px">${esc(CT.inv.code)}</b><br><small>Valid 10 minutes. You confirm the request here.</small></div>`) : "";
  const out = (s.outgoing || []).map((c) => CT.outRow(c));
  return `${out.length ? `<div class="glass card"><h2>Your requests</h2>${out.join("")}</div>` : ""}
  <div class="glass card"><h2>My code</h2><div class="row" style="gap:8px"><button class="chip on" data-ct-inv="1">${ic("qr", "i")} QR code</button><button class="chip" data-ct-inv="0">Short code</button></div>${inv}</div>
  <div class="glass card"><h2>Enter a code</h2><small>The short code or the text of the other device's QR code.</small><div class="row" style="gap:8px;margin-top:8px"><input id="ct-code" placeholder="ABCD-EFGH" autocapitalize="characters" style="flex:1;min-width:0"><button class="chip on" data-ct-join>Send</button></div></div>`;
};

// ---- Profile of a contact: picture, name, online/offline, ways, Call, Chat ----------------------------------------------
PAGES.cprofile = () => {
  const s = CT.s;
  if (!s) return CT.loading();
  const c = CT.find(S.opt.id) || { id: S.opt.id, name: S.opt.name || "Contact", ways: [] };
  const ways = CT.ways(c), phone = s.phone_way || {};
  const ok = c.state === "accepted";
  return `<div class="glass card center ct-prof">${CT.avatar(c, 96)}<h2 style="margin:10px 0 2px">${esc(c.name)}</h2>
    <small><i class="ct-dot inline ${c.online ? "on" : ""}"></i> ${c.online ? "Online" : "Offline"}${c.own ? " · own device" : ""}</small>
    ${c.route && c.route.length ? `<div class="ct-route">${CT.route(c)}</div>` : ""}
    ${c.answer && c.answer.state !== "sent" ? `<div class="ct-prof-ans">${CT.ansRow(c)}</div>` : ""}
    <div class="ct-ways">${ways.length ? ways.map((w) => `<span class="pill">${esc(w)}</span>`).join("") : `<span class="pill">Not reachable right now</span>`}</div>
    ${ok ? `<div class="actions"><div class="action"><button class="round" data-call="${esc(c.id)}" data-call-name="${esc(c.name)}" aria-label="Call ${esc(c.name)}">${ic("call")}</button>Call</div>
      <div class="action"><button class="round" data-ct-chat="${esc(c.id)}" aria-label="Chat with ${esc(c.name)}">${ic("chat")}</button>Chat</div></div>` : `<p><small>Not a contact yet: calls and chat open once you both said yes.</small></p>`}
    ${typeof Hub !== "undefined" && Hub.expert() ? `<small class="ct-phone">Phone way: ${phone.allowed ? "on" : "off"}${phone.present ? "" : " · " + esc(phone.line || "needs a headset bridge (a laptop or PC)")}</small>` : ""}</div>
  ${c.own ? "" : `<div class="row" style="gap:8px;justify-content:center"><button class="chip" data-ct-remove="${esc(c.id)}">Remove</button><button class="chip" data-ct-block="${esc(c.id)}">${ic("block", "i")} Block</button></div>`}`;
};

// ---- My profile: name and a small picture (the node keeps it, contacts see it) -----------------------------------------
PAGES.myprofile = () => {
  const s = CT.s;
  if (!s) return CT.loading();
  const p = CT.draft || s.profile || {};
  return `<div class="glass card center">${CT.avatar(p, 96)}<div class="row" style="gap:8px;justify-content:center;margin-top:10px"><button class="chip" id="ct-pic">${ic("image", "i")} Picture</button>${p.pic ? `<button class="chip" id="ct-nopic">Remove picture</button>` : ""}</div>
    <input type="file" accept="image/*" id="ct-file" hidden>
    <div class="row" style="margin-top:12px"><input id="ct-name" value="${esc(p.name || "")}" maxlength="40" placeholder="Name" style="flex:1;min-width:0"></div>
    <small>Your contacts see this name and picture.</small>
    <div style="margin-top:12px"><button class="chip on" id="ct-save">Save</button></div></div>
  <div class="glass card hub-card">${FR.row(s.fee)}${PAGES.hosting && !(typeof FLV !== "undefined" && FLV.isCore()) ? Hub.row("ho_host", "Your web site, program, live", "Publish under your name.byte", `data-push="hosting" style="cursor:pointer"`) : ""}</div>`;
};

// ---- Friend request with a price (owner 14.12. 18:50): only contacts write, call or send files and BYTE; anybody else can only
// ask, and asking costs the price the other person set. The fee stays with them, also when they decline: it keeps spam out and
// new people get their first BYTE. An invitation they gave you (QR, code, link) costs nothing.
// The price (owner 15.12. 19:24, «10 bytes is nothing, the price must hurt at some point»): every receiver picks it freely,
// presets 1 MB / 10 MB / 100 MB / 1 GB (1 MB = 1,000,000 BYTE) plus a free field, no upper limit, default 10 MB. The node
// sends presets and default (`fee_presets`, `fee_default`); the setting sits in Settings › Privacy.
const FR = {
  get MB() { return 1e6 * window.UNIT.per; },                 // units, in the unit of the network the node is on (UNIT.apply)
  presets: () => (CT.s && CT.s.fee_presets) || [1, 10, 100, 1000].map((b) => b * FR.MB),
  // units -> "10 MB" / "1 GB" / "2.5 kB" / "Free" (byte units everywhere since 0.65, unit.js fmtAmount); the exact amount
  // belongs next to it (fmtExact)
  label(u) { return +u ? fmtAmount(u) : "Free"; },
  // the free field: "5 MB", "2.5M", "250k", "2500", "1 GB", "free" -> units as a digit string (exact, BigInt), or null
  parse(text) {
    const t = String(text || "").trim().replace(/[,'\s]/g, "");
    if (/^(free|0)$/i.test(t)) return "0";
    const m = t.match(/^(\d+)(?:\.(\d+))?([kmgtpezy]?)(?:b|byte|bytes)?$/i);
    if (!m) return null;
    const e = 2 + 3 * (m[3] ? "kmgtpezy".indexOf(m[3].toLowerCase()) + 1 : 0), f = m[2] || "";   // units = BYTE x 10^e
    if (f.length > e) return null;                                                                // finer than one unit
    return (BigInt(m[1]) * 10n ** BigInt(e) + BigInt(f.padEnd(e, "0") || "0")).toString();
  },
  price: (f) => (+f ? `${FR.label(f)} to ask` : "free to ask"),
  // the fee a request paid, on the request: secure, or an offline payment that is not confirmed yet (task cb43)
  paid(c) {
    const f = c.fee; if (!f || !f.amount) return "";
    return f.state === "secure" ? `<span class="pill fr-paid">${ic("check", "i")} Paid you ${FR.label(f.amount)}</span>`
      : `<span class="pill fr-paid fr-off">${ic("clock", "i")} ${FR.label(f.amount)} · offline payment, not confirmed yet</span>`;
  },
  // one row on My profile (Chat › New chat has its own): what asking me costs, a tap opens the setting
  row(fee) { return Hub.row("shield", "Friend requests", `Asking you costs ${FR.label(fee)} · change in Privacy`, `data-push="set_privacy" style="cursor:pointer"`); },
  priceCard(fee) {
    const v = String(+fee || 0), pre = FR.presets().map(String);
    const chips = pre.includes(v) ? pre : [...pre, v].sort((a, b) => (BigInt(a) < BigInt(b) ? -1 : 1));
    return `<div class="glass card fr-price"><h2>Friend requests</h2><small>What a stranger pays you to ask. You keep it, also when you decline. Invitations you give (QR, link) stay free.</small>
      <div class="chips full" style="margin-top:10px">${chips.map((x) => `<button class="chip ${x === v ? "on" : ""}" data-fr-fee="${x}" title="${esc(fmtExact(x))}">${FR.label(x)}</button>`).join("")}</div>
      <div class="row" style="gap:8px;margin-top:10px"><input id="fr-own" inputmode="decimal" autocomplete="off" placeholder="Other price, e.g. 5 MB or 2500" style="flex:1;min-width:0"><button class="chip on" data-fr-own>Set</button></div>
      <small id="fr-now">Now ${FR.label(v)}${+v ? ` = ${fmtExact(v)}` : ""}</small></div>`;   // one form for both exact values (task 4c8f, R7)
  },
  // the price goes to the node (a number while it is exact in JS, else the digits as text: no upper limit)
  async set(u) {
    const send = BigInt(u) <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(u) : u;
    try {
      const r = await meshRaw("/profile", { fee: send });
      if (r && r.error) return toast(r.error);
      if (CT.s) CT.s.fee = Number(u);
      const inp = $("#fr-own"); if (inp) { inp.value = ""; inp.blur(); }   // the card redraws only without focus in it
      toast(`Saved · asking you costs ${FR.label(u)}`); draw(true);
    } catch (e) { toast("The node did not answer"); }
  },
  bind() {
    document.querySelectorAll("[data-fr-fee]").forEach((b) => (b.onclick = () => FR.set(b.dataset.frFee)));
    const inp = $("#fr-own"), btn = document.querySelector("[data-fr-own]"), now = $("#fr-now");
    if (!inp || !btn) return;
    const first = now ? now.textContent : "";
    inp.oninput = () => {
      const u = FR.parse(inp.value);
      if (now) now.textContent = !inp.value.trim() ? first : u === null ? "Type an amount like 5 MB, 2.5 GB or 2500" : `${FR.label(u)} = ${fmtExact(u)}`;
    };
    inp.onkeydown = (e) => { if (e.key === "Enter") btn.click(); };
    btn.onclick = () => {
      const u = FR.parse(inp.value);
      if (u === null) return toast("Type an amount like 5 MB, 2.5 GB or 2500");
      if (u !== "0" && BigInt(u) < BigInt(window.UNIT.min)) return toast(`At least 1 ${E.name}, or Free`);
      FR.set(u);
    };
  },
  close() { const el = $("#fr-sheet"); if (el) el.remove(); },
  // what = { id } (picked nearby) or { text } (@name, a code); the node tells the price, the sheet asks before paying
  async ask(what) {
    let p = null;
    try { p = await meshRaw("/contacts/price", what); } catch (e) { p = null; }
    if (!p || p.error) return toast((p && p.error) || "The node did not answer");
    if (!p.fee) return CT.act("request", what, "Request sent");
    const fee = p.fee_text || p.fee, short = p.balance < p.fee, name = p.name || what.text || "this person";
    FR.close();
    const el = document.createElement("div"); el.id = "fr-sheet"; el.className = "sb-sheet";
    el.onclick = (e) => { if (e.target === el) FR.close(); };
    el.innerHTML = `<div class="glass card sb-card fr-card" role="dialog" aria-label="Friend request">
      <div class="sb-head"><span class="round glassy sb-to">${ic("contacts")}</span><div class="t"><b>Friend request</b><small>to ${esc(name)}</small></div>
        <button class="round glassy small-round" data-fr-x aria-label="Close">${ic("close")}</button></div>
      <div class="large-amount number" title="${esc(fmtExact(fee))}">${FR.label(fee)}<small>you have ${fmt(p.balance)}</small></div>
      <div class="row sb-fee"><div class="tile quiet">${ic("contacts")}</div><div class="t"><b>Asking ${esc(name)} costs ${FR.label(fee)}</b><small>It stays with ${esc(name)}, also if the answer is no. Once you are contacts, chat, calls and sending are free of this price.</small></div></div>
      <div class="center"><button class="round large" data-fr-go ${short ? 'style="opacity:.45"' : ""} aria-label="Send request">${ic("fingerprint")}</button><p>${short ? "Not enough BYTE" : "Tap = send request"}</p></div></div>`;
    document.body.appendChild(el);
    el.querySelector("[data-fr-x]").onclick = FR.close;
    el.querySelector("[data-fr-go]").onclick = async () => {
      if (short) return toast(`You need ${FR.label(fee)}`);
      const ok = await Core.confirmFingerprint(`Friend request · ${FR.label(fee)}`); if (ok === false) return toast("Not confirmed");
      FR.close();
      await CT.act("request", Object.assign({}, what, { pay: fee }), `Request sent · ${FR.label(fee)}`);
      if (typeof refresh === "function") refresh();
    };
  },
};
window.FR = FR;
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#fr-sheet")) { e.stopPropagation(); FR.close(); } }, true);

// A picture becomes a small square JPEG (max 160 px, well below the 64 kB of the node)
function ctShrink(file) {
  return new Promise((ok, no) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      const n = 160, c = document.createElement("canvas"), k = Math.min(img.width, img.height);
      c.width = c.height = n;
      c.getContext("2d").drawImage(img, (img.width - k) / 2, (img.height - k) / 2, k, k, 0, 0, n, n);
      URL.revokeObjectURL(url);
      let q = 0.85, d = c.toDataURL("image/jpeg", q);
      while (d.length > 60000 && q > 0.3) { q -= 0.15; d = c.toDataURL("image/jpeg", q); }
      ok(d);
    };
    img.onerror = () => no(new Error("not an image"));
    img.src = url;
  });
}

function ctOpenChat(id) {
  const c = CT.find(id) || { id, name: "Contact" };
  if (!S.chats[id]) { S.chats[id] = { adr: id, name: c.name, node: id, chip: false, messages: [], last: now() }; save(); }
  S.back = ["cprofile"]; go("conversation", { adr: id, name: c.name, noHistory: true });
}

const ctAfter = () => {
  CT.start();
  const on = (sel, fn) => document.querySelectorAll(sel).forEach((b) => (b.onclick = (e) => { e.preventDefault(); fn(b, e); }));
  on("[data-ct-me]", () => { CT.draft = null; go("myprofile"); });
  on("[data-ct-open]", (b) => go("cprofile", { id: b.dataset.ctOpen }));
  on("[data-ct-accept]", (b) => CT.act("accept", { id: b.dataset.ctAccept }, "Now a contact"));
  on("[data-ct-decline]", (b) => CT.act("decline", { id: b.dataset.ctDecline }));
  on("[data-ct-withdraw]", (b) => CT.act("decline", { id: b.dataset.ctWithdraw }, "Request withdrawn"));
  on("[data-ct-block]", (b) => { CT.act("block", { id: b.dataset.ctBlock }, "Blocked"); if (S.page === "cprofile") go("contacts", { noHistory: true }); });
  on("[data-ct-remove]", (b) => { CT.act("remove", { id: b.dataset.ctRemove }, "Removed"); go("contacts", { noHistory: true }); });
  on("[data-ct-ask]", (b) => FR.ask({ id: b.dataset.ctAsk }));
  on("[data-ct-unblock]", (b) => CT.act("unblock", { id: b.dataset.ctUnblock }, "Allowed again"));
  on("[data-ct-retry]", (b) => CT.act("retry", Object.assign({ id: b.dataset.ctRetry }, b.dataset.ctRelays != null ? { relays: +b.dataset.ctRelays } : {})));
  on("[data-ct-inv]", (b) => CT.invite(b.dataset.ctInv === "1"));
  on("[data-ct-join]", () => { const t = ($("#ct-code") || {}).value || ""; if (!t.trim()) return toast("Enter the code first"); CT.act("request", { text: t.trim() }, "Request sent"); });
  on("[data-ct-chat]", (b) => ctOpenChat(b.dataset.ctChat));
  if (CT.inv && CT.inv.qr && window.qrSvg && document.getElementById("ct-qr")) document.getElementById("ct-qr").innerHTML = window.qrSvg(CT.inv.text, 168);
  const pic = $("#ct-pic"), file = $("#ct-file");
  if (pic && file) {
    pic.onclick = () => file.click();
    file.onchange = async () => { const f = file.files && file.files[0]; if (!f) return; try { CT.draft = Object.assign({}, CT.draft || CT.s.profile, { name: $("#ct-name").value, pic: await ctShrink(f) }); draw(true); } catch (e) { toast("This is not a picture"); } };
  }
  const nopic = $("#ct-nopic"); if (nopic) nopic.onclick = () => { CT.draft = Object.assign({}, CT.draft || CT.s.profile, { name: $("#ct-name").value, pic: "" }); draw(true); };
  const sv = $("#ct-save");
  if (sv) sv.onclick = async () => {
    const d = { name: $("#ct-name").value.trim(), pic: (CT.draft || CT.s.profile || {}).pic || "" };
    try { const r = await meshRaw("/profile", d); if (r && r.error) return toast(r.error); CT.draft = null; CT.s.profile = r; toast("Saved"); go("contacts", { noHistory: true }); } catch (e) { toast("The node did not answer"); }
  };
};
["contacts", "cprofile", "myprofile", "addcontact"].forEach((p) => (AFTER[p] = ctAfter));

// Settings › Privacy: the price of a friend request to me (owner 15.12. 19:24), right below the relays
Hub.add("privacy", 2, () => (!CT.s ? (CT.load(), "") : CT.s.offline ? "" : FR.priceCard(CT.s.fee)), () => FR.bind());
