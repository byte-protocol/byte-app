// BYTE app · the Explorer from scratch (draft of 1.1.2027, branch ia-five-tabs; owner 14:36: «rounds, certificates, the
// network's payments, a search by @name or round, for a layperson»). Loaded after explorer-tabs.js: the page and its
// drawing are replaced, the data (XP.d of /api/explorer, xpLoad every 5 s), the row details (xpTxDetail, xpAccDetail,
// the round sheet) and the paging (xpList) stay the ones of explorer-tabs.js.
// The page, top down: the search (an @name, a round number, a payment id or the start of an account), ONE hero card in the
// style of the Relay page's «earned today» (the round the network is in, big; one calm line: a round every 10 minutes,
// the last certified round and when), four tiles (Devices, Relays, In circulation, Accounts), then the segments
// Rounds · Payments · Accounts. The Live location map left the Explorer: it has nothing to do with the network's money
// (it stays reachable from Publish › Go live). History (Wallet) keeps only what this device paid, earned and was charged.
(function () {
  "use strict";
  const SEGS = [["rounds", "Rounds", "xp_events"], ["tx", "Payments", "xp_tx"], ["accounts", "Accounts", "xp_accounts"]];
  if (!SEGS.some(([id]) => id === XP.tab)) XP.tab = "rounds";
  const num = (v) => (v == null ? "—" : fmtCount(v));
  const roundEvents = (d) => (d.events || []).filter((e) => e.type === "round");
  // the hero: the round the node counts (status rounds.round), the last certified round of the events, how long ago
  const hero = (d) => {
    const r = (S.mesh && S.mesh.rounds) || {}, cur = Number(r.round) || 0, secs = Number(r.round_s) || 600;
    const last = roundEvents(d).find((e) => e.how === "certified"), stuck = Number(r.stuck) || 0;
    const line = last ? `Round ${num(last.round)} certified · ${ago(last.t)}` : "no certified round yet";
    const warn = stuck > (Number(r.stuck_warn) || 4) ? `<small class="xp-warnline">${ic("clock", "i")} No round certified for ${num(stuck)} rounds · nothing is paid until the chip places certify again</small>` : "";
    return `<section class="glass hm-sec hm-earn xp-hero"><div class="cn-earn-nums"><span class="cn-num cn-num-main"><b>${cur ? `Round ${num(cur)}` : "No round yet"}</b><small>the network is in · a round every ${Math.round(secs / 60)} minutes</small></span>
      <span class="cn-num cn-earn-line"><small>${ic("check", "i")} ${esc(line)}</small></span></div>${warn}</section>`;
  };
  const tiles = (d) => {
    const n = d.net || {}, w = d.network || {}, st = (S.mesh && S.mesh.stake) || {};
    const stakers = Number(st.stakers_seen) || (st.committee && Number(st.committee.n)) || null;
    const tile = (icon, v, label, sub) => `<div class="xp-tile">${ic(icon)}<b class="number">${v}</b><span class="xp-tl">${label}</span><small>${sub}</small></div>`;
    return `<div class="xp-tiles">${tile("xp_node", num(n.nodes), "Devices", "in BYTE now")}${tile("xp_relay", num(n.relays), "Relays", "passing data on")}${tile("stake", stakers == null ? "—" : num(stakers), "Stakers", "confirm payments")}${tile("xp_accounts", w.supply == null ? "—" : `<span title="${esc(xpExact(w.supply, w.supply_text))}">${xpAmt(w.supply, w.supply_text)}</span>`, "In circulation", w.accounts != null ? `${num(w.accounts)} accounts` : "all BYTE there is")}</div>`;
  };
  // a round as one row: the number, paid or not, when; the reward on the right (tap = the sheet of explorer-tabs.js)
  const roundRow = (e, i) => {
    const ok = e.how === "certified", dead = e.how === "dead";
    const what = ok ? `Certified · ${e.text && /(\d+) relay/.test(e.text) ? e.text.match(/(\d+) relay/)[1] + " places" : "paid out"}` : dead ? "Not certified · nothing paid" : esc(e.how || "settled");
    return `<button class="xp-row" data-xp-ev="${i}"><span class="xp-ic ${ok ? "ok" : "off"}">${ic(ok ? "check" : "clock")}</span>
      <span class="xp-t"><b>Round ${num(e.round)}</b><small>${what} · ${xpWhen(e.t)}</small></span>${e.issuance ? `<span class="xp-amt" title="${esc(xpExact(e.issuance))} new BYTE of the rule">${xpAmt(e.issuance)}</span>` : ""}</button>`;
  };
  // a round number typed: that round, else nothing; otherwise the node's search (payment id, account, device name)
  const found = (body, d) => {
    const q = XP.q.trim().replace(/^@/, "");
    if (/^\d+$/.test(q)) {
      const ev = roundEvents(d), hit = ev.findIndex((e) => String(e.round) === q);
      body.innerHTML = xpCard(`Round ${num(+q)}`);
      return xpList(body.firstElementChild, hit >= 0 ? [ev[hit]] : [], (e) => roundRow(e, (d.events || []).indexOf(e)), `Round ${num(+q)} is not on this device<small>It keeps the last ${num(ev.length)} rounds; older ones are summed up in a checkpoint.</small>`);
    }
    return xpFound(body, d);
  };
  xpDraw = function () {
    const body = $("#xp-body"); if (!body) return;
    document.querySelectorAll("[data-xp-tab]").forEach((b) => b.classList.toggle("on", b.dataset.xpTab === XP.tab && !XP.q));
    const c = $("#xp-clear"); if (c) c.hidden = !XP.q;
    const d = XP.d;
    if (!d) { body.innerHTML = XP.at ? `<div class="glass card xp-fill"><div class="empty">${ic("xp_node")}<b>Not in BYTE yet</b><small>Connect on Home: the rounds and payments of the network show up here.</small></div></div>` : `<div class="glass card xp-fill"><div class="empty">Loading …</div></div>`; return; }
    if (XP.q) return found(body, d);
    const top = `${hero(d)}${tiles(d)}`;
    if (XP.tab === "tx") { body.innerHTML = top + xpCard(`Payments in the network${d.network && d.network.tx != null ? ` · ${num(d.network.tx)} kept here` : ""}`, `<div class="chips xp-seg"><button class="chip ${XP.mine ? "" : "on"}" data-xp-mine="0">All</button><button class="chip ${XP.mine ? "on" : ""}" data-xp-mine="1">Mine</button></div>`); return xpList(body.querySelector(".xp-card"), ((XP.mine ? d.tx_mine : d.tx) || []).filter((r) => r.kind !== "genesis"), xpRow, xpNoTx(d)); }
    if (XP.tab === "accounts") { body.innerHTML = top + xpCard(`Accounts${d.network && d.network.accounts != null ? ` · ${num(d.network.accounts)}` : ""}`); return xpList(body.querySelector(".xp-card"), d.accounts || [], xpAccRow, d.old ? "Update the node to see all accounts" : "No accounts yet"); }
    const ev = roundEvents(d);
    body.innerHTML = top + xpCard("Rounds", `<small class="xp-note">every round is certified by the chip places, then the rule pays the reward</small>`);
    xpList(body.querySelector(".xp-card"), ev, (e) => roundRow(e, (d.events || []).indexOf(e)), "No round settled yet<small>A round closes every few minutes and shows up here once it is certified.</small>");
  };
  PAGES.explorer = () => `<div class="xp xp-draft" id="xp">
  <div class="xp-bar"><label class="glass xp-search">${ic("xp_lens")}<input id="xp-q" type="search" autocomplete="off" spellcheck="false" placeholder="@name, round number or payment" value="${esc(XP.q)}"><button class="xp-x" id="xp-clear" aria-label="Clear" ${XP.q ? "" : "hidden"}>${ic("xp_close")}</button></label></div>
  <div class="glass xp-tabs" role="tablist">${SEGS.map(([id, name, icon]) => `<button role="tab" data-xp-tab="${id}" class="${XP.tab === id ? "on" : ""}" aria-label="${name}" title="${name}">${ic(icon)}<span>${name}</span></button>`).join("")}</div>
  <div class="xp-body" id="xp-body" data-keep></div></div>`;
  // the round sheet of explorer-tabs.js reads the event by its index in the list it filtered (XP.tab «events»): here the
  // index is the one in d.events, so the click is caught first and the sheet opened with the right event
  document.addEventListener("click", (e) => {
    const b = e.target.closest("#xp.xp-draft [data-xp-ev]"); if (!b || !XP.d) return;
    const ev = (XP.d.events || [])[+b.dataset.xpEv]; if (!ev) return;
    e.stopPropagation();
    xpSheet(ev.type === "round" ? "Round" + (ev.round != null ? " " + ev.round : "") : "Event", [["What", esc(ev.text)], ["Time", ev.t ? new Date(ev.t * 1000).toLocaleString("en-GB") : "—"], ["Kind", ev.type === "round" ? "round of the rule · BYTE has no blocks" + (ev.how ? " · " + esc(ev.how) : "") : esc(ev.type)], ...(ev.amount ? [["Amount", xpAmt(ev.amount) + " · " + esc(xpExact(ev.amount))]] : []),
      ...(ev.type === "round" && ev.issuance != null ? [["Issuance", xpAmt(ev.issuance) + " · new BYTE of the network rule"], ["Fees", xpAmt(ev.fees || 0) + " · name fees etc. paid out again"]] : [])]);
  }, true);
})();
