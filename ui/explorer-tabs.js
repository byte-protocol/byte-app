// BYTE app · Explorer tab: one screen, no scrolling, sub-tabs Overview · Transactions · Events · Accounts · Map, search on top.
// Data: the node's own ledger over /mesh/explorer (byte-mesh mesh/explorer.py, docs/EXPLORER.md). BYTE has no blocks: a
// transaction is a signed receipt, "Events" are what the node did (settled rounds, invoices, links) in their place. A settled
// ROUND (every 10 minutes, 17 since 0.132; byte-mesh mesh/rounds.py) is the nearest thing to a block: the Events tab lists them with their
// number, the overview counts them (task 6329, owner 26.12.2026 «why no blocks?»).
// Lists never scroll: as many rows as fit are shown, the rest is paged (‹ 1/3 ›). A tap on a row opens its details.
// Without a node the tab says so; without transactions it says "none yet". Sample values only in the demo mode (?demo).
// Runs after explorer.js (uses ago, drawExplorerMap, EX) and app.js ($, ic, I, esc, fmt, E, S, PAGES, AFTER, TITLES, toast, meshRaw).
"use strict";

Object.assign(I, {
  xp_overview: '<path d="M4 15a8 8 0 1 1 16 0"/><path d="M12 15l4-5"/><circle cx="12" cy="15" r="1.4"/>',
  xp_tx: '<path d="M4 8h14l-3.5-3.5"/><path d="M20 16H6l3.5 3.5"/>',
  xp_events: '<path d="M12 3 3.5 7.5 12 12l8.5-4.5z"/><path d="M3.5 12 12 16.5l8.5-4.5" opacity=".7"/><path d="M3.5 16.5 12 21l8.5-4.5" opacity=".45"/>',
  xp_accounts: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.6-3.2 2.8-5 5.5-5s4.9 1.8 5.5 5"/><circle cx="17" cy="9.5" r="2.5" opacity=".6"/><path d="M16 14.2c2.4.1 4 1.7 4.5 4.3" opacity=".6"/>',
  xp_lens: '<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  xp_relay: '<circle cx="5" cy="12" r="2"/><circle cx="19" cy="12" r="2"/><path d="M7 12h10"/><path d="M12 6v12" opacity=".5"/>',
  xp_name: '<path d="M4 12V5h7l9 9-7 7z"/><circle cx="8" cy="9" r="1.3"/>',
  xp_genesis: '<path d="M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7z"/>',
  xp_node: '<circle cx="12" cy="12" r="3"/><circle cx="4.5" cy="6" r="1.8"/><circle cx="19.5" cy="6" r="1.8"/><circle cx="12" cy="20.5" r="1.8"/><path d="M6 7.2 9.6 10M18 7.2 14.4 10M12 15v3.7"/>',
  xp_speed: '<path d="M3 13h4l2.5-6 4 12 2.5-6H21"/>',
  xp_round: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3.5 2"/>',
  xp_close: '<path d="M6 6l12 12M18 6 6 18"/>',
  xp_copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/>',
  xp_left: '<path d="M15 5l-7 7 7 7"/>',
  xp_right: '<path d="M9 5l7 7-7 7"/>',
});

const XP_TABS = [["overview", "Overview", "xp_overview"], ["tx", "Transactions", "xp_tx"], ["events", "Events", "xp_events"],
  ["accounts", "Accounts", "xp_accounts"], ["map", "Map", "explorer"]];
const XP_KIND = { pay: ["Payment", "send"], relay: ["Relay earning", "xp_relay"], name: ["Name fee", "xp_name"], genesis: ["Genesis", "xp_genesis"],
  reward: ["Round reward", "xp_genesis"], ticket: ["Wage ticket", "xp_relay"] };
// a round reward says what it was paid for (byte-mesh mesh/reward.py roles; task 27a7, owner 16.12. «woher mein Geld kommt»)
// the two shares by name (task d441): «Relay reward» = the 80 % of the chip places, «Staking reward» = the 20 % of the stakers
const XP_ROLE = { relay: "Relay reward · 80 % of the round reward", confirm: "Staking reward · 20 % of the round reward", route: "Wage ticket paid out", start: "Round reward · start (network before 0.89)" };
const xpLabel = (r) => (r.kind === "reward" && XP_ROLE[r.role]) || (XP_KIND[r.kind] || XP_KIND.pay)[0];
// amounts in byte units (owner 16.12. 11:05), the exact digits from the node's text twin, the full value as the title
const xpAmt = (v, t) => (v == null && t == null ? "—" : fmtAmount(t != null ? t : v));
const xpExact = (v, t) => (v == null && t == null ? "" : fmtExact(t != null ? t : v));
// traffic: the node counts kbit/s on this device's links -> bytes per second
const xpRate = (kbit) => { if (kbit == null) return "—"; const b = kbit * 125; return b >= 1e6 ? +(b / 1e6).toFixed(1) + " MB/s" : b >= 1e3 ? +(b / 1e3).toFixed(1) + " kB/s" : Math.round(b) + " B/s"; };
const XP_EVENT = { reconcile: "reconcile", invoice_out: "xp_relay", paid: "xp_relay", earned: "xp_relay", sent: "send", received: "receive",
  gift_in: "gift", gift_out: "gift", online: "xp_node", link: "xp_node", connected: "xp_node", disconnected: "xp_node", name: "xp_name", error: "lock",
  start: "xp_node", genesis: "xp_genesis", call: "phone", round: "xp_round" };
