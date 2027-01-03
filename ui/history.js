// BYTE app · History (owner 15.12. 17:27 on the Laptop: «That is not nicely done»): everything that came and went, grouped
// by day, newest first. Icons before text, in green / out red, numbers short with the full value on a tap, no ids or hashes in
// the list. Payments with their class (owner 14.12. 18:14): green shield Secure, amber clock Offline payment.
// Many small things become one row a day: relay receipts («Relay for others»), the invoices the relays charged for my traffic
// («Relays for you») and the messages of one chat. Sources: HS (mychat.js: payments + chats) and the node's events paid,
// earned, name and search, kept here in localStorage because the node forgets its events at a restart.
"use strict";
(() => {
  Object.assign(I, {
    hs_relay: '<circle cx="5" cy="12" r="2.2"/><circle cx="19" cy="12" r="2.2"/><path d="M7.2 12h9.6"/><path d="m13.5 8.5 3.3 3.5-3.3 3.5"/>',
    hs_name: '<circle cx="12" cy="12" r="3.6"/><path d="M15.6 12v1.6a2.2 2.2 0 0 0 4.4 0V12a8 8 0 1 0-3.2 6.4"/>',
    hs_search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>',
    hs_all: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2"/>',
    hs_down: '<path d="m6 9 6 6 6-6"/>',
    hs_reward: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  });

  // ---- the node's other events: relays, names, search (one store, the last 2000)
  const NET = {
    KEY: "byte.history.net",
    all() { try { return this.fix(JSON.parse(localStorage.getItem(this.KEY) || "[]") || []); } catch (e) { return []; } },
    // rows stored by older versions (task d441, owner 25.12.2026 23:54 «with the round rewards it is not clear what was for
    // staking and what was for relaying»): a reward row without its round number gets it from its text, and a row that
    // still holds the staking share inside the relay share (amount = all roles together) is split into the two rows
    fix(rows) {
      let changed = false;
      const out = [], ids = new Set(rows.map((y) => y && y.id));
      for (const x of rows) {
        if (x && (x.kind === "reward" || x.kind === "stakereward")) {
          if (x.round == null) { const m = /round (\d+)/.exec(x.text || ""); if (m) { x.round = +m[1]; changed = true; } }
          const ro = x.roles || {}, confirm = big(ro.confirm), sum = Object.values(ro).reduce((a, v) => a + big(v), 0n);
          if (x.kind === "reward" && confirm > 0n && big(x.amount) === sum && !ids.has(`${x.id}:stakereward`)) {
            changed = true;
            out.push({ ...x, who: "Relay reward", amount: (sum - confirm).toString() });
            out.push({ ...x, kind: "stakereward", id: `${x.id}:stakereward`, who: "Staking reward", amount: confirm.toString(), roles: undefined, text: `${STAKE_WHY} · round ${x.round}` });
            continue;
          }
        }
        out.push(x);
      }
      if (changed) localStorage.setItem(this.KEY, JSON.stringify(out.slice(-2000)));
      return out;
    },
    // the network an entry belongs to (first 16 hex of the network id), like the payments in ui/mychat.js
    net() { return S.mesh && S.mesh.network_id ? String(S.mesh.network_id).slice(0, 16) : ""; },
    // an entry of an EARLIER network: it carries another network id, or (rows stored before 0.83, without one) it is
    // older than the start of this network (status rounds.start). The node deletes its own events at a network change
    // (dress rehearsal 6, 21.12.2026); this store is a cache of them and follows. owner 21.12.2026 17:31: «Wage
    // tickets −96 B» = 87 tickets of dress rehearsal 5 (00:05–14:25) + 9 of the new network, summed as one day (task e325).
    earlier(x) {
      const n = this.net(), t0 = (S.mesh && S.mesh.rounds && S.mesh.rounds.start) || 0;
      return x.net ? !!n && x.net !== n : !!t0 && (x.time || 0) < t0;
    },
    take(events) {
      const have = this.all(), ids = new Set(have.map((x) => x.id)), n = this.net();
      let fresh = false;
      for (const e of events || []) {
        if (!e || !["paid", "earned", "name", "search", "round", "wage_ticket"].includes(e.type)) continue;
        const id = `${e.type}:${e.t}`, txt = e.text || "";
        if (ids.has(id)) continue;
        let x = null;
        const more = [];   // a second row the same event makes (the gateway's part of a receipt, the staking part of a round; task 909d)
        if (e.type === "paid" && e.amount) x = { kind: "relayout", out: true, amount: e.amount, who: (txt.match(/^Invoice from (.+?) paid/) || [])[1] || "" };
        else if (e.type === "earned" && e.amount) {
          const who = (txt.match(/^Receipt from (.+?) accepted/) || [])[1] || (/^Unlocked/.test(txt) ? "Unlocked file" : "");
          // the node says what the receipt paid for (byte-mesh mesh/earnings.py): the exit to the internet and own pages
          // are rows of their own, the rest is relaying
          const g = BigInt(e.gateway || 0), h = BigInt(e.hosting || 0), rest = BigInt(e.amount) - g - h;
          if (g > 0n) more.push({ kind: "gateway", out: false, amount: g.toString(), who });
          if (h > 0n) more.push({ kind: "hosting", out: false, amount: h.toString(), who });
          if (rest > 0n || !more.length) x = { kind: "relayin", out: false, amount: (rest > 0n ? rest : BigInt(e.amount)).toString(), who };
          else { x = more.shift(); }
        } else if (e.type === "name") {
          const nm = (txt.match(/(@[\w.-]+|[\w-]+\.byte)/) || [])[1] || "";
          const what = /another confirmed record came first/.test(txt) ? "Someone else was first · nothing charged" : /provisionally/.test(txt) ? "Yours for now · not confirmed yet"
            : /is confirmed|confirmed$|, confirmed/.test(txt) ? "Confirmed" : /^Claimed/.test(txt) ? "Claimed" : "Updated";
          if (nm) x = { kind: "name", who: nm, text: what };
        } else if (e.type === "round" && (e.amount || e.amount_text)) {
          // the round reward: what the rule paid this device, by role (byte-mesh rounds.py, task 27a7)
          // the place lot (relaying) and the stakers' share are two rows (owner 23.12.2026, task 909d: four sources apart)
          const ro = e.roles || {}, big = (v) => BigInt(String(v || 0).split(".")[0] || 0);
          const stake = big(ro.confirm), all = big(e.amount_text || e.amount), lot = all - stake;
          // the part of each share that came from FEES, the rest is issuance (node 0.132, task e5bb); rows of an older node
          // carry no `fees` at all: the split of that row stays unknown instead of guessed
          const fr = e.fee_roles, feeStake = fr ? big(fr.confirm) : null, feeLot = fr ? big(fr.relay) + big(fr.route) + big(fr.start) : null;
          if (all <= 0n) continue;   // a round that paid this device nothing (no chip place) is no row: «+0 B · 89 rounds» said nothing (task 4c8f, W8 / M6 / R19)
          // words for people (owner 25.12.2026 22:35 and 23:54, tasks 16d3 + d441: «with the round rewards it is not clear,
          // what was for staking and what was for relaying»): no row is called «Round reward» any more; the round reward
          // comes as two rows, «Relay reward» (80 %, the chip place) and «Staking reward» (20 %, the locked balance)
          if (stake > 0n) more.push({ kind: "stakereward", out: false, amount: stake.toString(), who: "Staking reward", text: `${STAKE_WHY} · round ${e.round}`, round: e.round, ...(fr ? { fees: feeStake.toString() } : {}) });
          if (lot > 0n || !more.length) x = { kind: "reward", out: false, amount: (lot > 0n ? lot : all).toString(), who: "Relay reward", text: `${RELAY_WHY} · round ${e.round}`, roles: ro, round: e.round, ...(fr ? { fees: feeLot.toString() } : {}) };
          else x = more.shift();
        } else if (e.type === "wage_ticket" && e.amount) x = { kind: "ticket", out: true, amount: e.amount, who: "Wage ticket", text: `round ${e.round} · into the relay pot` };
        else if (e.type === "search") {
          const n = +((txt.match(/read (\d+) site/) || [])[1] || 0);
          x = { kind: "search", who: "BYTE Search", n, text: `${n} site${n === 1 ? "" : "s"} read` };
        }
        if (!x) continue;
        x.id = id; x.time = e.t || now(); if (n) x.net = n; have.push(x); ids.add(id); fresh = true;
        more.forEach((y, i) => { y.id = `${id}:${y.kind}`; y.time = x.time; if (n) y.net = n; have.push(y); ids.add(y.id); });
      }
      const keep = have.filter((x) => !this.earlier(x));   // entries of an earlier network leave for good
      if (keep.length !== have.length) fresh = true;
      if (fresh) localStorage.setItem(this.KEY, JSON.stringify(keep.slice(-2000)));
    },
  };
  window.HSNET = NET;
  // the two shares of the round reward in five words each (byte-mesh mesh/reward.py: 80 % to the verified chip places on the
  // closing list in equal parts, 20 % to the stakers by stake; owner 15.12.2026 19:47 + 21.12.2026 22:41)
  // short, and FIRST in the line: on a phone the line ends after about 30 letters («133 rounds · about 2…» hid the share,
  // real screenshot of the PC app 26.12.2026); the opened row has the whole sentence
  const RELAY_WHY = "80 % relay share", STAKE_WHY = "20 % staking share";
  // «· fees 12 MB» at the end of a collapsed reward row, only when the node says some of it came from fees (task e5bb)
  const feeTag = (e) => (e.fees != null && big(e.fees) > 0n ? ` · ${fmtShort(big(e.fees).toString())} from network fees` : "");   // task a9ed
  const isReward = (e) => e.kind === "reward" || e.kind === "stakereward";
  const rd = refreshData;
  refreshData = function (...a) { const r = rd.apply(this, a); try { NET.take(S.mesh && S.mesh.events); } catch (e) { /* never stop the refresh */ } return r; };

  // ---- names instead of hashes: a received payment carries only the account («077762a6…»). A relay receipt arrives as
  // «received» and «earned» in the same second with the same amount: the earned event names the device.
  const HASH = /^[0-9a-f]{6,}…?$/i;
  // An account once named that way names its other payments too (ACC: account prefix -> device name).
  function nameOf(who, time, amount, net, ACC) {
    if (!HASH.test(who || "")) return { who };
    const pre = String(who).replace("…", "");
    const r = net.find((x) => x.kind === "relayin" && x.amount === amount && Math.abs(x.time - time) < 3);
    if (r) { if (r.who) ACC[pre] = r.who; return { who: r.who, relay: r }; }
    if (ACC[pre]) return { who: ACC[pre] };
    const k = Object.values(S.chats || {}).find((c) => c.adr && c.adr.startsWith(pre));
    if (k) return { who: DN.apply({ id: k.adr, name: k.name }).name };
    return { who: "Unknown sender", hid: pre };
  }
  // one line of a message, no raw links or endless characters
  const clean = (t) => String(t || "").replace(/byte-share:\S+|https?:\/\/\S+/g, "🔗 link").replace(/(\S)\1{11,}/g, "$1$1$1…").replace(/\s+/g, " ").trim().slice(0, 140);

  const dayKey = (t) => { const d = new Date(t * 1000); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };
  function dayName(t) {
    const k = dayKey(t);
    if (k === dayKey(now())) return "Today";
    if (k === dayKey(now() - 86400)) return "Yesterday";
    const d = new Date(t * 1000), y = new Date().getFullYear() !== d.getFullYear();
    return d.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short", ...(y ? { year: "numeric" } : {}) });
  }
  const clock = (t) => new Date(t * 1000).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  const exact = (t) => new Date(t * 1000).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit" });

  // a units value as BigInt: digit string, Number (also above 2^53 in exponent form), or text with decimals (whole part)
  // exact units: digit strings as they are, plain numbers through Math.trunc (String(2e23) would be "2e+23")
  const big = (x) => { try { return typeof x === "number" ? (Number.isFinite(x) ? BigInt(Math.trunc(x)) : 0n) : BigInt(String(x == null ? 0 : x).split(".")[0].replace(/[^\d-]/g, "") || 0); } catch (e) { return 0n; } };
  // many small things of a kind become one row a day (gateway, hosting and the stakers' share since task 909d)
  const BUNDLED = ["relayin", "relayout", "search", "reward", "ticket", "gateway", "hosting", "stakereward"];
  // ---- all entries, bundled per day
  // a round reward row of 0 B (rounds stored before task 4c8f on a device without a chip place) says nothing: left out
  const empty = (x) => (x.kind === "reward" || x.kind === "stakereward") && big(x.amount) <= 0n;
  function entries() {
    const net = NET.all().filter((x) => !NET.earlier(x) && !empty(x)), out = [];
    const used = new Set();   // relay receipts already shown as the received payment they belong to
    const ACC = {}, hs = HS.rows();
    for (const e of hs) if (!e.out && e.kind === "pay") nameOf(e.who, e.time, e.amount, net, ACC);   // learn the names first
    for (const e of hs) {
      if (e.kind === "msg") { out.push({ ...e, text: clean(e.text) }); continue; }
      const n = e.out ? { who: e.who } : nameOf(e.who, e.time, e.amount, net, ACC);
      if (n.relay) { used.add(n.relay.id); out.push({ kind: "relayin", out: false, time: e.time, who: n.who, amount: e.amount, state: e.state, cert: e.cert }); continue; }
      out.push({ ...e, who: n.who, hid: n.hid });
    }
    for (const x of net) if (!used.has(x.id)) out.push({ ...x });
    out.sort((a, b) => (b.time || 0) - (a.time || 0));
    // bundles: one row a day for relay receipts, relay invoices, messages of one chat, searches
    const rows = [], open = new Map();
    for (const e of out) {
      const key = e.kind === "msg" ? `msg:${e.adr || e.who}` : BUNDLED.includes(e.kind) ? e.kind : null;
      const bk = key && `${dayKey(e.time)}|${key}`;
      // sums in BigInt: a round reward passes 2^53 units (493 EB on the PC, 16.12.); a row with a broken amount («1.5», text)
      // is summed as its whole part and never blanks the page (task eedf)
      try {
        if (bk && open.has(bk)) { const b = open.get(bk); b.parts.push(e); if (e.amount) b.amount = (big(b.amount) + big(e.amount)).toString(); if (e.n) b.n += e.n;
          if (isReward(e)) b.fees = b.fees == null || e.fees == null ? null : (big(b.fees) + big(e.fees)).toString();   // unknown stays unknown (task e5bb)
          if (e.state && e.state !== "secure") b.state = e.state; continue; }
        const r = { ...e, parts: [e], amount: e.amount ? big(e.amount).toString() : 0, ...(isReward(e) ? { fees: e.fees == null ? null : big(e.fees).toString() } : {}), key: `${e.kind}:${e.time}:${e.rid || e.id || e.who}` };
        if (bk) open.set(bk, r);
        rows.push(r);
      } catch (err) { /* one bad row: skipped, the rest of the day stays */ }
    }
    // the two shares of a day know each other (task d441): the opened row says «relay share + staking share = round reward»
    for (const r of rows) {
      if (!isReward(r)) continue;
      const o = open.get(`${dayKey(r.time)}|${r.kind === "reward" ? "stakereward" : "reward"}`);
      r.other = o ? { amount: o.amount, rounds: o.parts.length, fees: o.fees } : null;
    }
    // the wage tickets of a day against the ticket money that came back the same day in the round reward: the drawn
    // relays get the tickets of a round (byte-mesh lottery.py, reward role «route»; the reward rows carry it as roles.route)
    for (const r of rows) {
      if (r.kind !== "ticket") continue;
      const rw = open.get(`${dayKey(r.time)}|reward`);
      r.back = rw ? rw.parts.reduce((a, p) => a + BigInt(((p.roles || {}).route || 0).toString().split(".")[0] || 0), 0n).toString() : "0";
    }
    return rows;
  }

  // ---- look of one row
  // every row names its origin in a word (owner 16.12.2026 11:08 «not transparent where my money comes from»)
  // what a sent payment really cost in relay fees (node pay_out.cost, BYTE): «· fee 2.02», nothing when it was free (task c7cd)
  const payFee = (e) => (e.out && Number(e.cost) > 0 ? ` · fee ${typeof fmtByte === "function" ? fmtByte(Number(e.cost)) : Number(e.cost)}` : "");
  const LOOK = {
    // the payer's note (POST /api/pay {note}, signed into the receipt) is the first word of the row: a test payment of an
    // agent reads «Test payment by Assistant» instead of looking like money from nowhere (owner 23.12.2026, task 5f05)
    // a seller payment (ui/seller.js, task 6d91): the item is the first word («Coffee · Paid to @shop»)
    // a visit reward (byte-mesh mesh/visitpay.py) carries «Paid for visiting <site>»: the owner's row says «Paid a visitor of <site>»
    // a look at a paid profile field (ui/pfields.js, note «Profile view · Birthday · <12 hex of the viewer's tag>», task 2b3b
    // W3): the owner reads what it earned it for, the viewer what it paid for
    pay: (e) => (/^Profile view · /.test(e.note || "") ? { icon: e.out ? "send" : "receive", tone: e.out ? "out" : "in",
      title: e.out ? "Profile view" : "Earned from profile views", sub: `${e.note.slice(15).replace(/ · [0-9a-f]{12}$/, "")} · ${e.out ? "paid to" : "seen by"} ${e.who}` } : {
      icon: e.out ? "send" : "receive", tone: e.out ? "out" : "in", title: e.item ? e.item : e.note ? (e.out && /^Paid for visiting /.test(e.note) ? "Paid a visitor of " + e.note.slice(18) : e.note) : e.who,
      sub: (e.item ? `${e.out ? "Paid to" : "Sold to"} ${e.who}${e.out && e.rated ? " · rated" : ""}` : e.note ? `${e.out ? "Sent to" : "Received from"} ${e.who}` : e.out ? "Sent" : "Received") + payFee(e) }),
    // the relay share of the round reward: every verified chip place on the closing list of a round gets the same part of
    // the 80 %; bundled per day the row says how many rounds and what one round brought (tasks 16d3 + d441)
    reward: (e) => ({ icon: "hs_reward", tone: "in", title: "Relay reward", sub: `${RELAY_WHY} · ${e.parts.length > 1 ? `${e.parts.length} rounds · ${perRound(e)} a round` : roundOf(e)}${feeTag(e)}` }),
    // the staking share of the round reward (20 %, owner 15.12.2026 19:47), apart from the relay share (tasks 909d, 16d3, d441)
    stakereward: (e) => ({ icon: "stake", tone: "in", title: "Staking reward", sub: `${STAKE_WHY} · ${e.parts.length > 1 ? `${e.parts.length} rounds · ${perRound(e)} a round` : roundOf(e)}${feeTag(e)}` }),
    // the exit to the internet and own pages, told apart from relaying by the node (byte-mesh mesh/earnings.py, task 909d)
    gateway: (e) => ({ icon: "er_gateway", tone: "in", title: "Gateway", sub: e.parts.length > 1 ? `${e.parts.length} receipts · pages fetched for ${whoList(e)}` : `pages fetched from the internet for ${e.who}` }),
    // «Earn for every visit» (task 37d2): the host's part of a receipt = visitors of the own sites, pages and programs
    hosting: (e) => ({ icon: "er_host", tone: "in", title: "Earned from visits", sub: e.parts.length > 1 ? `${e.parts.length} receipts · visits to your site from ${whoList(e)}` : `a visit to your site from ${e.who}` }),
    // one ticket a round (byte-mesh rounds.py, setting wage_ticket): the row grows by one every round and starts again each
    // day. owner 21.12.2026 13:36 «Wage tickets 82 Bytes» looked like a fee that never changed: say what it is in the line
    // no minus (owner 21.12.2026 17:31 «schon wieder minus 96 bytes»): a ticket is not a loss, it goes into the relay
    // pot and comes back as round reward; the line says how much of the ticket money came back the same day
    ticket: (e) => ({ icon: "hs_relay", tone: "cycle", title: e.parts.length > 1 ? "Wage tickets" : "Wage ticket",
      sub: (e.parts.length > 1 ? `${e.parts.length} rounds · ${fmtShort(e.parts[0].amount)} a round into the relay pot` : `${e.text}`)
        + (e.back && e.back !== "0" ? ` · ${fmtShort(e.back)} back as round reward` : " · back as round reward") }),
    msg: (e) => ({ icon: "chat", tone: "msg", title: e.who, sub: e.parts.length > 1 ? `${e.parts.length} messages · ${e.parts[0].out ? "You: " : ""}${e.parts[0].text}` : `${e.out ? "You: " : ""}${e.text}` }),
    relayin: (e) => ({ icon: "hs_relay", tone: "in", title: "Relay fee", sub: e.parts.length > 1 ? `${e.parts.length} receipts · data carried for ${whoList(e)}` : `data carried for ${e.who}` }),
    relayout: (e) => ({ icon: "hs_relay", tone: "out", title: "Relay fees paid", sub: e.parts.length > 1 ? `${e.parts.length} invoices · ${whoList(e)} carried your data` : `${e.who} carried your data` }),
    name: (e) => ({ icon: "hs_name", tone: "name", title: e.who, sub: `Name · ${e.text}` }),
    search: (e) => ({ icon: "hs_search", tone: "name", title: "BYTE Search", sub: `${e.n} site${e.n === 1 ? "" : "s"} read` + (e.parts.length > 1 ? ` · ${e.parts.length} runs` : "") }),
  };
  // what one round of a bundle brought: the same amount when all rounds paid alike, else «about» the average (task 16d3)
  const perRound = (e) => { const v = e.parts.map((p) => big(p.amount)); const sum = v.reduce((a, b) => a + b, 0n), n = BigInt(v.length || 1); return v.every((x) => x === v[0]) ? fmtShort(v[0].toString()) : `about ${fmtShort((sum / n).toString())}`; };
  const roundOf = (e) => (e.round != null ? `round ${e.round}` : "one round");
  const whoList = (e) => { const w = [...new Set(e.parts.map((p) => p.who).filter(Boolean))]; return w.slice(0, 2).join(", ") + (w.length > 2 ? ` +${w.length - 2}` : ""); };
  const isPay = (e) => e.kind === "pay";
  // three classes of a payment: secure (green shield), offline (amber clock), and NO class recorded (grey «Not checked»,
  // task eedf: a missing state was shown as Secure before). Only state === "secure" is Secure.
  const offline = (e) => isPay(e) && e.state && e.state !== "secure" && e.state !== "earlier" && e.state !== "unknown";
  const unknown = (e) => isPay(e) && (!e.state || e.state === "unknown");
  const uncovered = (e) => offline(e) && e.why === "uncovered";
  const earlier = (e) => isPay(e) && e.state === "earlier";
  const cycle = (e) => e.kind === "ticket";   // money that goes around: shown without a sign
  const money = (e) => (e.amount ? `${cycle(e) ? "" : e.out ? "−" : "+"}${fmtShort(e.amount)}` : "");

  // the source badge (ui/earnings.js), left out when it would only repeat the title (Relay reward · Relay reward; task d441)
  const badgeOf = (e, title) => { const b = window.Earnings ? Earnings.badge(e) : ""; return b.includes(`>${esc(title)}<`) ? "" : b; };
  let OPEN = "";   // the row open for its details
  function row(e) {
    const L = LOOK[e.kind](e), on = OPEN === e.key;
    const mark = isPay(e) && !earlier(e) ? `<i class="hs-mark ${unknown(e) ? "nc" : offline(e) ? "off" : "ok"}">${ic(unknown(e) || offline(e) ? "clock" : "shield")}</i>` : "";
    // the class of a payment stays readable in the line (README «always visible»), the rest of the words wait for a tap
    const cls = earlier(e) ? `<span class="c-old">Earlier test network · not in this one</span>` : isPay(e) ? `<span class="${unknown(e) ? "c-nc" : offline(e) ? "c-off" : "c-ok"}">${unknown(e) ? "Not checked" : uncovered(e) ? "Offline payment · cannot be confirmed here" : offline(e) ? "Offline payment · unconfirmed" : "Secure"}</span>` : "";
    const check = offline(e) && e.out && e.rid ? `<button class="chip hs-check" data-paycheck="${esc(e.rid)}">${ic("load")}Check</button>` : "";
    return `<div class="hs-item ${on ? "open" : ""}"><div class="hs-line" role="button" tabindex="0" data-hs-key="${esc(e.key)}">
      <span class="hs-ball t-${L.tone}">${ic(L.icon)}${mark}</span>
      <span class="hs-t"><b>${esc(L.title)}</b><small>${badgeOf(e, L.title)}${esc(L.sub)}${cls ? " · " : ""}${cls}</small></span>
      <span class="hs-r">${e.amount ? `<b class="hs-amt ${cycle(e) ? "cycle" : e.out ? "out" : "in"} ${offline(e) || unknown(e) || earlier(e) ? "wait" : ""}">${money(e)}</b>` : ""}<small>${check || clock(e.time)}</small></span>
    </div>${on ? detail(e) : ""}</div>`;
  }
  function detail(e) {
    const lines = [];
    // the amount in byte units like the row (0.65), the exact value in small under it (it read «−4,030,743.89 BYTE» alone; task 4c8f, R7)
    if (e.amount) lines.push(`<div class="hs-full ${cycle(e) ? "cycle" : e.out ? "out" : "in"}">${cycle(e) ? "" : e.out ? "−" : "+"}${esc(fmtShort(e.amount))}<span>${isPay(e) ? (e.out ? " · sent" : " · received") : cycle(e) ? " · into the relay pot" : ""}</span></div><div class="hs-exact">= ${esc(fmtExact(e.amount))}</div>`);
    if (earlier(e)) lines.push(`<div class="hs-class off">${ic("clock")}<span>From the test network before the main network. It never counts here and needs nothing from you.</span></div>`);
    else if (unknown(e)) lines.push(`<div class="hs-class nc">${ic("clock")}<span>Not checked · no online check recorded for this payment.</span></div>`);
    else if (isPay(e) || e.state) lines.push(`<div class="hs-class ${offline(e) ? "off" : "ok"}">${ic(offline(e) ? "clock" : "shield")}<span>${uncovered(e)
      ? "Offline payment · Cannot be confirmed from this device: the payer is not covered in the list this device holds."
      : offline(e) ? "Offline payment · not confirmed yet. Your device asks the confirmers by itself while it is online; then it counts."
      : `Secure${e.cert ? ` · checked by ${e.cert} confirmer${e.cert === 1 ? "" : "s"}` : " · checked online"}`}</span></div>`);
    if (isReward(e)) {
      // owner 25.12.2026 23:54 (task d441): what the share is, the day's two shares with their sum, and every round apart
      const mine = big(e.amount), other = e.other ? big(e.other.amount) : 0n, relay = e.kind === "reward" ? mine : other, stake = e.kind === "reward" ? other : mine;
      lines.push(`<div class="hs-class ok">${ic(e.kind === "reward" ? "hs_reward" : "stake")}<span>${e.kind === "reward"
        ? "Relay share: 80 % of every round reward go in equal parts to the verified chip places on the closing list of the round. This is the part of your device's chip place."
        : "Staking share: 20 % of every round reward go to the stakers by the balance they locked. This is your part."}</span></div>`);
      // issuance (new BYTE) and fees (name fees etc. the round pays out again) of this share, each on a line of its own (task e5bb)
      const split = (what, tot, fees) => fees == null ? "" : `<div class="hs-split"><b>${esc(what)}</b>`
        + `<span><i>${FeeShare.NEW}</i> ${esc(fmtShort((big(tot) - big(fees)).toString()))}</span><span><i>${FeeShare.FROM_FEES}</i> ${esc(fmtShort(big(fees).toString()))}</span></div>`;
      lines.push(split(e.kind === "reward" ? "Relay reward" : "Staking reward", e.amount, e.fees));
      // task a9ed: when fees of others are in it, say in one line where they come from (ui/feeshare.js)
      if (e.fees != null && big(e.fees) > 0n) lines.push(`<div class="hs-class ok">${ic("mesh")}<span><b>${FeeShare.NAME_FEES}</b> · ${FeeShare.HOW}</span></div>`);
      if (e.other && e.fees != null && e.other.fees != null) lines.push(split(`Both shares ${dayName(e.time).toLowerCase()}`, (mine + other).toString(), (big(e.fees) + big(e.other.fees)).toString()));
      lines.push(`<div class="hs-sum">Round reward ${esc(dayName(e.time).toLowerCase())}: relay ${esc(fmtShort(relay.toString()))} + staking ${esc(fmtShort(stake.toString()))} = ${esc(fmtShort((relay + stake).toString()))}</div>`);
      lines.push(`<div class="hs-parts hs-rounds">${[...e.parts].sort((a, b) => (b.round || 0) - (a.round || 0) || (b.time || 0) - (a.time || 0)).map((p) => `<div><span>${p.round != null ? `Round ${esc(p.round)}` : esc(p.text || "Round")}</span><small>${clock(p.time)} · +${esc(fmtShort(p.amount))}${p.fees != null && big(p.fees) > 0n ? ` · ${esc(fmtShort(p.fees))} from network fees` : ""}</small></div>`).join("")}</div>`);
    }
    if (e.parts.length > 1 && !isReward(e)) lines.push(`<div class="hs-parts">${e.parts.slice(0, 8).map((p) => `<div><span>${esc(e.kind === "msg" ? (p.out ? "You: " : "") + p.text : p.who || p.text || "")}</span><small>${clock(p.time)}${p.amount ? ` · ${cycle(e) ? "" : p.out ? "−" : "+"}${esc(fmtShort(p.amount))}` : ""}</small></div>`).join("")}${e.parts.length > 8 ? `<div class="hs-more">+${e.parts.length - 8} more</div>` : ""}</div>`);
    if (e.kind === "ticket") lines.push(`<div class="hs-class ok">${ic("hs_relay")}<span>Your device paid a wage ticket into the relay pot of the round reward: your own setting (wage ticket; off unless you turned it on, nobody needs a ticket to earn: taking part with a verified chip is the lot). After the round three relays with a chip are drawn for it; they get the ticket, and their part of the 80 % relay pot grows by it. One row a day. Not a loss: ${e.back && e.back !== "0" ? `${esc(fmtShort(e.back))} of ticket money came back to you today as round reward` : "ticket money comes back to you as round reward whenever your device is drawn"}; the row shows no minus.</span></div>`);
    if (e.note) lines.push(`<div class="hs-class ok">${ic("chat")}<span>Note of the payer: «${esc(e.note)}» (signed into the receipt)</span></div>`);
    if (e.item) lines.push(`<div class="hs-class ok">${ic("qr")}<span>${e.out ? "Paid for" : "Sold"}: «${esc(e.item)}» (the seller's request, its id signed into the receipt)</span></div>`);
    if (e.hid) lines.push(`<div class="hs-id">Account ${esc(e.hid)}…</div>`);
    lines.push(`<div class="hs-when">${esc(exact(e.time))}</div>`);
    const acts = [];
    if (e.kind === "msg" && e.adr) acts.push(`<button class="chip" data-hs-chat="${esc(e.adr)}">${ic("chat")} Open chat</button>`);
    // a payment to a seller: rate it once (ui/seller.js binds the tap); «Rated» when done, a new rating replaces the old one
    if (isPay(e) && e.out && e.rid && e.seller && !earlier(e) && window.SL) acts.push(`<button class="chip ${e.rated ? "" : "on"}" data-sl-rate="${esc(e.rid)}" data-sl-name="${esc(e.who)}" data-sl-item="${esc(e.item || "")}">${ic("star")} ${e.rated ? "Change rating" : "Rate seller"}</button>`);
    return `<div class="hs-detail">${lines.join("")}${acts.length ? `<div class="hs-acts">${acts.join("")}</div>` : ""}</div>`;
  }

  // draft 1.1.2027 (branch ia-five-tabs, owner 14:36/14:37): the rows of what this device EARNED (relay wage, relay reward,
  // staking reward, gateway and hosting fees, wage tickets) sit on the Earn tab (ui/earn.js, the same rows); History keeps
  // what was sent and received, what this device paid (relays, names, searches) and the messages. No row stands twice.
  // owner 1.1.2027 14:53: ONE history, here, with tabs; every other page shows a «Recent» excerpt of the same rows
  // (HSUI.recent) and «See all» leads here with the matching tab. No second store: every row comes from entries().
  const EARNED = ["relayin", "reward", "stakereward", "gateway", "hosting", "ticket"];
  const TAB_KINDS = { pay: ["pay", "name", "search", "msg"], stake: ["stakereward"], relay: ["relayin", "relayout", "reward", "ticket"], fees: ["gateway", "hosting"] };
  const FILTERS = [["all", "All", "hs_all"], ["pay", "Payments", "coin"], ["stake", "Staking", "stake"], ["relay", "Relay", "hs_relay"], ["fees", "Fees", "mesh"], ["stats", "Stats", "xp_speed"]];
  const inFilter = (f, e) => f === "all" || f === "stats" || (TAB_KINDS[f] || []).includes(e.kind);
  const EARN_TABS = { all: EARNED, relay: TAB_KINDS.relay, stake: TAB_KINDS.stake, fees: TAB_KINDS.fees };
  let SHOW = 30;   // days shown, more on «Show more»

  PAGES.history = () => {
    const f = (S.opt || {}).filter || "all";
    let all = [];
    try { all = entries(); } catch (e) { all = []; }   // a broken store never blanks the page: the empty state says so
    const l = all.filter((e) => inFilter(f, e));
    // on top: where your balance comes from: the four sources with today / 7 days / in total (ui/earnings.js, task 909d;
    // before: ui/payout.js origins from the counters alone)
    const days = [];
    for (const e of l) { const k = dayKey(e.time); if (!days.length || days[days.length - 1].k !== k) days.push({ k, t: e.time, rows: [] }); days[days.length - 1].rows.push(e); }
    const shown = days.slice(0, SHOW);
    const tabs = `<div class="hs-filter">${FILTERS.map(([k, n, i]) => `<button class="chip ${f === k ? "on" : ""}" data-f="${k}">${ic(i)}<span>${n}</span></button>`).join("")}</div>`;
    // «Where your balance comes from» (received, sent, relay fees, paid to relays, balance now; ui/earnings.js) heads Stats:
    // the draft had dropped it from the top of History, no other page carries it (1.1.2027, taking over variant A)
    if (f === "stats") return tabs + (window.Earnings ? Earnings.origins() : window.Payout ? Payout.origins() : "") + stats(all);
    return `${tabs}
      ${shown.length ? shown.map((d) => `<section class="hs-day"><h3>${esc(dayName(d.t))}</h3><div class="glass hs-card">${d.rows.map(row).join("")}</div></section>`).join("")
        : `<div class="glass hs-card"><div class="empty">${ic("clock")}<b>Nothing here yet</b><small>Payments, messages and relays show up here</small></div></div>`}
      ${days.length > SHOW ? `<div class="center"><button class="chip" id="hs-more">${ic("hs_down")} Show older days</button></div>` : ""}`;
  };
  // ---- Stats (owner 14:52): what this device earned and paid per day, the last 14 days, from the rows above (nothing
  // invented: a day without rows is an empty bar). Two single-hue bar charts (one measure each, never two scales), thin
  // bars with rounded ends, a 2 px gap, a hover title on every bar, the numbers in byte units; the table under each chart.
  const DAYS = 14;
  function perDay(rows, pick) {
    const out = [];
    for (let i = DAYS - 1; i >= 0; i--) { const t = now() - i * 86400, k = dayKey(t); let s = 0n; for (const e of rows) if (dayKey(e.time) === k && pick(e)) s += big(e.amount); out.push({ k, t, sum: s }); }
    return out;
  }
  function barChart(title, days, tone) {
    const max = days.reduce((m, d) => (d.sum > m ? d.sum : m), 0n), W = 320, H = 96, gap = 2, bw = Math.floor((W - gap * (DAYS - 1)) / DAYS);
    const bars = days.map((d, i) => { const h = max > 0n ? Math.max(d.sum > 0n ? 4 : 0, Number(d.sum * 1000n / max) * (H - 4) / 1000) : 0; const x = i * (bw + gap), y = H - h;
      return `<g class="hs-bar"><title>${esc(dayName(d.t))}: ${esc(fmtAmount(d.sum.toString()))}</title><rect x="${x}" y="0" width="${bw}" height="${H}" fill="transparent"/>${h ? `<rect x="${x}" y="${y}" width="${bw}" height="${h}" rx="3" class="hs-bar-fill ${tone}"/>` : `<rect x="${x}" y="${H - 1}" width="${bw}" height="1" class="hs-bar-zero"/>`}</g>`; }).join("");
    const total = days.reduce((s, d) => s + d.sum, 0n), best = days.reduce((m, d) => (d.sum > m.sum ? d : m), days[0]);
    const labels = `<div class="hs-axis"><small>${esc(dayName(days[0].t))}</small><small>today</small></div>`;
    return `<div class="glass hs-card hs-stat"><div class="hs-stat-h"><b>${title}</b><small>${esc(fmtAmount(total.toString()))} in ${DAYS} days${best.sum > 0n ? ` · most on ${esc(dayName(best.t))}: ${esc(fmtAmount(best.sum.toString()))}` : ""}</small></div>
      <svg class="hs-chart" viewBox="0 0 ${W} ${H}" width="100%" height="${H}" role="img" aria-label="${esc(title)}, ${DAYS} days">${bars}</svg>${labels}</div>`;
  }
  function stats(all) {
    const rows = all.filter((e) => e.amount && !e.out || EARNED.includes(e.kind));
    const earned = perDay(all, (e) => EARNED.includes(e.kind) && !e.out), paid = perDay(all, (e) => e.out && e.amount);
    const staked = perDay(all, (e) => e.kind === "stakereward"), relay = perDay(all, (e) => ["relayin", "reward", "ticket"].includes(e.kind) && !e.out);
    void rows;
    const st = (S.mesh && S.mesh.stake) || {}, lv = (S.mesh && S.mesh.relay && S.mesh.relay.live) || {}, c = (S.mesh && S.mesh.counters) || {};
    const facts = `<div class="glass hs-card hs-facts"><div class="hs-fact"><small>Stake share now</small><b>${typeof fmtShare === "function" ? esc(fmtShare(st.share)) : "—"}</b><small>${st.stakers_seen ? `of ${fmtCount(st.stakers_seen)} stakers this device counts` : "not staking"}</small></div>
      <div class="hs-fact"><small>Passed on for others</small><b>${esc(fmtBytes(Number(c.relayed_bytes) || Number(lv.bytes) || 0))}</b><small>${fmtCount(Number(c.relayed_requests) || Number(lv.requests) || 0)} requests in total</small></div>
      <div class="hs-fact"><small>Sent · received by you</small><b>${esc(fmtBytes(Number(c.sent_bytes) || 0))} · ${esc(fmtBytes(Number(c.received_bytes) || 0))}</b><small>data of your own, not relayed</small></div></div>`;
    return `${barChart("Earned per day", earned, "t-in")}${barChart("Paid per day", paid, "t-out")}${barChart("Staking reward per day", staked, "t-stake")}${barChart("Relay wage and reward per day", relay, "t-relay")}${facts}
      <small class="hs-note">The node keeps no day-by-day stake share, relayed data per way or balance line yet: those would be new daily counters of the node (byte-mesh) · everything here comes from this device's rows and the node's counters.</small>`;
  }
  const fmtBytes = (n) => { let v = Math.max(0, Number(n) || 0), i = 0; const U = ["B", "kB", "MB", "GB", "TB"]; while (v >= 1000 && i < U.length - 1) { v /= 1000; i++; } return `${(Math.round(v * 10) / 10).toString()} ${U[i]}`; };
  // «Recent» for another page (Earn, Staking, Publish): the last n rows of a tab in the same row style, «See all» opens History on that tab
  function recent(tab, n, title) {
    const kinds = tab === "all" ? null : EARN_TABS[tab] || TAB_KINDS[tab] || [];
    let all = []; try { all = entries(); } catch (e) { all = []; }
    const l = (kinds ? all.filter((e) => kinds.includes(e.kind)) : all).slice(0, n || 5);
    return `<div class="glass hs-card hs-recent"><div class="hs-stat-h"><b>${esc(title || "Recent")}</b><button class="chip hs-seeall" data-hs-all="${esc(tab)}">${ic("clock", "i")}<span>See all</span></button></div>
      ${l.length ? l.map(row).join("") : `<div class="empty"><span class="hs-emptyline">${tab === "stake" ? "Nothing earned by staking yet" : tab === "relay" ? "Nothing earned by relaying yet" : tab === "fees" ? "No fees earned yet" : "Nothing yet"}</span></div>`}</div>`;
  }
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-hs-all]"); if (b) { S.back = []; go("history", { filter: b.dataset.hsAll }); } });
  // the rows of the Earn tab (ui/earn.js): days of earned rows of one tab, the same row and details as here
  function earnDays(tab) {
    const kinds = EARN_TABS[tab] || EARNED;
    let all = []; try { all = entries(); } catch (e) { all = []; }
    const l = all.filter((e) => kinds.includes(e.kind)), days = [];
    for (const e of l) { const k = dayKey(e.time); if (!days.length || days[days.length - 1].k !== k) days.push({ k, t: e.time, rows: [] }); days[days.length - 1].rows.push(e); }
    return days.slice(0, SHOW).map((d) => `<section class="hs-day"><h3>${esc(dayName(d.t))}</h3><div class="glass hs-card">${d.rows.map(row).join("")}</div></section>`).join("")
      || `<div class="glass hs-card"><div class="empty">${ic("clock")}<b>Nothing earned yet</b><span class="hs-emptyline">${tab === "stake" ? "Lock BYTE under Staking: every certified round pays the stakers" : tab === "fees" ? "Gateway and hosting fees show up here" : "Relay for others: every byte through you pays"}</span></div></div>`;
  }
  function bindRows() {
    document.querySelectorAll("[data-hs-key]").forEach((b) => {
      b.onclick = () => { OPEN = OPEN === b.dataset.hsKey ? "" : b.dataset.hsKey; draw(); };
      b.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); b.onclick(); } };
    });
    document.querySelectorAll("[data-hs-full]").forEach((b) => (b.onclick = () => { const s = b.querySelector("b"); s.textContent = s.textContent === b.dataset.hsFull ? b.dataset.hsShort : b.dataset.hsFull; }));
  }
  window.HSUI = { earnDays, recent, bindRows, EARNED, EARN_TABS, TAB_KINDS, fmtBytes };
  const ha = AFTER.history;
  AFTER.history = (...a) => {
    if (ha) ha(...a);   // the filter chips (app.js)
    document.querySelectorAll("[data-hs-key]").forEach((b) => {
      b.onclick = () => { OPEN = OPEN === b.dataset.hsKey ? "" : b.dataset.hsKey; draw(); };
      b.onkeydown = (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); b.onclick(); } };
    });
    document.querySelectorAll("[data-hs-chat]").forEach((b) => (b.onclick = () => WA.open(b.dataset.hsChat)));
    document.querySelectorAll("[data-paycheck]").forEach((b) => (b.onclick = (e) => { e.stopPropagation(); PayState.check(b.dataset.paycheck); }));
    document.querySelectorAll("[data-hs-full]").forEach((b) => (b.onclick = () => { const s = b.querySelector("b"); s.textContent = s.textContent === b.dataset.hsFull ? b.dataset.hsShort : b.dataset.hsFull; }));
    document.querySelectorAll(".po-num[data-cn-full]").forEach((b) => (b.onclick = () => { const f = b.dataset.cnFull.split(" · ")[0]; b.textContent = b.textContent === f ? b.dataset.short : f; }));   // .er-num: ui/earnings.js
    const m = $("#hs-more"); if (m) m.onclick = () => { SHOW += 30; draw(); };
  };
})();
