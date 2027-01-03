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
load("unit.js"); load("explorer-tabs.js");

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
