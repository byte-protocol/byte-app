// Test of «where the earnings come from» (ui/earnings.js + the badges and split rows of ui/history.js, task 909d), node only,
// no browser, no node of the mesh. The page globals are stubbed; the files run unchanged. Usage: node tools/earnings_test.js
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); process.exitCode = 1; } };

// ---- the page, as far as the two files need it
const store = {};
const g = globalThis;
g.window = g; g.document = { querySelectorAll: () => [], addEventListener: () => {} };
g.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
g.I = {}; g.PAGES = {}; g.AFTER = {}; g.S = { mesh: null, chats: {}, opt: {} };
g.HS = { rows: () => [] }; g.DN = { apply: (x) => x }; g.WA = { open() {} }; g.PayState = { check() {} };
g.now = () => Math.floor(Date.now() / 1000);
g.esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
g.ic = (n) => `<svg data-icon="${n}"></svg>`;
g.$ = () => null; g.draw = () => {}; g.refreshData = () => "refreshed";
g.EARN = { net: (nz) => Math.max(0, nz.counters.earned - (nz.counters.forwarded || 0)), today: () => 7, week: () => 70 };
const load = (f) => vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "ui", f), "utf8"), { filename: f });
load("unit.js"); window.UNIT.apply({ per_byte: 100, decimals: 2, min_receipt: 100 });   // the numbers below are of a legacy network (1 BYTE = 100 units, task 44bc)
load("feeshare.js"); load("earnings.js"); load("history.js");

// ---- the PC's real numbers of 23.12.2026 (units; the node's `earn` block, digit strings, exact beyond 2^53)
const PC = { relay: { total: "2424762045", today: "120000", week: "2424762045" },
  reward: { total: "203270000000000000000000", today: "16700000000000000000000", week: "203270000000000000000000" },
  gateway: { total: "0", today: "0", week: "0" },
  stake: { total: "6805000000000000000000", today: "530000000000000000000", week: "6805000000000000000000" },
  hosting: { total: "0", today: "0", week: "0" }, total: { total: "210075002424762045", today: "0", week: "0" }, days: 14 };
const mesh = { earn: PC, counters: { earned: 2633999604, forwarded: 209237559, paid: 210451694, payments_in: 0, gifted_in: 0, payments_out: 500000000000000000000, gifted_out: 0 },
  balance_text: "1886203375977280483923.88", stake: { locked: "20955000000000125042688" }, rounds: { paid_by_role: {} }, network_id: "a007144e".padEnd(32, "0") };

test("rows: the four sources from the node's earn block, exact beyond 2^53", () => {
  const r = g.Earnings.rows(mesh);
  assert.strictEqual(r.known, true);
  assert.strictEqual(r.relay.total, 2424762045n);
  assert.strictEqual(r.reward.total, 203270000000000000000000n);
  assert.strictEqual(r.stake.today, 530000000000000000000n);
  assert.strictEqual(r.gateway.total, 0n);
});

test("card «Earned from»: four rows (Hosting only when not 0), today · 7 days per row, totals short, exact on the button", () => {
  g.S.mesh = mesh;
  const h = g.Earnings.card();
  for (const w of ["Earned from", ">Relay<", ">Relay reward<", ">Gateway<", ">Staking reward<"]) assert.ok(h.includes(w), w);
  assert.ok(!h.includes(">Hosting<"), "hosting is 0: no row");
  assert.ok(h.includes("24.24 MB"), "relay total short: " + h.match(/er-num[^>]*>([^<]+)</g).slice(0, 4).join(" "));
  assert.ok(h.includes("2.03 ZB"), "round reward total short (2.0327e23 units = 2.03 ZB)");
  assert.ok(h.includes("167 EB today"), "round reward today");
  assert.ok(h.includes("1.2 kB today · 24.24 MB in 7 days"), "relay today / 7 days");
  assert.ok(h.includes("68.05 EB"), "staking total");
  assert.ok(h.includes('data-cn-full="2,032,700,000,000,000,000,000.00 BYTE · Relay reward"'), "exact value on the button");
  assert.ok(h.includes("pages fetched from the internet for others"), "a 0 row says what it would be");
  const h2 = g.Earnings.card.call(null); assert.strictEqual(h, h2);
  g.S.mesh = Object.assign({}, mesh, { earn: Object.assign({}, PC, { hosting: { total: "500", today: "500", week: "500" } }) });
  assert.ok(g.Earnings.card().includes(">Hosting<"), "hosting row once it earned");
});

