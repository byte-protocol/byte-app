// BYTE app · owner 14.12.2026: own devices recognisable, chat that arrives, friends by invitation.
// 1) Names only you see (DN): a nickname and an icon per own device, kept on this device only (localStorage), never sent;
//    contacts, the chat list, the Devices sheet and My devices show them, «This device» marks the own one.
// 2) Chat over the node (MC): a chat with a contact goes as an end-to-end onion through the BYTE node (/api/chat), not through
//    the older nearby chat with its own keys (its messages to a contact id never arrived: other key, other service).
//    Ticks: sending, waiting (with the reason), delivered, read; «Not delivered» in red with the reason and «Try again».
// 3) Invitation (INV): byte://add/<device>/<secret>, no server, no address, no name. Copy, Share (system menu: WhatsApp, SMS,
//    mail), QR; the friend taps the link (Android opens BYTE), scans the QR with the camera, or pastes it.
// Runs after chatui.js (uses $, ic, I, esc, S, PAGES, AFTER, draw, go, toast, save, now, meshRaw, CT, WA, CNX, OD, Chat, bubble).
"use strict";

Object.assign(I, {
  dev_pc: '<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M9 20h6M12 16v4"/>',
  dev_tablet: '<rect x="5" y="3" width="14" height="18" rx="2.5"/><path d="M11 18h2"/>',
  dev_tv: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 20h8"/>',
  read2: '<path d="M2 12.5l4 4 8-8.5"/><path d="M10.5 16l1 1L22 7"/>',
  warn: '<path d="M12 4 2.5 20h19z"/><path d="M12 10v4.5M12 17.2h.01"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  share_out: '<path d="M12 15V3"/><path d="M8 7l4-4 4 4"/><path d="M6 11H5a1 1 0 0 0-1 1v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a1 1 0 0 0-1-1h-1"/>',
  paste: '<rect x="5" y="4" width="14" height="17" rx="2.5"/><path d="M9 4h6v3H9z"/>',
});

// ---- 1) Names only you see ---------------------------------------------------------------------------------------------
const DN = {
  KEY: "byte.devnames",
  ICONS: ["dev_pc", "laptop", "phone", "dev_tablet", "dev_tv", "router"],
  all() { try { return JSON.parse(localStorage.getItem(this.KEY) || "{}") || {}; } catch (e) { return {}; } },
  // by full id, or by the 16-character prefix the link list carries
  get(id) {
    if (!id) return null;
    const a = this.all(), s = String(id);
    if (a[s]) return a[s];
    const k = Object.keys(a).find((x) => s.length >= 12 && (x.startsWith(s) || s.startsWith(x.slice(0, 16))));
    return k ? a[k] : null;
  },
  set(id, nick, icon) {
    const a = this.all();
    nick = String(nick || "").trim().slice(0, 24);
    if (!nick && !icon) delete a[id]; else a[id] = { nick, icon: icon || "" };
    localStorage.setItem(this.KEY, JSON.stringify(a));
  },
  guess(name, os) {
    const n = String(name || "").toLowerCase();
    if (/laptop|laptop|notebook|thinkpad/.test(n)) return "laptop";
    if (/desktop|\bpc\b|windows|tower/.test(n) || os === "windows") return "dev_pc";
    if (/ipad|tablet|\btab\b/.test(n)) return "dev_tablet";
    if (/phone_a|phone_c|phone_b|phone|xiaomi|phone_a|galaxy|pixel|iphone/.test(n) || os === "android") return "phone";
    return os === "linux" || os === "darwin" ? "laptop" : "";
  },
  isMe(id) { const me = S.mesh && S.mesh.id; return !!(me && id && (me === id || me.startsWith(String(id)))); },
  // the name shown for a device: my nickname, else its own (anonymous) name
  apply(d) {
    if (!d) return d;
    const x = this.get(d.id);
    if (x && x.nick && d.name !== x.nick) { d.realName = d.realName || d.name; d.name = x.nick; }
    if (x && x.icon) d.icon = x.icon;
    return d;
  },
};
window.DN = DN;

