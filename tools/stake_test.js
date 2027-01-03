// ui/stake.js without a browser (task 9c9d): dates carry the month as a word, the stale check counts unpaid rounds.
// node tools/stake_test.js
const fs = require("fs"), path = require("path");
const src = fs.readFileSync(path.join(__dirname, "..", "ui", "stake.js"), "utf8");
const g = globalThis;
g.window = g; g.document = { querySelectorAll: () => [] };
g.I = {}; g.PAGES = {}; g.AFTER = {}; g.UNIT = { min: 100 };
g.S = { mesh: { rounds: { round: 234, round_s: 600, last_paid: [{ round: 126, amount: 1 }, { round: 125, amount: 1 }] }, stake: null } };
g.$ = () => null; g.ic = () => ""; g.esc = (x) => String(x); g.toast = () => {}; g.refresh = async () => {}; g.draw = () => {};
g.toBigUnits = (x) => BigInt(String(x).split(".")[0] || 0); g.fmtShort = (x) => String(x); g.fmtExact = (x) => String(x); g.fmtAmount = (x) => String(x);
g.meshRaw = async () => ({});
new Function(src)();
let fails = 0;
const check = (name, ok, info) => { console.log((ok ? "OK   " : "FAIL ") + name + (ok ? "" : "  " + info)); if (!ok) fails++; };
const d = Stake.dayTs(1799000000);   // 2027-01-03 UTC
check("day has a month word, no 01/12 form", /[A-Za-z\u00c4\u00d6\u00dc\u00e4\u00f6\u00fc]/.test(d) && !/\d{2}\/\d{2}\/\d{4}/.test(d), d);
check("day names 2027", d.includes("2027"), d);
const w = Stake.whenTs(1799000000);
check("date-time has a month word and a time", /[A-Za-z]/.test(w) && /\d{1,2}:\d{2}/.test(w), w);
check("stale = rounds not paid since the last paid round (234-2-126)", Stake.stale() === 106, String(Stake.stale()));
S.mesh.rounds.last_paid = [{ round: 232 }]; check("fresh: 0", Stake.stale() === 0, String(Stake.stale()));
S.mesh.rounds.last_paid = []; check("never paid: 0 (nothing to say)", Stake.stale() === 0, String(Stale = Stake.stale()));
// audit dc24: «100 %» of a balance above 2^53 takes the node's exact digits (stake.available_text), not a rounded Number
S.mesh.balance = 2.0955e22; S.mesh.balance_text = "20955000000000000000001";
S.mesh.stake = { available: 2.0955e22, available_text: "20955000000000000000001", lots: [] };
check("100 % = the exact available_text", Stake.amountOf(100) === "20955000000000000000001", Stake.amountOf(100));
S.mesh.stake = { available: 2.0955e22, available_text: "10000000000000000000001", lots: [] };
check("locked money: available_text wins over balance_text", Stake.amountOf(100) === "10000000000000000000001", Stake.amountOf(100));
S.mesh.stake = { available: 12345, lots: [] }; delete S.mesh.balance_text; S.mesh.balance = 12345; S.state = { balance: 12345 };
check("old node without the text: the number", Stake.amountOf(100) === "12345", Stake.amountOf(100));
console.log(fails ? `${fails} FAILED` : "ALL OK");
process.exit(fails ? 1 : 0);
