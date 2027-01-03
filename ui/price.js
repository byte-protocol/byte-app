// Relay and internet price. THE RULE SINCE 0.197 (owner 1.1.2027 19:12, task 0d96, byte-mesh mesh/pricing.py «price:fee»): the
// receiver gets 100 %, every relay (the gateway too) gets ONLY its fee, a percentage of what passes through it, paid by the sender
// on top. The node says which rule its network follows (/api/status `price_rule`: "fee", or "wage" for a network before 0.197);
// PRICE.fee() reads it, the labels below follow. Before (owner 11.12.2026 21:41): 1:1 plus an own markup in percent, or free.
// The same unit as the node (byte-mesh mesh/pricing.py, docs/PRICING.md): the app shows and sends the markup in
// percent and the "free" switch; the node announces the rate `price` (hundredths of a BYTE per byte: 0 free, 100 = 1:1,
// 110 = 1:1 + 10 %). Before, the app sent its percent as `price` and the node took 10 % as ten times the data.
// 0.182 (task ce08): a markup has two decimals (basis points on the node, `markup_bp`), the ceiling is 100 % on top
// (= 200 % in all, like the relay wage CNX.WAGE_MAX); rates are read in the network's unit (window.UNIT.per units = 1 BYTE).
const PRICE = {
  BASE: 100,
  MAX: 100,   // most markup on top of 1:1 = a price of 200 % (0.182; 400 until 0.181)
  RELAY: 1, // relaying, once the owner switches it on: 1:1 + 1 % by default (owner 12.12. 08:34; node pricing.RELAY_MARKUP)
  GATEWAY: 1, // the gateway (Share internet) is not free: 1:1 + 1 % on top by default (owner 11.12. 23:17)
  per: () => (typeof window !== "undefined" && window.UNIT && window.UNIT.per) || 100,   // units of one BYTE (the rate of 1:1)
  // the price rule of the node's network (task 0d96): true = «price:fee» (relays their fee only), false = a network before 0.197
  fee: () => { try { const m = typeof S !== "undefined" && S && S.mesh; return !!m && (m.price_rule === "fee" || (m.relay && m.relay.rule === "fee")); } catch (e) { return false; } },
  num: (x) => (+x || 0).toFixed(2).replace(/\.?0+$/, ""),
  clamp: (x) => { const n = Math.round((parseFloat(x) || 0) * 100) / 100; return Math.max(0, Math.min(PRICE.MAX, isFinite(n) ? n : 0)); },
  // {free, markup} of "relay" or "internet" from the node status (or the saved local choice without a node)
  of(nz, kind, local) {
    const l = local || {};
    if (!nz) return kind === "internet" ? { free: false, markup: l.internetMarkup === undefined ? PRICE.GATEWAY : PRICE.clamp(l.internetMarkup) }
      : { free: !!l.relayFree, markup: PRICE.clamp(l.relayMarkup) };
    if (kind === "internet") {
      const x = nz.exit || {};
      if (x.markup_bp !== undefined) return { free: !!x.free, markup: PRICE.clamp(+x.markup_bp / 100) };   // node 0.182: basis points
      if (x.markup !== undefined) return { free: !!x.free, markup: PRICE.clamp(x.markup) };
      return PRICE.fromRate(x.price || 0);   // an older node: only the rate
    }
    if (nz.markup !== undefined) return { free: !!nz.relay_free, markup: PRICE.clamp(nz.markup) };
    return nz.price === undefined ? { free: false, markup: 0 } : PRICE.fromRate(nz.price);   // no price known: the default 1:1
  },
  // a rate (units per relayed byte) -> {free, markup}: under «price:fee» the rate IS the fee in percent of the bytes; before 0.197
  // the percent above 1:1; two decimals
  fromRate(rate) {
    const r = Math.round(+rate || 0);
    if (r <= 0) return { free: true, markup: 0 };
    return { free: false, markup: PRICE.clamp((PRICE.fee() ? r / PRICE.per() : r / PRICE.per() - 1) * 100) };
  },
  rate: (p) => (p.free ? 0 : Math.round(PRICE.per() * ((PRICE.fee() ? 0 : 1) + PRICE.clamp(p.markup) / 100))),
  // «price:fee»: "Free", "1 %", "0.5 %" (the fee, nothing underneath); before 0.197: "Free", "1:1", "1:1 + 10 %", "1:1 + 0.5 %"
  label: (p) => (p.free ? "Free" : PRICE.fee() ? `${PRICE.num(PRICE.clamp(p.markup))} %` : p.markup ? `1:1 + ${PRICE.num(PRICE.clamp(p.markup))} %` : "1:1"),
  // a relay's rate as its fee in percent: "Free", "1 %", "50 %", "100.05 %"; «1:1» for 100 % only in a network before 0.197
  wageLabel(rate) { const r = Math.round(+rate || 0), per = PRICE.per(); return r <= 0 ? "Free" : r === per && !PRICE.fee() ? "1:1" : `${PRICE.num(Math.round(r / per * 10000) / 100)} %`; },
  // a rate from an offer (exits of other devices): "free" or "1.1 BYTE per byte"
  rateText(rate, unit) {
    const r = Math.round(+rate || 0);
    if (r <= 0) return "free";
    return `${(r / PRICE.per()).toLocaleString("en-US", { maximumFractionDigits: 4 })} ${unit || "BYTE"} per byte (${PRICE.label(PRICE.fromRate(r))})`;
  },
  // body for POST /api/settings: only what changes (the markup stays when "free" goes on and off)
  body(kind, p) {
    const m = p.markup === undefined ? {} : { markup: Math.round(PRICE.clamp(p.markup)), markup_bp: Math.round(PRICE.clamp(p.markup) * 100) };   // 0.182: basis points next to the whole percent
    if (kind === "internet") return { exit: Object.assign({ active: true }, m, p.free === undefined ? {} : { free: !!p.free }) };
    return Object.assign(m, p.free === undefined ? {} : { relay_free: !!p.free });
  },
};
if (typeof window !== "undefined") window.PRICE = PRICE;
if (typeof module !== "undefined") module.exports = { PRICE };
