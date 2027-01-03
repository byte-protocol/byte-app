// Byte units (unit.js, owner 16.12.2026 11:05, task 27a7): amounts as B, kB … YB, counts whole. Since task 44bc (25.12.2026) the
// unit is the network's: UNIT.apply({per_byte, decimals, min_receipt}) from the node's status, 10^8 (units:8) or 100 (legacy).
// Usage: node tools/units_test.js
global.window = {}; global.localStorage = { getItem: () => null, setItem: () => {} };
require(require("path").join(__dirname, "..", "ui", "unit.js"));
const f = window.fmtAmount, c = window.fmtCount;
let bad = 0, n = 0;
const check = (name, got, want) => { n++; if (got !== want) { bad++; console.log("FAIL", name, JSON.stringify(got), "want", JSON.stringify(want)); } };

// ---- the new rule: eight decimals (the app's assumption before the first status) ----
check("default per", window.UNIT.per, 100000000); check("default decimals", window.UNIT.decimals, 8); check("default min", window.UNIT.min, 100000000);
const U = 100000000n;
for (const [u, want] of [[U, "1 B"], [150000000, "1.5 B"], ["12345000000", "123.45 B"], [1, "0.00000001 B"], [123456789, "1.23456789 B"],
  ["99999000000", "999.99 B"], ["100000000000", "1 kB"], ["123456000000", "1.23 kB"], ["100000000000000", "1 MB"],
  ["2000000000000000000000000000", "20 EB"], ["633825300114114700748351537152", "6.33 ZB"], ["4835703278458516698824704", "48.35 PB"],
  ["158456325028528675187087835136", "1.58 ZB"], ["1208925819614629174706176", "12.08 PB"], ["174085318024506601157689344", "1.74 EB"],
  ["2100000000000000000000000000000000", "21 YB"], [-100000000, "−1 B"], [0, "0 B"], ["492671966613668238458.88", "492.67 EB"],
  ["1234.5", "1.23 kB"]]) check("fmtAmount8 " + u, f(typeof u === "bigint" ? u.toString() : u), want);
check("fmtUnits8 exact", window.fmtUnits("633825300114114700748351537152"), "6,338,253,001,141,147,007,483.51537152");
check("fmtUnits8 total 2^80", window.fmtUnits("158456325028528675187087835136"), "1,584,563,250,285,286,751,870.87835136");   // 2^97 - 2^16 units (task 0a10)
// the fine halving (tasks 2b49 + 8990, owner 26.12.2026 20:11): a round pays 32 EB, 16 EB, 8 EB until exactly 1 YB is minted (45,000 rounds), then 1 EB for ever, no upper bound
for (const [u, want] of [["3200000000000000000000000000", "32 EB"], ["1600000000000000000000000000", "16 EB"], ["800000000000000000000000000", "8 EB"], ["100000000000000000000000000", "1 EB"],
  ["1", "0.00000001 B"]]) check("fine halving step " + want, f(u), want);
check("fine halving 1 YB", f("100000000000000000000000000000000"), "1 YB");
check("fine halving 0.96 YB after the first two eras", f((20000n * (32n + 16n) * 10n ** 26n).toString()), "960 ZB");
check("fine halving 1 YB exactly", (20000n * (32n + 16n) * 10n ** 26n + 5000n * 8n * 10n ** 26n).toString(), "100000000000000000000000000000000");
check("fmtUnits8 1 YB", window.fmtUnits("100000000000000000000000000000000"), "1,000,000,000,000,000,000,000,000.00");
check("fmtUnits8 min", window.fmtUnits(150000000), "1.50");
check("fmtUnits8 small", window.fmtUnits(1), "0.00000001");
check("fmtUnits8 text", window.fmtUnits("1234.5"), "1,234.50");
check("fmtExact8", window.fmtExact("200000000000000000000000000000"), "2,000,000,000,000,000,000,000.00 BYTE");
check("fmtByte8", window.fmtByte(1.01), "1.01 B");
for (const [v, want] of [["1,5", 150000000], ["1,500", 150000000000], ["1.5", 150000000], ["12,34", 1234000000], ["1,234.5", 123450000000],
  [" 1 000 ", 100000000000], ["1'000.25", 100025000000], ["5.", 500000000], [".5", 50000000], ["0", 0], ["", 0], [null, 0], ["7", 700000000],
  ["0.00000001", 1], ["1.12345678", 112345678], [1.01, 101000000], [0.333, 33300000],
  ["90071992", 9007199200000000], ["90071993", "9007199300000000"], ["1234567890123", "123456789012300000000"]]) check("toUnits8 " + JSON.stringify(v), window.toUnits(v), want);
