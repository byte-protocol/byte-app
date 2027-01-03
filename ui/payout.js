// BYTE app · Where your BYTE come from + the round reward (owner 15.12.2026 20:43, task fe48: «6600 BYTE relayed,
// 13'000 balance: is staking running yet, where can one see it?»). Two glass cards on the Relay page (Home › Relay for others),
// below the earned numbers, without touching connect.js:
//  - «Where your BYTE come from»: what the node counted since it started (byte-mesh node.counters, units): relaying for
//    others, paid to you, gifts and start money, minus paid for relaying and sent; then the balance and what is locked as
//    a stake. Only rows that are not 0, so a new device shows one line.
//  - «Round reward»: the split of every round (20 % stakers by stake, 80 % relays by a free place lot per verified chip
//    plus drawn wage traffic; byte-mesh mesh/reward.py STAKE_PERMILLE, lottery.PLACE_LOT, owner 15.12. 19:47 / 20:08,
//    21.12. 22:41), your stake and your share of the stakers, and honestly
//    the round now, what the rule paid to this device so far and when the next round closes (byte-mesh mesh/rounds.py,
//    status «rounds»; the main network pays from round 0 on since 0.64, task 06ed).
// Words for people: stake = «locked as a stake», never validator, APR or yield.
(function () {
  if (!I.coins) I.coins = '<ellipse cx="12" cy="6.2" rx="7" ry="2.7"/><path d="M5 6.2v5.4c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7V6.2M5 11.6V17c0 1.5 3.1 2.7 7 2.7s7-1.2 7-2.7v-5.4"/>';
  if (!I.stake) I.stake = '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3z"/><path d="M12 8v4l2.5 1.5"/>';
  const STAKERS = 20;                      // percent of every round to the stakers (byte-mesh reward.STAKE_PERMILLE / 10)
  // exact units as BigInt: digit strings and the node's text twins as they are, a JSON float above 2^53 («2.0955e+22» for a
  // stake of 209.55 EB) by its value, not by its text before the dot (task 909d, G1: History said «0.02 B of it locked»)
  const big = (x) => { try { return typeof toBigUnits === "function" ? toBigUnits(x) : BigInt(String(x == null ? 0 : x).split(".")[0] || 0); } catch (e) { return 0n; } };
  const lockedOf = (st) => big(st.locked_text != null ? st.locked_text : st.locked);   // the node's exact digits since 0.106
  const short = (u) => (typeof fmtShort === "function" ? fmtShort(u) : fmt(u));
  const full = (u) => (typeof fmtFull === "function" ? fmtFull(u) : fmt(u));
  const pct = (x) => (typeof fmtShare === "function" ? fmtShare(x) : `${Math.round((Number(x) || 0) * 100)} %`);   // two significant digits below 1 %, never «< 1 %» (owner 1.1.2027 14:26, ui/unit.js)

  // One row: sign, what, amount (short, the full value on a tap like the earned numbers)
  function row(sign, what, why, u) {
    const t = `${sign === "-" ? "−" : sign === "+" ? "+" : ""}${short(u)}`;
    return `<div class="po-row"><span class="t"><b>${esc(what)}</b><small>${esc(why)}</small></span>
      <button class="po-num ${sign === "-" ? "out" : sign === "+" ? "in" : ""}" data-cn-full="${esc(`${full(u)} ${E.name} · ${what}`)}" aria-label="${esc(`${what}: ${sign === "-" ? "minus " : ""}${full(u)} ${E.name}`)}">${esc(t)}</button></div>`;
  }

  function sources() {
    const nz = S.mesh, c = (nz && nz.counters) || null;
    if (!c) return "";
    const st = nz.stake || {}, out = big(c.payments_out) + big(c.gifted_out);
    const rows = [
      ["+", "Relaying for others", "receipts for data you passed on", big(c.earned)],
      ["+", "Paid to you", "payments and friend request fees from others", big(c.payments_in)],
      ["+", "Gifts and start money", "test money and gifts you got", big(c.gifted_in)],
      ["-", "Paid for relaying", "what your own data cost on the way", big(c.paid)],
      ["-", "Sent", "payments and gifts you sent", out],
    ].filter((r, i) => i === 0 || r[3] > 0n).map(([s, w, y, u]) => row(s, w, y, u));
    const bal = nz.balance_text || nz.balance || 0, locked = lockedOf(st);
    return `<section class="glass hm-sec po-src"><div class="hm-sec-h">${ic("coins")}<b>Where your ${E.name} come from</b></div>
      <div class="po-rows">${rows.join("")}</div>
      <div class="po-sum">${row("", "Balance now", "secure, ready to send", bal)}${locked > 0n ? row("", "Locked as a stake", "yours, counts for the round reward", locked) : ""}</div>
      <small class="hm-hint">Counted on this device since it started; payments still waiting for the confirmers come in later.</small></section>`;
  }

  // Where the rounds are now (byte-mesh status «rounds»): honest about a network that has not started yet
  function roundLine(nz) {
    const r = nz.rounds;
    if (!r || !r.on) return "This network pays no round reward (developer network).";
    if (r.round < 0) return `The network starts in ${Math.max(1, Math.round((r.next_round_in || 0) / 60))} min · round 0 pays the first reward.`;
    const got = big(r.paid_to_me);
    return `Round ${r.round} · next in ${Math.max(1, Math.round((r.next_round_in || 0) / 60))} min · `
      + (got > 0n ? `the rule paid you ${short(got)} so far` : r.relaying ? "you take part as a relay" : "switch Relay on to take part");
  }

  function round() {
    const nz = S.mesh;
    if (!nz) return "";
    const st = nz.stake || {}, mine = big(st.amount) > 0n && !st.until, c = st.committee || {};
    const you = st.slashed ? "Your stake was slashed (a double vote) · it earns nothing"
      : mine ? `You stake ${short(st.amount)} · ${st.in_committee ? `${pct(st.share)} of the stake this device counts` : "counts from the next round"}`
      : "You do not stake · lock some balance in Wallet to get a part";
    return `<section class="glass hm-sec po-round"><div class="hm-sec-h">${ic("stake")}<b>Round reward</b><span class="po-when">every ${roundMinutes()} min</span></div>
      <div class="po-bar" role="img" aria-label="${STAKERS} % to the stakers, ${100 - STAKERS} % to the relays">
        <span class="po-st" style="flex:${STAKERS}">${STAKERS} %</span><span class="po-rl" style="flex:${100 - STAKERS}">${100 - STAKERS} %</span></div>
      <div class="po-legend"><span><i class="po-st"></i>Stakers · by their stake</span><span><i class="po-rl"></i>Relays · by drawn traffic</span></div>
      <div class="po-row"><span class="t"><b>${esc(you)}</b><small>${c.active ? `${c.n} staker${c.n === 1 ? "" : "s"} confirm payments now` : "Nobody stakes yet"}</small></span>
        ${mine || st.slashed ? "" : `<button class="chip" data-go="start">Stake</button>`}</div>
      <small class="hm-hint">${roundLine(nz)}</small></section>`;
  }

  // «Where your balance comes from» on top of History (owner 16.12.2026 11:08): one row per origin that is not 0, in byte
  // units, the exact value on a tap. Round reward by role from the node (rounds.paid_by_role, exact digit strings).
  function origins() {
    const nz = S.mesh, c = (nz && nz.counters) || null;
    if (!c) return "";
    const ro = (nz.rounds && nz.rounds.paid_by_role) || {}, st = nz.stake || {};
    const rows = [
      ["+", "Relay reward · 80 % of the round reward", big(ro.relay) + big(ro.route) + big(ro.start)],
      ["+", "Staking reward · 20 % of the round reward", big(ro.confirm)],
      ["+", "Relay fees", big(c.earned)],
      ["+", "Received", big(c.payments_in) + big(c.gifted_in)],
      ["-", "Paid to relays", big(c.paid)],
      ["-", "Sent", big(c.payments_out) + big(c.gifted_out)],
    ];
    // the round reward told apart in Issuance (new BYTE) and Fees (name fees etc. paid out again), both parts of the two
    // reward rows above (node 0.132, task e5bb); older nodes send no split: nothing is guessed
    const pf = (nz.rounds && nz.rounds.paid_fees_by_role) || null;
    if (pf) {
      const fe = big(pf.relay) + big(pf.route) + big(pf.start) + big(pf.confirm), all = rows[0][2] + rows[1][2];
      rows.splice(2, 0, ["+", "  of which Issuance · new BYTE", all > fe ? all - fe : 0n], ["+", "  of which Fees · paid out again", fe]);
    }
    rows.splice(0, rows.length, ...rows.filter((r) => r[2] > 0n));
    const one = ([sign, what, u]) => { const t = `${sign === "-" ? "−" : "+"}${short(u)}`;
      return `<div class="po-row"><span class="t"><b>${esc(what)}</b></span><button class="po-num ${sign === "-" ? "out" : "in"}" data-cn-full="${esc(`${fmtExact(u)} · ${what}`)}" data-short="${esc(t)}">${esc(t)}</button></div>`; };
    const bal = nz.balance_text || nz.balance || 0, locked = lockedOf(st);
    return `<section class="glass hm-sec po-src hs-origins"><div class="hm-sec-h">${ic("coins")}<b>Where your balance comes from</b></div>
      <div class="po-rows">${rows.map(one).join("") || `<small class="hm-hint">Nothing yet</small>`}</div>
      <div class="po-sum"><div class="po-row"><span class="t"><b>Balance now</b>${locked > 0n ? `<small>${esc(short(locked))} of it locked for staking</small>` : ""}</span><button class="po-num" data-cn-full="${esc(fmtExact(bal))}" data-short="${esc(short(bal))}">${esc(short(bal))}</button></div></div></section>`;
  }

  // Not on the Relay page any more (owner 16.12.2026 11:12, task 27a7): «Relay for others» is the switch and one line;
  // staking lives in the Wallet only (ui/stake.js), where your BYTE come from is the top of History (ui/history.js).
  window.Payout = { sources, round, origins, STAKERS };
})();
