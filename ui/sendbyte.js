// BYTE app · Send BYTE to a contact (owner 12.12. 09:49): one round button where Call and Chat are, a glass sheet with the amount
// (chips + keypad, no typing of addresses: the contact is the recipient), the fee of the route shown before, confirm, and the
// receipt appears in the chat with that contact. Words: send / receive, never pay or gift. Uses the open profile's wallet (the node
// of this device runs with its keys) and the node's own send (MeshNode.pay); the fee logic stays in the node. Since 0.197 (owner
// 1.1.2027 19:12, task 0d96, byte-mesh pricing «price:fee»): the recipient gets 100 %, every relay on the way gets only its fee, a
// percentage OF THE AMOUNT (1 % of 1000 = 10 per relay), the sender pays it on top; so the quote (POST /api/pay/quote) carries the
// amount and is asked again when the amount changes. A network before 0.197: a payment is a small packet and counts as one byte per
// relay (pricing.PAY_UNITS, owner 12.12. 09:55), about one BYTE per relay whatever the amount. Direct = free in both («Free when directly connected»).
// API for other pages (the chat header, task 916c): SendByte.open({ name, node, adr }) and SendByte.button(contact).
(function () {
  if (!I.close) I.close = '<path d="M6 6l12 12M18 6 6 18"/>';
  if (!I.sendbyte) I.sendbyte = '<path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 15v3a3 3 0 0 0 3 3h8a3 3 0 0 0 3-3v-3"/>';
  const SB = { who: null, amount: 0, exact: null, typed: "", fee: null, busy: false };   // amount in units (1 BYTE = 100), typed = the keys in BYTE
  const has = () => ((S.state || {}).balance || 0);
  // the exact numbers as BigInt (wallet audit 22.12.2026, task eedf: a balance above 2^53 lost digits as a Number): the node's
  // balance_text when there is one, else the number; `exact` holds the digit string of «All» and goes to the node as it is
  const haveBig = () => (S.mesh && S.mesh.balance_text ? toBigUnits(S.mesh.balance_text) : toBigUnits(has()));
  const amountBig = () => (SB.exact ? BigInt(SB.exact) : toBigUnits(Number.isFinite(SB.amount) ? SB.amount : 0));
  const amountText = () => (SB.exact || String(Math.floor(Number.isFinite(SB.amount) ? SB.amount : 0)));
  const newRef = () => { const b = new Uint8Array(12); if (window.crypto && crypto.getRandomValues) crypto.getRandomValues(b); else for (let i = 0; i < b.length; i++) b[i] = Math.floor(Math.random() * 256); return "app-" + [...b].map((x) => x.toString(16).padStart(2, "0")).join(""); };
  const fmtFee = (c) => fmtByte(c);   // the node says the relay cost in BYTE (float): two decimals, 1.01 stays 1.01
  // quote-based (node 0.197, POST /api/pay/quote, task c7cd): the fee is a guaranteed MAXIMUM («Fee up to 2.02 · 2 relays»), the
  // relays are drawn at random and what it really cost shows in History; 0 relays = direct = free, for everyone
  const relWord = (n) => `${n} relay${n === 1 ? "" : "s"}`;
  const feeText = (f) => (f === null ? "Checking the route …" : f.none ? f.text : f.quote ? (!f.relays ? (f.own ? "Free · your own device, direct" : "Free · direct") : `Fee up to ${fmtFee(f.cost)} · ${relWord(f.relays)}`)
    : !f.relays || !f.cost ? "Free · directly connected" : `Fee ${fmtFee(f.cost)} · ${relWord(f.relays)}`);
  // the level of the route as a small coloured dot (ui/privacy.js): by the number of relays, the same for every device
  const feeDot = (f) => (!f || f.none || typeof PV === "undefined" ? "" : f.pv ? PV.dotOf(f.pv) : PV.dotN(f.relays || 0));
  const FREE_HINT = "Free when directly connected";
  const FIRST_HINT = "The first send can cost more if the recipient still lacks your history";
  // Two classes of a payment (owner 14.12. 18:14): «Secure» = checked online by the recipient (K witnesses) or a real chip;
  // everything else is an «Offline payment» (unconfirmed): it never counts as balance until it is secure.
  // A payment WITHOUT a class (older rows, an older node) is neither: grey «Not checked», never the green shield (task eedf).
  const PayState = {
    SECURE: "secure", OFFLINE: "offline", UNKNOWN: "unknown",
    isSecure: (s) => s === "secure",
    isUnknown: (s) => !s || s === "unknown",
    badge(s, short) {
      if (this.isSecure(s)) return `<span class="pay-state secure" title="Checked online by the recipient, or paid with a real chip">${ic("shield")}Secure</span>`;
      if (this.isUnknown(s)) return `<span class="pay-state unknown" title="No online check recorded for this payment">${ic("clock")}${short ? "Not checked" : "Not checked · no online check recorded"}</span>`;
      return `<span class="pay-state offline" title="Not confirmed yet: counts only after an online check">${ic("clock")}${short ? "Offline" : "Offline payment · unconfirmed"}</span>`;
    },
    // this device's own view: no online check possible right now
    offlineHere: () => !((S.mesh || {}).online),
    async check(rid) {   // ask the recipient whether an offline payment of mine is secure now (over the normal route)
      const r = await meshRaw("/pay_check", { id: rid }).catch(() => null);
      if (!r || r.error) return toast((r && r.error) || "Could not ask the recipient");
      toast(r.state === "secure" ? "Secure now: the recipient checked it online" : r.recipient === "offline" ? "Still an offline payment: the recipient is not online yet" : r.note || "Not confirmed yet");
      await refresh(); draw();
    },
  };
  window.PayState = PayState;
  const chatKey = (w) => w.adr || w.node;
  const cost = () => (SB.fee && !SB.fee.none ? toUnits(SB.fee.cost) : 0);   // units; the sender pays the relays on top

  // The fee of the route the node picks with the Relays setting (Settings > Privacy). When that number of relays is not to be
  // had (owner 14.12. 10:49: «Only 1 relay available, you set 3» instead of «not enough balance»), it says so in
  // plain words and offers the route with the most relays there are (`alt`): one tap sends over it.
  // The sender picks the number of relays (owner 1.1.2027 18:37): the node names, per number, whether it is possible right now and
  // the highest fee it can cost (the n most expensive eligible relays; the draw itself is blind to the price). Default: an own device
  // direct (free), everyone else the Relays setting. The send goes with {relays, max_fee}: the node refuses a chain above the cap
  // before anything is booked. An older node without /pay/quote: the route preview as before (feeRoutes).
  function pickOf(q, want) {
    const by = {}; for (const o of q.options || []) by[o.relays] = o;
    const ok = (n) => by[n] && by[n].possible;
    let n = want; if (!ok(n)) { n = null; for (let i = want - 1; i >= 0 && n === null; i--) if (ok(i)) n = i; for (let i = want + 1; i <= 5 && n === null; i++) if (ok(i)) n = i; }
    return n === null ? null : by[n];
  }
  function feeOf(q, o) {
    return { quote: true, q, relays: o.relays, cost: Number(o.max_fee_byte) || 0, max_units: o.max_fee, own: !!q.own, internet: !!o.internet,
             pv: { relays: o.relays, level: o.level }, picked: true };
  }
  async function fee(node, want) {
    // the amount goes along (price:fee: the fee is a percentage of it); `want` = the number of relays picked before, kept
    const q = await meshRaw("/pay/quote", Object.assign({ to: node }, amountBig() > 0n ? { amount: amountText() } : {})).catch(() => null);
    if (q && !q.error && Array.isArray(q.options)) {
      const o = pickOf(q, Number.isInteger(want) ? want : Number.isInteger(q.default) ? q.default : 3);
      if (!o) {   // nothing reaches this contact right now, neither direct nor over relays
        const who = (SB.who && SB.who.name) || "This contact";
        return { none: true, unreachable: true, q, text: `${who} is not in reach right now` };
      }
      return feeOf(q, o);
    }
    return feeRoutes(node);
  }
  async function feeRoutes(node) {
    const r = await meshRaw("/routes", { area: "send", target: { type: "payment", node }, bytes: 3000 }).catch(() => null);
    if (!r || r.error) return { none: true, text: "The BYTE node of this device does not answer" };
    if (!r.chosen && typeof PV !== "undefined" && PV.tooFew(r.privacy)) {
      // owner 14.12. 18:19: fewer relays reachable than set -> never a silent block: the short note, the level of what is
      // possible, ONE tap «Continue with X» (the payment goes once with relays=X, the setting stays) or «Wait»
      const pv = r.privacy, opts = PV.options(pv);
      if (!opts.length) return { none: true, text: pv.short || r.note || "No route to this contact right now", pv };
      // every reachable number of relays is its own choice (fee of each route asked from the node), best first
      const alts = [];
      for (const o of opts) {
        const r2 = await meshRaw("/routes", { area: "send", target: { type: "payment", node }, bytes: 3000, relays: o.relays }).catch(() => null);
        const c2 = r2 && r2.chosen;
        alts.push({ relays: o.relays, override: o.relays, cost: c2 ? Number(c2.cost) || 0 : 0, pv: (r2 && r2.privacy) || null, color: o.color,
                    label: o.relays ? `Send with ${o.relays} relay${o.relays === 1 ? "" : "s"}` : "Send directly" });
      }
      const words = PV.fewText ? PV.fewText(pv, SB.who && SB.who.name) : null;   // plain words (task c716)
      return { none: true, text: words ? words.title : pv.short || `Only ${opts[0].relays} of ${pv.set} relays reachable right now`, why: words && words.why, pv, alt: alts[0], alts };
    }
    if (!r.chosen) {
      const set = (r.privacy && r.privacy.relays) || 0, list = (r.list || []).filter((c) => (c.hops || []).length);
      if (list.length) {
        const rel = (c) => c.hops.length - 1;
        const best = list.filter((c) => rel(c) <= Math.max(set, 0)).sort((a, b) => (rel(b) - rel(a)) || (a.cost - b.cost))[0]
          || list.sort((a, b) => (rel(a) - rel(b)) || (a.cost - b.cost))[0];
        const n = rel(best), word = (k) => `${k} relay${k === 1 ? "" : "s"}`;
        return { none: true, text: n ? `Only ${word(n)} available, you set ${set}` : `No relay available, you set ${set}`,
          alt: { hops: best.hops, cost: Number(best.cost) || 0, relays: n, label: n ? `Send with ${word(n)}` : "Send directly" } };
      }
      // the node's bare «No destination for this request.» (routes_for) means: this contact is in no route the node knows
      // (not in reach, not behind a gateway); say it in the contact's name (task 909d, T18)
      const who = (SB.who && SB.who.name) || "This contact";
      return { none: true, unreachable: true, text: !r.note || /no destination|no route/i.test(r.note) ? `${who} is not in reach right now` : r.note };
    }
    const hops = r.chosen.hops || [];
    return { cost: Number(r.chosen.cost) || 0, relays: Math.max(0, hops.length - 1), hops, pv: r.privacy || null };
  }

  // price:fee: the fee grows with the amount, so the quote is asked again a moment after the amount changed (the picked number of
  // relays stays); a network before 0.197 prices every payment the same and is not asked again
  let requoteTimer = null;
  function requote() {
    const f = SB.fee;
    if (!f || !f.quote || f.q.rule !== "fee") return;
    clearTimeout(requoteTimer);
    requoteTimer = setTimeout(async () => {
      const node = SB.who && SB.who.node, want = SB.fee && SB.fee.quote ? SB.fee.relays : undefined;
      if (!node) return;
      const nf = await fee(node, want);
      if (SB.who && SB.who.node === node && nf && nf.quote) { SB.fee = nf; paint(); }
    }, 250);
  }
  function sheet() {
    const w = SB.who, a = SB.amount, f = SB.fee, big = amountBig(), over = big + toBigUnits(cost()) > haveBig(), tooMuch = big > haveBig();
    const can = big > 0n && !over && f && !f.none && !SB.busy;
    // the line under the fee: with a route the recipient's share and the balance check; without a route only why nothing
    // goes out (the balance line next to «not in reach» confused: two problems in one breath, task 909d, T18)
    const under = f && f.none ? (f.alt ? `${f.why ? esc(f.why) + " " : ""}Pick a way below, or wait` : f.unreachable ? `Nothing is sent until ${esc(w.name)} is connected to you or to the network` : "Nothing is sent right now")
      : over ? (tooMuch ? "That is more than you have" : "With the fee that is more than you have")
      : f && f.quote ? (f.relays ? `${esc(w.name)} receives ${fmt(a)} in full. At most ${fmtFee(f.cost)} goes to the ${relWord(f.relays)} on the way${f.q && f.q.rule === "fee" ? " (their fee, a share of the amount)" : ""}; what it really cost shows in History.`
        : f.own ? `${esc(w.name)} receives ${fmt(a)}. Your own device: direct and free.`
        : `${esc(w.name)} receives ${fmt(a)}. Direct and free: ${esc(w.name)}'s device sees yours${f.internet ? " and your internet address" : ""}.`)
      : f ? (f.relays && f.cost ? `${esc(w.name)} receives ${fmt(a)}; the fee goes to the relays on the way. ${FREE_HINT}. ${FIRST_HINT}.` : `${esc(w.name)} receives ${fmt(a)}. ${FREE_HINT}.`) : FREE_HINT;
    // head and X stay put, the rest scrolls inside the card: on a 360x740 / 360x640 phone the card was taller than the screen,
    // the head and the X sat above it and there was no way back (task 909d, T2)
    return `<div class="glass card sb-card" role="dialog" aria-label="Send ${E.name}">
      <div class="sb-head"><span class="round glassy sb-to">${ic("person")}</span><div class="t"><b>Send ${E.name}</b><small>to ${esc(w.name)}</small></div>
        <button class="round glassy small-round" id="sb-close" aria-label="Close">${ic("close")}</button></div>
      <div class="sb-body">
      <div class="large-amount number ${typeof amountSize === "function" ? amountSize(a) : ""}" id="sb-amount">${window.fmtTyped ? `${fmtTyped(a).big.replace(/ BYTE$/, "")}<span class="sb-unit" style="font-size:.42em"> BYTE</span>` : typeof fmtIn === "function" ? fmtIn(a) : fmt(a)}<small title="${esc(fmtExact(has()))}">${window.fmtTyped && fmtTyped(a).equal ? `<b class="sb-equal">${fmtTyped(a).equal}</b> · ` : ""}you have ${fmtShort(has())}</small></div>
      <div class="chips full">${[10, 100, 1000].map((x) => x * E.per).map((x) => `<button class="chip ${a === x ? "on" : ""}" data-sb-b="${x}">${fmt(x)}</button>`).join("")}<button class="chip ${SB.exact ? "on" : ""}" data-sb-b="all">All</button></div>
      <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, ".", 0, "⌫"].map((t) => `<button class="key" data-sb-t="${t}">${t}</button>`).join("")}</div>
      ${PayState.offlineHere() ? `<div class="row sb-warn"><div class="tile warn">${ic("clock")}</div><div class="t"><b>Offline payment</b><small>No online check right now. ${esc(w.name)} gets this as an offline payment: not usable until it is checked online.</small></div></div>` : ""}
      <div class="row sb-fee"><div class="tile ${f && !f.none ? "" : "quiet"}">${ic(f && !f.none ? "check" : "clock")}</div><div class="t"><b>${feeDot(f)}${esc(feeText(f))}</b><small>${under}</small></div></div>
      ${f && f.quote ? `<div class="chips full sb-relays" role="radiogroup" aria-label="Relays">${(f.q.options || []).filter((o) => o.possible || o.relays <= 3).map((o) => `<button class="chip ${o.relays === f.relays ? "on" : ""}" data-sb-rel="${o.relays}" role="radio" aria-checked="${o.relays === f.relays}" ${o.possible ? "" : 'disabled style="opacity:.45"'} title="${esc(o.possible ? (o.relays ? `At most ${fmtFee(o.max_fee_byte)} in fees` : "No fee") : o.note || "Not available right now")}"><b>${typeof PV !== "undefined" ? PV.dotN(o.relays) : ""}${o.relays ? relWord(o.relays) : "Direct"}</b><small>${!o.possible ? "not now" : o.relays ? `up to ${fmtFee(o.max_fee_byte)}` : "free"}</small></button>`).join("")}</div>` : ""}
      ${f && f.none && f.alt ? `<div class="center sb-alt sb-alts">${(f.alts || [f.alt]).map((o, i) => `<button class="chip ${i === 0 ? "on" : ""}" ${i === 0 ? 'id="sb-alt"' : ""} data-sb-alt="${i}">${o.color && typeof PV !== "undefined" ? PV.dot(o.color) : ic("check", "i")} ${esc(o.label)}</button>`).join("")}${f.alt.override !== undefined ? `<button class="chip" id="sb-wait">${ic("clock", "i")} Wait</button>` : ""}</div>` : ""}
      <div class="center"><button class="round large" id="sb-go" ${can ? "" : 'style="opacity:.45"'} ${SB.busy ? "disabled" : ""} aria-label="Confirm send">${ic(SB.busy ? "load" : "fingerprint")}</button><p>${(S.device || {}).fingerprint ? "Place your finger = send" : "Tap = send"}</p></div>
      ${window.ByteFile ? `<div class="center sb-file"><button class="chip" id="sb-file" ${big > 0n && !tooMuch && !SB.busy ? "" : 'style="opacity:.45"'}>${ic(I.bf_file ? "bf_file" : "sendbyte", "i")} No network? Save to a file</button><small class="sb-file-why">For a USB stick or memory card · ${esc(w.name)} opens it later</small></div>` : ""}</div></div>`;
  }
  function paint() {
    const el = $("#sb-sheet"); if (!el) return;
    const body0 = el.querySelector(".sb-body"), top = body0 ? body0.scrollTop : 0;   // a key tap must not jump back to the top
    el.innerHTML = sheet();
    const body = el.querySelector(".sb-body"); if (body && top) body.scrollTop = top;
    $("#sb-close").onclick = close;
    el.querySelectorAll("[data-sb-b]").forEach((b) => (b.onclick = () => {
      if (b.dataset.sbB === "all") {   // exact, in BigInt: the balance minus the fee, never more than there is (task eedf)
        const all = haveBig() - toBigUnits(cost()); SB.exact = (all > 0n ? all : 0n).toString(); SB.amount = Number(SB.exact);
      } else { SB.exact = null; SB.amount = +b.dataset.sbB; }
      SB.typed = String(Math.floor(SB.amount / E.per));   // the keys continue from the whole BYTE of the chip («100» + «5» = 1005)
      paint(); requote();
    }));
    el.querySelectorAll("[data-sb-t]").forEach((b) => (b.onclick = () => {
      let v = SB.typed || "";   // the keys type BYTE with up to two decimals (0.36); SB.amount holds the units
      const t = b.dataset.sbT;
      if (t === "⌫") v = v.slice(0, -1);
      else if (t === ".") { if (!v.includes(".")) v = (v || "0") + "."; }
      else if (!/\.\d{2}$/.test(v) && v.replace(".", "").length < 13) v = (v === "0" ? "" : v) + t;
      SB.typed = v; const u = toUnits(v);   // a digit string above 2^53 (task 44bc): exact goes to the node as it is
      if (typeof u === "string") { SB.exact = u; SB.amount = Number(u); } else { SB.exact = null; SB.amount = u; }
      paint(); requote();
    }));
    $("#sb-go").onclick = send;
    const file = $("#sb-file");   // the way «USB stick» (ui/offline.js): the same payment as a sealed file, no network needed
    if (file) file.onclick = () => { if (!(amountBig() > 0n)) return toast("Choose an amount first"); if (amountBig() > haveBig()) return toast("That is more than you have"); ByteFile.savePayment(SB.who, amountText(), close); };
    el.querySelectorAll("[data-sb-rel]").forEach((b) => (b.onclick = () => {   // the sender picks the relays (quote-based)
      const f = SB.fee; if (!f || !f.quote) return;
      const o = (f.q.options || []).find((x) => x.relays === +b.dataset.sbRel); if (!o || !o.possible) return;
      SB.fee = feeOf(f.q, o); paint();
    }));
    el.querySelectorAll("[data-sb-alt]").forEach((b) => (b.onclick = () => {
      const f = (SB.fee.alts || [SB.fee.alt])[+b.dataset.sbAlt]; if (!f) return;
      SB.fee = { cost: f.cost, relays: f.relays, hops: f.hops, override: f.override, pv: f.pv, picked: true }; paint();
    }));
    const wait = $("#sb-wait");
    if (wait) wait.onclick = () => { close(); toast("Waiting · send again when more devices are in reach"); };
  }
  function close() { const el = $("#sb-sheet"); if (el) el.remove(); SB.who = null; SB.typed = ""; SB.exact = null; }

  // One send = one `ref` (random, made here). The node is idempotent on it: the same ref asked again answers with the
  // payment made before (stat.repeat) instead of a second one. So a lost answer (timeout, broken link to the node) is
  // retried with the SAME ref; an answer with an error means nothing was booked, and the app says so. The old guess
  // «balance fell by the amount, so it went out» is gone: above 2^53 it compared rounded numbers and booked twice (task eedf).
  const PAY_WAITS = [1500, 3000, 6000];   // between the retries after a lost answer
  const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
  async function payWithRef(body) {
    let last = "The BYTE node of this device does not answer";
    for (let i = 0; i <= PAY_WAITS.length; i++) {
      let x;
      try { x = await meshRaw("/pay", body); } catch (e) { last = "No answer from the BYTE node"; x = undefined; }   // transport: retry, same ref
      // Android's bridge answers null on any exception or timeout (MainActivity.mesh), the desktop fetch throws: both are a
      // lost answer, the payment may well be booked inside the node, so the same ref is asked again, never a new one
      if (x === undefined || x === null) { if (i < PAY_WAITS.length) await sleep(PAY_WAITS[i]); continue; }
      if (x.error) {
        // the first ask is still on its way inside the node: wait, the next ask answers with its result
        if (/already on its way/i.test(x.error) && i < PAY_WAITS.length) { await sleep(PAY_WAITS[i]); continue; }
        return { ok: false, text: x.error };
      }
      const st = x.stat || {};
      return { ok: true, state: st.state, rid: st.rid, cost: Number(st.cost) || 0, repeat: !!st.repeat, packets: Number(st.history_packets) || 0 };
    }
    return { ok: false, text: last, lost: true };
  }
  window.payWithRef = payWithRef; window.newPayRef = newRef;   // app.js executeSend uses the same way

  async function send() {
    const w = SB.who;
    if (!w || SB.busy) return;
    const big = amountBig();
    if (!(big > 0n)) return toast("Choose an amount first");
    if (big + toBigUnits(cost()) > haveBig()) return toast(big > haveBig() ? "That is more than you have" : "With the fee that is more than you have");
    if (!SB.fee || SB.fee.none) return toast(SB.fee ? SB.fee.text : "Checking the route …");
    SB.busy = true; paint();   // before the first await: a second tap in the meantime does nothing
    const a = amountText(), ref = newRef();
    const ok = await Core.confirmFingerprint(`Send ${fmt(a)} to ${w.name}`);
    if (ok === false) { SB.busy = false; paint(); return toast("Not confirmed"); }
    // the route the owner picked here (fewer relays than the setting) goes along; else the node picks by the setting
    // the node answers with the class of the payment: secure (accepted online / chip) or offline (held by the recipient).
    // «Continue with X relays»: the one-time override `relays` (the setting stays); an older choice from the list: `hops`
    const pick = SB.fee.quote ? { relays: SB.fee.relays, max_fee: SB.fee.max_units }   // the chosen number and the cap it was shown with
      : SB.fee.picked ? (SB.fee.override !== undefined ? { relays: SB.fee.override } : { hops: SB.fee.hops }) : {};
    const r = await payWithRef({ to: w.node, amount: a, gift: true, ref, ...pick });   // amount as digits: exact above 2^53
    SB.busy = false;
    if (!r.ok) { paint(); await refresh().catch(() => {}); return toast(r.lost ? "No answer from the BYTE node · nothing is booked here; check History before you send again" : r.text || `${w.name} is not reachable right now`); }
    const state = PayState.isSecure(r.state) ? PayState.SECURE : PayState.OFFLINE;
    // the receipt in the chat with this contact, with its class
    const k = chatKey(w);
    if (!S.chats[k]) S.chats[k] = { adr: k, name: w.name, node: w.node, chip: false, messages: [], last: now() };
    S.chats[k].messages.push({ amount: a, me: true, time: now(), delivered: true, state, rid: r.rid }); S.chats[k].last = now(); save();
    // the fee it really cost, from the node's own count (task 1fe5): the sheet named the preview, this is what was paid
    // when the recipient lacked the history of this purse, the node sent it along in flat packets (one fee each, task 6246): the
    // fee is then higher than the preview, and the toast says why (task e835, the owner: show the cost honestly)
    const paid = r.cost ? ` · fee ${fmtFee(r.cost)}${r.packets ? ` (incl. ${r.packets} packet${r.packets === 1 ? "" : "s"} of history ${w.name} was missing)` : ""}` : "";
    close(); toast(state === PayState.SECURE ? `Sent · ${fmt(a)} to ${w.name} · secure${paid}` : `Sent as offline payment · ${w.name} can use it after an online check${paid}`); await refresh();
    if (S.page === "conversation" && S.opt && S.opt.adr === k) draw();
  }

  async function open(w) {
    if (!w || !w.node) return toast("This contact has no device address yet · nothing to send to");   // not a route problem (task 909d)
    close();
    SB.who = { name: w.name || "Contact", node: w.node, adr: w.adr || w.node }; SB.amount = 0; SB.exact = null; SB.typed = ""; SB.fee = null; SB.busy = false;
    const el = document.createElement("div"); el.id = "sb-sheet"; el.className = "sb-sheet";
    el.onclick = (e) => { if (e.target === el) close(); };
    document.body.appendChild(el); paint();
    const node = w.node, f = await fee(node);
    if (SB.who && SB.who.node === node) { SB.fee = f; paint(); }
  }
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#sb-sheet")) { e.stopPropagation(); close(); } }, true);

  // Wallet page: offline payments apart from the balance (received, not confirmed; sent, not confirmed by the recipient)
  const pendingCard = () => {
    const s = S.state || {}, p = s.pending || { total: 0, items: [] };
    const outs = (s.paymentsOut || []).filter((x) => x.state === PayState.OFFLINE);
    if (!p.total && !outs.length) return "";
    const rows = [];
    // two kinds of waiting (node pending_in.why, 0.99): «waiting» confirms by itself online; «uncovered» = the payer is not in
    // the list this device holds, so this device can never confirm it by itself (task 5874 / eedf)
    const items = p.items || [], unc = items.filter((x) => x.why === "uncovered"), wait = items.filter((x) => x.why !== "uncovered");
    const n = (l) => (l.length === 1 ? "1 payment" : l.length + " payments"), sum = (l) => l.reduce((a, x) => a + toBigUnits(x.amount), 0n).toString();
    // the payer by name and the node's note on what the payment waits for (task a256: the PC, online, read «Offline
    // payments · not confirmed yet» for three relay receipts of a device whose payment history is missing here)
    const payers = (l) => { const m = new Map(); l.forEach((x) => m.set(x.from, x.from_name || `account ${String(x.from).slice(0, 8)}…`)); return [...m.values()]; };
    const note = (l) => { const notes = [...new Set(l.map((x) => x.note).filter(Boolean))]; return notes.length ? notes.join(" · ") : "confirmed by itself while you are online"; };
    const who = (l) => { const ps = payers(l); return ps.length ? ` from ${ps.length <= 2 ? ps.join(" and ") : `${ps.length} devices`}` : ""; };
    if (wait.length || (p.total && !unc.length)) rows.push(`<div class="row"><div class="tile warn">${ic("clock")}</div><div class="t"><b>Payments received offline · not confirmed yet</b><small>${n(wait)}${esc(who(wait))} · ${esc(note(wait))} · then in your balance</small></div><div class="b warn-b" title="${esc(fmtExact(unc.length ? sum(wait) : p.total))}">+${fmtShort(unc.length ? sum(wait) : p.total)}</div></div>`);
    if (unc.length) rows.push(`<div class="row"><div class="tile warn">${ic("clock")}</div><div class="t"><b>Payments received offline · cannot be confirmed here</b><small>${n(unc)}${esc(who(unc))} · Cannot be confirmed from this device: the payer is not covered in the list this device holds</small></div><div class="b warn-b" title="${esc(fmtExact(sum(unc)))}">+${fmtShort(sum(unc))}</div></div>`);
    if (outs.length) rows.push(`<div class="row"><div class="tile warn">${ic("clock")}</div><div class="t"><b>Sent as offline payments</b><small>${outs.length === 1 ? "1 payment" : outs.length + " payments"} not confirmed by the recipient yet</small></div><button class="chip" data-paycheck="${esc(outs.map((x) => x.id).join(","))}">Check</button></div>`);
    return `<div class="glass card pay-pending">${rows.join("")}</div>`;
  };
  const startOld = PAGES.start, startAfterOld = AFTER.start;
  if (startOld) {
    PAGES.start = function () {
      const html = startOld.apply(this, arguments), card = pendingCard();
      return card && html.includes("<!--wallet-pending-->") ? html.replace("<!--wallet-pending-->", card) : html;
    };
    AFTER.start = function () {
      startAfterOld && startAfterOld.apply(this, arguments);
      // «Check» asks the recipient of EVERY sent offline payment, one after the other (it asked only the first one; task 909d)
      document.querySelectorAll("[data-paycheck]").forEach((b) => (b.onclick = async () => { for (const id of b.dataset.paycheck.split(",").filter(Boolean)) await PayState.check(id); }));
    };
  }

  const button = (c) => `<div class="action"><button class="round" data-sendbyte="${esc(c.id)}" data-sendbyte-name="${esc(c.name)}" aria-label="Send ${E.name} to ${esc(c.name)}">${ic("sendbyte")}</button>Send ${E.name}</div>`;
  window.SendByte = { open, button, close };

  // the button in the profile of a contact, next to Call and Chat (only for confirmed contacts, like Chat)
  const pageOld = PAGES.cprofile, afterOld = AFTER.cprofile;
  if (pageOld) {
    PAGES.cprofile = function () {
      const html = pageOld.apply(this, arguments);
      const c = (typeof CT !== "undefined" && CT.find((S.opt || {}).id)) || null;
      const mark = '</button>Chat</div></div>';
      return c && html.includes(mark) ? html.replace(mark, '</button>Chat</div>' + button(c) + '</div>') : html;
    };
    AFTER.cprofile = function () {
      afterOld && afterOld.apply(this, arguments);
      document.querySelectorAll("[data-sendbyte]").forEach((b) => (b.onclick = (e) => { e.preventDefault(); open({ name: b.dataset.sendbyteName, node: b.dataset.sendbyte }); }));
    };
  }
})();
