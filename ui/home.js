// BYTE app · Home: the relay state (HM, the same switch as Earn) used by the status point and by the Connect button on Home.
// Home itself is drawn by connect.js (one page: Connect button, devices, folded ways and details). Runs after profiles.js.
"use strict";

Object.assign(I, {
  home: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>',
  power: '<path d="M12 3.5v8"/><path d="M7.2 6.9a7.2 7.2 0 1 0 9.6 0"/>',
});
TITLES.home = "Home";

const HM = {
  // Is this device relaying? With a node: its relay state (`relay.on` = the Relay switch, node relayways). Without one: the
  // saved switch. Not `exit.active` any more (task 909d): since the gateway is on from the factory that flag is true on
  // every fresh node, relay paused or not, and the circle and card would have said «relaying» while nothing ran.
  on() {
    const nz = S.mesh;
    if (nz && nz.relay && typeof nz.relay.on === "boolean") return nz.relay.on;
    return !!((nz ? (nz.exit || {}).active : S.settings.shareInternet) || S.settings.share !== false);
  },
  neighbours() { return nodeCount(); },
  today() { return S.mesh ? (typeof EARN !== "undefined" ? EARN.roleToday(S.mesh) : earnedTodayMesh(S.mesh)) : 0; },   // the relay role (0.107): the stake earns in the Wallet
  line() { return netStatus().line; },
  // Does the relay also share the internet? Yes unless the owner chose «BYTE only» once (owner 21.12.2026 17:36: Internet on
  // from the factory). Only a mirror of the node's `exit.active` for a device without a node (HM.on); with a node the
  // node's saved choice rules and nothing here is sent to it (task 909d).
  inetDefault() { return !(S.settings && S.settings.shareInternet === false); },
  // Same effect as the switch "Earn with BYTE": relaying on or off (node `pause_relay`). The gateway is NOT touched here
  // (task 909d): the node keeps the owner's choice BYTE only / BYTE + Internet in `exit.active` (factory: on, the owner
  // 21.12.2026 17:36, byte-mesh pricing.GATEWAY_DEFAULT_ON) and only serves it while relaying is on (Node.exit_on), so
  // off and on again brings the same state back. Until 0.105 the switch sent exit.active from the app's own default
  // (false) and a fresh device lost its gateway with the first tap.
  async toggle() {
    // the own prices (1:1 + markup or free, ui/price.js) stay as they are: the switch only turns relaying on or off
    const on = !HM.on(), nz = S.mesh;
    const d = { pause_relay: !on };
    Object.assign(S.settings, { share: on }); save();
    if (S.cellularReason) { if (on) S.settings.beforeBlock = { active: true }; save(); d.pause_relay = true; }
    draw(true);
    if (nz) { const r = await MeshNode.settings(d); if (r && r.name) S.mesh = r; draw(true); }
  },
};

