// BYTE app · the Earn tab (draft of 1.1.2027, branch ia-five-tabs; owner 14:07 «should relaying and staking not have a tab
// of their own, the Explorer maybe too, think the whole order of the app over»).
// One tab, two segments under one round switch: Relay (the page that stood behind the Home card until this draft: what the
// relay role earned, the switch, the fee card, what runs through you, the ways) and Staking (the card that sat in the Wallet:
// what is locked, the lots, lock more). The Explorer is a card on Home (the network), Settings the gear on Home.
// Nothing here talks to the node on its own: the segments render what connect.js and stake.js render, and bind the same way.
(function () {
  "use strict";
  const KEY = "byte.earn.seg";
  // owner 14:37: the same pattern as History and the Explorer: a compact overview on top, a tabbed list under it. Earn holds
  // what this device EARNED (History keeps what it sent, received and paid: no row twice), the relay and staking settings
  // are the two other segments
  const B = typeof IA_B !== "undefined" && IA_B;
  const SEGS = (B ? [["wallet", "Balance", "start"]] : []).concat([["earnings", "Earnings", "cn_earn"], ["relay", "Relay", "share"], ["stake", "Staking", "stake"]]);
  const TABS = [["all", "All", "hs_all"], ["relay", "Relay", "share"], ["stake", "Staking", "stake"], ["fees", "Fees", "mesh"]];
  const TKEY = "byte.earn.tab";
  const EARNTAB = {
    seg() { try { const v = localStorage.getItem(KEY); return SEGS.some(([id]) => id === v) ? v : (B ? "wallet" : "earnings"); } catch (e) { return B ? "wallet" : "earnings"; } },
    tab() { try { const v = localStorage.getItem(TKEY); return TABS.some(([id]) => id === v) ? v : "all"; } catch (e) { return "all"; } },
    setTab(t) { try { localStorage.setItem(TKEY, t); } catch (e) { /* display only */ } draw(true); },
    // the overview: earned today big (relay role + stake, node earn.total), 7 days · in total, the sources as rows
    overview() {
      const E0 = window.EARN, m = S.mesh;
      const today = E0 ? E0.today(m) : 0, week = E0 ? E0.week(m) : 0, total = E0 ? E0.total(m) : 0;
      const short = (v, n) => (typeof fmtShort === "function" ? fmtShort(v, n) : String(v)), full = (v) => (typeof fmtFull === "function" ? fmtFull(v) : String(v));
      const rows = window.Earnings && Earnings.rowsHtml ? Earnings.rowsHtml(m, {}) : "";
      const tile = (icon, v, label, sub) => `<div class="xp-tile">${ic(icon)}<b class="number">${esc(v)}</b><span class="xp-tl">${label}</span><small>${sub}</small></div>`;
      return `<section class="glass hm-sec hm-earn en-over"><div class="cn-earn-nums"><button class="cn-num cn-num-main" data-cn-full="${esc(`${full(today)} earned today`)}" title="${esc(full(today))}"><b>${esc(short(today, 14))}</b><small>earned today</small></button></div>
        <div class="xp-tiles pg-tiles2">${tile("cn_earn", short(week, 11), "7 days", "earned")}${tile("coins", short(total, 11), "In total", "earned")}</div>
        <div class="pg-h">${ic("coins")}<b>Where it comes from</b></div>${rows}</section>`;
    },
    // Staking: the last rounds that paid this device (node rounds.last_paid: round, the staking share, the relay share)
    roundsHtml() {
      const r = (S.mesh && S.mesh.rounds) || {}, lp = Array.isArray(r.last_paid) ? r.last_paid.filter((x) => x && x.roles && (x.roles.confirm || x.roles.relay)) : [];
      if (!lp.length) return "";
      const rows = lp.slice(0, 8).map((x) => `<div class="row en-round"><div class="tile quiet">${ic("stake")}</div><div class="t"><b>Round ${fmtCount(x.round)}</b><small>${x.roles.confirm ? `staking ${esc(fmtShort(x.roles.confirm))}` : ""}${x.roles.confirm && x.roles.relay ? " · " : ""}${x.roles.relay ? `relay ${esc(fmtShort(x.roles.relay))}` : ""}</small></div><b class="en-amt">+${esc(fmtShort(x.amount_text != null ? x.amount_text : x.amount))}</b></div>`).join("");
      return `<div class="glass card"><h2>${ic("xp_events")} Paid to you per round</h2>${rows}<small class="hs-note">${esc(`${fmtCount(r.certified || 0)} rounds certified · ${fmtCount(r.stuck || 0)} waiting · a round every ${Math.round((Number(r.round_s) || 600) / 60)} minutes`)}</small></div>`;
    },
    // Relay: what runs through this device (node relay.live, counters, hub), in byte amounts of data
    relayFacts() {
      const m = S.mesh || {}, rl = m.relay || {}, lv = rl.live || {}, c = m.counters || {}, fb = window.HSUI ? HSUI.fmtBytes : (x) => `${x} B`;
      if (!m.name) return "";
      const fact = (icon, v, label, sub) => `<div class="xp-tile">${ic(icon)}<b class="number">${v}</b><span class="xp-tl">${label}</span><small>${sub}</small></div>`;
      return `<div class="xp-tiles en-facts">${fact("share", fb(Number(c.relayed_bytes) || Number(lv.bytes) || 0), "Passed on", `${fmtCount(Number(c.relayed_requests) || Number(lv.requests) || 0)} requests · in total`)}${fact("xp_speed", lv.rate > 0 ? `${fb(lv.rate)}/s` : "0 B/s", "Right now", `${fmtCount(Number(lv.open) || 0)} transfers running`)}${fact("mesh", fb(Number(c.exit_bytes) || 0), "To the internet", "for others, through you")}${fact("cn_connect", fmtCount((rl.hub && rl.hub.clients) || 0), "Through your hotspot", (rl.for || []).length ? `${(rl.for || []).length} relaying for now` : "devices connected")}</div>`;
    },
    earningsHtml() {
      const tab = this.tab();
      const tabs = `<div class="hs-filter en-tabs">${TABS.map(([id, name, icon]) => `<button class="chip ${tab === id ? "on" : ""}" data-en-tab="${id}">${ic(icon)}<span>${name}</span></button>`).join("")}</div>`;
      void tabs; void tab;
      const list = window.HSUI ? HSUI.recent("all", 6, "Recent earnings") : "";
      return `${this.overview()}${list}`;
    },
    pick(seg) { try { localStorage.setItem(KEY, seg); } catch (e) { /* display only */ } },
    set(seg) { this.pick(seg); draw(true); },
    // the Staking segment: the stake card (ui/stake.js) with one line on top saying where the relay's money is
    stakeHtml() {
      const c = window.Stake && Stake.card ? Stake.card() : "";
      return c || `<div class="glass card"><div class="empty">${ic("stake")}<b>Staking needs the BYTE node on this device</b><small>Lock BYTE, confirm payments and earn 20 % of every round reward.</small></div></div>`;
    },
    html() {
      const seg = this.seg();
      const bar = `<div class="glass en-seg ${SEGS.length > 3 ? "en-4" : ""}" role="tablist" aria-label="Earn">${SEGS.map(([id, name, icon]) => `<button role="tab" data-en-seg="${id}" class="${seg === id ? "on" : ""}" aria-selected="${seg === id}">${ic(icon)}<span>${name}</span></button>`).join("")}</div>`;
      // the Relay segment is PAGES.relay of connect.js as wrapped by place.js / earnings.js (the chip line, the sources)
      const body = seg === "wallet" ? walletPage() : seg === "stake" ? `<div class="en-stake">${this.stakeHtml()}${this.roundsHtml()}${window.HSUI ? HSUI.recent("stake", 5, "Recent staking rewards") : ""}</div>`
        : seg === "relay" ? `${PAGES.relay()}${this.relayFacts()}${window.HSUI ? HSUI.recent("relay", 5, "Recent relay earnings") : ""}` : `<div class="en-earnings">${this.earningsHtml()}</div>`;
      return `<div class="en">${bar}${body}</div>`;
    },
    bind() {
      document.querySelectorAll("[data-en-seg]").forEach((b) => (b.onclick = () => EARNTAB.set(b.dataset.enSeg)));
      document.querySelectorAll("[data-en-tab]").forEach((b) => (b.onclick = () => EARNTAB.setTab(b.dataset.enTab)));
      const seg = this.seg();
      if (seg === "wallet") { walletAfter && walletAfter(); }
      else if (seg === "stake") { if (window.Stake && Stake.bind) Stake.bind(); }
      else if (seg === "relay") AFTER.home();
      else if (window.HSUI) HSUI.bindRows();
    },
  };
  // variant B: the Wallet tab IS the segmented page; «Balance» renders the wallet page as it was (PAGES.start of app.js and
  // its wrappers: stake row, names, explorer row left out)
  const walletPage0 = PAGES.start, walletAfter = AFTER.start;
  const walletPage = () => (walletPage0 ? `<div class="en-wallet">${walletPage0()}</div>` : "");
  TITLES.earn = "Earn";
  PAGES.earn = () => EARNTAB.html();
  AFTER.earn = () => EARNTAB.bind();
  if (B) { PAGES.start = PAGES.earn; AFTER.start = AFTER.earn; TITLES.start = "Wallet"; }
  // the old page key «relay» (Settings › Ways to connect, older links) is mapped to Earn › Relay in go() (app.js); PAGES.relay
  // itself stays the Relay segment's renderer (connect.js, wrapped by place.js and earnings.js)
  // a chip «Earn › Relay» elsewhere (Ways to connect): the segment is picked before app.js' data-go handler draws the page
  document.addEventListener("click", (e) => { const b = e.target.closest("[data-en-relay]"); if (b) EARNTAB.pick("relay"); }, true);
  window.EARNTAB = EARNTAB;
})();
