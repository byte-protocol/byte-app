// BYTE app · the flows of the five-tab order (owner 1.1.2027, variant A taken over 18:35). Loaded after mychat.js and history.js
// and before seller.js (which adds the payment request under Receive and the seller's hit and code on Send); these pages
// replace the ones of app.js / mychat.js / owndevices.js:
//  - Receive (owner 14:28/14:30): your @name big, a QR code of it, Copy; then what came in. Until this draft the page said
//    «Ready · Others see you as "Ultrabook Air"» (the NODE's device name, status.name: a random anonymous word pair like
//    BYTE-Brook06, or the computer's host name on an older install) and did nothing else: it searched nothing, it only listed
//    the incoming payments of this device. The identity in the network is the @name (one per wallet, a free random one at
//    least, ui/nick.js), so that is what the page shows.
//  - Send (owner 14:28/14:30, Twint 15:43): Scan QR · @name · Contact over main's ways (ui/nick.js, task 0b79), no contact
//    needed; own devices apart.
//  - Linked devices (owner 14:32 + 14:34 «like WhatsApp»): the title «Linked devices», one line «Your chats and contacts on
//    all your devices», one big button «Link a device» (the Add device page: QR code or short code), the list with the type
//    icon, a name you give it (kept on this device, byte.devnames) or the kind, «Active now» / «Last active: not reachable»,
//    «Log out» per device (the first device logs the others out, every other device logs itself out). No «group», no
//    «Leave this group», the node's name (BYTE-Brook06) nowhere in the row. The node does not tell the model of a device
//    (os only: windows, linux, darwin, android) nor when it was last active: the draft shows the kind and online / not now;
//    both would be two fields of /api/own. Technically (byte-mesh mesh/owndevices.py + mesh/idnode.py): the devices hold
//    signed certificates of one owner wallet, share contacts, chats and the @name, and trust each other's links; no key
//    and no balance leaves a device.
(function () {
  "use strict";
  const DF = {};
  // ---- Receive -------------------------------------------------------------------------------------------------------
  DF.myName = () => {
    const i = window.NK && NK.info, mine = window.NK && NK.mine ? NK.mine() : [];
    const main = i && i.nick ? mine.find((m) => m.name === i.nick) || { name: i.nick } : mine[0];
    return main ? String(main.name || "").replace(/^@/, "") : "";
  };
  DF.copy = async (text) => {
    try { if (navigator.clipboard && navigator.clipboard.writeText) { await navigator.clipboard.writeText(text); return toast("Copied"); } } catch (e) { /* no clipboard: the field below */ }
    if (window.BYTEHost && BYTEHost.share) return BYTEHost.share(text);
    toast("Select the name and copy it");
  };
  // Receive like a payment app's «Receive» (owner 15:02): the QR and the @name big, Copy, Print (a print-ready sheet: big QR,
  // @name, the BYTE logo, «Scan with BYTE to pay»; the PC's print dialog, Android's system print/share) and Share / Save
  // image (a PNG of the same sheet). The code is main's byte://pay/@name (NK.payCode, task 0b79), which Send › Scan reads;
  // an amount inside a code is Seller mode's signed payment request (ui/seller.js adds its row under this page).
  DF.qrText = (name) => (window.NK && NK.payCode ? NK.payCode(name) : `@${name}`);
  DF.sheetHtml = (name) => `<div class="df-sheet"><img class="df-sheet-logo" src="${logo()}" alt="BYTE"><div class="df-sheet-qr">${window.qrSvg ? window.qrSvg(DF.qrText(name), 360) : ""}</div>
      <b class="df-sheet-name">@${esc(name)}</b><p class="df-sheet-how">Scan with BYTE to pay</p><small class="df-sheet-small">Open BYTE › Wallet › Send › Scan QR, or type the name</small></div>`;
  DF.print = (name) => {
    let box = document.getElementById("df-print"); if (!box) { box = document.createElement("div"); box.id = "df-print"; document.body.appendChild(box); }
    box.innerHTML = DF.sheetHtml(name);
    if (window.BYTEHost && BYTEHost.print) return BYTEHost.print(box.innerHTML);   // Android: the system print / share sheet (bridge to come)
    setTimeout(() => window.print(), 50);
  };
  DF.saveImage = async (name) => {
    try {
      const svg = window.qrSvg(DF.qrText(name), 360), W = 1240, H = 1754, cv = document.createElement("canvas"); cv.width = W; cv.height = H;
      const g = cv.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, W, H);
      const img = new Image(); await new Promise((ok, no) => { img.onload = ok; img.onerror = no; img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg.replace(/<svg /, '<svg xmlns="http://www.w3.org/2000/svg" ')); });
      g.drawImage(img, (W - 760) / 2, 300, 760, 760);
      g.fillStyle = "#101633"; g.textAlign = "center"; g.font = "700 96px sans-serif"; g.fillText("@" + name, W / 2, 1180);
      g.font = "600 56px sans-serif"; g.fillText("Scan with BYTE to pay", W / 2, 1320);
      g.font = "400 36px sans-serif"; g.fillStyle = "#555"; g.fillText("Open BYTE › Wallet › Send › Scan QR, or type the name", W / 2, 1400);
      g.font = "800 64px sans-serif"; g.fillStyle = "#1FA8C0"; g.fillText("BYTE", W / 2, 180);
      const url = cv.toDataURL("image/png");
      if (window.BYTEHost && BYTEHost.shareImage) return BYTEHost.shareImage(url);   // Android: the share sheet (bridge to come)
      const a = document.createElement("a"); a.href = url; a.download = `byte-pay-${name}.png`; document.body.appendChild(a); a.click(); a.remove();
      toast("Saved as an image");
    } catch (e) { toast("Could not make the image"); }
  };
  PAGES.receive = () => {
    const s = S.state || {}, name = DF.myName();
    if (window.NK && !NK.info && NK.load && !DF.nkAsked) { DF.nkAsked = true; NK.load().then(() => { if (S.page === "receive" && NK.info) draw(true); }); }   // once: no node = no endless redraw
    const incoming = (typeof entries === "function" ? entries(s) : []).filter((e) => e.type === "in").slice(0, 6);
    const head = name
      ? `<div class="glass card df-recv"><small class="df-label">Scan to pay me</small>
          <div class="df-qr" id="df-qr"></div>
          <button class="df-name" data-df-copy="@${esc(name)}" aria-label="Copy @${esc(name)}"><b>@${esc(name)}</b>${ic("copy", "i")}</button>
          <div class="df-acts"><button class="chip" data-df-print>${ic("hs_down", "i")} Print</button><button class="chip" data-df-save>${ic("share", "i")} Share / Save image</button></div>
          <small class="df-hint">Anyone with BYTE scans this or types your @name and pays you · no contact needed · print it for a counter or a market stall</small></div>`
      : `<div class="glass card df-recv"><div class="empty">${ic("person")}<b>No name yet</b><small>Your @name is how others send you BYTE.</small></div>
          <div class="center" style="margin-top:8px"><button class="chip on" data-go="nicknew">${ic("plus", "i")} Choose a name</button></div></div>`;
    return `${head}<div class="glass card"><h2>Received</h2>${incoming.length ? incoming.map((e) => `<div class="row"><div class="tile">${ic("receive")}</div><div class="t"><b title="${esc(fmtFull(e.amount))}">+${fmtShort(e.amount, 14)}</b><small>from ${esc(e.from)} · ${when(e.time)}</small></div>${stateBadge(e.kind, "in", e)}</div>`).join("") : `<div class="empty">Nothing received yet<span class="hs-emptyline">It shows up here the moment it arrives.</span></div>`}</div>`;
  };
  AFTER.receive = () => {
    const name = DF.myName(), q = document.getElementById("df-qr");
    if (q && name && window.qrSvg) q.innerHTML = window.qrSvg(DF.qrText(name), 200);
    document.querySelectorAll("[data-df-copy]").forEach((b) => (b.onclick = () => DF.copy("@" + name)));
    const p = document.querySelector("[data-df-print]"); if (p) p.onclick = () => DF.print(name);
    const sv = document.querySelector("[data-df-save]"); if (sv) sv.onclick = () => DF.saveImage(name);
  };
  // ---- Send ----------------------------------------------------------------------------------------------------------
  // Send like a payment app (owner 15:02, Twint 15:43): three equal ways on the first screen, Scan QR · @name · Contact; the
  // chosen one opens under the tiles (@name first). Own devices stand apart («To my other device»: the in-depth review 2 of
  // 1.1.2027). The ways are main's (task 0b79): the @name search, its hit rows and the camera come from ui/nick.js (NK.hitsHtml,
  // NK.wireSearch, NK.scan / NK.scanned: a seller's signed code opens the pay sheet, ui/seller.js), BYTE go to anyone with
  // a @name without a contact (the node refuses only a blocked payer).
  DF.mode = "name";
  PAGES.send = () => {
    if (typeof CT === "undefined" || !window.SendByte) return `<div class="empty">Send needs the BYTE node on this device</div>`;
    if (!CT.s) { CT.load().then(() => { if (S.page === "send") draw(true); }); return `<div class="center" style="margin-top:40px"><h2>Loading …</h2></div>`; }
    if (CT.s.offline) return CT.offline();
    const all = CT.others(CT.s.contacts), cs = all.filter((c) => !c.own), own = all.filter((c) => c.own);
    const way = (id, icon, label, sub) => `<button class="df-way ${DF.mode === id ? "on" : ""}" data-df-way="${id}"><span class="round ${DF.mode === id ? "" : "glassy"}">${ic(icon)}</span><b>${label}</b><small>${sub}</small></button>`;
    const ways = `<div class="glass card df-ways"><h2>${ic("send")} Send BYTE</h2><div class="df-way-row">${way("scan", "qr", "Scan QR", "their Receive code")}${way("name", "person", "@name", "type the name")}${way("contact", "contacts", "Contact", `${cs.length} ${cs.length === 1 ? "person" : "people"}`)}</div></div>`;
    const grid = (list) => `<div class="who ct-grid">${list.map((c) => `<button class="device" data-sb-contact="${esc(c.id)}"><span class="ct-wrap">${CT.avatar(c, 52)}<i class="ct-dot ${c.online ? "on" : ""}"></i></span>${esc(c.name)}<small>${c.nick ? "@" + esc(String(c.nick).replace(/^@/, "")) : c.own ? "own device" : c.online ? "online" : "offline · waits"}</small></button>`).join("")}</div>`;
    const NKx = window.NK;
    const body = DF.mode === "name" && NKx ? `<div class="glass card nk-find df-send"><div class="df-field"><label class="df-in">${ic("person")}<input id="nk-q" placeholder="@name" value="${esc(NKx.q || "")}" autocomplete="off" autocapitalize="none" spellcheck="false" aria-label="Name of the recipient"></label><button class="chip on" data-nk-search>${ic("su_lens", "i")} Find</button></div>
        <small class="df-hint">No contact needed · BYTE go to anyone with a @name</small>${NKx.hitsHtml()}</div>`
      : DF.mode === "scan" ? `<div class="glass card df-send"><div class="empty">${ic("qr")}<b>Point the camera at a BYTE Receive code</b><span class="hs-emptyline">A @name code or a seller's payment request · without a camera type the @name instead</span></div><div class="center" style="margin-top:8px"><button class="chip on" data-nk-scan>${ic("qr", "i")} Open camera</button></div></div>`
      : DF.mode === "contact" ? `<div class="glass card"><h2>${ic("contacts")} Contacts</h2>${cs.length ? grid(cs) : `<div class="empty">No contacts yet<span class="hs-emptyline">Type a @name or scan a code: BYTE go to anyone with a name</span></div>`}<div class="center" style="margin-top:8px"><button class="chip" data-go="addcontact">${ic("plus", "i")} Add contact</button></div></div>` : "";
    return ways + body + (own.length ? `<div class="glass card"><h2>${ic("laptop")} To my other device</h2>${grid(own)}</div>` : "");
  };
  AFTER.send = () => {
    document.querySelectorAll("[data-df-way]").forEach((b) => (b.onclick = () => {
      DF.mode = b.dataset.dfWay; draw(true);
      if (DF.mode === "scan" && window.NK) return NK.scan(NK.scanned);   // the camera at once; the card stays for a second try
      const i = document.getElementById("nk-q"); if (i) i.focus();
    }));
    if (window.NK && NK.wireSearch) NK.wireSearch();
    document.querySelectorAll("[data-sb-contact]").forEach((b) => (b.onclick = () => {
      const c = CT.find(b.dataset.sbContact); if (c && window.SendByte) SendByte.open({ name: c.name, node: c.id, adr: c.id });
    }));
  };
  // ---- My devices ----------------------------------------------------------------------------------------------------
  const KIND = { windows: ["laptop", "Windows computer"], linux: ["laptop", "Linux computer"], darwin: ["laptop", "Mac"], android: ["phone", "Android phone"] };
  DF.names = () => { try { return JSON.parse(localStorage.getItem("byte.devnames") || "{}"); } catch (e) { return {}; } };
  DF.rename = (id, name) => { const m = DF.names(); if (name) m[id] = name; else delete m[id]; try { localStorage.setItem("byte.devnames", JSON.stringify(m)); } catch (e) { /* display only */ } DF.editing = null; draw(true); };
  DF.editing = null;
  const devRow = (d, s, names) => {
    const [icon, kind] = KIND[d.os] || ["phone", "Device"], own = names[d.id] || "";
    const title = own || kind;
    const state = d.self ? `<span class="df-on">${ic("check", "i")} This device</span>` : d.online ? `<span class="df-on">${ic("check", "i")} Active now</span>` : `<span class="df-off">${ic("clock", "i")} Last active: not reachable right now</span>`;
    const edit = DF.editing === d.id ? `<div class="df-field"><label class="df-in">${ic("edit")}<input id="df-devname" value="${esc(own)}" placeholder="${esc(kind)}" maxlength="32" aria-label="Name of this device"></label><button class="chip on" data-df-devsave="${esc(d.id)}">Save</button></div>` : "";
    const out = d.self ? (s.root === false && s.devices.length > 1 ? `<button class="chip" data-od-leave>Log out</button>` : "") : s.root ? `<button class="chip" data-od-remove="${d.id}">Log out</button>` : "";
    return `<div class="row df-dev"><div class="tile ${d.online || d.self ? "" : "quiet"}">${ic(icon)}</div><div class="t"><b>${esc(title)}${own ? ` <span class="df-kind">${esc(kind)}</span>` : ""}</b><small>${state}</small>${edit}</div><button class="chip ct-ic" data-df-devedit="${esc(d.id)}" aria-label="Rename" title="Rename">${ic("edit")}</button>${out}</div>`;
  };
  const devOld = PAGES.owndevices, afterOld = AFTER.owndevices;
  PAGES.owndevices = () => {
    const s = OD.s;
    if (!s || s.offline || (s.requests && s.requests.length) || (s.waiting && s.waiting.length)) return devOld();   // loading, offline, a pairing under way: as before
    const names = DF.names(), others = s.devices.filter((d) => !d.self), me = s.devices.filter((d) => d.self);
    const out = [`<div class="glass card df-devintro"><div class="df-devhead"><span class="round glassy">${ic("laptop")}</span><b>Your chats and contacts on all your devices</b><small>Link your phone or laptop: it gets your @name, contacts and chats. Every device keeps its own BYTE.</small></div>
      <button class="df-big" id="od-add">${ic("qr")}<span>Link a device</span></button></div>`];
    out.push(`<div class="glass card"><h2>${ic("check")} ${others.length ? `${others.length + me.length} linked` : "Only this device"}</h2>${[...me, ...others].map((d) => devRow(d, s, names)).join("")}</div>`);
    if (OD.sureLeave) out.push(`<div class="glass card"><b>Log this device out?</b><br><small>It keeps its own BYTE, but your chats, contacts and @name no longer come to it. You can link it again any time.</small><div class="row" style="gap:8px;margin-top:10px"><button class="chip on" data-od-leave-yes>Log out</button><button class="chip" data-od-leave-no>Stay</button></div></div>`);
    return out.join("");
  };
  AFTER.owndevices = () => {
    afterOld();
    document.querySelectorAll("[data-df-devedit]").forEach((b) => (b.onclick = () => { DF.editing = DF.editing === b.dataset.dfDevedit ? null : b.dataset.dfDevedit; draw(true); }));
    document.querySelectorAll("[data-df-devsave]").forEach((b) => (b.onclick = () => { const i = document.getElementById("df-devname"); DF.rename(b.dataset.dfDevsave, i ? i.value.trim() : ""); }));
    const i = document.getElementById("df-devname"); if (i) { i.focus(); i.onkeydown = (e) => { if (e.key === "Enter") { e.preventDefault(); DF.rename(DF.editing, i.value.trim()); } }; }
  };
  TITLES.owndevices = "Linked devices";
  // Publish: the recent hosting fees under the price card (the same rows as History › Fees, owner 14:53)
  const hostOld = PAGES.hosting;
  if (hostOld) PAGES.hosting = (...a) => hostOld(...a) + (window.HSUI ? HSUI.recent("fees", 5, "Recent fees from visitors") : "");
  if (!I.copy) I.copy = '<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15"/>';
  if (!I.qr) I.qr = '<rect x="4" y="4" width="6" height="6" rx="1.5"/><rect x="14" y="4" width="6" height="6" rx="1.5"/><rect x="4" y="14" width="6" height="6" rx="1.5"/><path d="M14 14h2v2h-2zM18 14h2M14 18h2M18 18h2v2"/>';
  window.DF = DF;
})();
