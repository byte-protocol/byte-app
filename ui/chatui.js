// BYTE app · the tab Chat like WhatsApp (owner 12.12.2026 09:49): one list of chats (round picture, name, last message,
// time, unread count, search, «New chat»), the conversation with the contact's head (Call, Send BYTE, profile), bubbles,
// and at the bottom the paper clip (share a file with this contact only, ui/files.js) and Send. Desktop: the list on the
// left, the conversation on the right. Phone: the list, a tap opens the conversation (page conversation) with the same head.
// Contacts live in the chat: requests on top of the list, «New chat» = contacts without a chat + Add contact.
// Runs after app.js, files.js, call.js and contacts.js (uses $, ic, esc, I, PAGES, AFTER, TITLES, S, draw, go, toast, save,
// now, when, fmt, E, CT, ctOpenChat, bubble, FL, CALL, SendByte if present).
"use strict";

Object.assign(I, {
  wa_clip: '<path d="M20 11.5 12.4 19a5 5 0 0 1-7.1-7.1l7.8-7.7a3.4 3.4 0 0 1 4.8 4.8l-7.8 7.7a1.7 1.7 0 0 1-2.4-2.4l7.1-7"/>',
  wa_new: '<path d="M4 20l1.2-3.6A8 8 0 1 1 8 19z"/><path d="M12 9v6M9 12h6"/>',
  wa_info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
  wa_back: '<path d="M15 5l-7 7 7 7"/>',
});