if (typeof CT !== "undefined") {
  const load = CT.load.bind(CT);
  CT.load = async function () {
    const typingPage = S.page;
    const r = await load();
    if (r && !r.offline) {
      for (const c of [...(r.contacts || []), ...(r.incoming || []), ...(r.outgoing || [])]) DN.apply(c);
      if (typingPage === S.page && ["contacts", "cprofile", "addcontact"].includes(S.page)) {
        const typing = document.activeElement && /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
        if (!typing) draw(true);
      }
    }
    return r;
  };
  const avatar = CT.avatar.bind(CT);
  CT.avatar = (c, size = 56) => {
    if (c && !c.pic && (c.icon || (c.own && DN.guess(c.realName || c.name)))) {
      const icon = c.icon || DN.guess(c.realName || c.name);
      return `<span class="ct-av dn-av" style="width:${size}px;height:${size}px">${ic(icon)}</span>`;
    }
    return avatar(c, size);
  };
}
if (typeof CNX !== "undefined" && CNX.devices) {
  const devices = CNX.devices.bind(CNX);
  CNX.devices = (...a) => devices(...a).map((d) => DN.apply(d));
}

// My devices: «Names only you see» under the list (nickname + icon per device, «This device» marked)
if (PAGES.owndevices) {
  const page = PAGES.owndevices, after = AFTER.owndevices;
  PAGES.owndevices = (...a) => {
    const html = page(...a), s = OD.s;
    if (!s || s.offline || !(s.devices || []).length) return html;
    const rows = s.devices.map((d) => {
      const x = DN.get(d.id) || {}, icon = x.icon || DN.guess(d.name, d.os) || "phone";
      return `<div class="row dn-row"><button class="round dn-ic" data-dn-icon="${esc(d.id)}" aria-label="Change the icon" title="Change the icon">${ic(icon)}</button>
        <div class="t"><input class="dn-in" data-dn-nick="${esc(d.id)}" value="${esc(x.nick || "")}" placeholder="${esc(d.name)}" maxlength="24" aria-label="Nickname for ${esc(d.name)}">
        <small>${d.self ? `<b class="dn-me">This device</b> · ` : ""}${esc(d.name)}</small></div></div>`;
    }).join("");
    return html + `<div class="glass card"><h2>Names only you see</h2><small>Give each device a name and an icon. They stay on this device; other people never see them.</small>${rows}</div>`;
  };
  AFTER.owndevices = (...a) => {
    if (after) after(...a);
    document.querySelectorAll("[data-dn-nick]").forEach((i) => (i.onchange = () => { const x = DN.get(i.dataset.dnNick) || {}; DN.set(i.dataset.dnNick, i.value, x.icon); toast("Saved on this device"); }));
    document.querySelectorAll("[data-dn-icon]").forEach((b) => (b.onclick = () => {
      const id = b.dataset.dnIcon, x = DN.get(id) || {}, d = ((OD.s && OD.s.devices) || []).find((v) => v.id === id) || {};
      const cur = x.icon || DN.guess(d.name, d.os) || "phone", next = DN.ICONS[(DN.ICONS.indexOf(cur) + 1) % DN.ICONS.length];
      const inp = document.querySelector(`[data-dn-nick="${CSS.escape(id)}"]`);
      DN.set(id, inp ? inp.value : x.nick, next); b.innerHTML = ic(next);
    }));
  };
}