// Earned today / 7 days / in total (owner 14.12. 10:43, Earn): from the node's counter `earned` (whole BYTE, kept by the node in
// counters.json over restarts). The app writes one line per day into localStorage (byte.earn.days: date -> {base, last}), so
// «7 days» is a real sum of what the counter grew by on each day, never a guess (a «week = today x 7» stood here on 14.12.).
// The node's events (type earned) cover only the last 60: they fill in what the counter grew by today before the app looked.
// One list per network (0.64, task 06ed): after the switch to the main network the 7 days of the old test network stood
// on the Relay page («5.65 M BYTE in 7 days» with 0.00 earned on the new network).
const EARN = {
  KEY: "byte.earn.days",
  slot() { const n = typeof S !== "undefined" && S.mesh && S.mesh.network_id; return n ? `${this.KEY}.${String(n).slice(0, 16)}` : this.KEY; },
  days() { try { return JSON.parse(localStorage.getItem(this.slot()) || "{}") || {}; } catch (e) { return {}; } },
  key(d) { const x = d || new Date(); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`; },
  // Net (0.97, task e4bf): a relay in the middle receives the next hops' money with its own (the sender promises each relay
  // the next hop's price plus its wage), so the node's `earned` held three times the wage with three relays; the node
  // counts what it passes on as `forwarded`. Shown: earned - forwarded = the own margin. An older node has no `forwarded`.
  net(nz) { const c = nz && nz.counters; return c && typeof c.earned === "number" ? Math.max(0, c.earned - (c.forwarded || 0)) : 0; },
  note(nz) {
    if (!nz || !nz.counters || typeof nz.counters.earned !== "number") return;
    const e = this.net(nz), d = this.days(), k = this.key(), cur = d[k];
    if (!cur) {   // first look today: the day starts where the last known day ended (what grew in between counts as today)
      const last = Object.keys(d).sort().pop(), prev = last ? d[last].last : e;
      d[k] = { base: Math.min(prev, e), last: e };
    } else {
      if (e < cur.base) cur.base = e;   // the node's counter was reset: start the day anew
      if (e === cur.last) return;
      cur.last = e;
    }
    const old = this.key(new Date(Date.now() - 14 * 864e5));
    for (const kk of Object.keys(d)) if (kk < old) delete d[kk];
    try { localStorage.setItem(this.slot(), JSON.stringify(d)); } catch (e2) { /* storage off or full: the numbers are display only */ }
  },
  of(k) { const x = this.days()[k]; return x ? Math.max(0, x.last - x.base) : 0; },
  // ONE source (task 4c8f, findings P1 / M1 / W7 / R2 / T1 of 23.12.2026): a node with the `earn` block (0.106+) says
  // itself what this device earned today, in 7 days and in total, all sources together (relaying net, gateway, hosting,
  // round reward of the chip place, staking), as exact digit strings (byte-mesh mesh/earnings.py, rounds.paid_periods).
  // The Relay page hero, the Home card «Relay for others», Settings › Ways and the card «Earned from» read this block, so
  // the rows of the card add up to the number on top (the PC showed «24.16 MB earned today» over «Relay 8.91 kB today»,
  // the Laptop «1.37 MB» over «0 B today»: two sources). The day list above stays for an older node without `earn`.
  node(nz) { const e = nz && nz.earn && nz.earn.total; return e && e.today != null && e.week != null && e.total != null ? e : null; },
  // the events (gross receipts) fill in today only on an older node without `forwarded`: with it they would overstate
  today(nz) { const e = this.node(nz); if (e) return e.today; return Math.max(this.of(this.key()), nz && !(nz.counters && typeof nz.counters.forwarded === "number") ? earnedTodayMesh(nz) : 0); },
  week(nz) { const e = this.node(nz === undefined && typeof S !== "undefined" ? S.mesh : nz); if (e) return e.week; let s = 0; for (let i = 0; i < 7; i++) s += this.of(this.key(new Date(Date.now() - i * 864e5))); return s; },
  total(nz) { const e = this.node(nz); if (e) return e.total; return this.net(nz); },
  // The relay role alone (0.107, owner 23.12.2026 19:33: Relay and Staking apart): everything but the stakers' share, i.e.
  // relaying net + gateway + hosting + the round reward of the chip place. The Relay page hero, its «Earned from» rows and
  // the Home card read this; the stake earns in the Wallet's Staking card. Digit strings beyond 2^53, never below 0.
  minus(a, b) { try { const x = BigInt(String(a == null ? 0 : a).split(".")[0].replace(/[^0-9]/g, "") || 0) - BigInt(String(b == null ? 0 : b).split(".")[0].replace(/[^0-9]/g, "") || 0); return (x > 0n ? x : 0n).toString(); } catch (e) { return String(a == null ? 0 : a); } },
  role(nz, k) { const e = this.node(nz); return e ? this.minus(e[k], ((nz.earn || {}).stake || {})[k]) : null; },
  roleToday(nz) { const r = this.role(nz, "today"); return r != null ? r : this.today(nz); },
  roleWeek(nz) { const n = nz === undefined && typeof S !== "undefined" ? S.mesh : nz, r = this.role(n, "week"); return r != null ? r : this.week(n); },
  roleTotal(nz) { const r = this.role(nz, "total"); return r != null ? r : this.total(nz); },
};
window.EARN = EARN;

// The page itself (Connect button, devices, folded ways and details) is in connect.js: Home and Connect are one page since 0.6.
document.addEventListener("DOMContentLoaded", () => { if (window.Earnings) Earnings.hook(); });   // «Earned from» on the Relay page (ui/earnings.js, task 909d)

// Earn (prices) and the Explorer sit in Settings > Connection and Advanced (settings-hub.js); data-push opens a page one level deeper

document.addEventListener("click", (e) => { const t = e.target.closest("[data-push]"); if (t) go(t.dataset.push); });
// A short number (12.3 M) tapped: the full value (0.37; the title tooltip exists only with a mouse)
document.addEventListener("click", (e) => { const t = e.target.closest("[data-cn-full]"); if (t && typeof toast === "function") toast(t.dataset.cnFull); });

