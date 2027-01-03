// Explorer overview: the rounds line and the checkpoint name (task 3527, the dress rehearsal of 1.1.2027). Node only, no
// browser: the page globals are stubbed, ui/explorer-tabs.js runs unchanged. Usage: node tools/explorer_rounds_test.js
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); process.exitCode = 1; } };
const g = globalThis;
g.window = g; g.document = { querySelectorAll: () => [], addEventListener: () => {}, getElementById: () => null };
g.I = {}; g.PAGES = {}; g.AFTER = {}; g.TITLES = {}; g.NAV = {}; g.S = { mesh: null };
g.esc = (s) => String(s == null ? "" : s); g.ic = (n) => `<i ${n}>`; g.$ = () => null; g.draw = () => {}; g.toast = () => {};
g.ago = () => "just now"; g.roundMinutes = () => 17;
const load = (f) => vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "ui", f), "utf8"), { filename: f });
load("unit.js"); load("feeshare.js"); load("explorer-tabs.js");

// the PC's /api/status of 1.1.2027 14:45 (rounds and stake block, trimmed)
const rounds = { on: true, round: 62, round_s: 1000, settled: 60, open: [60], certified: 56, next_round_in: 876 };
const stake = { committee: { epoch: 2998018 }, epoch_ends: 1798811400 };

test("rounds: paid and lost apart, never «61 settled» for 56 paid rounds", () => {
  g.S.mesh = { rounds, stake };
  const t = g.xpRounds();
  assert.ok(t.startsWith("56 paid"), t);
  assert.ok(t.includes("4 without a certificate"), t);   // rounds 0, 1, 13 and 59 of the rehearsal
  assert.ok(t.includes("1 waiting"), t);
  assert.ok(!t.includes("61"), t);
});
test("rounds: nothing lost = no lost part", () => {
  g.S.mesh = { rounds: { on: true, round: 5, settled: 3, open: [], certified: 4, next_round_in: 60 } };
  const t = g.xpRounds();
  assert.ok(t.startsWith("4 paid · round 5 runs"), t);
});
test("rounds: an older node without `certified` keeps the old line", () => {
  g.S.mesh = { rounds: { on: true, round: 5, settled: 3, open: [], next_round_in: 60 } };
  assert.ok(g.xpRounds().startsWith("4 settled"), g.xpRounds());
});
test("checkpoint: a time, not the epoch number 2,998,018", () => {
  g.S.mesh = { rounds, stake };
  const t = g.xpCp(2998018);
  assert.ok(!/2.?998.?018/.test(t), t);
  const d = new Date(2998019 * 600 * 1000), hm = d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  assert.ok(t.includes(hm), `${t} / ${hm}`);
});
test("checkpoint: without the stake block the bare number stays", () => {
  g.S.mesh = { rounds };
  assert.ok(/^checkpoint 2.?998.?018$/.test(g.xpCp(2998018)), g.xpCp(2998018));
});

// task a9ed (owner 1.1.2027 15:54): a round names its fee pot and where it came from; a round row says it in one line
test("a9ed: the round sheet lists New BYTE, the fee pot shared with everyone and the names behind it", () => {
  const amt = (u) => `[${u}]`, ev = { type: "round", round: 7, issuance: "1000", fees: "500",
    fee_from: { claims: 2, renewals: 1, names: [{ name: "wanderer", op: "claim", amount: "300" }, { name: "dauer", op: "renew", amount: "200" }], other: "0" } };
  const rows = g.FeeShare.roundRows(ev, amt, g.esc);
  assert.deepStrictEqual(rows.map((r) => r[0]), ["New BYTE", "Fee pot", "Where from"]);
  assert.ok(rows[1][1].includes("[500]") && rows[1][1].includes("shared with everyone who worked in this round"), rows[1][1]);
  assert.ok(rows[2][1].startsWith("2 names bought · 1 name renewed: wanderer [300], dauer [200] (renewed)"), rows[2][1]);
  assert.ok(!rows[2][1].includes("not seen"), "nothing beyond the names this device knows");
  const more = g.FeeShare.roundRows(Object.assign({}, ev, { fee_from: Object.assign({}, ev.fee_from, { other: "50" }) }), amt, g.esc);
  assert.ok(more[2][1].includes("[50] from fees this device has not seen yet"), more[2][1]);
});
test("a9ed: a round without fees says so; an older node (no issuance) and other events get no fee rows", () => {
  const amt = (u) => `[${u}]`;
  const rows = g.FeeShare.roundRows({ type: "round", issuance: "1000", fees: "0" }, amt, g.esc);
  assert.deepStrictEqual(rows.map((r) => r[0]), ["New BYTE", "Fee pot"]);
  assert.ok(rows[1][1].startsWith("none"), rows[1][1]);
  assert.deepStrictEqual(g.FeeShare.roundRows({ type: "round", fees: "5" }, amt, g.esc), []);
  assert.deepStrictEqual(g.FeeShare.roundRows({ type: "connected", issuance: "1" }, amt, g.esc), []);
});
test("a9ed: the round row in the list names a fee pot only when there is one", () => {
  g.xpWhen = g.xpWhen || (() => "now");
  const withFee = g.xpEvRow({ type: "round", text: "Round 7 settled", t: 1, fees: "500" }, 0);
  assert.ok(withFee.includes("fees shared"), withFee);
  assert.ok(!g.xpEvRow({ type: "round", text: "Round 8 settled", t: 1, fees: "0" }, 1).includes("fees shared"));
});
test("a9ed: the name page says the fee is shared with everyone, never «to the relay pot»", () => {
  const nick = fs.readFileSync(path.join(__dirname, "..", "ui", "nick.js"), "utf8"), names = fs.readFileSync(path.join(__dirname, "..", "ui", "names.js"), "utf8");
  assert.ok(nick.includes("${FeeShare.BUY}"), "the claim page shows FeeShare.BUY");
  assert.strictEqual(g.FeeShare.BUY, "Your fee is shared with everyone who runs BYTE in the next round");
  assert.ok(names.includes("your fee is shared with everyone who runs BYTE in the next round"), "renew row");
  assert.ok(!/relay pot, not to a person|goes to the relay pot/.test(nick + names), "old words gone");
  const html = fs.readFileSync(path.join(__dirname, "..", "ui", "index.html"), "utf8");
  assert.ok(html.indexOf("feeshare.js") > 0 && html.indexOf("feeshare.js") < html.indexOf("explorer-tabs.js") && html.indexOf("feeshare.js") < html.indexOf("nick.js"), "feeshare.js loads first");
});
