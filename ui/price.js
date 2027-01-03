// Relay and internet price (owner 11.12.2026 21:41): 1:1 plus an own markup in percent, or completely free.
// The same unit as the node (byte-mesh mesh/pricing.py, docs/PRICING.md): the app shows and sends the markup in
// percent and the "free" switch; the node announces the rate `price` (hundredths of a BYTE per byte: 0 free, 100 = 1:1,
// 110 = 1:1 + 10 %). Before, the app sent its percent as `price` and the node took 10 % as ten times the data.
const PRICE = {
  BASE: 100,
  MAX: 400,   // most markup on top of 1:1 = a wage of 500 % (owner 12.12. 10:57: 0 Free, 100 % = 1:1, up to 500 %; ui/connect.js CNX.WAGE_MAX)
  RELAY: 1, // relaying, once the owner switches it on: 1:1 + 1 % by default (owner 12.12. 08:34; node pricing.RELAY_MARKUP)
  GATEWAY: 1, // the gateway (Share internet) is not free: 1:1 + 1 % on top by default (owner 11.12. 23:17)
  clamp: (x) => Math.max(0, Math.min(PRICE.MAX, Math.round(+x || 0))),
  // {free, markup} of "relay" or "internet" from the node status (or the saved local choice without a node)
  of(nz, kind, local) {
    const l = local || {};
    if (!nz) return kind === "internet" ? { free: false, markup: l.internetMarkup === undefined ? PRICE.GATEWAY : PRICE.clamp(l.internetMarkup) }
      : { free: !!l.relayFree, markup: PRICE.clamp(l.relayMarkup) };
    if (kind === "internet") {
      const x = nz.exit || {};
      if (x.markup !== undefined) return { free: !!x.free, markup: PRICE.clamp(x.markup) };
      return PRICE.fromRate(x.price || 0);   // an older node: only the rate
    }
    if (nz.markup !== undefined) return { free: !!nz.relay_free, markup: PRICE.clamp(nz.markup) };
    return nz.price === undefined ? { free: false, markup: 0 } : PRICE.fromRate(nz.price);   // no price known: the default 1:1
  },
  fromRate(rate) {
    const r = Math.round(+rate || 0);
    return r <= 0 ? { free: true, markup: 0 } : { free: false, markup: PRICE.clamp(r - PRICE.BASE) };
  },
  rate: (p) => (p.free ? 0 : PRICE.BASE + PRICE.clamp(p.markup)),
  // "Free", "1:1", "1:1 + 10 %"
  label: (p) => (p.free ? "Free" : p.markup ? `1:1 + ${PRICE.clamp(p.markup)} %` : "1:1"),
  // a relay's rate is its wage in percent (owner 12.12. 10:57, node 0.76): "Free", "1:1", "50 %", "120 %"
  wageLabel(rate) { const r = Math.round(+rate || 0); return r <= 0 ? "Free" : r === PRICE.BASE ? "1:1" : `${r} %`; },
  // a rate from an offer (exits of other devices): "free" or "1.1 BYTE per byte"
  rateText(rate, unit) {
    const r = Math.round(+rate || 0);
    if (r <= 0) return "free";
    return `${(r / PRICE.BASE).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${unit || "BYTE"} per byte (${PRICE.label(PRICE.fromRate(r))})`;
  },
  // body for POST /api/settings: only what changes (the markup stays when "free" goes on and off)
  body(kind, p) {
    const m = p.markup === undefined ? {} : { markup: PRICE.clamp(p.markup) };
    if (kind === "internet") return { exit: Object.assign({ active: true }, m, p.free === undefined ? {} : { free: !!p.free }) };
    return Object.assign(m, p.free === undefined ? {} : { relay_free: !!p.free });
  },
};
if (typeof window !== "undefined") window.PRICE = PRICE;
if (typeof module !== "undefined") module.exports = { PRICE };
