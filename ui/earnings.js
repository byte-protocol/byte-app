// BYTE app · Where the earnings come from (owner 23.12.2026 12:18, task 909d): four sources, told apart, each in total,
// today and over 7 days, from the node's `earn` block in /api/status (byte-mesh mesh/earnings.py, rounds.paid_periods):
//  - Relay        the wage for passing on encrypted data in the mesh (net, task e4bf)
//  - Relay reward the 80 % relay share of the round reward for this device's chip place (place lot, owner 21.12.2026 22:41;
//                 named «Round reward» until 0.124, owner 25.12.2026 23:54: not clear what was staking and what relaying)
//  - Gateway      the exit to the internet: what others paid this device for fetching pages for them
//  - Staking reward the 20 % staking share of the round reward (owner 15.12.2026 19:47: 20 % to the stakers)
//  (Hosting       own pages, sites, programs, search: a fifth row only while it is not 0)
// Two places: the Relay page gets the card «Earned from» under the numbers of task 451b (passed on in total / right now);
// the top of History gets «Where your balance comes from» (owner 16.12.2026 11:08) with the same four sources plus what
// came in and went out otherwise. The numbers of the hero (earned today / 7 days / in total) come from the same block
// since task 4c8f (`earn.total`, ui/home.js EARN): the rows of this card add up to them. An older node without `earn`
// falls back to what it has (counters, rounds.paid_by_role) and says so. Words: wenig Text, English, never validator / APR / yield.
"use strict";
(() => {
  Object.assign(I, {
    er_relay: '<circle cx="5" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/><path d="M7.2 12h9.6"/><path d="m13.5 8.5 3.3 3.5-3.3 3.5"/>',
    er_reward: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
    er_gateway: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c3 3 3 14 0 17M12 3.5c-3 3-3 14 0 17"/>',
    er_stake: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3z"/><path d="M12 8v4l2.5 1.5"/>',
    er_host: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M4 9h16M9 9v11"/>',
  });
  // exact units: digit strings as they are, plain numbers (also above 2^53, which JSON hands over as «2.0955e+22») through
  // toBigUnits (ui/units.js) — never String(x).split(".") on a float (task 909d G1, the same rule as ui/payout.js)
  const big = (x) => { try { return typeof toBigUnits === "function" ? toBigUnits(x) : typeof x === "number" ? (Number.isFinite(x) ? BigInt(Math.trunc(x)) : 0n) : BigInt(String(x == null ? 0 : x).split(".")[0].replace(/[^0-9]/g, "") || 0); } catch (e) { return 0n; } };
  const short = (u) => (typeof fmtShort === "function" ? fmtShort(u) : String(u));
  const exact = (u) => (typeof fmtExact === "function" ? fmtExact(u) : String(u));

  // the four sources (and hosting), in the order the owner named them; words for people
  const SOURCES = [
    ["relay", "Relay", "passing on data of others", "er_relay", "in"],
    ["reward", "Relay reward", "for being online with a verified chip place · 80 % of every round reward", "er_reward", "reward"],
    ["gateway", "Gateway", "pages fetched from the internet for others", "er_gateway", "gateway"],
    ["stake", "Staking reward", "for your locked BYTE · 20 % of every round reward · lock under Earn › Staking", "er_stake", "stake"],
    ["hosting", "Hosting", "earned from visits to your sites, pages and programs", "er_host", "host"],
  ];

  // {relay, reward, gateway, stake, hosting}: each {total, today, week} as BigInt units, plus `known` (the node has the block).
  // Older node (no `earn`): relay = the net counter, reward / stake from rounds.paid_by_role, gateway and hosting unknown.
  function rows(nz) {
    const e = nz && nz.earn, out = { known: !!e };
    if (e) {
      for (const [k] of SOURCES) {
        const p = e[k] || {}, f = p.fees;   // `fees` = the part of a round-reward source that came from fees (node 0.132, task e5bb); the rest is issuance
        out[k] = { total: big(p.total), today: big(p.today), week: big(p.week) };
        if (f && (k === "reward" || k === "stake")) out[k].fees = { total: big(f.total), today: big(f.today), week: big(f.week) };
      }
      return out;
    }
    const c = (nz && nz.counters) || {}, ro = (nz && nz.rounds && nz.rounds.paid_by_role) || {};
    const net = typeof EARN !== "undefined" && nz ? BigInt(EARN.net(nz)) : big(c.earned);
    const u = () => ({ total: 0n, today: null, week: null });
    out.relay = { total: net, today: typeof EARN !== "undefined" ? BigInt(EARN.today(nz)) : null, week: typeof EARN !== "undefined" ? BigInt(EARN.week()) : null };
    out.reward = { total: big(ro.relay) + big(ro.route) + big(ro.start), today: null, week: null };
    out.stake = { total: big(ro.confirm), today: null, week: null };
    out.gateway = u(); out.hosting = u();
    return out;
  }
  // Issuance (new BYTE from the network rule) and Fees (name fees etc. the round pays out again) of a round-reward row, each in
  // its own piece (task e5bb, owner 26.12.2026 17:50); only where the node tells (older node: no split, nothing guessed)
  const split = (p) => {
    if (!p.fees || p.total <= 0n) return "";
    const iss = p.total - p.fees.total;
    const one = (name, u) => `<span class="er-part" data-cn-full="${esc(`${exact(u)} · ${name}`)}"><i>${esc(name)}</i> ${esc(short(u))}</span>`;
    // task a9ed: the words of ui/feeshare.js («New BYTE», «From network fees»: fees others paid, shared with everyone)
    return `<small class="er-split">${one(FeeShare.NEW, iss < 0n ? 0n : iss)}${one(FeeShare.FROM_FEES, p.fees.total)}</small>`;
  };
  const periods = (p) => (p.today == null ? "today and 7 days: not counted by this node version" : `${short(p.today)} today · ${short(p.week)} in 7 days`);

  // one row: ball, name + today / 7 days, the total on the right (short, the exact value on a tap like the hero numbers)
  // the zero row of «Relay reward» says the reason when the node knows it: no verified chip on this device = no place, no
  // relay reward (owner 16.12.2026 13:52; task 16d3: the Laptop and the phone B showed the row with no word why)
  const whyOf = (k, why) => { const pl = typeof S !== "undefined" && S.mesh && S.mesh.place; return k === "reward" && pl && pl.own_place === false ? "no verified chip on this device · no relay place, no relay reward" : why; };
  function row([k, name, why, icon, tone], p, on) {
    why = whyOf(k, why);
    const t = short(p.total);
    return `<div class="hm-row er-row ${p.total > 0n ? "" : "er-zero"}"><span class="hm-ball er-ball er-${tone} ${on && p.total > 0n ? "on" : ""}">${ic(icon)}</span>
      <span class="t"><b>${esc(name)}</b><small>${esc(p.total > 0n ? periods(p) : why)}</small>${split(p)}</span>
      <button class="er-num" data-cn-full="${esc(`${exact(p.total)} · ${name}`)}" data-short="${esc(t)}" aria-label="${esc(`${name}: ${exact(p.total)}`)}">${esc(t)}</button></div>`;
  }
  const visible = (r) => SOURCES.filter(([k]) => k !== "hosting" || (r[k] && r[k].total > 0n));

  // Relay page since 0.107: the rows alone, inside the «Details» fold under the one number (ui/connect.js); the stake is
  // left out there (opts.skip), it earns in the Wallet's Staking card (owner 23.12.2026 19:33: Relay and Staking apart)
  function rowsHtml(nz, opts) {
    if (!nz) return "";
    const skip = (opts && opts.skip) || [], r = rows(nz);
    const out = visible(r).filter(([k]) => !skip.includes(k)).map((s) => row(s, r[s[0]], true)).join("");
    return out ? `<div class="er-rows">${out}${r.known ? "" : `<small class="hm-hint">older node · only totals</small>`}</div>` : "";
  }

  // the card «Earned from» (an older connect.js without the Details fold gets it hung in by hook())
  function card() {
    const nz = S.mesh;
    if (!nz) return "";
    const r = rows(nz);
    return `<section class="glass hm-sec er-card"><div class="hm-sec-h">${ic("coins")}<b>Earned from</b>${r.known ? "" : `<span class="er-old">older node · only totals</span>`}</div>
      ${visible(r).map((s) => row(s, r[s[0]], true)).join("")}
      <small class="hm-hint">${r.known ? `Together these are the numbers on top. Relay and Gateway are net of what you passed on to the next hop; Relay reward and Staking reward since round 0, each told apart in New BYTE and From network fees. ${FeeShare.HOW}` : "This node does not tell Gateway apart from Relay yet; update it to see the four sources."}</small></section>`;
  }

  // History: «Where your balance comes from» (replaces ui/payout.js origins since 909d): the four sources with their
  // periods, then what came in and went out otherwise (payments, gifts, what relays and sends cost), then the balance
  function origins() {
    const nz = S.mesh, c = (nz && nz.counters) || null;
    if (!c) return "";
    const r = rows(nz), st = nz.stake || {};
    const other = [
      ["+", "Received", "payments and gifts from others", big(c.payments_in) + big(c.gifted_in)],
      ["-", "Paid to relays", "what your own data cost on the way", big(c.paid)],
      ["-", "Sent", "payments and gifts you sent", big(c.payments_out) + big(c.gifted_out)],
    ].filter((x) => x[3] > 0n);
    const one = ([sign, what, why, u]) => { const t = `${sign === "-" ? "−" : "+"}${short(u)}`;
      return `<div class="po-row"><span class="t"><b>${esc(what)}</b><small>${esc(why)}</small></span><button class="po-num ${sign === "-" ? "out" : "in"}" data-cn-full="${esc(`${exact(u)} · ${what}`)}" data-short="${esc(t)}">${esc(t)}</button></div>`; };
    const bal = nz.balance_text || nz.balance || 0, locked = big(st.locked_text != null ? st.locked_text : st.locked);   // the node's exact digits since 0.106 (G1)
    const srcs = visible(r).filter((s) => r[s[0]].total > 0n);
    return `<section class="glass hm-sec po-src hs-origins er-origins"><div class="hm-sec-h">${ic("coins")}<b>Where your balance comes from</b></div>
      <div class="er-rows">${srcs.map((s) => row(s, r[s[0]], false)).join("") || `<small class="hm-hint">Nothing earned yet · relay for others, keep your device on for the round reward</small>`}</div>
      ${other.length ? `<div class="po-rows">${other.map(one).join("")}</div>` : ""}
      <div class="po-sum"><div class="po-row"><span class="t"><b>Balance now</b>${locked > 0n ? `<small>${esc(short(locked))} of it locked for staking</small>` : ""}</span><button class="po-num" data-cn-full="${esc(exact(bal))}" data-short="${esc(short(bal))}">${esc(short(bal))}</button></div></div></section>`;
  }

  // the badge of a History row: the source in a word or two (Relay fee · Relay reward · Gateway · Staking reward · Payment …)
  const BADGE = { relayin: ["Relay fee", "in"], gateway: ["Gateway", "gateway"], hosting: ["Hosting", "host"], reward: ["Relay reward", "reward"], stakereward: ["Staking reward", "stake"],
    pay: ["Payment", "pay"], gift: ["Gift", "pay"], relayout: ["Relay cost", "out"], ticket: ["Wage ticket", "cycle"], name: ["Name", "name"], search: ["Search", "name"] };
  function badge(e) {
    const b = BADGE[e.kind === "pay" && e.gift ? "gift" : e.kind];
    return b ? `<i class="hs-src s-${b[1]}">${esc(b[0])}</i>` : "";
  }

  // hang the card into the Relay page (ui/connect.js CN.page("earn") via PAGES.relay): after the «passed on» block of
  // task 451b (hm-flow), else after the hero numbers. Called once from ui/home.js when the page scripts are loaded.
  let hooked = false;
  function hook() {
    if (hooked || typeof PAGES === "undefined" || typeof PAGES.relay !== "function") return;   // PAGES is a const of app.js, not on window
    hooked = true;
    const old = PAGES.relay;
    PAGES.relay = function () {
      const html = old.apply(this, arguments);
      if (html.indexOf("cn-earn-det") >= 0) return html;   // 0.107: the page folds the rows itself (ui/connect.js)
      let i = html.indexOf('class="glass hm-sec hm-flow"');
      i = i < 0 ? html.indexOf("</section>") : html.indexOf("</section>", i);
      return i < 0 ? html : html.slice(0, i + 10) + card() + html.slice(i + 10);
    };
  }
  document.addEventListener("click", (e) => {   // the short number tapped: the exact value, tapped again: short (like .po-num)
    const b = e.target.closest(".er-num[data-cn-full]"); if (!b) return;
    const f = b.dataset.cnFull.split(" · ")[0]; b.textContent = b.textContent === f ? b.dataset.short : f;
  });
  window.Earnings = { rows, rowsHtml, card, origins, badge, hook, SOURCES, BADGE };
})();
