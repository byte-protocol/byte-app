// BYTE app · Staking in the Wallet (owner 14.12.2026 20:34 «it must be confirmed online», 21:21 «implement that»; 16.12.2026
// 11:11 staking ONLY in the Wallet; 12:16 «several stakes side by side»).
// An online payment is SECURE only with a certificate: confirmers who locked BYTE as a stake signed it (more than 2/3 of the
// stake, byte-mesh mesh/notary.py). 20 % of every round reward goes to the stakers by stake (mesh/reward.py).
// This file adds, without touching the other pages' code:
//  - the card «Staking» on the Wallet page (0.107: ONE number = locked, one calm line, the lots folded into one line):
//    a slider 0-100 % of the available balance (quick 25/50/75/100 %), the amount live in byte units, «Lock»; the lots
//    behind their line, each with its state (active · unlocking, free on a date · free) and its own «Unlock» / «Collect»;
//    lock more at any time, no upper limit (owner 15.12. 17:15);
//  - «Secure · 3 confirmers» on payment badges where the node told us the certificate (events carry `cert`).
// Words for people: stake = «locked as a stake», confirmers = «confirmers», never validators or nodes.
(function () {
  if (!I.stake) I.stake = '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3z"/><path d="M12 8v4l2.5 1.5"/>';
  const ST = { pct: 0, busy: false, editing: false, lotsOpen: false };
  const stake = () => (S.mesh && S.mesh.stake) || null;
  // the share with two significant digits below 1 %, never «< 1 %» (owner 1.1.2027 14:26; ui/unit.js fmtShare)
  const pct = (x) => (typeof fmtShare === "function" ? fmtShare(x) : `${Math.round((Number(x) || 0) * 100)} %`);
  // dates with the month as a WORD (0.109, task 9c9d): «free on 01/12/2027» on the phone A phone (English locale) read as
  // 1 December to owner and meant 12 January; «12 Jan 2027» / «Jan 12, 2027» / «12. Jan. 2027» cannot be misread
  const whenTs = (t) => (t ? new Date(t * 1000).toLocaleString([], { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "");
  const dayTs = (t) => (t ? new Date(t * 1000).toLocaleDateString([], { day: "numeric", month: "short", year: "numeric" }) : "");
  // rounds not paid out (0.109, task 9c9d): the stake earns only when the places certify the rounds; when the last round
  // that paid me lies more than 4 rounds back, the card says so instead of a growing number that does not grow
  const stale = () => {
    const r = (S.mesh && S.mesh.rounds) || {};
    if (r.stuck !== undefined && r.stuck !== null) return Number(r.stuck) || 0;   // 0.110: the node counts (rounds.stuck, task b235)
    const last = Array.isArray(r.last_paid) && r.last_paid.length ? Math.max(...r.last_paid.map((x) => Number(x.round) || 0)) : null;
    if (last === null || !(Number(r.round) > 0)) return 0;
    return Math.max(0, Number(r.round) - 2 - last);   // a round is settled two rounds later
  };
  const staleText = () => { const n = stale(), h = Math.round(n * (((S.mesh || {}).rounds || {}).round_s || 600) / 3600); return h >= 1 ? `no round paid for ${h} h` : `${n} rounds not paid yet`; };
  const earned = () => { const r = (S.mesh && S.mesh.rounds) || {}; return (r.paid_by_role || {}).confirm || "0"; };
  // what is free to lock: the node's secure balance (its `available` already leaves out everything locked). Exact as a
  // digit string (task eedf: 100 % of a balance above 2^53 was rounded as a Number): stake.available is the same number as
  // status balance (ledger.available), so the exact balance_text is used when it matches; never more than the balance
  const haveBig = () => {
    const st = stake(), m = S.mesh || {}, bal = toBigUnits(m.balance_text !== undefined && m.balance_text !== null ? m.balance_text : ((S.state || {}).balance || 0));
    if (!st || st.available === undefined || st.available === null) return bal > 0n ? bal : 0n;
    // the node's exact digits first (stake.available_text, audit dc24 25.12.2026: above 2^53 the Number lost 7,864 B of a
    // 20.955 ZB balance and «100 %» was refused or short); the old heuristics only for nodes without the text
    const av = st.available_text !== undefined && st.available_text !== null ? toBigUnits(String(st.available_text))
      : typeof st.available === "string" ? toBigUnits(st.available) : BigInt(Math.max(0, Math.floor(Number(st.available) || 0)));
    const exact = st.available_text === undefined && m.balance_text && Number(st.available) === Number(m.balance) ? bal : av;
    return exact > bal ? bal : exact > 0n ? exact : 0n;
  };
  const have = () => haveBig().toString();
  const amountOf = (p) => (haveBig() * BigInt(Math.max(0, Math.min(100, Math.round(p)))) / 100n).toString();
  const atLeastMin = (a) => BigInt(a) >= BigInt(UNIT.min);
  const amt = (u) => `<b class="number" title="${esc(fmtExact(u))}">${fmtShort(u)}</b>`;

  function lotRow(x) {
    const st = x.state || "active";
    let line, act = "";
    if (st === "slashed") line = `<span class="stk-state warn">${ic("clock")}Slashed · stays locked</span>`;
    else if (st === "unlocking") line = `<span class="stk-state warn">${ic("clock")}Unlocking · free on ${esc(dayTs(x.until))}</span>`;
    else if (st === "free") { line = `<span class="stk-state">${ic("check")}Free since ${esc(dayTs(x.until))} · in your balance</span>`; act = `<button class="chip" data-stake-collect>Collect</button>`; }
    else { line = `<span class="stk-state">${ic("check")}Active · since ${esc(dayTs(x.t))}</span>`; act = `<button class="chip" data-stake-unlock="${esc(x.id)}">Unlock</button>`; }
    return `<div class="stk-lot" data-lot="${esc(x.id)}">${amt(x.amount_text != null ? x.amount_text : x.amount)}<span class="stk-lot-line">${line}</span>${act}</div>`;
  }

  function lockHtml(st) {
    const h = have();
    if (!atLeastMin(h)) return `<small class="stk-hint">${st.lots && st.lots.length ? "Nothing free to lock right now." : `Needs at least ${fmtAmount(UNIT.min)} of secure balance`}</small>`;
    const p = Math.max(0, Math.min(100, Math.round(ST.pct)));
    const a = amountOf(p), ok = atLeastMin(a);
    // 0.107: quick chips + the slider + the live amount + Lock; the −/+ pair went (the slider does one percent)
    const quick = [25, 50, 75, 100].map((q) => `<button class="chip ${p === q ? "on" : ""}" data-stake-pct="${q}">${q} %</button>`).join("");
    return `<div class="stk-lock">
      <div class="chips stk-quick">${quick}</div>
      <input type="range" id="stk-range" min="0" max="100" step="1" value="${p}" aria-label="Share of your available balance to lock">
      <div class="stk-live" id="stk-live">${amt(a)} <span class="muted">of ${esc(fmtAmount(h))} · <span id="stk-pct">${p} %</span></span></div>
      <button class="chip on stk-go" id="stk-go" ${ok ? "" : "disabled"}>${ic("stake")}Lock ${esc(fmtAmount(a))}</button></div>`;
  }

  // the lots in one line (0.107): «3 lots · 1.33 EB unlocking · 990 PB free», tap = the rows with Unlock / Collect
  function lotsHtml(lots) {
    if (!lots.length) return "";
    const sum = (f) => lots.filter(f).reduce((s, x) => s + toBigUnits(x.amount_text != null ? x.amount_text : x.amount), 0n);
    const un = sum((x) => x.state === "unlocking"), fr = sum((x) => x.state === "free"), sl = lots.filter((x) => x.state === "slashed").length;
    const bits = [`${lots.length} ${lots.length === 1 ? "lot" : "lots"}`];
    if (un > 0n) bits.push(`${fmtShort(un)} unlocking`);
    if (fr > 0n) bits.push(`${fmtShort(fr)} free`);
    if (sl) bits.push(`${sl} slashed`);
    return `<div class="stk-lotsrow"><button class="stk-lotsbtn ${ST.lotsOpen ? "on" : ""}" data-stake-lots aria-expanded="${ST.lotsOpen}" aria-controls="stk-lots">${ic("hs_down")}<span>${esc(bits.join(" · "))}</span></button>${fr > 0n ? `<button class="chip" data-stake-collect>Collect</button>` : ""}</div>
      <div class="stk-lots" id="stk-lots" ${ST.lotsOpen ? "" : "hidden"}>${lots.map(lotRow).join("")}</div>`;
  }

  // The card (0.107, owner 23.12.2026 19:33 «one clear main number per page»): ONE number = what is locked, one calm line
  // (earned by staking · share of all stakes · you confirm payments), the lots folded, then chips + slider + Lock
  function card() {
    const st = stake();
    if (!st) return "";
    const lots = Array.isArray(st.lots) ? st.lots : [];
    const locked = st.locked_text != null ? st.locked_text : (Number(st.locked) || 0);   // exact digits of the node (0.106, task 909d G1)
    const active = lots.filter((x) => x.state === "active" || x.state === "slashed").reduce((s, x) => s + (Number(x.amount) || 0), 0);
    // the sum since round 0, today, and what the last settled round brought (node rounds.last_paid[].roles.confirm,
    // 0.124; owner 25.12.2026: «staking yield per round and total visible», task 16d3)
    const es = S.mesh && S.mesh.earn && S.mesh.earn.stake, lp = (((S.mesh || {}).rounds || {}).last_paid || []).find((x) => x && x.roles && x.roles.confirm);
    const line = [`${fmtShort(earned())} earned by staking${es && es.today != null ? ` · ${fmtShort(es.today)} today` : ""}${lp ? ` · ${fmtShort(lp.roles.confirm)} in round ${lp.round}` : ""}`];
    // Issuance (new BYTE) and Fees (paid out again) of what staking earned, each apart (node 0.132, task e5bb)
    const sf = es && es.fees ? toBigUnits(es.fees.total) : null, se = toBigUnits(earned());
    const splitLine = sf !== null && se > 0n ? `<div class="stk-line stk-split"><span><i>Issuance</i> ${esc(fmtShort((se > sf ? se - sf : 0n).toString()))}</span><span><i>Fees</i> ${esc(fmtShort(sf.toString()))}</span></div>` : "";
    const stuck = active && st.in_committee && stale() > 4;
    // The share is what THIS device counts (task a256, owner 31.12.2026: two phones on their own islands read «100 % of
    // all stakes», the laptop «0 %»): named as such, with the number of stakers it counts; the lines below say when the
    // device stands alone with its stake or when neighbours do not count it (node stake_ack -> not_counted_by)
    const n = Number(st.stakers_seen) || (st.committee && Number(st.committee.n)) || 0;
    if (active && st.in_committee) line.push(`your share of the stake this device counts: ${pct(st.share)} (${n === 1 ? "1 staker: you" : `${n} stakers`})`, stuck ? staleText() : "you confirm payments");
    else if (active) line.push("counts from the next round");
    const pf = st.parked_foreign || {}, pfN = Number(pf.accounts) || 0, ncb = Array.isArray(st.not_counted_by) ? st.not_counted_by : [];
    const claim = `${pfN === 1 ? "1 other staker claims" : `${pfN} other stakers claim`} ${fmtShort(pf.amount_text || "0")} this device cannot verify`;
    const warnLines = [];
    // no neighbour at all (the phone B on cellular, 31.12.2026: «100 % (1 staker: you)» with nobody in reach): the list this
    // device holds is its own, the network's stakers are not in it
    if (active && st.neighbours !== undefined && Number(st.neighbours) === 0) warnLines.push(`No other device in reach: this device counts only itself · the network's stakers are not in its list · what it earns alone is its own count until it meets the network again`);
    if (active && st.alone) warnLines.push(`Only your stake is in the list this device holds · ${claim} (their money is not in its list) · this device is cut off from the network's list: its 100 % is not the network's`);
    else if (active && pfN) warnLines.push(`${claim} · not counted in your share`);
    if (active && ncb.length) warnLines.push(`${ncb.length === 1 ? "1 neighbour does" : `${ncb.length} neighbours do`} not count your stake (${ncb.join(", ")}): your balance is not in the list ${ncb.length === 1 ? "it holds" : "they hold"} · you earn no staking share there`);
    const warnHtml = warnLines.map((w) => `<div class="stk-line"><span class="stk-state warn">${ic("clock")}${esc(w)}</span></div>`).join("");
    const shareHint = active ? `<small class="stk-hint">Share = your locked BYTE divided by all the staked BYTE this device knows of · 20 % of every round reward is split by that share · every device counts from the list it holds, so an island counts itself alone.</small>` : "";
    const tl = (icon, v, label, sub) => `<div class="xp-tile">${ic(icon)}<b class="number">${esc(v)}</b><span class="xp-tl">${label}</span><small>${sub}</small></div>`;
    const tiles = active ? `<div class="xp-tiles pg-tiles3">${tl("xp_accounts", st.in_committee ? pct(st.share) : "—", "Your share", n === 1 ? "1 staker: you" : `${n} stakers`)}${tl("cn_earn", es && es.today != null ? fmtShort(es.today) : "—", "Today", "earned by staking")}${tl("stake", lp ? fmtShort(lp.roles.confirm) : "—", lp ? `Round ${lp.round}` : "Last round", "paid to you")}</div>` : "";
    const state = active ? (st.in_committee ? (stuck ? staleText() : "You confirm payments") : "Counts from the next round") : "";
    return `<div class="glass card stake-card"><div class="stk-head">${ic("stake")}<b>Staking</b><span>20 % of every round</span></div>
      <div class="stk-nums stk-main"><small>Locked</small>${amt(locked)}</div>
      ${state ? `<div class="stk-line"><span class="stk-state${stuck ? " warn" : ""}">${ic(st.in_committee && !stuck ? "check" : "clock")}${esc(state)}</span></div>` : ""}
      ${tiles}${warnHtml}${splitLine}
      ${lotsHtml(lots)}
      ${lockHtml(st)}
      <small class="stk-hint">${lots.length ? "Unlocking takes 21 days." : "Lock BYTE · you confirm payments and earn every round · unlocking takes 21 days"}${active ? " Your share is your locked BYTE divided by all staked BYTE this device knows of." : ""}</small></div>`;
  }

  function paintLive() {
    const p = Math.max(0, Math.min(100, Math.round(ST.pct))), a = amountOf(p), h = have();
    const r = $("#stk-range"); if (r && +r.value !== p) r.value = p;
    const l = $("#stk-live"); if (l) l.innerHTML = `${amt(a)} <span class="muted">of ${esc(fmtAmount(h))} · <span id="stk-pct">${p} %</span></span>`;
    const g = $("#stk-go"); if (g) { g.disabled = !atLeastMin(a); g.innerHTML = `${ic("stake")}Lock ${esc(fmtAmount(a))}`; }
    document.querySelectorAll("[data-stake-pct]").forEach((b) => b.classList.toggle("on", +b.dataset.stakePct === p));
  }

  async function call(body, okText, failText) {
    if (ST.busy) return;
    ST.busy = true;
    try {
      const r = await meshRaw("/stake", body).catch((e) => ({ error: errText(e) }));
      if (!r || r.error) return toast((r && r.error) || failText);
      if (S.mesh && r.lots) S.mesh.stake = r;
      toast(okText(r));
      await refresh(); draw();
    } finally { ST.busy = false; }
  }
  const lock = (units) => call({ amount: String(units) }, () => `Locked ${fmtAmount(units)} · counts from the next round`, "Could not lock the stake").then(() => { ST.pct = 0; });
  const unlock = (lot) => call(Object.assign({ unlock: true }, lot ? { lot } : {}), () => "Unlocking: this lot is free again in 21 days", "Could not unlock");
  const collect = () => call({ collect: true }, () => "Collected: the free lots left the list", "Nothing to collect yet");

  // draft 1.1.2027 (branch ia-five-tabs): the card sits on the Earn tab (ui/earn.js, segment Staking); the Wallet keeps one
  // quiet row «N locked for staking · earns 20 % of every round» that opens it (the balance circle leaves the locked BYTE out)
  function walletRow() {
    const st = stake(); if (!st) return "";
    const locked = st.locked_text != null ? st.locked_text : (Number(st.locked) || 0);
    const any = /[1-9]/.test(String(locked));
    return `<div class="glass card stk-walletrow"><div class="row" data-stake-go style="cursor:pointer"><div class="tile quiet">${ic("stake")}</div><div class="t"><b>${any ? `${esc(fmtShort(locked))} locked for staking` : "Staking"}</b><small>${any ? `${esc(fmtShort(earned()))} earned by staking · Earn › Staking` : "Lock BYTE and earn 20 % of every round · Earn › Staking"}</small></div>${ic("arrow")}</div></div>`;
  }
  function bind() {
      document.querySelectorAll("[data-stake-go]").forEach((b) => (b.onclick = () => { if (window.EARNTAB) EARNTAB.pick("stake"); go("earn"); }));
      document.querySelectorAll("[data-stake-pct]").forEach((b) => (b.onclick = () => { ST.pct = +b.dataset.stakePct; paintLive(); }));
      const lb = $("[data-stake-lots]"); if (lb) lb.onclick = () => { ST.lotsOpen = !ST.lotsOpen; const l = $("#stk-lots"); if (l) l.hidden = !ST.lotsOpen; lb.setAttribute("aria-expanded", String(ST.lotsOpen)); lb.classList.toggle("on", ST.lotsOpen); };
      const r = $("#stk-range"); if (r) { r.oninput = () => { ST.pct = +r.value; paintLive(); }; }
      const g = $("#stk-go"); if (g) g.onclick = () => { const a = amountOf(ST.pct); if (atLeastMin(a)) lock(a); };
      document.querySelectorAll("[data-stake-unlock]").forEach((b) => (b.onclick = () => unlock(b.dataset.stakeUnlock || undefined)));
      document.querySelectorAll("[data-stake-collect]").forEach((b) => (b.onclick = () => collect()));
  }
  const startOld = PAGES.start, afterOld = AFTER.start;
  if (startOld) {
    PAGES.start = function () { return startOld.apply(this, arguments).replace("<!--wallet-stake-->", walletRow()); };
    AFTER.start = function () { afterOld && afterOld.apply(this, arguments); bind(); };
  }

  // payment badges: «Secure · 3 confirmers» when the node named the certificate (sendbyte.js PayState.badge)
  if (window.PayState) {
    const badgeOld = PayState.badge.bind(PayState);
    PayState.badge = function (s, short, cert) {
      const h = badgeOld(s, short);
      return cert && this.isSecure(s) ? h.replace(">Secure<", `>Secure · ${cert} confirmer${cert === 1 ? "" : "s"}<`).replace('title="Checked online by the recipient, or paid with a real chip"', `title="Certified by ${cert} confirmers holding more than 2/3 of the stake"`) : h;
    };
  }
  // history rows (app.js stateBadge) get the confirmer count from the event
  const stateOld = window.stateBadge;
  if (typeof stateOld === "function") {
    window.stateBadge = function (kind, type, e) {
      const h = stateOld.apply(this, arguments);
      return e && e.cert && kind === "valid" ? h.replace(/<\/span>$/, ` · ${e.cert} confirmer${e.cert === 1 ? "" : "s"}</span>`) : h;
    };
  }
  window.Stake = { card, bind, walletRow, lock, unlock, collect, state: ST, amountOf, have, whenTs, dayTs, stale };
})();