for (const v of ["1e5", "1.123456789", "abc", "1,5,5", "1.5.5", "-3", "1,2345", Infinity, NaN]) { n++; if (!Number.isNaN(window.toUnits(v))) { bad++; console.log("FAIL toUnits8 invalid", JSON.stringify(String(v))); } }
check("toBigUnits8 text", window.toBigUnits("1234.56"), 123456000000n);
check("toBigUnits8 digits", window.toBigUnits("2000000000000000000000"), 2000000000000000000000n);
check("toBigUnits8 neg", window.toBigUnits("-1.5"), -150000000n);
check("count", c(12345), "12,345"); check("count null", c(null), "—");
// ---- the real balances of 26.12.2026 (task 4ce2, «the wallets show 0 everywhere»): the node's text twins and the raw unit
// digits of block 206b901a must never render as 0 (PC after rounds 0-70, phone A after its five half rounds, the explorer's digits)
check("wallet PC balance_text", f("828114186436020984.67373056"), "828.11 PB");
check("wallet PC exact", window.fmtExact("828114186436020984.67373056"), "828,114,186,436,020,984.67373056 BYTE");
check("wallet phone A balance_text", f("42312403686512021.11471616"), "42.31 PB");
check("explorer digits PC", f("84020344463216727642079232"), "840.2 PB");
check("explorer digits phone A", f("4231240368651202111471616"), "42.31 PB");
check("one round 2^80 units", f("1208925819614629174706176"), "12.08 PB");
check("half round", f("604462909807314587353088"), "6.04 PB");
check("status number PC", f(82811418643602098467373056), "828.11 PB");   // a JSON Number beyond 2^53: size holds, digits come from the text twin
check("earn digits", f("82811418643602098467373056"), "828.11 PB");
check("zero stays zero", f("0.00"), "0 B"); check("zero exact", window.fmtExact("0"), "0.00 BYTE");
for (const z of ["828114186436020984.67373056", "42312403686512021.11471616", "604462909807314587353088", 82811418643602098467373056]) { n++; if (/^0(\.0+)? /.test(f(z))) { bad++; console.log("FAIL renders as zero", z, f(z)); } }

// ---- the node says legacy (100 units per BYTE): the same functions, the old numbers ----
check("apply legacy", window.UNIT.apply({ per_byte: 100, decimals: 2, min_receipt: 100 }), true);
check("legacy per", window.UNIT.per, 100); check("legacy decimals", window.UNIT.decimals, 2); check("legacy min", window.UNIT.min, 100);
for (const [u, want] of [[100, "1 B"], [150, "1.5 B"], [12345, "123.45 B"], [99999, "999.99 B"], [100000, "1 kB"], [123456, "1.23 kB"], [99999999, "999.99 kB"],
  [100000000, "1 MB"], ["2000000000000000000000", "20 EB"], ["999990000099999000009", "9.99 EB"], ["9999900000999990", "99.99 TB"],
  ["2100000000000000000000000000", "21 YB"], ["2099726000000000000000000955", "20.99 YB"], ["1000000000000000000000000000000", "10,000 YB"],
  [-100, "−1 B"], [0, "0 B"], ["492671966613668238458.88", "492.67 EB"], [1.01 * 100, "1.01 B"]]) check("fmtAmount2 " + u, f(u), want);
