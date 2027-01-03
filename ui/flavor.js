// BYTE · flavor: the same interface runs as the small «Core Wallet» of the core or as the full BYTE app on top of it
// (byte docs/CORE-SPLIT-PLAN.md C3/C4, owner 16.12.2026 17:29: a Core Wallet and our app as ONE proposal on top, anybody
// can build another one on the same core). Loaded right after core.js, before app.js; everything below is plain data and
// pure functions, so tools/core_wallet_test.js runs it in Node.
//
//   core  = Core Wallet: keys, balance, send, receive, history, staking, the node and its ways, own devices, updates and the
//           apps the owner allowed (ui/apps.js). No chat, browser, hosting, names, calls: those are services of an app.
//           Chosen by ?core in the address (desktop: BYTE_CORE=1 -> «&core»), or window.BYTE_FLAVOR === "core" (the
//           Android core APK writes assets/ui/flavor.js, platforms/android/build.sh BYTE_FLAVOR=core).
//   app   = the BYTE app: everything. Since 0.98 (owner 22.12.2026 15:21, variant A) the standard Android APK is this
//           flavor WITH the node inside (build.sh BYTE_FLAVOR=full, package org.bytenet.app): one app, nothing to pair.
//           The core API and Settings › Apps stay open inside it for foreign apps. A build without a node (BYTE_FLAVOR=app)
//           still pairs with a core next to it through the core API (CoreLink.java, X-Byte-App), the owner approves it
//           once under Settings › Apps.
"use strict";

const FLAVOR = (() => {
  let core = false, android = false;
  try {
    const q = typeof location !== "undefined" ? new URLSearchParams(location.search) : null;
    core = !!(q && q.has("core")) || (typeof window !== "undefined" && window.BYTE_FLAVOR === "core");
    android = typeof window !== "undefined" && !!(window.BYTEHost && window.BYTEHost.call);
  } catch (e) { /* no window (tests) */ }
  return { core, android, name: core ? "BYTE Core" : "BYTE" };
})();

const FLV = {
  // Tabs of the Core Wallet: Home (the circle, relay), Wallet, Settings. Everything else is a service of an app.
  CORE_NAV: ["home", "start", "settings"],
  // Pages the Core Wallet opens below its tabs (sheets and sub pages of those three areas)
  CORE_PAGES: ["home", "relay", "start", "send", "receive", "history", "explorer", "settings", "setup", "device", "backup", "restore", "stake", "payout", "place", "cellular", "calls", "move", "myprofile"],
  // Settings groups of the Core Wallet (settings-hub.js HUB_GROUPS ids): no «Profile & names» rows but backup/restore
  CORE_GROUPS: ["connection", "devices", "apps", "privacy", "appearance", "updates", "advanced"],
  isCore() { return FLAVOR.core; },
  // The tab bar for this flavor (ids in order)
  nav(order) { return FLAVOR.core ? order.filter((id) => this.CORE_NAV.includes(id)) : order; },
  // May a page of another script be reached in this flavor? (core: only its own pages and the settings sub pages)
  allowsPage(id) { return !FLAVOR.core || this.CORE_PAGES.includes(id) || /^set_/.test(id); },
  groups(ids) { return FLAVOR.core ? ids.filter((id) => this.CORE_GROUPS.includes(id)) : ids; },
  // The line under «Me» on the settings overview
  meLine() { return FLAVOR.core ? "Backup, restore, this device" : "Name, picture, @name, backup"; },
  // Welcome (first start): the Core Wallet says what it is
  welcome() {
    return FLAVOR.core
      ? { h2: "BYTE Core", h3: "Your device in the network", p: "Keys, balance and the node. Apps like the BYTE app build on it, you allow each one once." }
      : { h2: "Works without internet", h3: "Ready", p: "Send and receive with devices around you, also without internet." };
  },

  // ---- Apps (the core API, byte-mesh docs/CORE-API.md): the rights an app asked for, in words ----
  // units -> text with the app's unit (unit.js fmtAmount when loaded, else units)
  amount(u) { try { return typeof fmtAmount === "function" ? fmtAmount(u) : `${u} units`; } catch (e) { return `${u} units`; } },
  rightsWords(r) {
    r = r || {};
    const out = [];
    const pay = r.pay || {};
    if (pay.on) {
      const a = pay.per_call ? `up to ${this.amount(pay.per_call)} at once` : "", d = pay.per_day ? `${this.amount(pay.per_day)} a day` : "";
      // no limit set (per_call 0 and per_day 0): say what that means (task eedf), never a soft «without a limit»
      out.push(a || d ? `send BYTE ${[a, d].filter(Boolean).join(", ")}` : "send ANY amount from your balance (no limit set)");
    }
    if (r.send) out.push("send messages to other devices");
    if ((r.kinds || []).length) out.push(`take messages: ${r.kinds.join(", ")}`);
    if (r.settings) out.push("change settings");
    if (r.services) out.push("chat, browser, files and the other services");
    if (r.read !== false) out.push(out.length ? "read balance and state" : "only read balance and state");
    return out;
  },
  // The question before an app is withdrawn (ui/apps.js): what happens, and the way back
  withdrawWords(name) { return `${name} loses its key to this core at once: it cannot read your balance, pay or send any more. Nothing of your BYTE is touched. The app can ask again any time; the request then shows up here and you allow it again.`; },
  // One short line for a list row: the two most important rights
  rightsLine(r) { const w = this.rightsWords(r); return w.length > 2 ? `${w.slice(0, 2).join(" · ")} · +${w.length - 2}` : w.join(" · "); },
  // The link of the reference app to the core (Android, CoreLink.java): state -> what the owner sees on Home
  coreLinkCard(l) {
    if (!l || l.state === "owner" || l.state === "linked") return null;   // the core itself, or linked: nothing to say
    if (l.state === "no_core") return { icon: "download", title: "The BYTE core is missing", small: "This app needs the BYTE app (the core) on this phone: it holds your keys, balance and the node. Install it, then come back.", action: "" };
    if (l.state === "pending") return { icon: "lock", title: "Allow this app in BYTE", small: "Open BYTE › Settings › Apps and allow this app once. Then everything here works.", action: "Open BYTE" };
    if (l.state === "declined") return { icon: "lock", title: "BYTE said no", small: "This app was declined there. Ask again if you want to use it.", action: "Ask again" };
    if (l.state === "revoked") return { icon: "lock", title: "BYTE withdrew the permission", small: "Ask again: BYTE › Settings › Apps shows the request, you allow it there.", action: "Ask again" };
    return { icon: "lock", title: "Connecting to the BYTE core …", small: l.note || "One moment.", action: "" };
  },
};

if (typeof window !== "undefined") { window.FLAVOR = FLAVOR; window.FLV = FLV; }
if (typeof module !== "undefined") module.exports = { FLAVOR, FLV };