test("0.107: rowsHtml for the Relay page's Details fold leaves the stake out (it earns in the Wallet), Hosting only when not 0", () => {
  const h = g.Earnings.rowsHtml(mesh, { skip: ["stake"] });
  assert.ok(h.startsWith('<div class="er-rows">') && !h.includes("<section"), "rows without a card of their own");
  for (const w of [">Relay<", ">Relay reward<", ">Gateway<"]) assert.ok(h.includes(w), w);
  assert.ok(!h.includes(">Staking reward<") && !h.includes(">Hosting<") && !h.includes("Earned from"), "no stake row, no title, hosting 0");
  assert.ok(h.includes("24.24 MB") && h.includes("2.03 ZB"), "the totals short");
  assert.ok(g.Earnings.rowsHtml(mesh).includes(">Staking reward<"), "without skip: all four");
  assert.strictEqual(g.Earnings.rowsHtml(null), "");
});

test("older node without earn: totals from the counters and paid_by_role, says so, never a wrong 0 for today", () => {
  g.S.mesh = { counters: mesh.counters, rounds: { paid_by_role: { relay: "100", route: "5", confirm: "20" } }, stake: {} };
  const r = g.Earnings.rows(g.S.mesh);
  assert.strictEqual(r.known, false);
  assert.strictEqual(r.relay.total, 2424762045n);
  assert.strictEqual(r.reward.total, 105n);
  assert.strictEqual(r.stake.total, 20n);
  assert.strictEqual(r.reward.today, null);
  const h = g.Earnings.card();
  assert.ok(h.includes("older node") && h.includes("not counted by this node version"), h.slice(0, 300));
});

test("History top «Where your balance comes from»: the sources that are not 0, then received / paid / sent, the balance", () => {
  g.S.mesh = mesh;
  const h = g.Earnings.origins();
  assert.ok(h.includes("Where your balance comes from"));
  assert.ok(h.includes(">Relay<") && h.includes(">Relay reward<") && h.includes(">Staking reward<"));
  assert.ok(!h.includes("Round reward<"), "no row is called «Round reward» any more (task d441)");
  assert.ok(!h.includes(">Gateway<"), "gateway 0: not on the History card");
  assert.ok(h.includes(">Sent<") && h.includes("−5 EB"), "sent 5 EB (5e20 units)");
  assert.ok(h.includes(">Paid to relays<"));
  assert.ok(!h.includes(">Received<"), "nothing received: no row");
  assert.ok(h.includes("Balance now") && h.includes("1.88 ZB") && h.includes("209.55 EB of it locked for staking"));
});

test("History rows: the gateway's part of a receipt is its own row, the stakers' share of a round too, every row wears a badge", () => {
  const t = g.now() - 60;
  const events = [
    { type: "earned", t: t - 10, amount: 1000, text: "Receipt from Coral04 accepted: +10.00 for relaying" },
    { type: "earned", t: t - 8, amount: 3000, gateway: 2500, text: "Receipt from PearlF9 accepted: +30.00 for relaying and the internet exit" },
    { type: "earned", t: t - 6, amount: 400, hosting: 400, text: "Receipt from Phone H accepted: +4.00 for pages" },
    { type: "round", t: t - 4, round: 96, amount: 2676972281449894674359, amount_text: "2676972281449894674359", text: "Round 96 settled",
      roles: { relay: "2000000000000000000000", confirm: "676972281449894674359" } },
    { type: "round", t: t - 2, round: 97, amount: 2000, amount_text: "2000", text: "Round 97 settled", roles: { relay: "2000" } },
    { type: "paid", t: t - 1, amount: 700, text: "Invoice from MothF5 paid: 7.00 (receipt 1e95)" },
  ];
  g.S.mesh = Object.assign({}, mesh, { events });
  g.refreshData();
  const all = g.HSNET.all();
  const by = (k) => all.filter((x) => x.kind === k);
  assert.deepStrictEqual(by("gateway").map((x) => x.amount), ["2500"], "the exit's part");
  assert.deepStrictEqual(by("hosting").map((x) => x.amount), ["400"]);
  assert.deepStrictEqual(by("relayin").map((x) => x.amount).sort(), ["1000", "500"], "relaying: the whole first receipt + the rest of the second");
  assert.deepStrictEqual(by("stakereward").map((x) => x.amount), ["676972281449894674359"], "the stakers' share apart");
  assert.deepStrictEqual(by("reward").map((x) => x.amount).sort(), ["2000", "2000000000000000000000"], "the place lot without the stake part");
  assert.ok(by("reward").every((x) => /^80 % relay share · round \d+$/.test(x.text)), "the row names the relay share (tasks 16d3 + d441): " + by("reward").map((x) => x.text).join(" | "));
  const html = g.PAGES.history();
  for (const b of ['class="hs-src s-out">Relay cost<'])
    assert.ok(html.includes(b), "badge " + b);
  for (const b of ['class="hs-src s-in">Relay fee<', 'class="hs-src s-gateway">Gateway<', 'class="hs-src s-reward">Relay reward<', 'class="hs-src s-stake">Staking reward<'])
    assert.ok(!html.includes(b), "no badge that only repeats the title (task d441): " + b);
  // «Earned from visits» (task 37d2): the hosting row's title says what the money is for, its badge «Hosting» names the source
  assert.ok(html.includes("<b>Earned from visits</b>") && html.includes('class="hs-src s-host">Hosting<'), "hosting row: Earned from visits + badge");
  assert.ok(html.includes("<b>Gateway</b>") && html.includes("pages fetched from the internet for PearlF9"), "gateway row");
  assert.ok(html.includes("<b>Staking reward</b>") && html.includes("20 % staking share · round 96"), "staking row names the 20 % staking share (tasks 16d3 + d441)");
  assert.ok(/80 % relay share · 2 rounds · about [^·]+ a round/.test(html), "two rounds bundled, what one round brought (task 16d3): " + (html.match(/2 rounds[^<]{0,80}/) || [""])[0]);
  assert.ok(!html.includes("<b>Round reward</b>"), "no row is called «Round reward» (task d441)");
  assert.ok(html.includes("+6.76 EB"), "staking amount of the day (6.77e20 units)");
  assert.ok(html.includes("+25 B") && html.includes("+15 B"), "gateway 25 B, relay 10 + 5 B");
  // the same events again: nothing doubles
  g.refreshData();
  assert.strictEqual(g.HSNET.all().length, all.length);
});