// ---- 2) Chat over the node ---------------------------------------------------------------------------------------------
const MC = {
  // a contact of the node (64 hex device id; a chat opened from a contact has node === adr): its chat goes through the node.
  // Older chats with a nearby chat key (node !== adr) stay on the nearby chat.
  isMesh(adr) {
    const k = S.chats[adr];
    return /^[0-9a-f]{64}$/.test(adr || "") && !!((k && (k.mesh || k.node === adr)) || (typeof CT !== "undefined" && CT.find(adr)));
  },
  newId() { return (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).replace(/[^a-z0-9]/g, "").slice(0, 16); },
  async send(adr, m) {
    const k = S.chats[adr];
    if (k) k.mesh = true;
    if (!m.text) { m.state = "failed"; m.note = "Only text goes this way; share a file with the paper clip"; return { delivered: false }; }
    m.mid = m.mid || this.newId();
    m.state = "sending";
    let r = null;
    try { r = await meshRaw("/chat", { to: adr, text: m.text, mid: m.mid }); } catch (e) { r = null; }
    if (!r) { m.state = "outbox"; m.note = "The BYTE node of this device does not answer"; return { delivered: false, id: m.mid }; }
    this.take(m, r);
    // owner 14.12. 18:19: fewer relays reachable than set -> the message waits and ONE sheet asks: continue with X or wait
    if (r.state === "outbox" && typeof PV !== "undefined" && PV.tooFew(r.privacy) && r.privacy.possible) {
      this.paintMessages();
      const n = await PV.ask(r.privacy, "Message");
      if (n !== null) {
        let r2 = null;
        try { r2 = await meshRaw("/chat/continue", { mid: m.mid, relays: n }); } catch (e) { r2 = null; }
        if (r2) this.take(m, r2);
      }
    }
    return { delivered: m.state === "delivered", id: m.mid };
  },
  // the node's state of one own message -> the bubble's
  take(m, e) {
    const st = e.read ? "read" : /^stored at/.test(e.state || "") ? "stored" : (e.state === "in_transit" ? "sending" : e.state || "sending");
    const note = e.note || e.error || "";
    if (m.state === st && (m.note || "") === note) return false;
    if (m.state === "read" && st !== "read") return false;   // never back from «read»
    m.state = st; m.note = note; m.delivered = st === "delivered" || st === "read";
    if (Array.isArray(e.route) && e.route.length > 1) m.relays = e.route.length - 2;   // the level dot under the bubble
    return true;
  },
  // the node's chat list (status.chat, the last 50) into the app's chats: new messages in, states of own messages
  sync(list) {
    if (!Array.isArray(list) || !S.chats) return;
    let fresh = false;
    const arrived = new Set();
    for (const e of list) {
      if (!e || !e.peer_id || !e.mid || !/^[0-9a-f]{64}$/.test(e.peer_id)) continue;
      let k = S.chats[e.peer_id];
      if (!k) {
        const c = typeof CT !== "undefined" && CT.find(e.peer_id);
        k = S.chats[e.peer_id] = { adr: e.peer_id, name: (c && c.name) || e.peer || "Contact", node: e.peer_id, mesh: true, messages: [], last: now() };
      }
      k.mesh = true;
      const m = k.messages.find((x) => x.mid === e.mid && !!x.me === (e.direction === "out"));
      if (e.direction === "in") {
        if (m) continue;
        k.messages.push({ me: false, text: e.text, mid: e.mid, time: now(), verified: true });
        k.last = now(); fresh = true; arrived.add(e.peer_id);
      } else if (m) {
        if (this.take(m, e)) fresh = true;
      } else {   // sent from this device another way (another window, a test): shown too
        const n = { me: true, text: e.text, mid: e.mid, time: now() };
        this.take(n, e); k.messages.push(n); k.last = now(); fresh = true;
      }
    }
    if (!fresh) return;
    save();
    const open = S.opt && S.opt.adr;
    if (open && arrived.has(open) && ["conversation", "contacts"].includes(S.page)) this.read(open);
    if (["conversation", "contacts", "chat"].includes(S.page)) { this.paintMessages(); draw(true); }
    else if (arrived.size) { const k = S.chats[[...arrived][0]]; toast(`New message from ${DN.apply({ id: k.adr, name: k.name }).name}`); }
  },
  // The bubbles of the open chat anew, also while the owner types (the soft redraw leaves a card with a focused field alone,
  // so with the focus kept in the field nothing new showed up)
  paintMessages() {
    const old = $("#messages");
    if (!old || !S.opt || !S.opt.adr || !PAGES.conversation) return;
    const tmp = document.createElement("div"); tmp.innerHTML = PAGES.conversation();
    const n = tmp.querySelector("#messages");
    if (!n || n.innerHTML === old.innerHTML) return;
    const end = old.scrollHeight - old.scrollTop - old.clientHeight < 80;
    old.innerHTML = n.innerHTML;
    const c = $("#content"); if (c && end) c.scrollTo({ top: 1e9, behavior: "instant" });
    if (end) old.scrollTop = 1e9;
    this.bindRetry(S.opt.adr);
  },
  bindRetry(adr) {
    document.querySelectorAll("[data-mc-retry]").forEach((b) => (b.onclick = async (ev) => {
      ev.preventDefault();
      const k = S.chats[adr], m = k && k.messages.find((x) => x.me && x.mid === b.dataset.mcRetry);
      if (!m) return;
      m.mid = MC.newId(); m.state = "sending"; m.note = ""; save(); MC.paintMessages();
      await MC.send(adr, m); save(); MC.paintMessages();
    }));
  },
  read(adr) { if (this.isMesh(adr)) meshRaw("/chat/read", { peer: adr }).catch(() => {}); },
  // the line under an own bubble: what happened to it, in words
  line(m) {
    const t = (n, cls, text) => `<span class="mc-st ${cls}">${ic(n, "i")}${esc(text)}</span>`;
    // level of the route it took (Privacy colours, owner 11.12. 23:52: 0 red = direct, 1-2 yellow, 3 green): with the word,
    // a red dot before «Delivered» read like a fault (PC, the laptop, phone B 23.12.2026, task 4c8f)
    const n = m.relays !== undefined && m.relays !== null ? +m.relays || 0 : null;
    const dot = n !== null && typeof PV !== "undefined" ? `<span class="mc-route">${PV.dotN(n)}${n ? `${n} relay${n === 1 ? "" : "s"}` : "direct"}</span>` : "";
    switch (m.state) {
      case "read": return dot + t("read2", "read", "Read");
      case "delivered": return dot + t("check", "ok", "Delivered");
      case "stored": return t("clock", "", "Waiting on the way, delivered when the device is back");
      case "outbox": return t("clock", "", "Waiting" + (m.note ? ": " + m.note : ""));
      case "failed": return `${t("warn", "bad", /^not delivered/i.test(m.note || "") ? m.note : "Not delivered" + (m.note ? ": " + m.note : ""))}<button class="mc-retry" data-mc-retry="${esc(m.mid)}">Try again</button>`;
      default: return t("clock", "", m.delivered ? "Delivered" : "Sending …");
    }
  },
};
window.MC = MC;

