// Name and unit of the balance: the only place in all apps. The currency is called BYTE, no extra name.
// Since 0.36 (owner 14.12.2026, task 9914): the node, every receipt and every API field count whole UNITS. How many units one
// BYTE has is a money rule OF THE NETWORK (byte-mesh mesh/units.py, task 44bc, owner 25.12.2026 14:27 «8 Stellen»): a block
// with «units:8» in its genesis name counts 1 BYTE = 100,000,000 units (eight decimals, like satoshi and bitcoin, every network
// since 0.122), an older block 1 BYTE = 100 units (two decimals). The node says which in /api/status `unit` {per_byte, decimals,
// min_receipt}; UNIT.apply(info) takes it (core.js, on every status) and remembers it for the next start. Until the first status
// the app assumes the new rule. The smallest receipt is 1.00 BYTE under both. Amounts the app sends (Send, prices, fees) are
// units too: toUnits(byte) before the request; above 2^53 as a digit string (the node reads both).
(function () {
  const KEY = "byte.unit";
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { saved = null; }
  const per0 = saved && saved.per > 0 ? saved.per : 100000000;
  window.UNIT = {
    name: "BYTE", small: "BYTE", per: per0, decimals: String(per0).length - 1, min: per0,
    // the unit block of the node's status: {per_byte, decimals, min_receipt}; ignores anything that is not a power of ten
    apply(info) {
      if (!info || !(info.per_byte > 0) || !/^10*$/.test(String(info.per_byte))) return false;
      const changed = this.per !== Number(info.per_byte);
      this.per = Number(info.per_byte); this.decimals = String(this.per).length - 1;
      this.min = info.min_receipt > 0 ? Number(info.min_receipt) : this.per;
      try { localStorage.setItem(KEY, JSON.stringify({ per: this.per })); } catch (e) { /* no storage: keep in memory */ }
      return changed;
    },
  };
  const PER = () => window.UNIT.per, DEC = () => window.UNIT.decimals, BIG = () => BigInt(window.UNIT.per);
  const group = (s) => s.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const padFrac = (b) => (b + "0".repeat(DEC())).slice(0, DEC());   // decimals of a BYTE text -> the units' decimals
  // the decimals of a units value for people: at least two, more only where they are not zero («1.50», «0.00000001»)
  const fracText = (big) => { const f = (big % BIG()).toString().padStart(DEC(), "0"); return f.slice(0, 2) + f.slice(2).replace(/0+$/, ""); };
  // units -> "1,234.56". Takes a number, a digit string (exact beyond 2^53 via BigInt) or the node's text "1234.56".
  window.fmtUnits = function (u) {
    if (u === null || u === undefined || u === "") return "0.00";
    const [big, neg] = toBig(u);
    return (neg && big > 0n ? "-" : "") + group((big / BIG()).toString()) + "." + fracText(big);
  };
  // a BYTE number (floats the node already converted: relay costs, earned, rates) -> "1.01 B" (byte units since 0.65)
  window.fmtByte = (b) => window.fmtAmount(Math.round((Number(b) || 0) * PER()));
  // typed BYTE -> units. A number (the node's floats: relay costs) rounds as before. Text is read strictly (wallet audit
  // 22.12.2026, task eedf): digits, at most `decimals` decimals; one comma with 1-2 digits after it and no dot is the decimal
  // comma («1,5» = 1.5), any other comma is a thousands separator («1,500» = 1500); spaces and ' are ignored. Anything
  // else (1e5, too many decimals, abc) is NaN: the callers say «Choose an amount first» instead of booking a wrong number.
  // The result is a Number while it is exact (up to 2^53) and a digit string above that (the node takes both, task 44bc).
  const safe = (big) => (big <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(big) : big.toString());
  window.toUnits = (byte) => {
    if (typeof byte === "number") {
      if (!isFinite(byte)) return NaN;
      const r = Math.max(0, Math.round(byte * PER()));
      return r <= Number.MAX_SAFE_INTEGER ? r : BigInt(r).toString();   // a float's digits, exact as far as the float was
    }
    let s = String(byte === null || byte === undefined ? "" : byte).replace(/[\s']/g, "");
    if (!s) return 0;
    const d = DEC();
    if (s.includes(",")) {   // decimal comma, or thousands in groups of three; anything else («1,5,5», «1,2345») is no amount
      if (!s.includes(".") && /^\d+,\d{1,2}$/.test(s)) s = s.replace(",", ".");
      else if (new RegExp(`^\\d{1,3}(,\\d{3})+(\\.\\d{0,${d}})?$`).test(s)) s = s.replace(/,/g, "");
      else return NaN;
    }
    if (!new RegExp(`^\\d+(\\.\\d{0,${d}})?$|^\\.\\d{1,${d}}$`).test(s)) return NaN;
    const [a, b = ""] = s.split(".");
    return safe(BigInt(a || 0) * BIG() + BigInt(padFrac(b)));
  };
  // the exact units as BigInt: a units number, a digit string, or the node's BYTE text («1234.56», balance_text)
  window.toBigUnits = (u) => { try { return toBig(u)[0] * (toBig(u)[1] ? -1n : 1n); } catch (e) { return 0n; } };
  window.fromUnits = (u) => (Number(u) || 0) / PER();
  // Amounts in byte units (owner 16.12.2026 11:05, task 27a7: «not only M»): 1 BYTE pays 1 byte of traffic, so amounts read
  // like data: B, kB, MB, GB, TB, PB, EB, ZB, YB, decimal (1 MB = 1,000,000 BYTE), cut (never rounded up, a balance never shows
  // more than there is). Below 1 kB the BYTE show every decimal that is not zero («0.00000001 B» at eight decimals), from 1 kB
  // on at most two. Beyond YB the number grows: 10,000 YB. Takes units like fmtUnits, also the exact digit strings of the
  // node. The full value belongs in a title / a tap (fmtFull). Counts (devices, relays, transactions) never go through here: fmtCount.
  const SIZES = ["B", "kB", "MB", "GB", "TB", "PB", "EB", "ZB", "YB"];
  const toBig = (u) => {
    let s = String(u === null || u === undefined || u === "" ? 0 : u).trim().replace(/,/g, ""), neg = false;
    if (s[0] === "-" || s[0] === "−") { neg = true; s = s.slice(1); }
    let big;
    if (/^\d+\.\d+$/.test(s)) { const [a, b] = s.split("."); big = BigInt(a) * BIG() + BigInt(padFrac(b)); }   // BYTE text of the node
    else if (/^\d+$/.test(s)) big = BigInt(s);
    else { const n = Math.round(Math.abs(Number(u)) || 0); neg = Number(u) < 0; big = BigInt(n); }
    return [big, neg];
  };
  window.fmtAmount = function (u) {
    const [big, neg] = toBig(u);
    const whole = big / BIG();
    let idx = 0, div = 1n;
    while (idx < SIZES.length - 1 && whole >= div * 1000n) { div *= 1000n; idx++; }
    let text;
    if (idx === 0) {                                   // below 1 kB: the BYTE themselves with their decimals, 0s cut
      const frac = (big % BIG()).toString().padStart(DEC(), "0").replace(/0+$/, "");
      text = whole.toString() + (frac ? "." + frac : "");
    } else {
      const head = whole / div, rest = ((whole % div) * 100n / div).toString().padStart(2, "0").replace(/0+$/, "");
      text = group(head.toString()) + (rest ? "." + rest : "");
    }
    return (neg && big > 0n ? "−" : "") + text + " " + SIZES[idx];
  };
  window.fmtShort = (u) => window.fmtAmount(u);
  // the exact value with its unit word for a title or a tap: «20,000,000,000,000,000,000.00 BYTE»
  window.fmtExact = (u) => window.fmtUnits(u) + " BYTE";
  // a count (devices, relays, transactions, accounts): a whole number, never divided by the unit (0.64 showed «6.93 transactions»)
  // how long a round of the network lasts in words («10 minutes» at 600 s, «17 minutes» at 1000 s; task 2b49): the node's status carries round_s
  window.roundMinutes = () => Math.max(1, Math.round(((((typeof S !== "undefined" && S.mesh) || {}).rounds || {}).round_s || 600) / 60));
  // A share of the whole stake (0..1) for people (owner 1.1.2027 14:26, task 7931): never «< 1 %». Exactly 0 is «0 %»; below
  // 1 % two significant digits («0.12 %», «0.012 %», «0.0015 %»; the laptop's 1.5e-14 comes out in full, never rounded away);
  // from 1 % one or two decimals, trailing zeros dropped («14 %», «12.5 %», «1.25 %»). Until 0.187 «< 1 %» (task a256).
  window.fmtShare = function (x) {
    const v = Number(x) || 0, p = v * 100;
    if (!(p > 0)) return "0 %";
    if (p >= 1) return `${p.toFixed(2).replace(/\.?0+$/, "")} %`;
    const dec = Math.min(100, Math.max(0, 1 - Math.floor(Math.log10(p))));   // two significant digits
    return `${p.toFixed(dec).replace(/\.?0+$/, "")} %`;
  };
  // The amount being typed in the send sheet (owner 1.1.2027 15:00, task c716): the BYTE grouped by thousands and, from
  // 1 kB on, what that is in byte units: 10,000,000 BYTE -> { big: "10,000,000 BYTE", equal: "= 10 MB" }. Below 1 kB
  // `equal` is empty (the number already says it). Takes units like fmtAmount.
  window.fmtTyped = function (u) {
    const [big] = toBig(u), t = window.fmtUnits(big.toString()).replace(/\.00$/, "");
    const a = window.fmtAmount(big.toString());
    return { big: t + " BYTE", equal: / B$/.test(a) ? "" : "= " + a };
  };
  window.fmtCount = (n) => (n === null || n === undefined || n === "" || isNaN(Number(n)) ? "—" : group(String(Math.max(0, Math.round(Number(n))))));
  window.fmtFull = (u) => window.fmtUnits(u);
})();
