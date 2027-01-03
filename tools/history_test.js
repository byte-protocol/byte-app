// Test of the History rows for wage tickets (ui/history.js, tasks 2ce8 + e325), node only, no browser, no node of the mesh.
// The page globals that history.js touches are stubbed; the file itself runs unchanged. Usage: node tools/history_test.js
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); process.exitCode = 1; } };

// ---- the page, as far as history.js needs it
// draft ia-five-tabs: the earned rows (wage tickets, relay and staking rewards, fees) sit on the Earn tab (HSUI.earnDays);
// the checks below read History and that list as one page, the way a user sees both (wrapped once history.js is loaded)
const wrapEarn = () => {};   // (the draft kept the rows in History after all, owner 14:53)
const store = {};
const g = globalThis;
g.window = g; g.document = { querySelectorAll: () => [], addEventListener: () => {} };
g.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
g.I = {}; g.PAGES = {}; g.AFTER = {}; g.S = { mesh: null, chats: {}, opt: {} };
g.HS = { rows: () => [] }; g.DN = { apply: (x) => x }; g.WA = { open() {} }; g.PayState = { check() {} };
g.now = () => Math.floor(Date.now() / 1000);
g.esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
g.ic = (n) => `<svg data-icon="${n}"></svg>`;
g.fmtShort = (u) => `${Number(BigInt(String(u).split(".")[0] || 0)) / 100} B`;   // 1 BYTE = 100 units (ui/unit.js)
g.fmtExact = g.fmtShort;
g.$ = () => null; g.draw = () => {}; g.refreshData = () => "refreshed";
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "ui", "feeshare.js"), "utf8"), { filename: "feeshare.js" });   // the fee words (task a9ed)
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "ui", "history.js"), "utf8"), { filename: "history.js" });

// ---- the node's events: 82 wage tickets today (one a round, 10 min apart, from 00:05), two yesterday, one the day before
const day = (d) => { const x = new Date(); x.setHours(0, 5, 0, 0); return Math.floor(x.getTime() / 1000) - d * 86400; };
const ticket = (t, r) => ({ type: "wage_ticket", t, amount: 100, round: r, text: `Wage ticket for round ${r}: 1.00 BYTE into the relay pot` });
const events = [];
for (let i = 0; i < 82; i++) events.push(ticket(day(0) + i * 600, 500 + i));
events.push(ticket(day(1), 300), ticket(day(1) + 600, 301));
events.push(ticket(day(2), 100));
// the round reward rows of today: rounds 500.. settled, the ticket money that came back («route») 2 B a round in 7 rounds
const reward = (t, r, route) => ({ type: "round", t, amount: 3000000000000000000200, amount_text: "3000000000000000000200", round: r, text: `Round ${r} settled`, roles: { route: String(route), relay: "2000000000000000000000", confirm: "1000000000000000000000" } });
for (let i = 0; i < 7; i++) events.push(reward(day(0) + i * 600 + 120, 500 + i, 200));
// this network started today at 00:00 (rounds.start); an earlier network (dress rehearsal 5) left 87 tickets of the same
// calendar day in the store, from before the start: they must not be summed in (owner 21.12.2026 17:31 «−96 B»)
const t0 = day(0) - 300;
g.S.mesh = { events, counters: null, network_id: "73403ab1db7cf5973e39872d962849fb", rounds: { start: t0 } };
const OLD = [];
for (let i = 0; i < 87; i++) OLD.push({ kind: "ticket", out: true, amount: 100, who: "Wage ticket", text: `to drawn relays · round ${400 + i}`, id: `wage_ticket:${t0 - 87 * 600 + i * 600}.1`, time: t0 - 87 * 600 + i * 600 });
OLD.push({ kind: "ticket", out: true, amount: 100, who: "Wage ticket", text: "round 3 · into the relay pot", id: "wage_ticket:9.9", time: day(0) + 100, net: "0000000000000000" });
store["byte.history.net"] = JSON.stringify(OLD);