{
  const send0 = Chat.send.bind(Chat);
  Chat.send = (to, m) => (MC.isMesh(to) ? MC.send(to, m) : send0(to, m));
  const rd = refreshData;
  refreshData = function (...a) { const r = rd.apply(this, a); try { MC.sync(S.mesh && S.mesh.chat); } catch (e) { /* never stop the refresh */ } return r; };
  const b0 = bubble;
  bubble = (m) => {
    if (!m.me || !m.mid) return b0(m);
    const html = b0(Object.assign({}, m, { delivered: false }));
    // the line under the bubble is the last <small>…</small>: replaced by the state in words
    const i = html.lastIndexOf("<small");
    return i < 0 ? html : html.slice(0, i) + `<small class="mc-line">${MC.line(m)}</small></div>`;
  };
  const conv = AFTER.conversation;
  // Enter = exactly the Send button (owner 14.12. 10:47: Enter sent, but the text stayed in the field): send once, empty the
  // field, keep the focus there; the same text within a second is never sent twice (key repeat, Enter + click)
  const SEND = { t: 0, text: "" };
  const sendNow = (orig) => {
    const inp = $("#c-text"), text = inp ? inp.value.trim() : "";
    if (!text) return;
    if (text === SEND.text && Date.now() - SEND.t < 1000) { inp.value = ""; return; }
    SEND.t = Date.now(); SEND.text = text;
    orig();
    const now = $("#c-text");   // the page may have been drawn anew: the field of now
    if (now) { now.value = ""; now.focus(); }
  };
  AFTER.conversation = (...a) => {
    if (conv) conv(...a);
    const adr = S.opt && S.opt.adr;
    const go = $("#c-go"), inp = $("#c-text");
    if (go && inp) {   // the page's own code set fresh handlers just now: wrap them every time
      const orig = go.onclick;
      go.onclick = (e) => { if (e) e.preventDefault(); sendNow(() => orig && orig.call(go, e)); };
      inp.onkeydown = (e) => { if ((e.key === "Enter" || e.keyCode === 13) && !e.shiftKey) { e.preventDefault(); if (!e.repeat) go.onclick(); } };
    }
    // after a send the page is drawn anew when the answer comes: the focus goes back to the field
    if (Date.now() - SEND.t < 60000 && (!document.activeElement || document.activeElement === document.body)) { const f = $("#c-text"); if (f) f.focus(); }
    MC.read(adr);
    MC.bindRetry(adr);
  };
}
// names in the chat list and the head: my nickname for own devices
if (typeof WA !== "undefined") {
  const rows = WA.rows.bind(WA);
  WA.rows = (chats, s) => rows(chats, s).map((e) => { const x = DN.get(e.id); if (x && x.nick) e.name = x.nick; return e; });
}