// the rounds of the rule (status «rounds», byte-mesh rounds.py): the «block height» of a network without blocks
// the fine halving (0.133, tasks 2b49 + 8990, owner 26.12.2026 20:11): 1 YB after 17 months, then 1 EB a round for ever, NO upper bound: the node names max_supply = null
const XP_NOCAP_TAG = "supply:halving:32EB/20000/1YB/1EB/1000s";
const xpNoCap = () => !!(S.mesh && S.mesh.unit && S.mesh.unit.supply === XP_NOCAP_TAG);
function xpRounds() {
  const r = S.mesh && S.mesh.rounds;
  if (!r || !r.on) return "—";
  const min = (s) => Math.max(1, Math.round((s || 0) / 60));
  if (r.round < 0) return `none yet · round 0 in ${min(r.next_round_in)} min`;
  const open = (r.open || []).length;
  // «61 settled» counted every closed round, also those that never got a certificate and minted nothing (the dress rehearsal
  // of 1.1.2027: 61 closed, 56 paid, rounds 0, 1, 13 and 59 lost; task 3527). A node that names `certified` says it apart.
  if (typeof r.certified === "number") {
    const lost = Math.max(0, r.settled + 1 - r.certified - open);
    return `${fmtCount(r.certified)} paid${lost ? ` · ${fmtCount(lost)} without a certificate, nothing paid` : ""} · round ${r.round} runs · next in ${min(r.next_round_in)} min${open ? ` · ${fmtCount(open)} waiting` : ""}`;
  }
  return `${fmtCount(r.settled + 1)} settled · round ${r.round} runs · next in ${min(r.next_round_in)} min${open ? ` · ${fmtCount(open)} open` : ""}`;
}
// A checkpoint is named by its EPOCH (unix time / 600 s: «checkpoint 2,998,018» next to «round 62» read like a huge round
// number; task 3527): shown as the time it covers up to, from the epoch length the stake block implies (epoch_ends /
// (committee.epoch + 1)); the bare number only when the node does not tell.
function xpCp(cp) {
  const st = S.mesh && S.mesh.stake, ep = st && st.committee && Number(st.committee.epoch), ends = st && Number(st.epoch_ends);
  const len = ep >= 0 && ends > 0 ? ends / (ep + 1) : 0;
  if (!(len > 0) || !(Number(cp) >= 0) || Math.abs(len - Math.round(len)) > 1e-6) return `checkpoint ${fmtCount(cp)}`;
  const t = new Date((Number(cp) + 1) * Math.round(len) * 1000);
  const same = new Date().toDateString() === t.toDateString();
  return `the checkpoint of ${same ? "" : `${t.toLocaleDateString([], { day: "numeric", month: "short" })} `}${t.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
}
const XP = { tab: "overview", page: 0, mine: false, rounds: false, q: "", d: null, at: 0, busy: false, timer: 0 };
const xpShort = (a) => a ? (a.length > 14 ? a.slice(0, 6) + "…" + a.slice(-4) : a) : "—";
const xpWho = (name, a) => name ? esc(name) : `<code>${esc(xpShort(a))}</code>`;
const xpWhen = (t) => t ? ago(t) : "earlier";

// --- Sample values, only in the demo mode (clearly labeled) -----------------------------------------------------
function xpDemo() {
  const n = Date.now() / 1000, me = "a1".repeat(32), mac = "b2".repeat(32), phone_b = "c3".repeat(32), team = "d4".repeat(32);
  const tx = [[me, mac, 25, "pay", 40], [phone_b, me, 3, "relay", 95], [me, team, 100, "name", 600], [mac, phone_b, 12, "pay", 1300],
    [mac, me, 7, "pay", 2500], [me, phone_b, 50, "pay", 5400], [phone_b, mac, 2, "relay", 7300], [me, mac, 500, "pay", 86000]]
    .map(([f, t, a, k, s], i) => ({ id: (i + 10).toString(16).padStart(16, "7"), rid: f + ":" + i, from: f, to: t, amount: a, kind: k, t: n - s, status: i === 3 ? "waiting" : "confirmed", fee: 0,
      from_name: { [me]: "PC", [mac]: "Ultrabook", [phone_b]: "Phone B" }[f], to_name: { [me]: "PC", [mac]: "Ultrabook", [phone_b]: "Phone B", [team]: "Team fund" }[t], dir: f === me ? "out" : t === me ? "in" : null, ref: "" }));
  return { preview: true, me: { account: me, name: "PC", balance: 1250, earned: 3, sent: 675, received: 7, price: 0, relaying: true },
    net: { nodes: 4, links: 2, relays: 3, exits: 1, kbit_s: 42.5, kinds: ["wifi", "bluetooth"], online: true },
    network: { name: "BYTE mainnet", supply: "1250000000000000000000.00", max_supply: "21000000000000000000000000.00", tx: 9, waiting: 1, accounts: 4 }, tx, tx_mine: tx.filter((r) => r.dir),
    events: [{ t: n - 40, type: "sent", text: "Payment 0.25 B to Ultrabook via PC → Ultrabook: accepted (46 ms)", amount: 25 }, { t: n - 95, type: "earned", text: "Receipt from Phone B accepted: +0.03 B for relaying", amount: 3 },
      { t: n - 300, type: "reconcile", text: "Reconciliation with Ultrabook: 2 new receipts" }, { t: n - 900, type: "connected", text: "connected: Ultrabook (wifi)" }],
    accounts: [{ account: me, name: "PC", balance: 1250, tx: 6, me: true }, { account: mac, name: "Ultrabook", balance: 980, tx: 5 }, { account: phone_b, name: "Phone B", balance: 410, tx: 4 }, { account: team, name: "Team fund", balance: 100, tx: 1 }] };
}

// Node without the explorer interface (older version): what its status tells, honestly less
function xpFromStatus(m) {
  const ev = (m.events || []).slice().reverse();
  const tx = ev.filter((e) => ["sent", "received", "gift_in", "gift_out", "earned", "paid"].includes(e.type) && e.amount).map((e, i) => ({
    id: "", rid: "e" + i, amount: e.amount, kind: e.type === "earned" || e.type === "paid" ? "relay" : "pay", t: e.t, status: "confirmed", fee: 0,
    dir: ["sent", "gift_out", "paid"].includes(e.type) ? "out" : "in", from_name: ["sent", "gift_out", "paid"].includes(e.type) ? m.name : "", to_name: ["sent", "gift_out", "paid"].includes(e.type) ? (((e.text || "").match(/ to (.+?) via /) || [])[1] || "") : m.name, text: e.text }));
  return { old: true, me: { account: m.account, name: m.name, balance: m.balance, earned: (m.counters || {}).earned || 0 },
    net: { nodes: (m.mesh || []).length || 1, links: (m.links || []).length, relays: null, kbit_s: null, kinds: [...new Set((m.links || []).map((l) => l.kind))], online: !!m.online },
    network: m.network_id ? { tx: m.receipts, supply: m.total_supply_text || m.total_supply, max_supply: m.max_supply_text || m.max_supply, waiting: m.waiting } : null, tx, tx_mine: tx,
    events: ev.slice(0, 40).map((e) => ({ t: e.t, type: e.type, text: e.text, amount: e.amount })), accounts: [] };
}

async function xpLoad() {
  if (XP.busy) return;
  XP.busy = true;
  try {
    if (Core.demo && !S.mesh) XP.d = xpDemo();
    else {
      // a query, not an action: keeps the shared GETs (meshRaw read); 200 rows only where pages are turned (task 27a7)
      let d = null; try { d = await meshRaw("/explorer", { q: XP.q, limit: XP.q || XP.tab !== "overview" ? 200 : 40 }, true); } catch (e) { /* no node */ }
      XP.d = d && d.me ? d : S.mesh ? xpFromStatus(S.mesh) : null;
    }
    XP.at = Date.now();
  } finally { XP.busy = false; }
  if (S.page === "explorer") xpDraw();
}

// --- Page -------------------------------------------------------------------------------------------------------
TITLES.explorer = "Explorer";
PAGES.explorer = () => `<div class="xp" id="xp">
  <div class="xp-bar">
    <label class="glass xp-search">${ic("xp_lens")}<input id="xp-q" type="search" autocomplete="off" spellcheck="false" placeholder="Address, transaction or name" value="${esc(XP.q)}"><button class="xp-x" id="xp-clear" aria-label="Clear" ${XP.q ? "" : "hidden"}>${ic("xp_close")}</button></label>
  </div>
  <div class="glass xp-tabs" role="tablist">${XP_TABS.map(([id, name, icon]) => `<button role="tab" data-xp-tab="${id}" class="${XP.tab === id ? "on" : ""}" aria-label="${name}" title="${name}">${ic(icon)}<span>${name}</span></button>`).join("")}</div>
  <div class="xp-body" id="xp-body" data-keep></div>
</div>`;

function xpDraw() {
  const body = $("#xp-body"); if (!body) return;
  document.querySelectorAll("[data-xp-tab]").forEach((b) => b.classList.toggle("on", b.dataset.xpTab === XP.tab && !XP.q));
  const c = $("#xp-clear"); if (c) c.hidden = !XP.q;
  const d = XP.d;
  if (XP.tab === "map" && !XP.q) return xpMap(body);
  EX.map = null;
  if (!d) {
    body.innerHTML = XP.at ? `<div class="glass card xp-fill"><div class="empty">${ic("xp_node")}<b>Not on BYTE yet, no data</b><small>${Core.hostKind() === "android" ? "Come within reach of another BYTE device (Bluetooth or Wi-Fi under Connect)." : "Start the BYTE node or come within reach of another BYTE device."}</small></div></div>`
      : `<div class="glass card xp-fill"><div class="empty">Loading …</div></div>`;
    return;
  }
  if (XP.q) return xpFound(body, d);
  ({ overview: xpOverview, tx: xpTx, events: xpEvents, accounts: xpAccounts }[XP.tab] || xpOverview)(body, d);
}

function xpRow(r) {
  const [label, icon] = XP_KIND[r.kind] || XP_KIND.pay;
  const sign = r.dir === "out" ? "−" : r.dir === "in" ? "+" : "";
  return `<button class="xp-row" data-xp-tx="${esc(r.rid)}">
    <span class="xp-ic k-${r.kind} ${r.dir || ""}">${ic(r.kind === "pay" ? (r.dir === "in" ? "receive" : "send") : icon)}</span>
    <span class="xp-t"><b>${xpWho(r.from_name, r.from)} <i>→</i> ${xpWho(r.to_name, r.to)}</b><small><span class="xp-st ${r.status}"></span>${r.status === "waiting" ? "waiting · " : ""}${xpWhen(r.t)}${r.kind !== "pay" ? " · " + xpLabel(r) : ""}</small></span>
    <span class="xp-amt ${r.dir || ""}" title="${esc(xpExact(r.amount, r.amount_text))}">${sign}${xpAmt(r.amount, r.amount_text)}</span></button>`;
}
function xpEvRow(e, i) {
  return `<button class="xp-row" data-xp-ev="${i}"><span class="xp-ic">${ic(XP_EVENT[e.type] || "xp_events")}</span>
    <span class="xp-t"><b>${esc(e.text)}</b><small>${xpWhen(e.t)}${e.type === "round" && e.fees && e.fees !== "0" ? ` · ${xpAmt(e.fees)} fees shared` : ""}</small></span>${e.amount ? `<span class="xp-amt" title="${esc(xpExact(e.amount))}">${xpAmt(e.amount)}</span>` : ""}</button>`;
}
function xpAccRow(a) {
  return `<button class="xp-row ${a.me ? "me" : ""}" data-xp-acc="${esc(a.account)}"><span class="xp-ic">${ic(a.me ? "person" : "xp_accounts")}</span>
    <span class="xp-t"><b>${a.name ? esc(a.name) : `<code>${esc(xpShort(a.account))}</code>`}${a.me ? " · you" : ""}</b><small>${a.name ? `<code>${esc(xpShort(a.account))}</code> · ` : ""}${fmtCount(a.tx)} tx${a.me ? xpInclStake(true) : ""}</small></span>
    <span class="xp-amt" title="${esc(xpExact(a.balance, a.balance_text))}">${xpAmt(a.balance, a.balance_text)}</span></button>`;
}

// A list that never scrolls: as many rows as fit, then pages
function xpList(box, items, row, empty) {
  const list = box.querySelector(".xp-list");
  if (!items.length) { list.innerHTML = `<div class="empty">${empty}</div>`; box.querySelector(".xp-pager").innerHTML = ""; return; }
  const probe = document.createElement("div"); probe.style.visibility = "hidden"; probe.innerHTML = row(items[0], 0); list.innerHTML = ""; list.appendChild(probe);
  const h = probe.firstElementChild.getBoundingClientRect().height || 52;
  // a low window (800x360, explorer.css max-height 440) scrolls instead: ten rows a page, the pager under them (task 4c8f, W1)
  const low = (typeof innerHeight === "number" && innerHeight <= 440) || !!document.querySelector("#xp.xp-draft");   // the draft page (hero + tiles on top) scrolls like the others
  const per = low ? 10 : Math.max(1, Math.floor((list.clientHeight + 1) / (h + 1)));   // + 1: the line between two rows
  const pages = Math.ceil(items.length / per);
  XP.page = Math.min(XP.page, pages - 1);
  list.innerHTML = items.slice(XP.page * per, XP.page * per + per).map((x, i) => row(x, XP.page * per + i)).join("");
  box.querySelector(".xp-pager").innerHTML = pages > 1 ? `<button class="round glassy xp-pg" data-xp-pg="-1" ${XP.page ? "" : "disabled"} aria-label="Previous">${ic("xp_left")}</button><span>${XP.page + 1} / ${pages}</span><button class="round glassy xp-pg" data-xp-pg="1" ${XP.page < pages - 1 ? "" : "disabled"} aria-label="Next">${ic("xp_right")}</button>` : "";
}
const xpCard = (title, extra = "") => `<div class="glass card xp-card xp-fill"><div class="xp-head"><h2>${title}</h2>${extra}</div><div class="xp-list"></div><div class="xp-pager"></div></div>`;
const xpNoTx = (d) => d.old ? "This node shows only its own payments (update the node for the full list)" : "No transactions yet<small>Send a few BYTE to one of your devices: it shows up here at once.</small>";

// The explorer's balance of this device is the account's whole balance, the Wallet shows what is free to spend: the
// difference is what is locked for staking (task 4c8f, G22 / P14: Wallet 2.18 ZB, Explorer 2.39 ZB). Said next to the number.
function xpLocked() {
  const st = (S.mesh && S.mesh.stake) || {}, v = st.locked_text != null ? st.locked_text : st.locked;
  try { return v && typeof toBigUnits === "function" && toBigUnits(v) > 0n ? v : null; } catch (e) { return null; }
}
const xpInclStake = (short) => { const lk = xpLocked(); return lk ? (short ? " · incl. stake" : ` · incl. ${fmtAmount(lk)} locked for staking`) : ""; };
function xpOverview(body, d) {
  // For people, not for experts (owner 16.12. 11:04 «I have no idea what is shown here»): your balance, then four
  // tiles with a plain name, the number and a short line saying what and where it counts. Details sit one level deeper.
  const m = d.me || {}, n = d.net || {}, w = d.network || {};
  const tile = (icon, v, label, sub) => `<div class="xp-tile">${ic(icon)}<b class="number">${v}</b><span class="xp-tl">${label}</span><small>${sub}</small></div>`;
  body.innerHTML = `<div class="xp-ov">
    <div class="glass card xp-me" data-xp-acc="${esc(m.account || "")}">
      <div class="xp-me-top"><span class="tile">${ic("person")}</span><div class="t"><small>${esc(m.name || "This device")} · your balance${xpInclStake(false)}${d.preview ? " · sample values" : ""}</small><b class="number" title="${esc(xpExact(m.balance, m.balance_text))}">${xpAmt(m.balance, m.balance_text)}</b></div></div>
    </div>
    <div class="xp-tiles">${tile("xp_node", fmtCount(n.nodes), "Devices", "in the network now")}${tile("xp_relay", n.relays == null ? "—" : fmtCount(n.relays), "Relays", "passing data on")}${tile("xp_tx", w.tx == null ? "—" : fmtCount(w.tx), "Transactions", w.checkpoint != null ? "kept here since " + xpCp(w.checkpoint) : "kept on this device")}${tile("xp_speed", xpRate(n.kbit_s), "Traffic", "your links · last minute")}</div>
    <div class="glass card xp-net">${[["Network", w.name ? esc(w.name) : "—"], ["In circulation", w.supply == null ? "—" : `<span title="${esc(xpExact(w.supply, w.supply_text))}">${xpAmt(w.supply, w.supply_text)}</span>`], ["Max supply", w.max_supply == null ? (xpNoCap() ? `<span title="No upper bound: exactly 1 YB is minted in the first 17 months (a round pays 32, 16, 8 EB), then 1 EB a round for ever · new BYTE only from the round reward">none · 1 EB a round for ever</span>` : "—") : `<span title="${esc(xpExact(w.max_supply, w.max_supply_text))} · new BYTE only from the round reward">${xpAmt(w.max_supply, w.max_supply_text)}</span>`], ["Accounts", w.accounts == null ? "—" : fmtCount(w.accounts)],
      ["Rounds", `<span title="BYTE has no blocks: every ${roundMinutes()} minutes a round closes, its chip places certify it and the rule pays the round reward">${xpRounds()}</span>`],
      ["Your links", `${fmtCount(n.links)}${(n.kinds || []).length ? " · " + n.kinds.map(esc).join(", ") : ""}`], ["Status", n.online ? "online · receipts are checked" : "offline · payments wait"], ["Your account", `<code>${esc(xpShort(m.account))}</code>`]]
      .map(([k, v]) => `<div class="xp-kv"><small>${k}</small><span>${v}</span></div>`).join("")}</div>
    ${xpCard("Latest", `<button class="chip xp-more" data-xp-tab="tx">All</button>`)}</div>`;
  const box = body.querySelector(".xp-card");
  xpList(box, (d.tx || []).filter((r) => r.kind !== "genesis"), xpRow, xpNoTx(d));
}
function xpTx(body, d) {
  // the node counts what THIS device keeps; after a checkpoint older receipts live on only as sums, so two devices name two
  // numbers and both are right (task 909d, G12: PC 214, phone 215). Say so instead of «in this network».
  const w = d.network || {};
  body.innerHTML = xpCard(`${d.network ? fmtCount(w.tx) + " transactions kept here" : "Transactions"}${w.waiting ? " · " + fmtCount(w.waiting) + " waiting" : ""}`,
    `${w.checkpoint != null ? `<small class="xp-note">older ones summed up in ${xpCp(w.checkpoint)}</small>` : ""}` +
    `<div class="chips xp-seg"><button class="chip ${XP.mine ? "" : "on"}" data-xp-mine="0">All</button><button class="chip ${XP.mine ? "on" : ""}" data-xp-mine="1">Mine</button></div>`);
  xpList(body.firstElementChild, (XP.mine ? d.tx_mine : d.tx) || [], xpRow, xpNoTx(d));
}
function xpEvents(body, d) {
  // All = what the node did; Rounds = only the rounds of the rule, the «block list» of BYTE (task 6329)
  body.innerHTML = xpCard(XP.rounds ? "Rounds of the rule" : "Events of this node",
    `<div class="chips xp-seg"><button class="chip ${XP.rounds ? "" : "on"}" data-xp-rounds="0">All</button><button class="chip ${XP.rounds ? "on" : ""}" data-xp-rounds="1" title="BYTE has no blocks: every ${roundMinutes()} minutes a round closes, its chip places certify it and the rule pays the round reward">Rounds</button></div>`);
  const ev = (d.events || []).filter((e) => !XP.rounds || e.type === "round");
  xpList(body.firstElementChild, ev, xpEvRow, XP.rounds ? "No round settled yet<small>BYTE has no blocks: a round closes every ${roundMinutes()} minutes and shows up here once it is settled.</small>" : "No events yet");
}
function xpAccounts(body, d) {
  body.innerHTML = xpCard(`${d.network ? fmtCount(d.network.accounts) + " accounts" : "Accounts"}${d.network && d.network.supply ? " · " + xpAmt(d.network.supply, d.network.supply_text) + " in circulation" : ""}`);
  xpList(body.firstElementChild, d.accounts || [], xpAccRow, d.old ? "Update the node to see all accounts" : "No accounts yet");
}
function xpFound(body, d) {
  const f = d.found || { tx: [], accounts: [] };
  const items = [...(f.accounts || []).map((a) => Object.assign({ isAcc: true }, a)), ...(f.tx || [])];
  body.innerHTML = xpCard(`Results for «${esc(XP.q)}»`);
  xpList(body.firstElementChild, items, (x, i) => (x.isAcc ? xpAccRow(x) : xpRow(x)), d.old ? "Search needs a newer node" : "Nothing found<small>Search by transaction id, account (start of the key) or device name.</small>");
}
function xpMap(body) {
  if (body.querySelector("#ex-canvas")) return drawExplorerMap();
  body.innerHTML = `<div class="glass card exk xp-fill xp-mapcard">
    <div class="exk-frame"><canvas id="ex-canvas" aria-label="World map"></canvas>
      <div class="exk-buttons"><button class="round glassy" id="ex-plus" aria-label="Zoom in">${ic("plus")}</button><button class="round glassy" id="ex-minus" aria-label="Zoom out"><svg class="i" viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button></div>
      <div class="exk-hint" id="ex-hint"></div></div>
    <div id="ex-share"></div>
    <div class="row"><div class="tile quiet">${ic("pin")}</div><div class="t"><b>Live location with friends</b><small>${LiveLocation.running() ? "Sharing · " + remaining(LiveLocation.s.until) + " left" : "Exact spot, only to friends you tap"}</small></div><button class="chip on" data-go="live">${LiveLocation.running() ? "Open" : "Share"}</button></div></div>`;
  EX.map = null; drawExplorerMap();
}

// --- Details (tap) -------------------------------------------------------------------------------------------------
function xpSheet(title, rows, actions = "") {
  let s = $("#xp-sheet");
  if (!s) { s = document.createElement("div"); s.id = "xp-sheet"; document.body.appendChild(s); s.onclick = (e) => { if (e.target === s) xpClose(); }; }
  s.innerHTML = `<div class="glass xp-box" role="dialog" aria-label="${esc(title)}"><div class="xp-head"><h2>${esc(title)}</h2><button class="round glassy xp-close" aria-label="Close">${ic("xp_close")}</button></div>
    ${rows.map(([k, v, copy]) => `<div class="xp-kv"><small>${k}</small><span>${v}</span>${copy ? `<button class="xp-cp" data-xp-copy="${esc(copy)}" aria-label="Copy">${ic("xp_copy")}</button>` : ""}</div>`).join("")}
    ${actions ? `<div class="chips xp-acts">${actions}</div>` : ""}</div>`;
  s.classList.add("show");
  s.querySelector(".xp-close").onclick = xpClose;
  s.querySelectorAll("[data-xp-copy]").forEach((b) => (b.onclick = () => { try { navigator.clipboard.writeText(b.dataset.xpCopy); toast("Copied"); } catch (e) { toast(b.dataset.xpCopy); } }));
  s.querySelectorAll("[data-xp-find]").forEach((b) => (b.onclick = () => { xpClose(); xpSearch(b.dataset.xpFind); }));
}
function xpClose() { const s = $("#xp-sheet"); if (s) s.classList.remove("show"); }
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#xp-sheet.show")) { e.stopImmediatePropagation(); xpClose(); } }, true);
function xpTxDetail(rid) {
  const all = [...((XP.d || {}).tx || []), ...(((XP.d || {}).found || {}).tx || [])];
  const r = all.find((x) => x.rid === rid); if (!r) return;
  const label = xpLabel(r);
  xpSheet(label, [
    ["Amount", `<b>${xpAmt(r.amount, r.amount_text)}</b> <small>${esc(xpExact(r.amount, r.amount_text))}</small>`],
    // a round reward receipt told apart in Issuance (new BYTE) and Fees (paid out again; node 0.132, task e5bb)
    ...(r.kind === "reward" && r.role !== "route" && r.fee_part != null ? [[FeeShare.NEW, xpAmt(String(BigInt(r.amount_text != null ? r.amount_text : r.amount) - BigInt(r.fee_part)))], [FeeShare.FROM_FEES, xpAmt(r.fee_part) + " · fees of others, shared with everyone"]] : []),
    ["From", `${xpWho(r.from_name, r.from)} <code>${esc(xpShort(r.from))}</code>`, r.from],
    ["To", `${xpWho(r.to_name, r.to)} <code>${esc(xpShort(r.to))}</code>`, r.to],
    ["Time", r.t ? new Date(r.t * 1000).toLocaleString("en-GB") + " · " + ago(r.t) : "earlier (before the explorer kept times)"],
    ["Status", r.status === "waiting" ? "waiting for the online check" : "confirmed in the ledger"],
    ["Fee", r.kind === "relay" ? `none · this is what the relay earned` : r.kind === "reward" ? "none · the rule pays it every ${roundMinutes()} minutes, nobody holds its key" : "none (BYTE takes no transaction fee)"],
    ...(r.id ? [["Transaction", `<code>${esc(r.id)}</code>`, r.id]] : []),
    ...(r.ref ? [["Reference", `<code>${esc(r.ref)}</code>`]] : []),
  ], r.from ? `<button class="chip" data-xp-find="${esc(r.from)}">${ic("xp_lens")} sender</button><button class="chip" data-xp-find="${esc(r.to)}">${ic("xp_lens")} recipient</button>` : "");
}
function xpAccDetail(a) {
  const d = XP.d || {}, x = [...(d.accounts || []), ...((d.found || {}).accounts || [])].find((y) => y.account === a) || (d.me && d.me.account === a ? { account: a, name: d.me.name, balance: d.me.balance, balance_text: d.me.balance_text, me: true } : null);
  if (!x) return;
  xpSheet(x.name || "Account", [["Balance", `<b>${xpAmt(x.balance, x.balance_text)}</b> <small>${esc(xpExact(x.balance, x.balance_text))}</small>`], ["Account", `<code>${esc(xpShort(a))}</code>`, a], ...(x.tx != null ? [["Transactions", fmtCount(x.tx)]] : [])],
    d.old ? "" : `<button class="chip on" data-xp-find="${esc(a)}">${ic("xp_tx")} transactions</button>`);
}
function xpSearch(q) {
  XP.q = String(q || "").trim(); XP.page = 0;
  const i = $("#xp-q"); if (i && i.value !== XP.q) i.value = XP.q;
  if (XP.d && !XP.d.old && !XP.d.preview) XP.d.found = null;
  if (XP.d && XP.d.preview) XP.d.found = { tx: XP.d.tx.filter((r) => [r.id, r.from, r.to, r.from_name, r.to_name].some((v) => String(v || "").toLowerCase().includes(XP.q.toLowerCase()))), accounts: XP.d.accounts.filter((r) => [r.account, r.name].some((v) => String(v || "").toLowerCase().includes(XP.q.toLowerCase()))) };
  xpDraw(); if (XP.d && !XP.d.preview) xpLoad();
}

AFTER.explorer = () => {
  const q = $("#xp-q");
  if (q) {
    let t = 0;
    q.oninput = () => { clearTimeout(t); t = setTimeout(() => xpSearch(q.value), 350); };
    q.onkeydown = (e) => { if (e.key === "Enter") { clearTimeout(t); xpSearch(q.value); q.blur(); } };
  }
  const c = $("#xp-clear"); if (c) c.onclick = (e) => { e.preventDefault(); xpSearch(""); };
  const xp = $("#xp");
  if (xp && !xp.bound) {
    xp.bound = true;
    xp.addEventListener("click", (e) => {
      const b = e.target.closest("[data-xp-tab],[data-xp-pg],[data-xp-mine],[data-xp-rounds],[data-xp-tx],[data-xp-ev],[data-xp-acc]"); if (!b) return;
      if (b.dataset.xpTab) { XP.tab = b.dataset.xpTab; XP.page = 0; if (XP.q) { XP.q = ""; const i = $("#xp-q"); if (i) i.value = ""; } xpDraw(); }
      else if (b.dataset.xpPg) { XP.page = Math.max(0, XP.page + +b.dataset.xpPg); xpDraw(); }
      else if (b.dataset.xpMine) { XP.mine = b.dataset.xpMine === "1"; XP.page = 0; xpDraw(); }
      else if (b.dataset.xpRounds) { XP.rounds = b.dataset.xpRounds === "1"; XP.page = 0; xpDraw(); }
      else if (b.dataset.xpTx) xpTxDetail(b.dataset.xpTx);
      else if (b.dataset.xpEv) { const ev = (XP.d.events || []).filter((x) => XP.tab !== "events" || !XP.rounds || x.type === "round")[+b.dataset.xpEv]; if (ev) xpSheet(ev.type === "round" ? "Round" + (ev.round != null ? " " + ev.round : "") : "Event", [["What", esc(ev.text)], ["Time", ev.t ? new Date(ev.t * 1000).toLocaleString("en-GB") : "—"], ["Kind", ev.type === "round" ? "round of the rule · BYTE has no blocks" + (ev.how ? " · " + esc(ev.how) : "") : esc(ev.type)], ...(ev.amount ? [["Amount", xpAmt(ev.amount) + " · " + esc(xpExact(ev.amount))]] : []),
        // what the round paid out, apart: new BYTE of the network rule and the fee pot it shared out, with where that came
        // from (node 0.132 task e5bb; fee_from since task a9ed, ui/feeshare.js)
        ...FeeShare.roundRows(ev, xpAmt, esc)]); }
      else if (b.dataset.xpAcc) xpAccDetail(b.dataset.xpAcc);
    });
    // the number of rows that fit follows the window (rotate, resize); only when the size really changed
    let size = "";
    new ResizeObserver(() => { const b = $("#xp-body"); const s = b ? b.clientWidth + "x" + b.clientHeight : ""; if (s !== size) { size = s; if (XP.tab !== "map" || XP.q) xpDraw(); } }).observe(xp);
  }
  xpDraw();
  if (Date.now() - XP.at > 1500) xpLoad();
  clearInterval(XP.timer);
  // live while the tab is open and visible; the node answers from memory, so 5 s cost nothing
  XP.timer = setInterval(() => { if (S.page !== "explorer") { clearInterval(XP.timer); XP.timer = 0; xpClose(); } else if (!document.hidden && !$("#xp-sheet.show")) xpLoad(); }, 5000);
};