test("refreshData hands the node's events to the History store; the 88 rows of earlier networks leave the store", () => {
  assert.strictEqual(g.refreshData(), "refreshed");
  const t = g.HSNET.all().filter((x) => x.kind === "ticket");
  assert.strictEqual(t.length, 85, "85 of this network, none of the earlier ones");
  assert.ok(t.every((x) => x.net === "73403ab1db7cf597"), "every row carries the network");
});
test("Today: one row «Wage tickets», 82 rounds (not 169), 1 B a round, 82 B without a minus, 14 B back", () => {
  const html = g.PAGES.history();
  const today = html.split("<section").find((s) => s.includes("<h3>Today</h3>"));
  assert.ok(today, "a section for today");
  assert.ok(today.includes("<b>Wage tickets</b>"), "title in the plural");
  assert.ok(today.includes("82 rounds · 1 B a round into the relay pot · 14 B back as round reward"), "the line says what it is: " + today.slice(0, 400));
  assert.ok(today.includes('class="hs-amt cycle ">82 B<'), "the sum of the day, no sign: " + (today.match(/hs-amt[^<]*</) || [""])[0]);
  assert.ok(!today.includes("−82 B") && !today.includes("−96 B") && !today.includes("−169 B"), "no minus, no earlier network summed in");
  assert.ok(!today.includes("to drawn relays"), "no more «to drawn relays» (read like a fee)");
  assert.strictEqual((today.match(/Wage ticket/g) || []).length, 1, "one row, not 82");
});
test("Yesterday apart: 2 rounds; a single ticket keeps the singular and names its round", () => {
  const html = g.PAGES.history();
  const yd = html.split("<section").find((s) => s.includes("<h3>Yesterday</h3>"));
  assert.ok(yd.includes("<b>Wage tickets</b>") && yd.includes("2 rounds · 1 B a round"), yd.slice(0, 300));
  const single = html.split("<section").find((s) => s.includes("round 100 ·"));
  assert.ok(single && single.includes("<b>Wage ticket</b>") && single.includes("round 100 · into the relay pot · back as round reward"), "singular row");
});
test("The opened row explains the draw", () => {
  const html = g.PAGES.history();
  const key = (html.match(/data-hs-key="(ticket:[^"]+)"/) || [])[1];
  assert.ok(key, "a ticket row key");
  // open it the way the page does (AFTER.history sets OPEN on a click): emulate the click handler
  const items = []; g.document.querySelectorAll = (sel) => (sel === "[data-hs-key]" ? items : []);
  const el = { dataset: { hsKey: key }, onclick: null, onkeydown: null }; items.push(el);
  g.AFTER.history(); el.onclick();
  const open = g.PAGES.history();
  assert.ok(open.includes("paid a wage ticket into the relay pot") && open.includes("off unless you turned it on"), "explanation shown: the owner's setting, off by default (no version number in a user sentence, 0.111)");
  assert.ok(open.includes("three relays with a chip are drawn"), "the draw named");
  assert.ok(open.includes("14 B of ticket money came back to you today as round reward"), "the money that came back");
  assert.ok(/hs-full cycle">82 B<span> · into the relay pot/.test(open), "the opened sum without a sign: " + (open.match(/hs-full[^<]*<span>[^<]*/) || [""])[0]);
});
test("Without a network in the status nothing is thrown away", () => {
  g.S.mesh = { events: [], counters: null };
  g.refreshData();
  assert.strictEqual(g.HSNET.all().filter((x) => x.kind === "ticket").length, 85);
});

// ---- the class of a payment (task eedf): no state = grey «Not checked», never Secure; «uncovered» named; a broken amount
// never blanks the page
test("Payments: a missing state is «Not checked», only secure is Secure, uncovered says so, a bad row is skipped", () => {
  const t = g.now();
  g.HS.rows = () => [
    { kind: "pay", out: false, time: t - 10, who: "Alice", amount: 500, rid: "r1" },                                   // no state
    { kind: "pay", out: false, time: t - 20, who: "Bob", amount: 700, state: "secure", rid: "r2" },
    { kind: "pay", out: false, time: t - 30, who: "Carol", amount: 900, state: "offline", why: "uncovered", rid: "r3" },
    { kind: "pay", out: true, time: t - 40, who: "Dan", amount: 300, state: "offline", why: "waiting", rid: "r4" },
    { kind: "pay", out: false, time: t - 50, who: "Eve", amount: "1.5", state: "unknown", rid: "r5" },                   // broken amount
    { kind: "relayin", out: false, time: t - 60, who: "Fay", amount: "abc" },                                            // broken bundle amount
  ];
  const html = g.PAGES.history();
  const rowOf = (name) => html.split('<div class="hs-item').find((x) => x.includes(`<b>${name}</b>`)) || "";
  assert.ok(rowOf("Alice").includes('class="c-nc">Not checked<') && rowOf("Alice").includes("hs-mark nc") && !rowOf("Alice").includes("Secure"), "no state: Not checked, grey: " + rowOf("Alice").slice(0, 300));
  assert.ok(rowOf("Bob").includes('class="c-ok">Secure<') && rowOf("Bob").includes("hs-mark ok"), "secure stays Secure");
  assert.ok(rowOf("Carol").includes("Offline payment · cannot be confirmed here"), "uncovered named in the line: " + rowOf("Carol").slice(0, 300));
  assert.ok(rowOf("Dan").includes("Offline payment · unconfirmed") && rowOf("Dan").includes('data-paycheck="r4"'), "waiting stays as it was, with Check");
  assert.ok(rowOf("Eve").includes("Not checked") && rowOf("Eve").includes(">+0.01 B<"), "state unknown = Not checked, the whole part of the amount (1 unit)");
  const fay = html.split('<div class="hs-item').find((x) => x.includes("for Fay")) || "";
  assert.ok(fay.includes("<b>Relay fee</b>"), "a text amount does not blank the page: " + fay.slice(0, 200));
  // opened: the words of each class
  const key = (rowOf("Carol").match(/data-hs-key="([^"]+)"/) || [])[1];
  const items = []; g.document.querySelectorAll = (sel) => (sel === "[data-hs-key]" ? items : []);
  const el = { dataset: { hsKey: key }, onclick: null, onkeydown: null }; items.push(el);
  g.AFTER.history(); el.onclick();
  const open = g.PAGES.history();
  assert.ok(open.includes("Cannot be confirmed from this device: the payer is not covered in the list this device holds"), "uncovered explained");
  g.document.querySelectorAll = () => [];
});

// task 4c8f: rounds that paid nothing make no row, the payment class gets its separator, the opened row shows the byte form
test("4c8f: a round of 0 B is no row (no chip place), a paid round stays; «Received · Offline payment»; opened row: byte form + exact", () => {
  const t = g.now();
  store["byte.history.net"] = JSON.stringify([
    { kind: "reward", out: false, amount: "0", who: "Round reward", text: "place lot · round 7", id: "round:1", time: t - 500, net: "73403ab1db7cf597" },   // stored by 0.106
  ]);
  g.S.mesh = { network_id: "73403ab1db7cf5973e39872d962849fb", rounds: { start: t - 86400 }, counters: null, events: [
    { type: "round", t: t - 400, amount: 0, amount_text: "0", round: 8, text: "Round 8 settled", roles: {} },
    { type: "round", t: t - 300, amount: 0, amount_text: "0", round: 9, text: "Round 9 settled", roles: {} },
    { type: "round", t: t - 200, amount: 5000, amount_text: "5000", round: 10, text: "Round 10 settled", roles: { relay: "5000" } },
  ] };
  g.HS.rows = () => [{ kind: "pay", out: false, time: t - 10, who: "Laptop Air", amount: 93122, state: "offline", rid: "r9" }];
  g.refreshData();
  const html = g.PAGES.history();
  const rowOf = (name) => html.split('<div class="hs-item').find((x) => x.includes(`<b>${name}</b>`)) || "";
  assert.ok(rowOf("Relay reward").includes("80 % relay share · round 10") && !rowOf("Relay reward").includes("rounds"), "only the paid round is a row: " + rowOf("Relay reward").slice(0, 200));
  assert.ok(!html.includes("<b>Round reward</b>"), "no row called «Round reward» (task d441)");
  assert.ok(!html.includes(">+0 B<"), "no «+0 B» row anywhere");
  assert.ok(rowOf("Laptop Air").includes("Received · <span"), "a separator between «Received» and the class: " + rowOf("Laptop Air").slice(0, 300));
  const key = (rowOf("Laptop Air").match(/data-hs-key="([^"]+)"/) || [])[1];
  const items = []; g.document.querySelectorAll = (sel) => (sel === "[data-hs-key]" ? items : []);
  const el = { dataset: { hsKey: key }, onclick: null, onkeydown: null }; items.push(el);
  g.AFTER.history(); el.onclick();
  const open = g.PAGES.history();
  assert.ok(open.includes('class="hs-full in">+931.22 B<span> · received</span></div><div class="hs-exact">= 931.22 B</div>'), "byte form first, the exact value under it: " + (open.match(/hs-full[^<]*<[^]{0,160}/) || [""])[0]);
  g.document.querySelectorAll = () => [];
});

// task d441 (owner 25.12.2026 23:54, screenshot of the phone A's History: «Staking reward +341.98 EB» (33 rounds) next to
// «Round reward +620 EB» (30 rounds) without a word what was staking and what relaying): the round reward comes as two rows
// that say what they are, each opened lists every round, and both say the day's sum of the two shares
test("d441: Relay reward and Staking reward rows, opened: the share explained, relay + staking = round reward, every round a line", () => {
  const t = day(0) + 3600;   // today 01:05, one round a minute: all in one day
  const ev = [];
  // 33 rounds with a staking share (9.62 EB), 30 of them with the chip place's relay share (20 EB) too: like the phone A
  for (let i = 0; i < 33; i++) {
    const relay = i < 30 ? 2000n : 0n, stake = 962n;   // 20 B and 9.62 B in the stub's units (1 B = 100)
    ev.push({ type: "round", t: t + i * 60, round: 400 + i, amount: Number(relay + stake), amount_text: (relay + stake).toString(), text: `Round ${400 + i} settled`,
      roles: Object.assign({ confirm: stake.toString() }, relay ? { relay: relay.toString() } : {}) });
  }
  store["byte.history.net"] = "[]";
  g.S.mesh = { network_id: "73403ab1db7cf5973e39872d962849fb", rounds: { start: t - 86400 }, counters: null, events: ev };
  g.HS.rows = () => [];
  g.refreshData();
  let html = g.PAGES.history();
  const rowOf = (name) => html.split('<div class="hs-item').find((x) => x.includes(`<b>${name}</b>`)) || "";
  assert.ok(!html.includes("<b>Round reward</b>"), "no row called «Round reward»");
  const relay = rowOf("Relay reward"), stake = rowOf("Staking reward");
  assert.ok(relay.includes("80 % relay share · 30 rounds · 20 B a round") && relay.includes(">+600 B<"), "relay row: 30 rounds, the share named, the sum (units/100 in this stub): " + relay.slice(0, 300));
  assert.ok(stake.includes("20 % staking share · 33 rounds · 9.62 B a round") && stake.includes(">+317.46 B<"), "staking row: 33 rounds, the share named, the sum: " + stake.slice(0, 300));
  // opened: the relay row
  const open = (r) => { const key = (r.match(/data-hs-key="([^"]+)"/) || [])[1]; const items = [{ dataset: { hsKey: key }, onclick: null, onkeydown: null }];
    g.document.querySelectorAll = (sel) => (sel === "[data-hs-key]" ? items : []); g.AFTER.history(); items[0].onclick(); html = g.PAGES.history(); g.document.querySelectorAll = () => []; return rowOf(r.includes("<b>Relay reward</b>") ? "Relay reward" : "Staking reward"); };
  let o = open(relay);
  assert.ok(o.includes("Relay share: 80 % of every round reward go in equal parts to the verified chip places"), "the share explained: " + o.slice(0, 400));
  assert.ok(o.includes('<div class="hs-sum">Round reward today: relay 600 B + staking 317.46 B = 917.46 B</div>'), "the day's two shares and their sum: " + (o.match(/hs-sum[^<]*/) || [""])[0]);
  assert.strictEqual((o.match(/<span>Round \d+<\/span>/g) || []).length, 30, "every one of the 30 rounds is a line");
  assert.ok(o.includes("<span>Round 429</span>") && o.includes("<span>Round 400</span>") && o.includes(" · +20 B</small>"), "a round line: number, time, amount");
  assert.ok(!o.includes("more</div>"), "no «+N more»: the rounds are all there");
  assert.ok(o.indexOf("<span>Round 429</span>") < o.indexOf("<span>Round 400</span>"), "rounds by number, newest first");
  assert.ok(!relay.includes('class="hs-src s-reward">Relay reward<'), "no badge that repeats the title (the line is short on a phone)");
  assert.ok(relay.indexOf("80 % relay share") < relay.indexOf("30 rounds"), "the share comes first in the line");
  // opened: the staking row, the other way round
  o = open(open(relay) && rowOf("Staking reward"));
  assert.ok(o.includes("Staking share: 20 % of every round reward go to the stakers"), "the staking share explained");
  assert.ok(o.includes("Round reward today: relay 600 B + staking 317.46 B = 917.46 B"), "the same sum line in the staking row");
  assert.strictEqual((o.match(/<span>Round \d+<\/span>/g) || []).length, 33, "all 33 rounds");
});

test("d441: rows stored by 0.106–0.124 get their round number from the text; a row that still held both shares is split", () => {
  const t = g.now() - 600;
  store["byte.history.net"] = JSON.stringify([
    { kind: "reward", out: false, amount: "2000", who: "Round reward", text: "place lot · round 7", id: "round:1", time: t - 500, net: "73403ab1db7cf597", roles: { relay: "2000" } },   // 0.106–0.123
    { kind: "stakereward", out: false, amount: "300", who: "Staking", text: "stakers' share · round 7", id: "round:1:stakereward", time: t - 500, net: "73403ab1db7cf597" },
    { kind: "reward", out: false, amount: "5000", who: "Round reward", text: "round 8", id: "round:2", time: t - 400, net: "73403ab1db7cf597", roles: { relay: "4000", confirm: "1000" } },   // both shares in one row
  ]);
  g.S.mesh = { network_id: "73403ab1db7cf5973e39872d962849fb", rounds: { start: t - 86400 }, counters: null, events: [] };
  g.HS.rows = () => [];
  const all = g.HSNET.all();
  assert.deepStrictEqual(all.map((x) => [x.kind, x.round, x.amount]), [["reward", 7, "2000"], ["stakereward", 7, "300"], ["reward", 8, "4000"], ["stakereward", 8, "1000"]], JSON.stringify(all));
  assert.ok(JSON.parse(store["byte.history.net"]).length === 4, "the split is stored once");
  const html = g.PAGES.history();
  const rowOf = (name) => html.split('<div class="hs-item').find((x) => x.includes(`<b>${name}</b>`)) || "";
  assert.ok(rowOf("Relay reward").includes("80 % relay share · 2 rounds · about 30 B a round") && rowOf("Relay reward").includes(">+60 B<"), rowOf("Relay reward").slice(0, 300));
  assert.ok(rowOf("Staking reward").includes("20 % staking share · 2 rounds · about 6.5 B a round") && rowOf("Staking reward").includes(">+13 B<"), rowOf("Staking reward").slice(0, 300));
  assert.ok(!html.includes("<b>Round reward</b>") && !html.includes("place lot"), "old words gone");
});

// task e5bb (owner 26.12.2026 17:50): the round reward apart in Issuance (new BYTE) and Fees (paid out again), per share
test("e5bb: rows carry the fee part; the opened row lists Issuance and Fees apart; rows of an older node say nothing about fees", () => {
  const t = day(0) + 7200;
  const ev = [];
  for (let i = 0; i < 4; i++) {   // 4 rounds: relay 2000, staking 500, of which 1000 / 100 from fees (units of this stub: 1 B = 100)
    ev.push({ type: "round", t: t + i * 60, round: 700 + i, amount: 2500, amount_text: "2500", text: `Round ${700 + i} settled`, roles: { relay: "2000", confirm: "500" }, fee_roles: { relay: "1000", confirm: "100" } });
  }
  ev.push({ type: "round", t: t + 600, round: 710, amount: 300, amount_text: "300", text: "Round 710 settled", roles: { relay: "300" } });   // an older node: no fee_roles
  store["byte.history.net"] = "[]";
  g.S.mesh = { network_id: "73403ab1db7cf5973e39872d962849fb", rounds: { start: t - 86400 }, counters: null, events: ev };
  g.HS.rows = () => [];
  g.refreshData();
  let html = g.PAGES.history();
  const rowOf = (name) => html.split('<div class="hs-item').find((x) => x.includes(`<b>${name}</b>`)) || "";
  const stake = rowOf("Staking reward");
  assert.ok(stake.includes("20 % staking share") && stake.includes(" · 4 B from network fees"), "the collapsed staking row names its fees: " + stake.slice(0, 400));
  const relay = rowOf("Relay reward");
  assert.ok(!relay.includes("from network fees"), "a day that mixes a round of an older node says nothing about fees (unknown stays unknown): " + relay.slice(0, 400));
  const open = (r, name) => { const key = (r.match(/data-hs-key="([^"]+)"/) || [])[1]; const items = [{ dataset: { hsKey: key }, onclick: null, onkeydown: null }];
    g.document.querySelectorAll = (sel) => (sel === "[data-hs-key]" ? items : []); g.AFTER.history(); items[0].onclick(); html = g.PAGES.history(); g.document.querySelectorAll = () => []; return rowOf(name); };
  const o = open(stake, "Staking reward");
  assert.ok(o.includes('<div class="hs-split"><b>Staking reward</b><span><i>New BYTE</i> 16 B</span><span><i>From network fees</i> 4 B</span></div>'), "Issuance 20 - 4 = 16 B, Fees 4 B: " + o.slice(0, 900));
  assert.ok(o.includes("· 1 B from network fees</small>") && o.includes("Name fees shared with everyone"), "a round line names its fees");
});