check("fmtByte2", window.fmtByte(1.01), "1.01 B");
check("fmtExact2", window.fmtExact("2000000000000000000000"), "20,000,000,000,000,000,000.00 BYTE");
for (const [v, want] of [["1,5", 150], ["1,500", 150000], ["1.5", 150], ["12,34", 1234], ["1,234.5", 123450], [" 1 000 ", 100000], ["1'000.25", 100025],
  ["5.", 500], [".5", 50], ["0", 0], ["", 0], [null, 0], ["7", 700], ["1234567890123", 123456789012300], [1.01, 101], [0.333, 33], [1e13, 1e15]]) check("toUnits2 " + JSON.stringify(v), window.toUnits(v), want);
for (const v of ["1e5", "1.234", "abc", "1,5,5", "1.5.5", "-3", "1,2345", Infinity, NaN]) { n++; if (!Number.isNaN(window.toUnits(v))) { bad++; console.log("FAIL toUnits2 invalid", JSON.stringify(String(v))); } }
for (const [v, want] of [["1234.56", 123456n], ["2000000000000000000000", 2000000000000000000000n], [150, 150n], ["-1.5", -150n], ["", 0n], [undefined, 0n], ["x", 0n],
  ["20955000000000000000000", 20955000000000000000000n]]) check("toBigUnits2 " + JSON.stringify(String(v)), window.toBigUnits(v), want);
// the float itself is inexact (20954999999999999213568), so the size must hold (EB, never «0.02 B») and the exact digits come
// from the node's text twin (stake.locked_text since 0.106)
n += 2;
if (window.toBigUnits(2.0955e22) < 20954000000000000000000n) { bad++; console.log("FAIL toBigUnits float", window.toBigUnits(2.0955e22)); }
if (!/^209\.5\d? EB$/.test(f(2.0955e22))) { bad++; console.log("FAIL fmtAmount float", f(2.0955e22)); }
check("apply back", window.UNIT.apply({ per_byte: 100000000, decimals: 8, min_receipt: 100000000 }), true);
check("apply junk", window.UNIT.apply({ per_byte: 250 }), false);
check("after junk", window.UNIT.per, 100000000);
// ---- fmtShare (owner 1.1.2027 14:26, task 7931): a share of the stake, never «< 1 %»
{
  const cases = [[0, "0 %"], [null, "0 %"], [1, "100 %"], [0.14, "14 %"], [0.125, "12.5 %"], [0.0125, "1.25 %"], [0.012345, "1.23 %"], [0.01, "1 %"],
    [0.0012, "0.12 %"], [0.00012, "0.012 %"], [0.000015, "0.0015 %"], [0.00125, "0.13 %"], [0.0099, "0.99 %"], [1.5e-16, "0.000000000000015 %"]];
  for (const [v, want] of cases) check(`fmtShare(${v})`, window.fmtShare(v), want);
}

// the amount typed in the send sheet (owner 1.1.2027 15:00, task c716): 10'000'000 BYTE, live «= 10 MB» next to it
{
  const P = BigInt(window.UNIT.per), t = (byte) => window.fmtTyped((BigInt(byte) * P).toString());
  for (const [b, big, eq] of [[10000000, "10,000,000 BYTE", "= 10 MB"], [5, "5 BYTE", ""], [999, "999 BYTE", ""], [1000, "1,000 BYTE", "= 1 kB"],
    [2500000, "2,500,000 BYTE", "= 2.5 MB"], [1000000000, "1,000,000,000 BYTE", "= 1 GB"], [1000000000000, "1,000,000,000,000 BYTE", "= 1 TB"], [0, "0 BYTE", ""]]) {
    check(`fmtTyped(${b}).big`, t(b).big, big); check(`fmtTyped(${b}).equal`, t(b).equal, eq);
  }
  check("fmtTyped decimals", window.fmtTyped(150000000).big, "1.50 BYTE");
  check("fmtTyped typed units", window.fmtTyped(window.toUnits("10'000'000")).equal, "= 10 MB");
}

console.log(bad ? `${bad} failed` : `unit ok: ${n} checks`); process.exit(bad ? 1 : 0);
