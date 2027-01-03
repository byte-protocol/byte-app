// BYTE app · Seller mode (owner's idea 1.1.2027 15:45, task 6d91; node: byte-mesh mesh/seller.py, docs/SELLER.md).
// 1) My profile: one switch «Seller mode». Off = everything as before. On = buyers see «Seller» with the rating.
// 2) Payment request: the seller types what it is for and (optionally) the amount, gets a QR code / link the buyer scans
//    with the camera or pastes under Send. The buyer sees BEFORE paying: who the seller is (@name, verified by the node),
//    what is paid for, the amount, the rating; the receipt then carries «sale:<id>» (signed by the buyer's key).
// 3) After paying the buyer may rate (stars + a few words), once per payment: the node signs the rating with the buyer's key
//    and binds it to that receipt; every node checks the payment is real before it counts. The seller's profile shows the
//    average, the number of ratings, of different buyers and of deals.
// Words: Seller, Pay, Rate, never «transaction»; everything that leaves the device is public like a note on a payment.
// Loaded after nick.js, sendbyte.js, contacts.js, mychat.js and history.js: it wraps PAGES/AFTER of My profile, Receive, Send,
// Add contact, a contact's profile, and the invitation link handler (byte://pay/…).
(function () {
  Object.assign(I, {
    seller: '<path d="M4 9.5 5.6 4.8A1 1 0 0 1 6.5 4h11a1 1 0 0 1 .9.8L20 9.5"/><path d="M4 9.5h16v2a3 3 0 0 1-6 0 3 3 0 0 1-4 0 3 3 0 0 1-6 0z"/><path d="M6 14v6h12v-6"/><path d="M10 20v-4h4v4"/>',
    star: '<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9L12 16.9l-5.3 2.8 1.1-5.9-4.3-4.1 5.9-.8z"/>',
    scan: '<path d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"/><path d="M4 12h16"/>',
  });
  Object.assign(TITLES, { sellerreq: "Payment request", sellerme: "Seller mode" });
  const SL = (window.SL = { st: null, busy: false, pv: null, text: "", amount: 0, typed: "", fee: null, lookups: {}, poll: null });
  const api = async (path, d) => { const r = await meshRaw("/seller" + path, d); if (r && r.error) throw new Error(r.error); return r; };
  const who = () => Object.assign({ name: "Me", kind: "device" }, window.Profiles ? Profiles.active() : {});
  const ownWallet = () => ["device", "imported"].includes(who().kind);
  const plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
  const ago = (t) => { const d = Math.max(0, now() - t); return d < 60 ? "just now" : d < 3600 ? `${Math.floor(d / 60)} min ago` : d < 86400 ? `${Math.floor(d / 3600)} h ago` : new Date(t * 1000).toLocaleDateString(); };
  SL.load = async () => { try { SL.st = await api(""); } catch (e) { SL.st = null; } if (["myprofile", "sellerreq", "receive", "sellerme"].includes(S.page)) draw(true); };
  SL.on = () => !!(SL.st && SL.st.on);

  // ---- stars and the badge -------------------------------------------------------------------------------------------
  // rounded to whole stars for the picture, the exact average in digits next to it
  SL.stars = (n, size, pick) => `<span class="sl-stars ${pick ? "pick" : ""}" style="--s:${size || 14}px" aria-label="${n} of 5 stars">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= Math.round(n) ? "on" : ""}" ${pick ? `data-sl-star="${i}" role="button" aria-label="${i} star${i === 1 ? "" : "s"}"` : ""}>${ic("star")}</i>`).join("")}</span>`;
    const avg = (s) => Number(s.stars || 0).toFixed(1);   // «5.0», never a bare «5» (JSON drops the .0)
  SL.badge = (s) => (s && s.on ? `<span class="sl-badge">${ic("seller", "i")} Seller${s.ratings ? ` · ${avg(s)} ★ · ${plural(s.ratings, "rating")}` : " · no ratings yet"}</span>` : "");
  // the summary as buyers read it: the average big, who rated, the deals; then the latest ratings with their words
  SL.summaryHtml = (s, name, mine) => {
    if (!s) return `<div class="empty">Loading …</div>`;
    const head = s.ratings
      ? `<div class="sl-sum"><b class="sl-avg number">${avg(s)}</b>${SL.stars(s.stars, 20)}<small>${plural(s.ratings, "rating")} from ${plural(s.buyers, "buyer")} · ${plural(s.deals, "deal")}</small></div>`
      : `<div class="sl-sum"><b class="sl-avg number quiet">–</b>${SL.stars(0, 20)}<small>${mine ? "No ratings yet · the first buyer who pays you can rate" : `No ratings yet${s.deals ? ` · ${plural(s.deals, "deal")}` : ""}`}</small></div>`;
    const rows = (s.recent || []).map((r) => `<div class="sl-rating"><div>${SL.stars(r.stars, 12)}<small>${esc(ago(r.t))}${r.item ? ` · ${esc(r.item)}` : ""}</small></div>${r.text ? `<p>«${esc(r.text)}»</p>` : ""}</div>`).join("");
    const why = `<small class="sl-why">${ic("shield", "i")} Only who paid ${mine ? "you" : esc(name || "this seller")} can rate, once per payment · signed and checked by every device</small>`;
    return head + (rows ? `<div class="sl-ratings">${rows}</div>` : "") + why;
  };
  SL.lookup = async (key, d) => {   // cached per account / name for this page visit
    if (SL.lookups[key] !== undefined) return SL.lookups[key];
    SL.lookups[key] = null;
    try { SL.lookups[key] = await meshRaw("/seller/lookup", d, true); } catch (e) { SL.lookups[key] = { error: "no answer" }; }
    return SL.lookups[key];
  };

  // ---- My profile: the switch, then the request row and the own rating -----------------------------------------------
  const mpOld = PAGES.myprofile, mpAfterOld = AFTER.myprofile;
  PAGES.myprofile = function () {
    const html = mpOld.apply(this, arguments);
    if (!CT.s || CT.s.offline || !ownWallet()) return html;
    const on = SL.st ? SL.st.on : !!(CT.s.profile || {}).seller;
    const sw = `<div class="glass card hub-card"><div class="row hub-row sl-switch"><div class="tile ${on ? "" : "quiet"}">${ic("seller")}</div><div class="t"><b>Seller mode</b><small>${on ? "On · buyers see what they pay for and can rate you" : "Off · sell with a QR code and get rated by your buyers"}</small></div>${Hub.sw("sl-on", on, "Seller mode")}</div>
      ${on ? Hub.row("qr", "Payment request", "A QR code with what it is for and the amount", `data-sl-req="1" style="cursor:pointer"`) : ""}</div>`;
    const rating = on ? `<div class="glass card sl-card"><h2>${ic("star", "i")} Your rating</h2>${SL.summaryHtml(SL.st && SL.st.summary, "", true)}</div>` : "";
    // right under the @name card, before Backup / Restore (the account rows stay last)
    const i = html.indexOf('data-push="backup"'), at = i > 0 ? html.lastIndexOf('<div class="glass card', i) : -1;
    return at > 0 ? html.slice(0, at) + sw + rating + html.slice(at) : html + sw + rating;
  };
  AFTER.myprofile = function () {
    mpAfterOld && mpAfterOld.apply(this, arguments);
    if (!SL.st && ownWallet()) SL.load();
    const sw = $("#sl-on"); if (sw) sw.onclick = () => SL.toggle(!sw.classList.contains("on"));
    const rq = document.querySelector("[data-sl-req]"); if (rq) rq.onclick = () => go("sellerreq");
  };
  SL.toggle = async (on) => {
    if (SL.busy) return;
    SL.busy = true;
    try { SL.st = await api("", { on }); toast(on ? "Seller mode on · buyers see your rating and what they pay for" : "Seller mode off"); if (typeof CT !== "undefined" && CT.load) CT.load(); }
    catch (e) { toast(errText(e, "Did not work")); }
    SL.busy = false; draw(true);
  };

  // ---- page: Payment request (the seller side) ------------------------------------------------------------------------
  SL.req = { item: "", amount: "", made: null };
  const share = async (text, what) => {
    if (window.BYTEHost && window.BYTEHost.share) return window.BYTEHost.share(text);
    if (navigator.share) { try { await navigator.share({ title: "BYTE", text }); return; } catch (e) { if (e && e.name === "AbortError") return; } }
    try { await navigator.clipboard.writeText(text); toast(`Copied: ${what}`); } catch (e) { toast("Could not copy · long-press the text"); }
  };
  // «2.00 BYTE» for small amounts, «10 MB = 10,000,000.00 BYTE» from a thousand BYTE on (the short form alone hides the digits)
  const amountLine = (u) => (toBigUnits(u) >= toBigUnits(1000 * E.per) ? `${fmtAmount(u)} = ${fmtExact(u)}` : fmtExact(u));
  const paidLine = (r) => {
    if (!r.paid || !r.paid.length) return `${ic("clock", "i")} Not paid yet`;
    const p = r.paid[r.paid.length - 1];
    return `${ic("check", "i")} Paid${r.paid.length > 1 ? ` ${r.paid.length} times` : ""}${p.from ? ` · last by ${esc(p.from)}` : ""}${p.rated ? " · rated" : ""}`;
  };
  PAGES.sellerreq = () => {
    if (!ownWallet()) return `<div class="glass card"><div class="empty">A seller is a wallet with a key<small>${esc(who().name)} is view only.</small></div></div>`;
    if (!SL.st) return `<div class="glass card"><div class="empty">Loading …</div></div>`;
    if (!SL.st.on) return `<div class="glass card"><div class="empty">Seller mode is off<small>Turn it on in My profile to make payment requests.</small></div></div>`;
    const m = SL.req.made, max = SL.st.item_max || 80;
    const made = m ? `<div class="glass card sl-made">
        <div class="sl-qr" id="sl-qr"></div>
        <div class="sl-made-t"><b>${esc(m.item)}</b><small>${m.amount ? esc(amountLine(m.amount)) : "The buyer types the amount"}${SL.st.nick ? ` · ${esc(SL.st.nick)}` : ""}</small></div>
        <div class="sl-acts"><button class="chip" data-sl-copy>${ic("copy", "i")} Copy</button><button class="chip" data-sl-share>${ic("share_out", "i")} Share</button><button class="chip on" data-sl-new>${ic("plus", "i")} New request</button></div>
        <small class="sl-how">The buyer scans this with the camera or BYTE (Wallet › Send › paste the code). It works as often as you like: every payment is its own receipt. <span id="sl-paid">${paidLine(m)}</span></small></div>` : "";
    const form = m ? "" : `<div class="glass card"><h2>${ic("qr", "i")} What is it for?</h2>
        <input id="sl-item" class="field" maxlength="${max}" placeholder="e.g. Coffee, Haircut, Table 4" autocomplete="off" value="${esc(SL.req.item)}" aria-label="What is paid for">
        <div class="row" style="gap:8px;margin-top:10px"><input id="sl-amt" inputmode="decimal" autocomplete="off" placeholder="Amount in BYTE (empty = buyer types it)" style="flex:1;min-width:0" value="${esc(SL.req.amount)}" aria-label="Amount"></div>
        <small class="subline">${SL.st.nick ? `Buyers see ${esc(SL.st.nick)}, what it is for and the amount before they pay.` : "Choose a @name first (My profile): buyers see who they pay."}</small>
        <div class="center" style="margin-top:12px"><button class="round large" id="sl-make" aria-label="Create QR code" ${SL.busy ? "disabled" : ""}>${ic(SL.busy ? "load" : "qr")}</button><p>Create the QR code</p></div></div>`;
    const list = (SL.st.requests || []).filter((r) => !m || r.id !== m.id).slice(0, 20).map((r) => `<div class="row sl-req" data-sl-open="${esc(r.id)}"><div class="tile ${r.paid && r.paid.length ? "" : "quiet"}">${ic(r.paid && r.paid.length ? "check" : "qr")}</div><div class="t"><b>${esc(r.item)}</b><small>${r.amount ? fmtAmount(r.amount) : "buyer types the amount"} · ${paidLine(r)}</small></div>${ic("arrow")}</div>`).join("");
    return made + form + (list ? `<div class="glass card"><h2>Your requests</h2>${list}</div>` : "");
  };
  AFTER.sellerreq = () => {
    if (!SL.st) SL.load();
    const q = $("#sl-qr"), m = SL.req.made;
    if (q && m && window.qrSvg) q.innerHTML = window.qrSvg(m.link, 220);
    const it = $("#sl-item"), am = $("#sl-amt");
    if (it) it.oninput = () => { SL.req.item = it.value; };
    if (am) am.oninput = () => { SL.req.amount = am.value; };
    const mk = $("#sl-make"); if (mk) mk.onclick = SL.make;
    const on = (sel, fn) => document.querySelectorAll(sel).forEach((b) => (b.onclick = (e) => { e.preventDefault(); fn(b); }));
    on("[data-sl-copy]", () => share(m.link, "the payment code"));
    on("[data-sl-share]", () => share(`Pay me with BYTE: ${m.item}${m.amount ? ` · ${fmtAmount(m.amount)}` : ""}\n${m.link}`, "the payment code"));
    on("[data-sl-new]", () => { SL.req.made = null; draw(true); });
    on("[data-sl-open]", (b) => { SL.req.made = (SL.st.requests || []).find((r) => r.id === b.dataset.slOpen) || null; draw(true); });
    // while the QR is shown: the node says when it was paid (every 3 s, this page only)
    clearInterval(SL.poll); SL.poll = null;
    if (m) SL.poll = setInterval(async () => {
      if (S.page !== "sellerreq") { clearInterval(SL.poll); SL.poll = null; return; }
      try { SL.st = await api(""); } catch (e) { return; }
      const r = (SL.st.requests || []).find((x) => x.id === m.id); if (!r) return;
      const was = (m.paid || []).length; SL.req.made = r;
      const el = $("#sl-paid"); if (el) el.innerHTML = paidLine(r);
      if ((r.paid || []).length > was) { toast(`Paid · ${r.item}${r.paid[r.paid.length - 1].amount ? ` · ${fmtAmount(r.paid[r.paid.length - 1].amount)}` : ""}`); if (window.playReceipt) try { window.playReceipt(); } catch (e) { /* no sound here */ } }
    }, 3000);
  };
  SL.make = async () => {
    if (SL.busy) return;
    const item = (SL.req.item || "").trim();
    if (!item) return toast("Say what it is for first");
    let amount = "";
    if ((SL.req.amount || "").trim()) {
      const u = toUnits((SL.req.amount || "").trim().replace(/[,'\s]/g, ""));
      if (u === null || u === undefined || Number.isNaN(Number(u)) || !(BigInt(String(u).split(".")[0] || 0) > 0n)) return toast("Type the amount in BYTE, e.g. 2 or 0.50, or leave it empty");
      amount = String(u);
    }
    SL.busy = true; draw(true);
    try { const r = await api("/request", { item, amount }); SL.req.made = r; SL.req.item = ""; SL.req.amount = ""; SL.st = await api(""); }
    catch (e) { toast(errText(e, "Could not make the request")); }
    SL.busy = false; draw(true);
  };

  // ---- Receive: the way to a payment request ---------------------------------------------------------------------------
  const rcOld = PAGES.receive, rcAfterOld = AFTER.receive;
  if (rcOld) {
    PAGES.receive = function () {
      const html = rcOld.apply(this, arguments);
      if (!ownWallet() || !S.mesh) return html;
      const on = SL.st ? SL.st.on : false;
      const row = on ? Hub.row("qr", "Payment request", "A QR code with what it is for and the amount · buyers can rate you", `data-sl-req="1" style="cursor:pointer"`)
        : Hub.row("seller", "Sell with BYTE", "Turn on Seller mode in My profile: payment requests as QR codes, ratings from your buyers", `data-sl-me="1" style="cursor:pointer"`);
      return html + `<div class="glass card hub-card">${row}</div>`;
    };
    AFTER.receive = function () {
      rcAfterOld && rcAfterOld.apply(this, arguments);
      if (!SL.st && ownWallet()) SL.load();
      const rq = document.querySelector("[data-sl-req]"); if (rq) rq.onclick = () => go("sellerreq");
      const me = document.querySelector("[data-sl-me]"); if (me) me.onclick = () => go("myprofile");
    };
  }

  // ---- Send (task 0b79: @name + Find + Scan, hit rows shared with Add contact): a seller's code or a seller's hit opens the
  // pay sheet here; a plain @name code keeps the Send sheet of nick.js
  if (window.NK) {
    const isRequest = (t) => /^byte:\/\/pay\//i.test(String(t || "").trim()) && /[?&]sig=/.test(String(t || ""));
    // the hit rows: the badge under a seller's name, «Pay» (this sheet: item, rating, rate afterwards) instead of Send
    const hitsOld = NK.hitsHtml;
    if (hitsOld) NK.hitsHtml = function () {
      let html = hitsOld.apply(this, arguments);
      for (const h of NK.hits || []) {
        if (!h.seller || !h.seller.on || h.mine) continue;
        const name = esc(h.name), mark = `<b>${name}</b><small>`;
        if (!html.includes(mark)) continue;
        html = html.replace(mark, `<b>${name}</b> ${SL.badge(h.seller)}<small>`);
        const send = new RegExp('<button class="chip[^"]*" data-nk-send="' + name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + '"[^>]*>[^]*?</button>');   // a plain string, no template: \s would lose its backslash
        html = send.test(html) ? html.replace(send, `<button class="chip on" data-sl-pay="${name}" aria-label="Pay ${name}">${ic("seller", "i")} Pay</button>`)
          : html.replace(`<b>${name}</b> ${SL.badge(h.seller)}<small>`, `<b>${name}</b> ${SL.badge(h.seller)}<small>`);
      }
      return html;
    };
    const wireOld = NK.wireHits;
    if (wireOld) NK.wireHits = function () { wireOld.apply(this, arguments); document.querySelectorAll("[data-sl-pay]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); SL.pay(b.dataset.slPay); })); };
    // a scanned code with a signed request (item, amount) is a seller's: this sheet; a plain @name code stays with nick.js
    const scannedOld = NK.scanned;
    if (scannedOld) NK.scanned = function (t) { return isRequest(t) ? SL.pay(String(t).trim()) : scannedOld.apply(this, arguments); };
    // the same when the code is pasted into the name field
    const searchOld = NK.search;
    if (searchOld) NK.search = function () { const q = String(NK.q || "").trim(); return isRequest(q) ? SL.pay(q) : searchOld.apply(this, arguments); };
  }

  // ---- the invitation handler takes byte://pay/… too (Android: the camera opens the app with the link) ----------------------
  if (window.BYTEInvite && BYTEInvite.open) {
    const invOpen = BYTEInvite.open.bind(BYTEInvite);
    BYTEInvite.open = (uri) => { if (/^byte:\/\/pay\//i.test(String(uri))) { go("send"); setTimeout(() => SL.pay(String(uri)), 300); return; } return invOpen(uri); };
  }

  // ---- the pay sheet: who, what, how much, the rating, the fee; one tap = pay ---------------------------------------------
  const haveBig = () => (S.mesh && S.mesh.balance_text ? toBigUnits(S.mesh.balance_text) : toBigUnits((S.state || {}).balance || 0));
  const amountBig = () => toBigUnits(SL.amount || 0);
  const amountText = () => String(SL.amount || 0);
  const newRef = () => (window.newPayRef ? newPayRef() : "app-" + Math.random().toString(16).slice(2));
  SL.pay = async (text) => {
    const t = String(text || "").trim();
    if (!t) return toast("Paste the payment code or type the @name first");
    SL.text = t; SL.pv = null; SL.fee = null; SL.amount = 0; SL.typed = "";
    SL.close(); const el = document.createElement("div"); el.id = "sl-sheet"; el.className = "sb-sheet"; el.onclick = (e) => { if (e.target === el) SL.close(); };
    document.body.appendChild(el); SL.paint();
    let pv;
    try { pv = await meshRaw("/seller/preview", { text: t }); } catch (e) { pv = null; }
    if (!$("#sl-sheet")) return;
    if (!pv) pv = { error: "The BYTE node of this device does not answer" };
    SL.pv = pv;
    if (pv.request && pv.request.amount) SL.amount = pv.request.amount;
    else if (pv.amount) SL.amount = pv.amount;
    SL.paint();
    if (pv.device && !pv.error) { SL.fee = await SL.routeFee(pv.device); SL.paint(); }
  };
  SL.routeFee = async (node) => {
    const r = await meshRaw("/routes", { area: "send", target: { type: "payment", node }, bytes: 3000 }).catch(() => null);
    if (!r || r.error) return { none: true, text: "The BYTE node of this device does not answer" };
    if (!r.chosen) return { none: true, text: (r.privacy && r.privacy.short) || r.note || "No route to the seller right now" };
    const hops = r.chosen.hops || [], relays = Math.max(0, hops.length - 1);
    return { cost: Number(r.chosen.cost) || 0, relays, text: relays && r.chosen.cost ? `Fee ${fmtByte(r.chosen.cost)} · ${plural(relays, "relay")}` : "Free · directly connected" };
  };
  SL.sheetHtml = () => {
    const pv = SL.pv, f = SL.fee;
    const head = (sub) => `<div class="sb-head"><span class="round glassy sb-to">${ic("seller")}</span><div class="t"><b>Pay a seller</b><small>${sub}</small></div><button class="round glassy small-round" id="sl-close" aria-label="Close">${ic("close")}</button></div>`;
    if (!pv) return `<div class="glass card sb-card sl-pay" role="dialog" aria-label="Pay a seller">${head("Checking the code …")}<div class="sb-body"><div class="empty">Checking the code …</div></div></div>`;
    if (pv.error && !pv.account) return `<div class="glass card sb-card sl-pay" role="dialog" aria-label="Pay a seller">${head("Cannot pay")}<div class="sb-body"><div class="row"><div class="tile warn">${ic("clock")}</div><div class="t"><b>${esc(pv.error)}</b><small>Nothing was paid.</small></div></div></div></div>`;
    const s = pv.seller || {}, name = pv.name || `account ${String(pv.account || "").slice(0, 8)}…`;
    const fixed = !!(pv.request && pv.request.amount), a = SL.amount || 0, big = amountBig(), over = big > haveBig();
    const can = big > 0n && !over && !pv.error && f && !f.none && !SL.busy;
    const badge = s.on ? SL.badge(s) : `<span class="sl-badge off">${ic("person", "i")} Not a seller · a plain payment</span>`;
    const item = pv.request ? `<div class="row sl-item"><div class="tile">${ic("qr")}</div><div class="t"><b>${esc(pv.request.item)}</b><small>What you pay for · signed by ${esc(name)}</small></div></div>` : "";
    const rating = s.on ? `<div class="sl-pay-rating">${s.ratings ? `${SL.stars(s.stars, 14)} <b>${avg(s)}</b> · ${plural(s.ratings, "rating")} from ${plural(s.buyers, "buyer")} · ${plural(s.deals, "deal")}` : "No ratings yet · you can be the first to rate"}</div>` : "";
    const amount = fixed ? `<div class="large-amount number ${typeof amountSize === "function" ? amountSize(a) : ""}">${fmtIn(a)}<small>${esc(fmtExact(a))} · you have ${fmtShort((S.state || {}).balance || 0)}</small></div>`
      : `<div class="large-amount number ${typeof amountSize === "function" ? amountSize(a) : ""}" id="sl-amount">${fmtIn(a)}<small>type the amount · you have ${fmtShort((S.state || {}).balance || 0)}</small></div>
         <div class="chips full">${[10, 100, 1000].map((x) => x * E.per).map((x) => `<button class="chip ${a === x ? "on" : ""}" data-sl-b="${x}">${fmt(x)}</button>`).join("")}</div>
         <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, ".", 0, "⌫"].map((k) => `<button class="key" data-sl-t="${k}">${k}</button>`).join("")}</div>`;
    const fee = `<div class="row sb-fee"><div class="tile ${f && !f.none ? "" : "quiet"}">${ic(f && !f.none ? "check" : "clock")}</div><div class="t"><b>${f ? esc(f.text) : "Checking the route …"}</b><small>${pv.error ? esc(pv.error) : over ? "That is more than you have" : f && !f.none ? `${esc(name)} receives ${fmt(a)}${f.relays ? "; the fee goes to the relays on the way" : ""}. You can rate afterwards.` : "Nothing is paid until the route is there"}</small></div></div>`;
    return `<div class="glass card sb-card sl-pay" role="dialog" aria-label="Pay ${esc(name)}">${head(`to ${esc(name)}${pv.online === false ? " · not in reach" : ""}`)}<div class="sb-body">
      <div class="sl-who">${badge}</div>${item}${rating}${amount}${fee}
      <div class="center"><button class="round large" id="sl-go" ${can ? "" : 'style="opacity:.45"'} ${SL.busy ? "disabled" : ""} aria-label="Confirm pay">${ic(SL.busy ? "load" : "fingerprint")}</button><p>${(S.device || {}).fingerprint ? "Place your finger = pay" : "Tap = pay"}</p></div></div></div>`;
  };
  SL.paint = () => {
    const el = $("#sl-sheet"); if (!el) return;
    const body0 = el.querySelector(".sb-body"), top = body0 ? body0.scrollTop : 0;
    el.innerHTML = SL.sheetHtml();
    const body = el.querySelector(".sb-body"); if (body && top) body.scrollTop = top;
    const c = $("#sl-close"); if (c) c.onclick = SL.close;
    el.querySelectorAll("[data-sl-b]").forEach((b) => (b.onclick = () => { SL.amount = +b.dataset.slB; SL.typed = String(Math.floor(SL.amount / E.per)); SL.paint(); }));
    el.querySelectorAll("[data-sl-t]").forEach((b) => (b.onclick = () => {
      let v = SL.typed || ""; const t = b.dataset.slT;
      if (t === "⌫") v = v.slice(0, -1); else if (t === ".") { if (!v.includes(".")) v = (v || "0") + "."; } else if (!/\.\d{2}$/.test(v) && v.replace(".", "").length < 13) v = (v === "0" ? "" : v) + t;
      SL.typed = v; const u = toUnits(v); SL.amount = typeof u === "string" ? Number(u) : u; SL.paint();
    }));
    const g = $("#sl-go"); if (g) g.onclick = SL.send;
  };
  SL.close = () => { const el = $("#sl-sheet"); if (el) el.remove(); };
  SL.send = async () => {
    const pv = SL.pv; if (!pv || SL.busy || pv.error) return;
    const big = amountBig();
    if (!(big > 0n)) return toast("Choose an amount first");
    if (big > haveBig()) return toast("That is more than you have");
    if (!SL.fee || SL.fee.none) return toast(SL.fee ? SL.fee.text : "Checking the route …");
    SL.busy = true; SL.paint();
    const name = pv.name || "the seller", a = amountText(), ref = newRef();
    const ok = await Core.confirmFingerprint(`Pay ${fmt(a)} to ${name}${pv.request ? ` for ${pv.request.item}` : ""}`);
    if (ok === false) { SL.busy = false; SL.paint(); return toast("Not confirmed"); }
    const body = { to: pv.device, amount: a, gift: true, ref, ...(pv.request ? { request: pv.request.link } : {}) };
    const r = window.payWithRef ? await payWithRef(body) : await meshRaw("/pay", body).then((x) => (x && !x.error ? { ok: true, state: (x.stat || {}).state, rid: (x.stat || {}).rid, cost: Number((x.stat || {}).cost) || 0 } : { ok: false, text: (x && x.error) || "no answer" })).catch((e) => ({ ok: false, text: errText(e) }));
    SL.busy = false;
    if (!r.ok) { SL.paint(); return toast(r.lost ? "No answer from the BYTE node · nothing is booked here; check History before you pay again" : r.text || `${name} is not reachable right now`); }
    SL.close();
    const secure = window.PayState ? PayState.isSecure(r.state) : r.state === "secure";
    toast(secure ? `Paid · ${fmt(a)} to ${name}${r.cost ? ` · fee ${fmtByte(r.cost)}` : ""}` : `Paid as offline payment · ${name} can use it after an online check`);
    await refresh().catch(() => {});
    if ((pv.seller || {}).on && r.rid) SL.rateSheet(r.rid, name, pv.request ? pv.request.item : "");
  };

  // ---- the rating sheet: stars, a few words, once per payment --------------------------------------------------------------
  SL.rate = { rid: "", name: "", item: "", stars: 0, text: "", busy: false };
  SL.rateSheet = (rid, name, item) => {
    SL.rate = { rid, name: name || "the seller", item: item || "", stars: 0, text: "", busy: false };
    SL.close(); const el = document.createElement("div"); el.id = "sl-sheet"; el.className = "sb-sheet"; el.onclick = (e) => { if (e.target === el) SL.close(); };
    document.body.appendChild(el); SL.paintRate();
  };
  SL.paintRate = () => {
    const el = $("#sl-sheet"); if (!el) return;
    const r = SL.rate, words = ["", "Poor", "Fair", "Good", "Very good", "Excellent"];
    el.innerHTML = `<div class="glass card sb-card sl-ratecard" role="dialog" aria-label="Rate ${esc(r.name)}">
      <div class="sb-head"><span class="round glassy sb-to">${ic("star")}</span><div class="t"><b>Rate ${esc(r.name)}</b><small>${r.item ? `${esc(r.item)} · ` : ""}how was it?</small></div><button class="round glassy small-round" id="sl-close" aria-label="Close">${ic("close")}</button></div>
      <div class="sb-body"><div class="center sl-pick">${SL.stars(r.stars, 34, true)}<p class="sl-word">${r.stars ? words[r.stars] : "Tap the stars"}</p></div>
        <textarea id="sl-words" class="sl-words" rows="2" maxlength="140" placeholder="A few words (optional, public)">${esc(r.text)}</textarea>
        <small class="sl-why">${ic("shield", "i")} Your rating is signed with your key and bound to this payment: only real buyers can rate, once per payment. Everyone can read it.</small>
        <div class="sl-acts" style="margin-top:12px"><button class="chip" id="sl-later">Later</button><button class="chip on" id="sl-rate-go" ${r.stars && !r.busy ? "" : "disabled"}>${ic(r.busy ? "load" : "check", "i")} Send rating</button></div></div></div>`;
    $("#sl-close").onclick = SL.close; $("#sl-later").onclick = () => { SL.close(); toast("You can rate later from History"); };
    el.querySelectorAll("[data-sl-star]").forEach((s) => (s.onclick = () => { SL.rate.stars = +s.dataset.slStar; SL.rate.text = ($("#sl-words") || {}).value || ""; SL.paintRate(); }));
    const w = $("#sl-words"); if (w) w.oninput = () => { SL.rate.text = w.value; };
    $("#sl-rate-go").onclick = async () => {
      if (SL.rate.busy || !SL.rate.stars) return;
      SL.rate.busy = true; SL.paintRate();
      try { const res = await api("/rate", { rid: SL.rate.rid, stars: SL.rate.stars, text: SL.rate.text }); SL.close(); toast(`Thanks · ${SL.rate.name} now has ${avg(res.summary)} ★ from ${plural(res.summary.ratings, "rating")}`); SL.lookups = {}; await refresh().catch(() => {}); draw(true); }
      catch (e) { SL.rate.busy = false; SL.paintRate(); toast(errText(e, "Could not send the rating")); }
    };
  };

  // ---- a contact's profile: the seller card when the contact is a seller ---------------------------------------------------------
  const cpOld = PAGES.cprofile, cpAfterOld = AFTER.cprofile;
  if (cpOld) {
    PAGES.cprofile = function () {
      const html = cpOld.apply(this, arguments);
      const c = typeof CT !== "undefined" ? CT.find((S.opt || {}).id) : null;
      if (!c || !c.nick) return html;
      const s = SL.lookups["n:" + c.nick];
      if (s === undefined) { SL.lookup("n:" + c.nick, { name: c.nick }).then(() => { if (S.page === "cprofile") draw(true); }); return html; }
      if (!s || s.error || !s.on) return html;
      return html + `<div class="glass card sl-card"><h2>${ic("seller", "i")} Seller</h2>${SL.summaryHtml(s, c.nick)}<div class="center" style="margin-top:10px"><button class="chip on" data-sl-pay="${esc(c.nick)}">${ic("seller", "i")} Pay ${esc(c.nick)}</button></div></div>`;
    };
    AFTER.cprofile = function () {
      cpAfterOld && cpAfterOld.apply(this, arguments);
      document.querySelectorAll("[data-sl-pay]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); SL.pay(b.dataset.slPay); }));
    };
  }

  // ---- History: «Rate» on a payment to a seller (ui/history.js renders the button, this binds it) --------------------------------
  const hsAfterOld = AFTER.history;
  AFTER.history = function () {
    hsAfterOld && hsAfterOld.apply(this, arguments);
    document.querySelectorAll("[data-sl-rate]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); e.stopPropagation(); SL.rateSheet(b.dataset.slRate, b.dataset.slName, b.dataset.slItem); }));
  };
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#sl-sheet")) { e.stopPropagation(); SL.close(); } }, true);
  if (ownWallet() && S.mesh) SL.load();
})();