test("badge words", () => {
  assert.strictEqual(g.Earnings.badge({ kind: "pay" }), '<i class="hs-src s-pay">Payment</i>');
  assert.strictEqual(g.Earnings.badge({ kind: "pay", gift: true }), '<i class="hs-src s-pay">Gift</i>');
  assert.strictEqual(g.Earnings.badge({ kind: "ticket" }), '<i class="hs-src s-cycle">Wage ticket</i>');
  assert.strictEqual(g.Earnings.badge({ kind: "msg" }), "", "a message has no money source");
});

test("hook: the card hangs under the «passed on» block of the Relay page (task 451b), once", () => {
  g.S.mesh = mesh;
  g.PAGES.relay = () => '<div class="hm"><section class="glass hm-sec hm-earn">hero</section><section class="glass hm-sec hm-flow">flow</section><section class="glass hm-sec">switch</section></div>';
  g.Earnings.hook(); g.Earnings.hook();
  const h = g.PAGES.relay();
  const i = h.indexOf("flow</section>") + 14;
  assert.ok(h.slice(i).startsWith('<section class="glass hm-sec er-card">'), "right after hm-flow");
  assert.strictEqual((h.match(/Earned from/g) || []).length, 1, "once");
  // 0.107: a page that folds the rows itself (ui/connect.js «Details», id cn-earn-det) gets nothing hung in
  g.PAGES.relay = () => '<div class="hm"><section class="glass hm-sec hm-earn">hero<div class="cn-earn-det" id="cn-earn-det"></div></section></div>';
  assert.ok(!g.PAGES.relay().includes("er-card"), "the page with its own fold stays as it is");
  g.PAGES.relay = () => '<div class="hm"><section class="glass hm-sec hm-earn">hero</section><section>x</section></div>';
  // a page without the flow block (older connect.js): after the first section
  const Earn2 = g.Earnings; g.Earnings = null; load("earnings.js"); g.Earnings.hook();
  assert.ok(g.PAGES.relay().startsWith('<div class="hm"><section class="glass hm-sec hm-earn">hero</section><section class="glass hm-sec er-card">'));
  g.Earnings = Earn2;
});

// task e5bb (owner 26.12.2026 17:50): Issuance and Fees apart in the round-reward rows
test("e5bb: a round-reward row with the node's fee part lists Issuance and Fees apart; a node without it says nothing", () => {
  const withFees = Object.assign({}, mesh, { earn: Object.assign({}, PC,
    { reward: Object.assign({}, PC.reward, { fees: { total: "3270000000000000000000", today: "0", week: "3270000000000000000000" } }),
      stake: Object.assign({}, PC.stake, { fees: { total: "0", today: "0", week: "0" } }) }) });
  g.S.mesh = withFees;
  const h = g.Earnings.card();
  assert.ok(h.includes('<small class="er-split">'), "the split line is there");
  assert.ok(h.includes("<i>New BYTE</i> 2 ZB") && h.includes("<i>From network fees</i> 32.7 EB"), "2.0327e23 - 3.27e21 = 2.00e23 issuance, 32.7 EB fees: " + (h.match(/er-split.*?<\/small>/g) || []).join(" | "));
  assert.ok(h.includes("<i>From network fees</i> 0</span>") || h.includes("<i>From network fees</i> 0 "), "staking: Fees 0 stated, not hidden");
  g.S.mesh = mesh;
  assert.ok(!g.Earnings.card().includes("er-split"), "an older node sends no fees: no split line, nothing guessed");
});