const WA = {
  q: "", sheet: false,
  // two columns (list + conversation) need width AND height: a phone on its side (800x360, 780x360) got a head «BYTE-Broo…»,
  // hard-broken bubbles and a list of two rows without a scroll hint (phone B / the laptop landscape, task 4c8f)
  wide() { return typeof innerWidth === "number" && innerWidth >= 760 && (typeof innerHeight !== "number" || innerHeight >= 480); },
  // Every chat and every contact once: [{id, name, c (contact or null), k (chat or null), last, unread}], newest first
  rows(chats, s) {
    const by = new Map(), me = (id) => typeof CT !== "undefined" && CT.isMe && CT.isMe(id);   // never this device itself (task 4c8f, G19)
    for (const c of (s && s.contacts) || []) if (!me(c.id)) by.set(c.id, { id: c.id, name: c.name, c, k: null });
    for (const k of Object.values(chats || {})) {
      if (me(k.adr)) continue;
      const id = k.adr, e = by.get(id) || { id, name: k.name, c: null, k: null };
      e.k = k; if (!e.name) e.name = k.name; by.set(id, e);
    }
    const out = [...by.values()].map((e) => {
      const ms = (e.k && e.k.messages) || [], l = ms[ms.length - 1] || null;
      const seen = (e.k && e.k.seen) || 0;
      return Object.assign(e, { lastMsg: l, last: (l && l.time) || (e.k && e.k.last) || 0, unread: ms.filter((m) => !m.me && (m.time || 0) > seen).length });
    });
    return out.filter((e) => e.k && (e.k.messages || []).length || e.c).sort((a, b) => (b.last - a.last) || a.name.localeCompare(b.name));
  },
  // Only chats that have messages are in the list; contacts without a chat are in «New chat»
  chatsOnly(rows) { return rows.filter((e) => e.k && (e.k.messages || []).length); },
  preview(m) {
    if (!m) return "";
    const t = m.image ? "Image" : m.amount ? `${m.me ? "Sent" : "Received"} ${fmtB(m.amount)}` : m.file ? `File: ${m.file}` : m.text || "";
    return (m.me ? "You: " : "") + t;
  },
  time(t) {
    if (!t) return "";
    const d = new Date(t * 1000), n = new Date();
    if (d.toDateString() === n.toDateString()) return d.toTimeString().slice(0, 5);
    const y = new Date(n.getTime() - 86400000);
    return d.toDateString() === y.toDateString() ? "Yesterday" : d.toLocaleDateString("en-GB", { day: "2-digit", month: "2-digit" });
  },
  match(e, q) { return !q || (e.name || "").toLowerCase().includes(q.toLowerCase()); },
  avatar(e, size) { return typeof CT !== "undefined" ? CT.avatar(e.c || { name: e.name }, size) : `<span class="ct-av" style="width:${size}px;height:${size}px"></span>`; },
  list() {
    const s = typeof CT !== "undefined" ? CT.s : null;
    const rows = this.rows(S.chats, s), chats = this.chatsOnly(rows).filter((e) => this.match(e, this.q));
    const req = (s && s.incoming) || [], cur = S.opt && S.opt.adr;
    const p = (s && s.profile) || {};
    const item = (e) => `<button class="wa-item ${cur === e.id ? "on" : ""}" data-wa-open="${esc(e.id)}" data-wa-name="${esc(e.name)}">
        <span class="wa-av">${this.avatar(e, 46)}${e.c && e.c.online ? `<i class="ct-dot on"></i>` : ""}</span>
        <span class="t"><b>${esc(e.name)}</b><small>${e.c && e.c.own ? "own device · " : ""}${esc(this.preview(e.lastMsg))}</small></span>
        <span class="wa-meta"><small>${esc(this.time(e.last))}</small>${e.unread ? `<i class="wa-unread">${e.unread}</i>` : ""}</span></button>`;
    return `<div class="glass wa-list">
      <div class="wa-top"><button class="wa-me" data-ct-me aria-label="My profile">${typeof CT !== "undefined" ? CT.avatar(p, 40) : ""}</button><b>Chats</b>
        <button class="round wa-newbtn" data-wa-new aria-label="New chat" title="New chat">${ic("wa_new")}</button></div>
      <label class="wa-search">${ic(I.search ? "search" : "su_lens")}<input id="wa-q" placeholder="Search" value="${esc(this.q)}" autocomplete="off"></label>
      ${typeof CT !== "undefined" && CT.proto && CT.proto() ? `<div class="wa-protoreq">${CT.protoRequest()}</div>` : ""}
      ${req.length ? `<button class="wa-req" data-wa-new>${ic("contacts")}<span>${req.length} contact ${req.length === 1 ? "request" : "requests"}</span><i class="wa-unread">${req.length}</i></button>` : ""}
      <div class="wa-items">${chats.map(item).join("") || `<div class="empty">${this.q ? "No chat found" : "No chats yet"}<small>${this.q ? "" : "Tap «New chat» to write to a contact."}</small></div>`}</div>
      </div>`;
  },
  // «New chat»: requests to answer, the contacts (a tap opens the chat), Add contact
  newSheet() {
    if (!this.sheet) return "";
    const s = (typeof CT !== "undefined" && CT.s) || {};
    const cs = (typeof CT !== "undefined" ? CT.others(s.contacts) : []).filter((c) => this.match(c, this.q));   // never this device itself (task 4c8f, G19)
    const req = (s.incoming || []).map((c) => `<div class="row ct-req">${CT.avatar(c, 40)}<div class="t"><b>${esc(c.name)}</b><small>wants to be a contact</small>${window.FR ? FR.paid(c) : ""}</div>
        <button class="chip on ct-ic" data-ct-accept="${esc(c.id)}" aria-label="Accept">${ic("check")}</button><button class="chip ct-ic" data-ct-decline="${esc(c.id)}" aria-label="Decline">${ic("close")}</button></div>`).join("")
      // my own requests with their real state (owner 15.12. 01:24: underway + reason, delivered, failed; never «sent» before)
      + (s.outgoing || []).map((c) => CT.outRow(c)).join("")
      // my yes / no that did not go out yet (the node's answer outbox): the reason and «Try now» (task 4de8)
      + CT.answers().map((c) => CT.ansRow(c)).join("")
      // declined (their next requests stay out, the fee stayed here) and blocked: one tap allows again (owner 14.12. 18:50)
      + [...(s.declined || []), ...(s.blocked || [])].map((c) => `<div class="row ct-req">${CT.avatar(c, 40)}<div class="t"><b>${esc(c.name)}</b><small>${c.state === "blocked" ? "Blocked" : c.by === "them" ? "Declined your request" : "You declined"}</small></div><button class="chip" data-ct-unblock="${esc(c.id)}">${c.by === "them" ? "Remove" : "Allow again"}</button></div>`).join("");
    return `<div class="cn-sheet-back" data-wa-close></div><div class="glass cn-sheet wa-sheet" role="dialog" aria-label="New chat">
      <div class="cn-sheet-head"><b>${ic("wa_new")}New chat</b><button class="cn-x" data-wa-close aria-label="Close">×</button></div>
      <div class="cn-sheet-body">${req ? `<h4>Requests</h4>${req}` : ""}
        <button class="wa-item wa-add" data-go="addcontact"><span class="wa-av"><span class="round">${ic("plus")}</span></span><span class="t"><b>Add contact</b><small>Invitation, QR code or @name</small></span></button>
        ${window.FR && s.fee !== undefined ? `<button class="wa-item wa-add" data-push="set_privacy"><span class="wa-av"><span class="round">${ic("shield")}</span></span><span class="t"><b>Friend requests</b><small>Asking you costs ${FR.label(s.fee)} · Privacy</small></span></button>` : ""}
        <h4>Contacts</h4>${cs.map((c) => `<button class="wa-item" data-wa-open="${esc(c.id)}" data-wa-name="${esc(c.name)}"><span class="wa-av">${CT.avatar(c, 40)}${c.online ? `<i class="ct-dot on"></i>` : ""}</span><span class="t"><b>${esc(c.name)}</b><small>${esc(CT.sub(c))}</small></span></button>`).join("") || `<p class="cn-facts">No contacts yet</p>`}
      </div></div>`;
  },
  // The contact's head over the conversation (back: the app's own header arrow): picture, name, status; Call, Send BYTE, profile
  head(adr, name) {
    const c = (typeof CT !== "undefined" && CT.find(adr)) || null, k = S.chats[adr] || {};
    const e = { id: adr, name: name || (c && c.name) || k.name || "Contact", c };
    const ok = !c || c.state === "accepted";
    return `<div class="glass wa-head">
      <button class="wa-who" data-ct-open="${esc(adr)}" aria-label="${esc(`${e.name}: profile`)}"><span class="wa-av">${this.avatar(e, 38)}</span>
        <span class="t"><b>${esc(e.name)}</b><small>${c ? (c.online ? `online · ${esc(CT.via(c))}` : "offline") : "encrypted chat"}</small></span></button>
      ${ok ? `<button class="round wa-ic" data-call="${esc(adr)}" data-call-name="${esc(e.name)}" aria-label="${esc(`Call ${e.name}`)}" title="Call">${ic("call")}</button>` : ""}
      <button class="round wa-ic" data-wa-send="${esc(adr)}" aria-label="${esc(`Send BYTE to ${e.name}`)}" title="Send BYTE">${ic(I.sendbyte ? "sendbyte" : "cn_earn")}</button>
      <button class="round wa-ic" data-ct-open="${esc(adr)}" aria-label="Profile" title="Profile">${ic("wa_info")}</button></div>`;
  },
  // Send BYTE: the sheet of ui/sendbyte.js with the node of the contact (the contact id is its node id). The older page
  // «chatsend» is gone: it passed the node as an address and could never pay (task eedf)
  sendByte(adr) {
    const k = S.chats[adr] || {}, c = (typeof CT !== "undefined" && CT.find(adr)) || {};
    const name = c.name || k.name || "Contact", node = k.node || c.id || adr;
    if (window.SendByte && SendByte.open) return SendByte.open({ name, node, adr });   // without a node SendByte says so (task 909d)
    return toast("Sending BYTE is not possible on this build");   // the older page «chatsend» left the bundle (task 909d)
  },
  open(id, name) {
    const k = S.chats[id];
    if (!k) { if (typeof ctOpenChat === "function") { ctOpenChat(id); if (this.wide()) { S.back = []; go("contacts", { adr: id, name, noHistory: true }); } return; } }
    this.sheet = false;
    if (this.wide()) { S.back = []; go("contacts", { adr: id, name: name || (k && k.name), noHistory: true }); }
    else { S.back = ["contacts"]; go("conversation", { adr: id, name: name || (k && k.name), noHistory: true }); }
  },
  markSeen(adr) {
    const k = S.chats[adr]; if (k) { const t = now(); if ((k.seen || 0) < t) { k.seen = t; save(); } }
    document.querySelectorAll(`.wa-item[data-wa-open="${CSS.escape(adr || "")}"] .wa-unread`).forEach((i) => i.remove());   // the list next to the open chat
    if (typeof navBadge === "function") navBadge();
  },
  // All unread messages plus open contact requests: the number on the Chat entry of the navigation (app.js navBadge)
  unreadTotal() {
    const s = typeof CT !== "undefined" ? CT.s : null;
    let n = 0; for (const e of this.rows(S.chats, s)) n += e.unread || 0;
    return n + (((s && s.incoming) || []).length);
  },
};
window.WA = WA;
function fmtB(x) { return typeof fmt === "function" ? fmt(x) : String(x); }