// ---- 3) Invitation: Copy, Share, paste or tap ----------------------------------------------------------------------------
const INV = {
  link: null,
  async make() {
    let r = null;
    try { r = await meshRaw("/contacts/invite", { link: true }); } catch (e) { r = null; }
    if (!r || r.error || !r.text) return toast((r && r.error) || "The BYTE node does not answer: no invitation");
    this.link = r.text; draw(true);
  },
  text() { return `Let's chat on BYTE, without a server. Open this in the BYTE app or paste it under Add contact:\n${this.link}`; },
  async copy() {
    try { await navigator.clipboard.writeText(this.link); toast("Copied"); }
    catch (e) { const i = $("#inv-text"); if (i) { i.select(); document.execCommand && document.execCommand("copy"); toast("Copied"); } }
  },
  async share() {
    if (window.BYTEHost && window.BYTEHost.share) return window.BYTEHost.share(this.text());
    if (navigator.share) { try { await navigator.share({ title: "BYTE invitation", text: this.text() }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    await this.copy(); toast("Copied: paste it into WhatsApp, SMS or mail");
  },
  // a pasted or tapped invitation (or a short code / QR text): the node asks the inviting device
  async join(text) {
    const t = String(text || "").trim();
    if (!t) return toast("Paste the invitation first");
    let r = null;
    try { r = await meshRaw("/contacts/request", { text: t }); } catch (e) { r = null; }
    if (!r) return toast("The BYTE node does not answer");
    if (r.error && /costs \d+ BYTE/.test(r.error) && window.FR) return FR.ask({ text: t });   // a stranger's request has a price
    if (r.error) return toast(r.error);
    if (typeof CT !== "undefined") { CT.s = r; for (const c of [...(r.contacts || []), ...(r.outgoing || [])]) DN.apply(c); }
    // the real state (owner 15.12. 01:24): contacts now, delivered, or underway / failed with the reason, never «sent»
    toast(r.request && typeof CT !== "undefined" ? CT.reqText(r.request) : (r.note || "Done"));
    const i = $("#ct-code"); if (i) i.value = "";
    draw(true);
  },
  // byte://own/… is the pairing link of one of the owner's devices (node own_invite "link"): it goes to My devices and joins
  // like the QR text, nothing typed; the inviting device grants by itself (task cb9a, 21.12.2026)
  // Audit dc24 (25.12.2026): a byte://own link that arrives by chat or mail must not join by itself: whoever taps it would
  // hand chats, contacts and identity to the inviter's device group. One question first, then the join. Since audit 6373 D5
  // (task 3812) that question is the card of OD.join itself, which names the inviting device (node /api/own/preview).
  open(uri) {
    if (/^byte:\/\/own\//i.test(String(uri))) {
      go("adddevice");
      setTimeout(() => { if (typeof OD !== "undefined") OD.join(String(uri)); }, 300); return;
    }
    go("addcontact"); setTimeout(() => this.join(uri), 300);
  },
  card() {
    const l = this.link;
    return `<div class="glass card inv-card"><h2>${ic("contacts", "i")} Invite a friend</h2>
      ${l ? `<div class="inv-qr" id="inv-qr"></div>
        <textarea id="inv-text" readonly rows="2" aria-label="Invitation">${esc(l)}</textarea>
        <div class="inv-acts"><div class="action"><button class="round" data-inv-copy aria-label="Copy" title="Copy">${ic("copy")}</button>Copy</div><div class="action"><button class="round" data-inv-share aria-label="Share" title="Share">${ic("share_out")}</button>Share</div></div>
        <small>Works once, for 7 days. Your friend taps it, scans the QR with the camera, or pastes it in BYTE. No server, no address, no name in it.</small>`
      : `<button class="chip on inv-make" data-inv-make>${ic("plus", "i")} Create invitation</button><small>A link for one friend to send over WhatsApp, SMS or mail. No server, no address, no name in it.</small>`}</div>`;
  },
};
window.BYTEInvite = INV;

if (PAGES.addcontact) {
  const page = PAGES.addcontact, after = AFTER.addcontact;
  PAGES.addcontact = (...a) => {
    const s = typeof CT !== "undefined" ? CT.s : null;
    let html = page(...a);
    if (!s || s.offline) return html;
    // «Enter a code» takes invitations too; Paste next to it
    html = html.replace("<h2>Enter a code</h2><small>The short code or the text of the other device's QR code.</small>",
      "<h2>Paste an invitation</h2><small>The invitation a friend sent you, or a short code of a device nearby.</small>")
      .replace('placeholder="ABCD-EFGH" autocapitalize="characters"', 'placeholder="byte://add/… or ABCD-EFGH" autocapitalize="off" autocomplete="off"')
      .replace("<button class=\"chip on\" data-ct-join>Send</button>", `<button class="round inv-paste" data-inv-paste aria-label="Paste" title="Paste">${ic("paste")}</button><button class="chip on" data-ct-join>Add</button>`);
    // «My code» (QR with the addresses of this device, short code) is replaced by the invitation: no address leaves the device
    html = html.replace(/<div class="glass card"><h2>My code<\/h2>[\s\S]*?<\/div>\s*(?=<div class="glass card"><h2>Paste an invitation)/, "");
    return INV.card() + html;
  };
  AFTER.addcontact = (...a) => {
    if (after) after(...a);
    const on = (sel, fn) => document.querySelectorAll(sel).forEach((b) => (b.onclick = (e) => { e.preventDefault(); fn(b); }));
    on("[data-inv-make]", () => INV.make());
    on("[data-inv-copy]", () => INV.copy());
    on("[data-inv-share]", () => INV.share());
    on("[data-ct-join]", () => INV.join(($("#ct-code") || {}).value));
    on("[data-inv-paste]", async () => { try { const t = await navigator.clipboard.readText(); const i = $("#ct-code"); if (i) i.value = t; if (t) INV.join(t); } catch (e) { toast("Paste with a long press in the field"); } });
    const q = $("#inv-qr"); if (q && INV.link && window.qrSvg) q.innerHTML = window.qrSvg(INV.link, 176);
  };
}
// Android: the invitation that opened the app
setTimeout(() => { try { const t = window.BYTEHost && window.BYTEHost.pendingInvite && window.BYTEHost.pendingInvite(); if (t) INV.open(t); } catch (e) { /* older shell */ } }, 1500);

if (typeof module !== "undefined") module.exports = { DN, MC, INV };

// ---- Wallet: @name, My names and Explorer in ONE card at the bottom (were three cards; on a PC «My names» sat alone in a
// right column and squeezed the wallet into the middle, owner 14.12.2026)
{
  const start = PAGES.start;
  PAGES.start = (...a) => {
    const html = start(...a), rows = [];
    const re = /<div class="glass card(?: nk-card)?">(<div class="row" data-(?:open-nick|open-names|push="explorer")[\s\S]*?<\/svg><\/div>)<\/div>/g;
    let first = -1;
    const rest = html.replace(re, (m, row, at) => { if (first < 0) first = at; rows.push(row); return ""; });
    if (rows.length < 2) return html;
    const pos = first < 0 ? rest.length : Math.min(first, rest.length);
    return rest.slice(0, pos) + `<div class="glass card wallet-more">${rows.join("")}</div>` + rest.slice(pos);
  };
}

// ---- Wallet > Send like Twint (owner 1.1.2027 15:43): type the recipient's @name, scan their code, or tap a contact; each
// opens the send sheet (amount, fee of the route, confirm, status; ui/sendbyte.js). BYTE go to anyone with a @name, no
// contact needed (the node takes every payment but a blocked device's); chat and calls still need the contact. The @name
// search and its hit rows come from ui/nick.js (NK), loaded after this file, so they are looked up at draw time. The
// devices nearby that are no contact (they relay in the background) are still not listed: nobody is shown who did not
// give their name (anonymity, 15.12.).
{
  const send = PAGES.send, sendAfter = AFTER.send;
  const nameCard = () => {
    const NK = window.NK; if (!NK) return "";
    return `<div class="glass card nk-find sb-ways"><h2>Send to</h2>
      <div class="row" style="gap:8px"><input id="nk-q" placeholder="@name" autocapitalize="off" spellcheck="false" style="flex:1;min-width:0" value="${esc(NK.q)}" aria-label="Name of the recipient"><button class="chip on" data-nk-search>${ic("su_lens", "i")} Find</button><button class="chip" data-nk-scan aria-label="Scan a code">${ic("qr", "i")} Scan</button></div>
      <div class="subline">Type the @name, scan the code on the other person's Receive page, or pick a contact below. No contact needed to send.</div>${NK.hitsHtml()}</div>`;
  };
  PAGES.send = (...a) => {
    if (typeof CT === "undefined" || !window.SendByte) return send(...a);
    if (!CT.s) { CT.load().then(() => { if (S.page === "send") draw(true); }); return `<div class="center" style="margin-top:40px"><h2>Loading …</h2></div>`; }
    if (CT.s.offline) return CT.offline();
    const cs = CT.others(CT.s.contacts);   // never this device itself (task 4c8f, G19)
    return `${nameCard()}<div class="glass card"><h2>Contacts</h2>${cs.length ? `<div class="who ct-grid">${cs.map((c) =>
      `<button class="device" data-sb-contact="${esc(c.id)}"><span class="ct-wrap">${CT.avatar(c, 52)}<i class="ct-dot ${c.online ? "on" : ""}"></i></span>${esc(c.name)}<small>${c.own ? "own device" : c.online ? "online" : "offline · waits"}</small></button>`).join("")}</div>`
      : `<div class="empty">No contacts yet<small>Type a @name above or scan a code: BYTE go to anyone with a name.</small></div>`}
      <div class="center" style="margin-top:8px"><button class="chip" data-go="addcontact">${ic("plus", "i")} Add contact</button></div></div>`;
  };
  AFTER.send = (...a) => {
    if (sendAfter) sendAfter(...a);
    if (window.NK && NK.wireSearch) NK.wireSearch();
    document.querySelectorAll("[data-sb-contact]").forEach((b) => (b.onclick = () => {
      const c = CT.find(b.dataset.sbContact); if (c) SendByte.open({ name: c.name, node: c.id, adr: c.id });
    }));
  };
}

// ---- History (owner 14.12. 10:48: empty on the PC although messages went back and forth): messages and BYTE payments, sent and
// received, newest first, kept over a restart. Messages come from the chats (kept on this device), payments from the node's
// events (sent, received and the gifts of the send sheet, which History never showed), kept in localStorage because the node
// forgets its events at a restart.
const HS = {
  KEY: "byte.history.pay",
  pays() { try { return JSON.parse(localStorage.getItem(this.KEY) || "[]") || []; } catch (e) { return []; } },
  take(events) {
    const have = this.pays(), ids = new Set(have.map((p) => p.id));
    let fresh = false;
    const byRid = new Map(have.filter((p) => p.rid).map((p) => [p.rid, p]));
    for (const e of events || []) {
      if (!e || !e.amount || !["sent", "received", "gift_out", "gift_in", "pending"].includes(e.type)) continue;
      // one row per receipt: a later event about the same receipt (offline payment -> secure) only changes its class
      if (e.rid && byRid.has(e.rid)) {
        const p = byRid.get(e.rid);
        if (e.state && p.state !== e.state) { p.state = e.state; fresh = true; }
        if (e.cert && p.cert !== e.cert) { p.cert = e.cert; fresh = true; }
        continue;
      }
      const id = `${e.type}:${e.t}:${e.amount}`;
      if (ids.has(id)) continue;
      const out = e.type === "sent" || e.type === "gift_out", txt = e.text || "";
      // the node names the device behind the account since 0.103 (from_name) and carries the payer's note; older
      // events only had «from account 1509967e…» in the text (owner 23.12.2026: «tx in history that I did not make»)
      const who = out ? ((txt.match(/ to (.+?) via /) || [])[1] || "a contact") : (e.from_name || (txt.match(/from account (\S+)/) || [])[1] || "a contact");
      // no class in the event = no class here («Not checked», task eedf); only a pending event is an offline payment
      // a seller payment (ui/seller.js): the item and the request id travel with the event, so History can say what it was for and offer «Rate»
      const p = { id, out, amount: e.amount, time: e.t || now(), who, state: e.state || (e.type === "pending" ? "offline" : undefined), rid: e.rid, cert: e.cert, net: HS.net(), ...(e.note ? { note: e.note } : {}), ...(e.item ? { item: e.item } : {}), ...(e.sale ? { sale: e.sale } : {}) };
      have.push(p); ids.add(id); if (e.rid) byRid.set(e.rid, p); fresh = true;
    }
    // the node's own record of my payments is the truth about their class (it survives its restart)
    for (const o of ((S.state || {}).paymentsOut || [])) {
      const p = byRid.get(o.id);
      if (p) { if (o.state && p.state !== o.state) { p.state = o.state; fresh = true; } if (o.note && p.note !== o.note) { p.note = o.note; fresh = true; }
        for (const k of ["item", "sale", "rated", "seller", "cost"]) if (o[k] !== undefined && p[k] !== o[k]) { p[k] = o[k]; fresh = true; } }   // seller payment: item, request, rated yet? (ui/seller.js)
      else if (o.id) { const n = { id: `out:${o.id}`, out: true, amount: o.amount, time: o.t || now(), who: o.to || "a contact", state: o.state, rid: o.id, ...(o.cost ? { cost: o.cost } : {}), ...(o.note ? { note: o.note } : {}), ...(o.item ? { item: o.item } : {}), ...(o.sale ? { sale: o.sale } : {}), ...(o.rated !== undefined ? { rated: o.rated } : {}), ...(o.seller !== undefined ? { seller: o.seller } : {}) }; have.push(n); byRid.set(o.id, n); fresh = true; }
    }
    // offline payments received (not confirmed yet): from the node, one row each, until they are secure
    // `why` (node 0.99): «waiting» confirms by itself online, «uncovered» = this device cannot confirm it (task 5874 / eedf)
    for (const it of (((S.state || {}).pending || {}).items || [])) {
      if (!it.id) continue;
      const p = byRid.get(it.id);
      if (p) { if (it.why && p.why !== it.why) { p.why = it.why; fresh = true; } continue; }
      const n = { id: `in:${it.id}`, out: false, amount: it.amount, time: it.since || now(), who: (it.from || "").slice(0, 8) + "…", state: "offline", why: it.why, rid: it.id }; have.push(n); byRid.set(it.id, n); fresh = true;
    }
    // the receipts in the chats follow the class of the node (the bubble flips to Secure by itself)
    for (const k of Object.values(S.chats || {})) {
      for (const m of k.messages || []) {
        const p = m.rid && byRid.get(m.rid);
        if (p && p.state && m.state !== p.state) { m.state = p.state; try { save(); } catch (e) { /* storage only */ } }
      }
    }
    if (fresh) localStorage.setItem(this.KEY, JSON.stringify(have.slice(-500)));
  },
  // the network a payment belongs to (task 27a7: 3 «offline payments · not confirmed» on the PC were from the test network
  // before 0.64; the main network can never confirm them). Rows carry the network since 0.65; older rows count as earlier
  // when they are older than the start of this network (status rounds.start).
  net() { return S.mesh && S.mesh.network_id ? String(S.mesh.network_id).slice(0, 16) : ""; },
  earlier(p) {
    const n = this.net(), t0 = (S.mesh && S.mesh.rounds && S.mesh.rounds.start) || 0;
    return p.net ? !!n && p.net !== n : !!t0 && (p.time || 0) < t0 && p.state && p.state !== "secure";
  },
  rows() {
    const r = this.pays().map((p) => ({ kind: "pay", out: p.out, time: p.time, who: p.who, amount: p.amount, state: this.earlier(p) ? "earlier" : p.state, why: p.why, rid: p.rid, cert: p.cert, note: p.note, item: p.item, sale: p.sale, rated: p.rated, seller: p.seller, cost: p.cost }));
    for (const k of Object.values(S.chats || {})) {
      const name = DN.apply({ id: k.adr, name: k.name }).name;
      for (const m of k.messages || []) r.push(m.amount ? { kind: "pay", out: !!m.me, time: m.time, who: name, amount: m.amount, chat: true, state: this.earlier(m) ? "earlier" : m.state, rid: m.rid }
        : { kind: "msg", out: !!m.me, time: m.time, who: name, text: m.image ? "Image" : m.file ? `File: ${m.file}` : m.text || "", state: m.state, adr: k.adr });
    }
    // a payment from the send sheet is in the chat and in the node's events: once
    const seen = new Set();
    // the node's row of a receipt wins over the chat's copy (same receipt id), then newest first
    return r.sort((a, b) => ((a.chat ? 1 : 0) - (b.chat ? 1 : 0)) || ((b.time || 0) - (a.time || 0))).filter((e) => {
      if (e.kind !== "pay") return true;
      const key = e.rid ? `rid:${e.rid}` : `${e.out}:${e.amount}:${Math.round((e.time || 0) / 30)}`;
      if (seen.has(key)) return false; seen.add(key); return true;
    }).sort((a, b) => (b.time || 0) - (a.time || 0));
  },
};
window.HS = HS;
{
  const rd = refreshData;
  refreshData = function (...a) { const r = rd.apply(this, a); try { HS.take(S.mesh && S.mesh.events); } catch (e) { /* never stop the refresh */ } return r; };
  // the page itself: ui/history.js (by day, bundled, 15.12.)
}