// The conversation: the contact's head, the bubbles, the file cards (files.js), at the bottom the paper clip and Send
{
  const page = PAGES.conversation, after = AFTER.conversation;
  PAGES.conversation = (...a) => {
    const html = page(...a);
    // the older bottom bar had the image/coin/mail buttons: only the paper clip and Send stay (owner 09:49)
    const body = html.replace(/(<button class="round glassy"[^>]*)(id="c-balance")/, "$1hidden $2").replace(/(<button class="round glassy"[^>]*)(id="c-mail")/, "$1hidden $2")
      .replace(/(<button class="round glassy"[^>]*id="c-share-file"[^>]*>)[\s\S]*?(<\/button>)/, `$1${ic("wa_clip")}$2`)
      .replace('<div class="glass" style="position:fixed;', '<div class="glass wa-input" style="position:fixed;');
    return `<div class="wa-conv">${WA.head(S.opt.adr, S.opt.name)}${body}</div>`;
  };
  AFTER.conversation = (...a) => {
    if (after) after(...a);
    WA.markSeen(S.opt.adr);
    waBind();
  };
}

// The tab Chat (page contacts): the list; on wide screens the open conversation next to it
{
  const contacts = PAGES.contacts;
  TITLES.contacts = "Chat";
  PAGES.contacts = (...a) => {
    if (typeof CT !== "undefined" && !CT.s) CT.load();
    const adr = S.opt && S.opt.adr;
    const right = WA.wide() ? (adr ? PAGES.conversation() : `<div class="glass wa-empty"><span class="round">${ic("lock")}</span><b>BYTE chat</b><small>Messages, calls and files go device to device, encrypted. Nobody in between can read them.</small></div>`) : "";
    void contacts;
    return `<div class="wa ${WA.wide() ? "wide" : ""} ${adr && WA.wide() ? "open" : ""}">${WA.list()}${right ? `<div class="wa-right">${right}</div>` : ""}${WA.newSheet()}</div>`;
  };
  const ctA = AFTER.contacts;
  AFTER.contacts = (...a) => {
    if (ctA) ctA(...a);
    if (WA.wide() && S.opt && S.opt.adr && S.chats[S.opt.adr]) { AFTER.conversation(); const m = $("#messages"); if (m) m.scrollTop = 1e9; }
    waBind();
  };
  // the older pages land in the chat tab
  PAGES.chat = PAGES.contacts; AFTER.chat = AFTER.contacts;
}

// The contact's profile: letters by e-mail moved here from the chat bar (the bar keeps only the paper clip and Send).
// Expert mode only (task 909d, T15/T25): the letter route is the older nearby chat of the desktop shell, not the node
// chat, and it had the relay waves as its icon; now an envelope
{
  const prof = PAGES.cprofile, profA = AFTER.cprofile;
  I.wa_mail = I.wa_mail || '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="m3.5 7 8.5 6 8.5-6"/>';
  const expert = () => typeof Hub !== "undefined" && Hub.expert();
  PAGES.cprofile = (...a) => prof(...a) + (S.opt && S.opt.id && expert() ? `<div class="row" style="justify-content:center"><button class="chip" data-wa-mail="${esc(S.opt.id)}">${ic("wa_mail", "i")} Send by e-mail</button></div>` : "");
  AFTER.cprofile = (...a) => { if (profA) profA(...a); waBind(); };
}

function waBind() {
  const on = (sel, fn) => document.querySelectorAll(sel).forEach((b) => (b.onclick = (e) => { e.preventDefault(); fn(b, e); }));
  on("[data-wa-open]", (b) => WA.open(b.dataset.waOpen, b.dataset.waName));
  on("[data-wa-new]", () => { WA.sheet = true; draw(true); });
  on("[data-wa-close]", () => { WA.sheet = false; draw(true); });
  on("[data-wa-back]", () => { S.back = []; go("contacts", { noHistory: true }); });
  on("[data-wa-send]", (b) => WA.sendByte(b.dataset.waSend));
  on("[data-wa-mail]", (b) => { const c = (typeof CT !== "undefined" && CT.find(b.dataset.waMail)) || {}; go("mailletter", { adr: b.dataset.waMail, name: c.name }); });
  if (typeof CT !== "undefined") on("[data-ct-open]", (b) => go("cprofile", { id: b.dataset.ctOpen }));
  const q = $("#wa-q");
  if (q) q.oninput = () => { WA.q = q.value; const box = document.querySelector(".wa-items"); if (box) { const t = document.createElement("div"); t.innerHTML = WA.list(); box.replaceWith(t.querySelector(".wa-items")); waBind(); } };
}

if (typeof module !== "undefined") module.exports = { WA };
