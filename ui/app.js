// BYTE app · shared UI for Android, Windows, Linux, macOS and iPhone.
// Wording: never "pay/payment", always "Send" and "Receive".
"use strict";

const $ = (s, w = document) => w.querySelector(s);
const E = window.UNIT;
const fmt = (n) => fmtAmount(n);   // units from the node (1 BYTE = 100) -> "1.23 kB" in byte units (unit.js, 0.65, owner 16.12. 11:05)
// A typed amount stays complete (you must see what you typed: «1,234 B», 0.37) and shrinks with its length: class for .large-amount
const fmtIn = (u) => fmtUnits(u).replace(/\.00$/, "") + " B";
const amountSize = (u) => { const n = fmtIn(u).length; return n > 22 ? "amount-xs" : n > 16 ? "amount-s" : n > 11 ? "amount-m" : ""; };
const now = () => Date.now() / 1000;
function when(t) {
  const d = now() - t;
  if (d < 45) return "just now";
  if (d < 3600) return Math.round(d / 60) + " min ago";
  if (d < 86400) return Math.round(d / 3600) + " h ago";
  return new Date(t * 1000).toLocaleDateString("en-US");
}
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

// --- Icons (line 1.8 px, round) ---------------------------------------------------------------
const I = {
  send: '<path d="M7 17 17 7"/><path d="M8 7h9v9"/>',
  receive: '<path d="M17 7 7 17"/><path d="M16 17H7V8"/>',
  share: '<path d="M3 12c2.5-4 5.5-4 8 0s5.5 4 8 0"/><path d="M3 17c2.5-4 5.5-4 8 0s5.5 4 8 0" opacity=".5"/><path d="M3 7c2.5-4 5.5-4 8 0s5.5 4 8 0" opacity=".5"/>',
  chat: '<path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.2A8 8 0 1 1 20 12z"/><path d="M9 11h.01M12.5 11h.01M16 11h.01" stroke-width="2.6"/>',
  start: '<circle cx="12" cy="12" r="8.5"/><path d="M5 14c3 0 4-3 7-3s4 3 7 3" />',
  history: '<path d="M4 7h11l-3-3M20 17H9l3 3"/>',
  mesh: '<circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c2.5 2.6 3.6 5.4 3.6 8.5s-1.1 5.9-3.6 8.5c-2.5-2.6-3.6-5.4-3.6-8.5S9.5 6.1 12 3.5z"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  back: '<path d="M15 18l-6-6 6-6"/>',
  shield: '<path d="M12 3 5 6v5c0 4.5 3 8.3 7 10 4-1.7 7-5.5 7-10V6l-7-3z"/><path d="m9 12 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  fingerprint: '<path d="M12 11v3.5M8.5 9.5a3.5 3.5 0 0 1 7 0v5a7 7 0 0 1-1 3.6M6 12.5V9.5a6 6 0 0 1 10.5-4M18 9.5v4M9 15.5a10 10 0 0 0 1.2 4.5"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 17.5h2"/>',
  laptop: '<rect x="5" y="5" width="14" height="10" rx="1.5"/><path d="M3 19h18"/>',
  router: '<rect x="3.5" y="13" width="17" height="6" rx="2"/><path d="M8 16h.01M12 16h.01M8.5 9.5a5 5 0 0 1 7 0M6 7a8.5 8.5 0 0 1 12 0"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  lock: '<rect x="5" y="11" width="14" height="9.5" rx="2.5"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/>',
  image: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>',
  qr: '<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><path d="M14 14h2v2M18 14h2M14 18h2v2M18 18v2h2"/>',
  gift: '<rect x="4" y="9" width="16" height="11" rx="2"/><path d="M3 9h18M12 9v11M12 9c-1.5-3-5-3.5-5-1.5S10 9 12 9zm0 0c1.5-3 5-3.5 5-1.5S14 9 12 9z"/>',
  bolt: '<path d="M13 3 5 14h6l-1 7 8-11h-6l1-7z"/>',
  coin: '<circle cx="12" cy="12" r="8.5"/><path d="M8.5 12h7"/>',
  offline: '<path d="M3 3l18 18M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4.4-2.6M19 13a10 10 0 0 0-2.4-1.7M2 9.5A15 15 0 0 1 7 6.6M22 9.5a15 15 0 0 0-8.6-4"/>',
  load: '<path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  person: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-4 3.5-6 7-6s6.2 2 7 6"/>',
};
const ic = (n, k = "i") => `<svg class="${k}" viewBox="0 0 24 24">${I[n] || ""}</svg>`;
function deviceIcon(name) {
  const n = (name || "").toLowerCase();
  if (/router|esp|box|tv|television/.test(n)) return "router";
  if (/pc|laptop|mac|book|computer/.test(n)) return "laptop";
  return "phone";
}

// --- State -----------------------------------------------------------------------------------
const S = {
  page: "start", opt: {}, state: null, device: null, nearby: [], back: [],
  settings: Object.assign({
    profile: "cheapest", design: "system", calm: false, fingerprint: "always", stats: false, share: true,
    power: "auto",   // battery saver (ui/power.js, task 5194): auto = below 20 % off the charger or with Android's own saver
    price: "normal", freeInternet: false, onlyCurrent: false,   // no `shareInternet` default: undefined = never chose, the node's factory setting (Internet ON, owner 21.12.2026 17:36) rules; only a tap on «BYTE only» saves false (task 909d)
    routes: { send: ["bluetooth", "wifi", "direct", "internet"], chat: ["bluetooth", "wifi", "direct", "internet"], browse: ["wifi", "direct", "internet"] },
    setUp: false,
  }, JSON.parse(localStorage.getItem("byte.settings") || "{}")),
  chats: JSON.parse(localStorage.getItem("byte.chats") || "{}"),
};
const logo = () => "images/logomark-network.svg";   // the network logo everywhere
// Source: byte/docs/ci/overview.html (variant Network); images/logomark-network.svg and the icons are byte-for-byte the same files
const save = () => { localStorage.setItem("byte.settings", JSON.stringify(S.settings)); localStorage.setItem("byte.chats", JSON.stringify(S.chats)); };
function applyDesign() {
  document.documentElement.dataset.design = S.settings.design === "system" ? "" : S.settings.design;
  document.documentElement.dataset.calm = S.settings.calm ? "1" : "";
  document.documentElement.dataset.ci = S.settings.ci || "network";
  const fav = document.querySelector("link[rel=icon]"); if (fav) fav.href = logo();
  // Android: the system navigation bar takes the ground of the design, no other-coloured block under the tab bar (15.12.)
  if (window.BYTEHost && typeof window.BYTEHost.bars === "function")
    requestAnimationFrame(() => { try { window.BYTEHost.bars(getComputedStyle(document.body).backgroundColor); } catch (e) { /* older app */ } });
}

const CI_VARIANTS = [["network", "Network", "Default"], ["current", "Current", ""], ["relay", "Relay", ""]];
const PRICE_LEVELS = ["Free", "Quarter price", "Half price", "Three-quarter price", "Full price"];
const PROFILES = {
  cheapest: { name: "Cheapest", text: "Lowest price, time does not matter", icon: "coin" },
  fast: { name: "Fast", text: "Shortest time, price does not matter", icon: "bolt" },
  offline: { name: "Offline", text: "Only devices nearby, no internet", icon: "offline" },
};
const PRICES = { free: ["Free", 0], cheap: ["Cheap", 1], normal: ["Normal", 2], high: ["High", 5] };
const ROUTES = { bluetooth: "Bluetooth", wifi: "Wi-Fi", internet: "Internet", cellular: "Cellular" };   // no Wi-Fi Direct (owner 12.12. 07:13)

function toast(text) {
  const m = $("#toast"); m.textContent = text; m.classList.add("show");
  clearTimeout(toast.t); toast.t = setTimeout(() => m.classList.remove("show"), 2600);
}
// Hint texts "what is being waited for"
const HINT = {
  selfOffline: "You're not on BYTE right now, counts once you're back on BYTE",
  reconcile: "will be confirmed at the next sync with the network",
  recipientOffline: "Recipient is not on BYTE right now, will be delivered once they're back on BYTE",
  noChip: "Not on BYTE: counts once you're back on BYTE",
  chipExplanation: "it counts once you're back on BYTE.",
};
function hint(k) { return HINT[k]; }
function stateBadge(kind, type, e) {
  if (kind === "valid") return `<span class="state valid">${ic("check")}${type === "out" ? "arrived" : "credited"}</span>`;
  if (kind === "cheque" && e && e.state === undefined) return `<span class="state not">${ic("clock")}not checked</span>`;   // no class recorded (task eedf)
  if (kind === "cheque") return `<span class="state cheque">${ic("clock")}${!isOnline() ? hint("selfOffline") : hint("reconcile")}</span>`;
  return `<span class="state not">not covered</span>`;
}


// Language for everyone: first the own device, then the situation, the reason as a short half sentence.
function deviceWord() {
  const p = ((S.device || {}).platform || "").toLowerCase();
  if (/iphone|android/.test(p)) return "this phone";
  if (/windows|linux|macos/.test(p)) return "this computer";
  return "this device";
}
function hasSecurityChip() { const c = (S.device || {}).chip || {}; return !!(c.one_shot && c.attested); }
function isOnline() { return !!((S.state && S.state.online && !Core.preview) || (S.mesh && S.mesh.online)); }
// One status source for the Connect button, the status point and the sentence below the button:
// red = not connected, amber (pulsing) = connecting / searching, green = connected to at least one node (relaying or not).
function netStatus() {
  const want = typeof HM !== "undefined" && HM.on(), nodes = want ? nodeCount() : 0;
  const state = !want ? "off" : nodes > 0 ? "on" : "wait";
  const line = state === "on" ? `Connected · relaying for ${nodes} ${nodes === 1 ? "node" : "nodes"}` : state === "wait" ? "Connecting · looking for nodes …" : "Not connected";
  return { state, nodes, cls: { on: "s-on", wait: "s-connecting", off: "s-off" }[state], line, text: `BYTE: ${line}` };
}
// Globe, both parts measured: direct = TCP connect to 1.1.1.1/8.8.8.8/9.9.9.9:443 from this device (/host/internet), via BYTE = the node finds a route
// to a BYTE exit (/mesh/routes, only asked when the direct test fails). Green = internet reachable, B mark = through a BYTE node, grey = none.
async function probeInternet() {
  const now = Date.now();
  if (S.inet && now - S.inet.at < 10000) return;
  S.inet = Object.assign(S.inet || {}, { at: now });
  let direct = null;
  try { const r = await fetch("/host/internet", { cache: "no-store" }); if (r.ok) direct = !!(await r.json()).direct; } catch (e) { /* no host service (browser/phone): fall back to the node's own measurement */ }
  if (direct === null) direct = isOnline();
  S.inet.direct = direct;
  const exits = ((S.mesh && S.mesh.targets) || {}).exits || [];
  if (direct || !exits.length) { S.inet.viaByte = false; return; }
  if (S.inet.routeAt && now - S.inet.routeAt < 30000) return;
  S.inet.routeAt = now;
  const w = await MeshNode.routes({ type: "web" }, 2000);
  const g = w && !w.error ? (w.chosen || w) : null;   // the node answers {chosen: {names, hops, ...}, list: [...]}
  S.inet.viaByte = !!(g && (g.hops || g.names || g.route || []).length);
}
function internetRoute() {
  const i = S.inet || {};
  if (i.direct === undefined ? isOnline() : i.direct) return { cls: "g-direct", text: "Internet: online directly (own Wi-Fi, cable or mobile)" };
  if (i.viaByte && netStatus().state === "on") return { cls: "g-byte", text: "Internet: running through another BYTE node" };
  return { cls: "g-none", text: "Internet: not reachable" };
}
// "Identity protected": green only when it is true: on the BYTE network (no real name or number, encrypted) AND the internet traffic does not
// leave over the own connection. Same source as the globe (internetRoute). Half when on BYTE but the internet goes directly, grey otherwise.
function identityShield() {
  const r = internetRoute(), onByte = netStatus().state === "on";
  if (!onByte) return { cls: "i-off", text: "Not on the BYTE network, so BYTE protects nothing right now" };
  if (r.cls === "g-direct") return { cls: "i-half", text: "Anonymous on BYTE · Internet direct: websites see your own address" };
  if (r.cls === "g-byte") return { cls: "i-ok", text: "Identity protected: on BYTE without your name or number, encrypted, and the internet runs through another BYTE node" };
  return { cls: "i-ok", text: "Identity protected: on BYTE without your name or number, encrypted; no internet traffic leaves over your own connection" };
}
function nodeCount() { return Math.max((S.mesh && (S.mesh.links || []).length) || 0, !Core.preview && S.nearby ? S.nearby.length : 0); }
function isOnByte() { return !!((S.mesh && (S.mesh.links || []).length) || (!Core.preview && S.nearby.length)); }
// Situation when sending: {ok, title, reason}
function sendSituation(target) {
  if (target && (S.unreachable || {})[target.name] > Date.now()) return { ok: false, title: `${target.name} is not reachable right now`, reason: hint("recipientOffline") };
  if (hasSecurityChip()) return { ok: true, title: "Arrives immediately", reason: `because ${deviceWord()} has a security chip` };
  if (isOnByte()) return { ok: true, title: "Arrives immediately because you are on BYTE" };
  return { ok: false, title: hint("noChip"), reason: `because ${deviceWord()} has no security chip` };
}
// --- Navigation --------------------------------------------------------------------------------
// owner 12.12. 09:02: BYTE should feel like a private network (like Tor, also without internet), not a wallet app.
// Order on every device: Home (only Connect), Browse (browser + ByteSearch), Host, Chat (chats, contacts, file shares),
// Earn (share your connection, connect.js), then apart at the bottom Wallet (the Explorer inside it, no own tab) and
// Settings. Other scripts still add their entries to NAV; buildNav puts them in this order (navList). The price page
// («Prices», id earn) sits one level deeper.
const NAV = [["home", "Home", "home"], ["mesh", "Search", "su_lens"], ["contacts", "Contacts", "contacts"], ["earn", "Earn", "cn_earn"], ["start", "Wallet", "start"], ["explorer", "Explorer", "explorer"], ["settings", "Settings", "settings"]];
const TITLES = { cellular: "Cellular", start: "Wallet", device: "", send: "Send", receive: "Receive", chat: "Chat", conversation: "", history: "History", mesh: "Search", share: "Share", settings: "Settings", setup: "Welcome", contact: "Add contact", firstcalls: "Calls", move: "Move", calls: "Calls", backup: "Backup", restore: "Restore", mailletter: "Letters by e-mail" };
// Five areas, nothing else in the bar (0.51, owner 15.12. «von scratch, einfacher»): Home = connect, internet over BYTE and
// relay (earn) · Chat · Browse = the BYTE web, also publishing your own (Host) · Wallet · Settings. Relay and Host are no tabs
// any more: Relay opens from its card on Home, Publish from Browse (NAV_SUB keeps them out of the bar, NAV_OF lights the parent).
// Five areas in the bar (draft of 1.1.2027, branch ia-five-tabs): Home = connect, internet over BYTE, the network (Explorer)
// · Chat · Browse · Earn = relay + staking (two segments, ui/earn.js) · Wallet = balance, send, receive, history. Settings is
// no tab on a phone: the gear on Home opens it (the desktop sidebar keeps it as its last entry, NAV_BAR_HIDE). Until this
// draft: Home · Chat · Browse · Wallet · Settings, the Relay page behind its Home card, Staking and the Explorer inside the Wallet.
// Two variants for the owner's decision (1.1.2027): A = Earn tab (Earnings · Relay · Staking), the Explorer a card on Home;
// B = the earnings inside the Wallet (Balance · Earnings · Relay · Staking), the Explorer a tab of its own. ?variant=b or
// localStorage byte.ia.variant = "b" picks B; both are this one code.
const IA_B = (() => { try { return /[?&]variant=b/.test(location.search) || localStorage.getItem("byte.ia.variant") === "b"; } catch (e) { return false; } })();
const NAV_ORDER = IA_B ? ["home", "contacts", "mesh", "start", "explorer", "settings"] : ["home", "contacts", "mesh", "earn", "start", "settings"];
const NAV_NAME = { mesh: ["Browse", "br_globe"], contacts: ["Chat", "chat"], earn: ["Earn", "cn_earn"], start: ["Wallet", "start"], explorer: ["Explorer", "explorer"] };
const NAV_BAR_HIDE = ["settings"];   // in the sidebar (tablet, desktop), not in the phone's bottom bar: the gear on Home opens it
const NAV_SUB = IA_B ? { relay: "start", earn: "start", hosting: "mesh", settings: "home" }
  : { explorer: "home", relay: "earn", hosting: "mesh", settings: "home" };   // no tab of their own: the Explorer opens from its Home card, Relay is a segment of Earn, Publish from Browse («Publish a site», owner 19:56), Settings from the gear on Home
function NAV_OF(page) {   // the tab a page belongs to (Live -> Publish -> Settings); the phone's bar lights Home for Settings (NAV_BAR_OF)
  if (/^set_/.test(page)) page = "settings";   // My profile is no part of Settings any more: the avatar at the top right opens it (owner 1.1.2027 19:56)
  for (let i = 0; i < 4 && NAV_SUB[page] && page !== "settings"; i++) page = NAV_SUB[page];
  return page;
}
const NAV_BAR_OF = (page) => { const t = NAV_OF(page); return NAV_BAR_HIDE.includes(t) ? NAV_SUB[t] || t : t; };
// The final list: known entries in NAV_ORDER with their names, unknown ones before the gap, "|" = the gap before Wallet
function navList(nav) {
  const by = new Map(nav.map((e) => [e[0], e])), out = [];
  // Core Wallet (ui/flavor.js): Home, Wallet, Settings only; entries of other scripts (Hosting) stay out
  const order = typeof FLV !== "undefined" ? FLV.nav(NAV_ORDER) : NAV_ORDER, core = typeof FLV !== "undefined" && FLV.isCore();
  for (const id of order) {
    if (id === "|") { out.push(["|"]); continue; }
    const e = by.get(id), n = NAV_NAME[id];
    if (e) out.push([id, n ? n[0] : e[1], n && I[n[1]] ? n[1] : e[2]]);
  }
  let gap = out.findIndex((e) => e[0] === "|"); if (gap < 0) gap = out.length - 1;   // no gap since 0.51: before Settings
  for (const e of nav) if (!core && !NAV_ORDER.includes(e[0]) && !NAV_SUB[e[0]]) out.splice(gap, 0, e);
  return out;
}
function buildNav() {
  const list = navList(NAV);
  NAV.splice(0, NAV.length, ...list.filter((e) => e[0] !== "|"));
  for (const [id, name] of NAV) TITLES[id] = name;
  TITLES.home = "Home";
  const core = typeof FLV !== "undefined" && FLV.isCore();   // the Core Wallet keeps its three entries (Home, Wallet, Settings) in the bar
  $("#nav").innerHTML = list.filter(([id]) => core || !NAV_BAR_HIDE.includes(id)).map(([id, name, icon]) => id === "|" ? `<i class="nav-gap" aria-hidden="true"></i>` : `<button data-go="${id}" aria-label="${name}">${ic(icon)}</button>`).join("");
  $("#sidebar").innerHTML = `<div class="brand-large"><img src="${logo()}" alt="">BYTE</div>` +
    list.map(([id, name, icon]) => id === "|" ? `<i class="nav-gap" aria-hidden="true"></i>` : `<button data-go="${id}">${ic(icon)}${name}</button>`).join("");
}
function go(page, opt = {}) {
  if (typeof FLV !== "undefined" && !FLV.allowsPage(page)) page = "home";   // Core Wallet: a service page (chat, browser, names) is not here
  // a key without a page (older keys like contact, phonecontacts, chatsend, shares, move: they showed the Wallet under the
  // title «undefined», phone B 23.12.2026) lands on Home, like `connect`
  if (page === "relay") { page = IA_B ? "start" : "earn"; if (window.EARNTAB) EARNTAB.pick("relay"); }   // draft ia-five-tabs: the Relay page is a segment of Earn (A) or of the Wallet (B)
  if (page === "earn" && IA_B) { page = "start"; if (window.EARNTAB && EARNTAB.seg() === "wallet") EARNTAB.pick("earnings"); }
  if (!PAGES[page]) page = "home";
  if (S.page !== page) closeSheets(false);   // a sheet belongs to its page: it never travels along (phone B: «New chat» caught the first tap on the next page)
  if (!opt.noHistory && S.page !== page) S.back.push(S.page);
  S.page = page; S.opt = opt || {}; draw();
}
// Every sheet that may lie over a page, closed in one go (Android back key, goBack, a page change). Returns true if one was
// open. redraw = false only resets the state (the following draw shows the page without it).
function closeSheets(redraw = true) {
  let had = false;
  if ($("#sb-sheet")) { if (window.SendByte && SendByte.close) SendByte.close(); else $("#sb-sheet").remove(); had = true; }   // Send BYTE (ui/sendbyte.js)
  const sl = $("#sl-sheet"); if (sl) { sl.remove(); had = true; }                                                                        // Pay a seller / Rate (ui/seller.js)
  const fr = $("#fr-sheet"); if (fr) { fr.remove(); had = true; }                                                                        // friend request price (ui/contacts.js)
  const pv = $("#pv-sheet"); if (pv) { pv.remove(); had = true; }                                                                        // «Only 1 of 3 relays» (ui/privacy.js)
  const xp = $("#xp-sheet.show"); if (xp) { xp.classList.remove("show"); had = true; }                                                   // Explorer details
  if (window.CN && CN.sheet) { CN.sheet = null; CN.hostSsid = null; had = true; }                                                        // Home / Relay / Ways sheets
  if (window.WA && WA.sheet) { WA.sheet = false; had = true; }                                                                           // New chat
  if (window.WD && WD.open) { WD.open = false; if (redraw && WD.paint) WD.paint(); had = true; }                                         // Internet over BYTE
  if (had && redraw) draw(true);
  return had;
}
// Android's back key (MainActivity.onBackPressed): first an open sheet, then the page; 0 = nothing left for the app, Android takes it
window.androidBack = () => (closeSheets() ? 1 : S.page !== "start" ? (goBack(), 1) : 0);
// Browser view: a page opened there is its own level. Back first steps through the opened pages, then to the search, then the usual way.
function browseOpen() { const o = S.opt || {}; return S.page === "mesh" && !!(o.html || o.target); }
function goBack() {
  if (closeSheets()) return;   // Back closes the sheet first (phone B, Android back key: the sheet stayed and the page went)
  if (browseOpen()) {
    S.bh = S.bh || [];
    if (S.bh.length) { S.opt = S.bh.pop(); S.bhCur = S.opt; } else { S.opt = {}; S.bhCur = null; }
    return draw();
  }
  go(S.back.pop() || "home", { noHistory: true });
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.page !== "home" && !$("#permissions-dialog:not([style*='none'])")) { e.preventDefault(); goBack(); } });
document.addEventListener("click", (e) => {
  const g = e.target.closest("[data-go]");
  if (g) { S.back = []; go(g.dataset.go, { noHistory: true }); }
});

function header() {
  // an entry the phone's bar hides (Settings, NAV_BAR_HIDE) is a sub page there: a slim head with the back arrow
  const hidden = NAV_BAR_HIDE.includes(S.page) && !(typeof FLV !== "undefined" && FLV.isCore()) && window.matchMedia && window.matchMedia("(max-width: 699px)").matches;
  const main = !browseOpen() && NAV.some(([id]) => id === S.page) && !hidden || S.page === "setup" || S.page === "firstcalls";
  const s = S.state || {};
  void s;
  const net = netStatus();
  const pills = (Core.preview && !S.mesh ? `<span class="pill preview" title="Sample values, demo mode">Demo</span>` : "");
  // No unlabelled status icons in the header (owner 12.12. 00:11; since 0.24 on every page): the connection stands on Home in
  // words, internet and protection in Settings > Connection and Privacy
  const dot = "";
  // «Me» (owner 1.1.2027 19:56, like WhatsApp / Instagram): every main page has a slim head with its name and the own round
  // picture at the top right, a tap opens My profile (@name, picture, QR, own names); on Home the gear (Settings) stands next
  // to it on a phone. Until then My profile hid behind Settings and main pages had no head at all (0.117).
  const meOn = main && S.page !== "setup" && S.page !== "firstcalls" && !!PAGES.myprofile && !(typeof FLV !== "undefined" && FLV.isCore());
  const title = S.page === "conversation" || S.page === "device" ? esc(S.opt.name || "") : (meOn && (NAV_NAME[S.page] || [])[0]) || TITLES[S.page] || "";   // never «undefined» in the head
  const me = meOn ? `${S.page === "home" ? `<button class="hd-round hd-gear" data-go="settings" aria-label="Settings" title="Settings">${ic("settings")}</button>` : ""}<button class="hd-round hd-me" id="hd-me" aria-label="My profile" title="My profile">${meAvatar()}</button>` : "";
  const headerHtml = (main ? `<img class="brand" src="${logo()}" alt="">` : `<button class="back" id="back-button" aria-label="Back">${ic("back")}</button>`) +
    `<h1>${title}</h1>${pills}` + dot + me;
  const headerEl = $("#header");
  if (headerEl.dataset.html !== headerHtml) { headerEl.innerHTML = headerHtml; headerEl.dataset.html = headerHtml; }   // only set again on a real change: no flicker
  const z = $("#back-button"); if (z) z.onclick = goBack;
  const mb = $("#hd-me"); if (mb) mb.onclick = () => go("myprofile");
  // 0.117 (owner 25.12.2026 14:04): a main page has no head at all, the bar below names it; the content starts at the top
  const noHead = main && !meOn && S.page !== "setup" && S.page !== "firstcalls";
  if (headerEl.hidden !== noHead) headerEl.hidden = noHead;
  document.body.classList.toggle("no-head", noHead);
  document.querySelectorAll("#sidebar button").forEach((b) => b.classList.toggle("active", b.dataset.go === NAV_OF(S.page)));
  document.querySelectorAll("#nav button").forEach((b) => b.classList.toggle("active", b.dataset.go === NAV_BAR_OF(S.page)));
  navBadge();
  $("#nav").style.display = main && S.page !== "setup" && S.page !== "firstcalls" ? "" : "none";
}

// the own round picture for the head: the profile's picture, else the first letter of the @name or the profile name, else
// the person icon; the contacts' data (CT.s.profile) is asked once when it is not there yet
function meAvatar() {
  const ct = typeof CT !== "undefined" ? CT : null;
  if (ct && !ct.s && !meAvatar.asked && ct.load) { meAvatar.asked = true; ct.load().then(() => header()).catch(() => {}); }
  const p = (ct && ct.s && ct.s.profile) || {}, nick = window.NK && NK.info && NK.info.nick ? String(NK.info.nick).replace(/^@/, "") : "";
  const who = nick || p.name;   // the @name first: the profile name is often the device's (BYTE-Brook06)
  if (p.pic || who) return ct ? ct.avatar({ pic: p.pic, name: who }, 34) : esc(who.charAt(0).toUpperCase());
  return ic("person");
}

// Unread messages (owner 14.12. 18:15): a small number on the Chat entry of the navigation (messages not yet opened plus
// contact requests); it goes when the chat is opened (WA.markSeen) and survives a restart (byte.chats keeps every chat's
// «seen» mark). Drawn with every header() call, so every refresh round keeps it right.
function navBadge() {
  const n = typeof WA !== "undefined" && WA.unreadTotal && !(typeof FLV !== "undefined" && FLV.isCore()) ? WA.unreadTotal() : 0;   // the Core Wallet has no chat
  appBadge(n);
  document.querySelectorAll('#nav button[data-go="contacts"], #sidebar button[data-go="contacts"]').forEach((b) => {
    let i = b.querySelector(".nav-badge");
    if (!n) { if (i) i.remove(); return; }
    if (!i) { i = document.createElement("i"); i.className = "nav-badge"; i.setAttribute("aria-label", "unread"); b.appendChild(i); }
    const t = n > 99 ? "99+" : String(n);
    if (i.textContent !== t) i.textContent = t;
  });
}
// The same number on the app icon (owner 14.12. 18:15): Android through the bridge (a silent notification with the count,
// Badge.java: launcher dot/number, MIUI count), the desktop shell through the window title «(2) BYTE» in the taskbar
// (/host/badge). Told only when the number changes.
let appBadgeLast = -1;
function appBadge(n) {
  if (n === appBadgeLast) return;
  appBadgeLast = n;
  try {
    if (window.BYTEHost && typeof window.BYTEHost.badge === "function") window.BYTEHost.badge(n);
    else if (hostKind() === "shell") fetch("/host/badge", { method: "POST", body: JSON.stringify({ n }) }).catch(() => {});
    document.title = n ? `(${n}) ${FLAVOR.name}` : FLAVOR.name;
  } catch (e) { /* no host */ }
}
function draw(soft) {
  if (S.page === "mesh") {   // remember the pages opened in the browser (for Back)
    const cur = browseOpen() ? S.opt : null;
    if (cur && S.bhCur && cur.target !== S.bhCur.target) (S.bh = S.bh || []).push(S.bhCur);
    S.bhCur = cur; if (!cur) S.bh = [];
  }
  header();
  const f = PAGES[S.page] || PAGES.start;
  const el = $("#content");
  if (soft && el.firstElementChild && el.dataset.page === S.page) {
    // Refresh without rebuilding: a card whose content changed is patched in place (morph), never replaced as a whole:
    // replacing re-mounted everything inside it, so an open sheet (Devices on Home) replayed its slide-in animation at every
    // 3 s round = flicker (owner 12.12. 13:41); motion, scroll position and input stay
    const fresh = document.createElement("div"); fresh.innerHTML = f();
    const old = el.firstElementChild;
    if (fresh.children.length === old.children.length) {
      let changed = false;
      [...fresh.children].forEach((n, i) => {
        const a = old.children[i];
        if (a.outerHTML !== n.outerHTML && !(a.contains(document.activeElement) && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) && !a.matches(":active") && !a.querySelector(":active")) { if (a.tagName === n.tagName) morph(a, n); else a.replaceWith(n); changed = true; }
      });
      if (changed) (AFTER[S.page] || (() => {}))();
      return;
    }
  }
  // Same page redrawn (switch, chip, entry): patch the existing elements in place, so scroll position, focus and CSS transitions
  // (switches, chips, folding) survive; a new page starts at the top and fades in
  const samePage = el.dataset.page === S.page && S.page !== "conversation" && el.firstElementChild;
  if (samePage) {
    const keep = el.scrollTop;
    const fresh = document.createElement("div"); fresh.className = "page again"; fresh.innerHTML = f();
    morph(el.firstElementChild, fresh);
    el.scrollTo({ top: keep, behavior: "instant" });
    (AFTER[S.page] || (() => {}))();
    if (el.scrollTop !== keep) el.scrollTo({ top: keep, behavior: "instant" });   // the page's own code may have changed the height
    return;
  }
  el.dataset.page = S.page;
  el.innerHTML = `<div class="page">${f()}</div>`; el.scrollTo({ top: 0, behavior: "instant" });
  (AFTER[S.page] || (() => {}))();
}

// Bring the old element to the state of the new one without replacing nodes that stay: only differences are touched.
function morph(a, b) {
  if (a === document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) return;   // a field being typed in stays exactly as it is (a focused button after a tap still follows the state: Connect colour)
  const keepCls = a.classList.contains("again");
  [...a.attributes].forEach((t) => { if (!b.hasAttribute(t.name)) a.removeAttribute(t.name); });
  [...b.attributes].forEach((t) => { if (a.getAttribute(t.name) !== t.value) a.setAttribute(t.name, t.value); });
  if (keepCls) a.classList.add("again");
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)) {
    if (a !== document.activeElement && a.value !== b.value && b.type !== "file") a.value = b.value;
    if (a.type === "checkbox" || a.type === "radio") a.checked = b.checked;
    return;
  }
  if (a.tagName === "CANVAS" || a.hasAttribute("data-keep")) return;
  const x = [...a.childNodes], y = [...b.childNodes];
  for (let i = 0; i < y.length; i++) {
    const m = x[i], n = y[i];
    if (!m) { a.appendChild(n); continue; }
    if (m.nodeType === 1 && n.nodeType === 1 && m.tagName === n.tagName && m.tagName !== "svg" && !(m.matches && m.matches(":active"))) morph(m, n);
    else if (m.nodeType === 3 && n.nodeType === 3) { if (m.data !== n.data) m.data = n.data; }
    else if (m.nodeType === 1 && n.nodeType === 1 && m.outerHTML === n.outerHTML) continue;
    else m.replaceWith(n);
  }
  for (let i = x.length - 1; i >= y.length; i--) x[i].remove();
}

// --- Data from the core ------------------------------------------------------------------------
function chequeSum(s) { return (s.waiting || []).reduce((a, q) => a + (q.amount || 0), 0); }
function entries(s) {
  const checked = new Set((s.events || []).filter((e) => e.online_checked).map((e) => e.qid));
  const open = new Set((s.waiting || []).map((w) => w.id));
  return (s.events || []).filter((e) => ["in", "out", "reconcile", "compensation"].includes(e.type)).map((e) => {
    let kind = "valid";
    // a payment of the node carries its class: only «secure» is credited / arrived, everything else is not confirmed
    if ("state" in e) kind = e.state === "secure" ? "valid" : "cheque";
    else if (e.type === "in") kind = e.chip || checked.has(e.qid) ? "valid" : open.has(e.qid) || e.chip === false ? "cheque" : "valid";
    else if (e.type === "out") kind = e.waiting ? "cheque" : "valid";
    return Object.assign({ kind }, e);
  }).reverse();
}
function earnedToday(s) {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  return (s.events || []).filter((e) => (e.type === "compensation" || e.type === "invoice_paid") && e.time * 1000 >= t0).reduce((a, e) => a + (e.amount || 0), 0);
}

// --- Pages -------------------------------------------------------------------------------------
const PAGES = {}, AFTER = {};

// Welcome (task 909d): fits a phone screen (360 x 740) without scrolling, the arrow always in view; «Relay», never «Share»,
// for passing data on (byte-begriffe); Keep / Nobody on their own line so the Updates row never breaks word by word.
PAGES.setup = () => {
  return `<div class="setup"><div class="center setup-head">
    <img class="logo-welcome" src="${logo()}" alt="BYTE">
    <h2>${esc(FLV.welcome().h2)}</h2>
    <p>${esc(FLV.welcome().p)}</p>
  </div>
  <div class="glass card setup-card">
    <div class="row"><div class="tile">${ic("lock")}</div><div class="t"><b>Anonymous</b><small>no name, no number, always encrypted</small></div></div>
    <div class="row"><div class="tile">${ic("fingerprint")}</div><div class="t"><b>${(S.device || {}).fingerprint ? "Confirm with your finger" : "Signed by your device"}</b><small>nobody can send in your name</small></div></div>
    <div class="row"><div class="tile">${ic("share")}</div><div class="t"><b>Relaying earns BYTE</b><small>encrypted data of others passes through your device</small></div></div>
    <div class="row"><div class="tile">${ic("mesh")}</div><div class="t"><b>Updates you choose</b><small>a new version is checked by your device and installs only on your tap</small></div></div>
  </div>
  <div class="center setup-go"><button class="round large" id="go-button" aria-label="Go">${ic("arrow")}</button></div></div>`;
};
// First start (task 9158, 14.12.): Welcome -> Home in one tap; the call countries (callChoice) stay in Settings > Advanced (expert).
// 0.168 (task 8e40): no Keep / Nobody chips on Welcome any more; the build's start list is trusted by itself and the choice
// «Follow nobody» waits under Settings > Updates > Advanced for the few who want it.
AFTER.setup = () => {
  $("#go-button").onclick = () => { S.settings.calls = callSettings(); S.settings.setUp = true; save(); S.back = []; go("home", { noHistory: true }); };
};
PAGES.firstcalls = () => callChoice(true);
AFTER.firstcalls = () => callChoiceActive(() => { S.settings.calls = callSettings(); S.settings.setUp = true; save(); S.back = []; go("home", { noHistory: true }); });

function streams() {
  // Network logomark exactly from byte/docs/ci (b-network/logo/logomark.svg): same coordinates, stroke widths, opacity;
  // only scaled down at the top of the orb (group scaled), so the number stays free
  return `<svg class="streams" viewBox="0 0 120 120" aria-hidden="true"><g transform="translate(60 33) scale(.38) translate(-61 -65)">
    <path d="M34 46 Q 60 26 88 42" fill="none" stroke="#fff" stroke-opacity="0.9" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M88 42 Q 90 72 62 88" fill="none" stroke="#fff" stroke-opacity="0.65" stroke-width="4" stroke-linecap="round"/>
    <path d="M62 88 Q 34 76 34 46" fill="none" stroke="#fff" stroke-opacity="0.45" stroke-width="3.5" stroke-linecap="round"/>
    <path class="flow" d="M34 46 Q 60 26 88 42" fill="none" stroke="#4FE3B0" stroke-width="4.5" stroke-linecap="round" stroke-dasharray="2 12"/>
    <circle cx="34" cy="46" r="8" fill="#fff"/><circle cx="88" cy="42" r="8" fill="#fff"/><circle cx="62" cy="88" r="8" fill="#fff"/>
    <circle cx="34" cy="46" r="3.2" fill="#5B7CFA"/><circle cx="88" cy="42" r="3.2" fill="#4FE3B0"/><circle cx="62" cy="88" r="3.2" fill="#5B7CFA"/>
  </g></svg>`;
}

// One balance (owner 16.12.2026 11:11, task 27a7; finding of task 058f): since the confirmers there is no need for a Purse
// next to an Account, the node keeps one account per device. An offline payment is a state of a payment («offline, confirmed
// once online», the card above the actions), never a second wallet. The old Account card was empty with a node (S.account
// null), so nothing moves: the balance is the node's, plus an Account balance where a core without node still reports one.
function infoWindow(button, text) {
  document.querySelectorAll(".info-window").forEach((x) => x.remove());
  const r = button.getBoundingClientRect(); const f = document.createElement("div");
  f.className = "glass info-window"; f.textContent = text; document.body.appendChild(f);
  const b = Math.min(260, innerWidth - 24); f.style.width = b + "px";
  f.style.left = Math.max(12, Math.min(innerWidth - b - 12, r.right - b)) + "px"; f.style.top = r.bottom + 8 + "px";
  setTimeout(() => document.addEventListener("pointerdown", function away() { f.remove(); document.removeEventListener("pointerdown", away); }), 0);
}

PAGES.start = () => {
  const s = S.state || {}; const k = S.account;
  const sum = (s.balance || 0) + (k ? k.balance : 0), sumText = !k && S.mesh && S.mesh.balance_text ? S.mesh.balance_text : null;   // exact text beyond 2^53 (Genesis account)
  // no «Nearby» list on the wallet (owner 15.12.2026 01:26): it showed who is around and destroyed the anonymity; BYTE go
  // to a @name, a scanned code or a contact (Send, 1.1.2027), contacts come by QR code, invitation or BYTE name
  const short = fmtAmount(sumText || sum);
  return `<div class="disc-frame"><div class="disc" style="width:min(52vw,196px)"><div class="ring"></div>${streams()}<div style="margin-top:34%"><button class="amount number" id="wallet-sum" data-full="${esc(fmtExact(sumText || sum))}" data-short="${esc(short)}" title="${esc(fmtExact(sumText || sum))}" aria-label="Balance ${esc(fmtExact(sumText || sum))}" style="font-size:${short.length > 9 ? "min(6.5vw,24px)" : short.length > 6 ? "min(7.5vw,30px)" : "clamp(30px,9vw,40px)"}">${short}</button><div class="unit">Balance</div></div></div></div>
  <!--wallet-pending-->
  <div class="actions">
    <div class="action"><button class="round" data-go="send" aria-label="Send">${ic("send")}</button>Send</div>
    <div class="action"><button class="round" data-go="receive" aria-label="Receive">${ic("receive")}</button>Receive</div>
    <div class="action"><button class="round" data-go="history" aria-label="History">${ic("clock")}</button>History</div>
  </div>
  <!--wallet-stake-->`;
};
AFTER.start = () => {
  document.querySelectorAll("[data-nearby]").forEach((b) => (b.onclick = () => go("device", { name: b.dataset.nearby })));
  // the short balance; a tap shows the exact digits and back (like History's sums)
  // the exact form gets a smaller size by its length (classes, because layout.css forces the desktop size; task 909d, T4)
  const sb = $("#wallet-sum"); if (sb) sb.onclick = () => { const exact = sb.textContent !== sb.dataset.full; sb.textContent = exact ? sb.dataset.full : sb.dataset.short; sb.classList.toggle("exact", exact); sb.classList.toggle("exact-long", exact && sb.dataset.full.length > 22); };
};
// an old link to «move» (Purse ⇄ Account) lands on the wallet: there is one balance since 0.65
// «move» (purse <-> account) is gone since 0.65: one balance; the page left the bundle with task 909d
AFTER.move = () => { S.page = "start"; AFTER.start(); };

// Send: Who? -> How much? -> Finger
PAGES.send = () => {
  const o = S.opt || {}; const s = S.state || {};
  const cand = allNearby().filter((n) => n.adr || n.meshNode);
  const list = cand.map((n) => `<button class="device ${o.to === n.name ? "selected" : ""}" data-to="${esc(n.name)}"><span class="round ${hasChip(n) ? "" : "glassy"}">${ic(deviceIcon(n.name))}</span>${esc(n.name)}<small>${n.via ? "via " + esc(n.via) : "nearby"}</small></button>`).join("");
  const target = cand.find((n) => n.name === o.to);
  const amount = o.amount || 0;
  const situation = sendSituation(target);
  return `<div class="glass card"><h2>Who?</h2>${list ? `<div class="who">${list}</div>` : `<div class="empty">No devices nearby yet<small>Turn on Bluetooth or Wi-Fi on the other device and bring it close.</small></div>`}</div>
  ${target ? `<div class="large-amount number ${amountSize(amount)}" id="amount">${fmtIn(amount)}<small>to ${esc(target.name)}</small></div>
  <div class="chips full" style="margin-top:14px">${[10, 100, 1000].map((b) => b * E.per).map((b) => `<button class="chip ${amount === b ? "on" : ""}" data-b="${b}">${fmt(b)}</button>`).join("")}<button class="chip ${o.all ? "on" : ""}" data-b="all">All</button></div>
  <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "", 0, "⌫"].map((t) => t === "" ? "<span></span>" : `<button class="key" data-t="${t}">${t}</button>`).join("")}</div>
  <div class="glass card">  <div class="row"><div class="tile ${situation.ok ? "" : "quiet"}">${ic(situation.ok ? "check" : "clock")}</div><div class="t"><b>${situation.title}${situation.ok ? " ✓" : ""}</b>${situation.reason ? `<small>${situation.reason}</small>` : ""}</div></div></div></div>
  <div class="center"><button class="round large" id="confirm-button" ${amount > 0 ? "" : 'style="opacity:.45"'} aria-label="Confirm send">${ic("fingerprint")}</button><p>${(S.device || {}).fingerprint ? "Place your finger = send" : "Tap = send"}</p></div>` : ""}`;
};
AFTER.send = () => {
  const o = S.opt || {};
  document.querySelectorAll("[data-to]").forEach((b) => (b.onclick = () => { S.opt = Object.assign({}, o, { to: b.dataset.to }); draw(); }));
  // «All» = the exact balance as a digit string (the node's balance_text, exact above 2^53), never a rounded Number (task eedf)
  document.querySelectorAll("[data-b]").forEach((b) => (b.onclick = () => { S.opt.all = b.dataset.b === "all"; S.opt.amount = S.opt.all ? balanceBig().toString() : +b.dataset.b; draw(); }));
  document.querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => {
    let v = String(Math.round((S.opt.amount || 0) / E.per));   // the keys type whole BYTE; the amount is kept in units
    v = b.dataset.t === "⌫" ? v.slice(0, -1) : (v === "0" ? "" : v) + b.dataset.t;
    S.opt.all = false; S.opt.amount = toUnits(Math.min(+v || 0, 1e13)); $("#amount").firstChild.textContent = fmtIn(S.opt.amount);
    $("#confirm-button").style.opacity = S.opt.amount > 0 ? 1 : .45;
  }));
  const f = $("#confirm-button"); if (f) f.onclick = () => executeSend(allNearby().find((n) => n.name === S.opt.to) || {}, S.opt.amount, f);
};
// the exact balance of this device as BigInt: the node's text when there is one (exact above 2^53), else the number
function balanceBig() { return S.mesh && S.mesh.balance_text ? toBigUnits(S.mesh.balance_text) : toBigUnits((S.state || {}).balance || 0); }
// One send = one `ref` (sendbyte.js newPayRef / payWithRef): the node answers the same ref with the payment made before
// instead of a second one, so only a LOST answer is retried, with the same ref. An answer with an error means nothing was
// booked. The old guess «the balance fell by the amount, so it went out» compared rounded Numbers and booked twice above
// 2^53 (wallet audit 22.12.2026, task eedf); it is gone.
async function executeSend(who, amount, button, after) {
  const to = who.name || who.adr || "";
  const big = toBigUnits(amount);
  if (!(big > 0n)) return toast("Choose an amount first");
  if (big > balanceBig()) return toast("That is more than you have");
  if (executeSend.busy) return;
  executeSend.busy = true;   // before the first await: a second tap in the meantime does nothing
  button && button.setAttribute("disabled", "");
  const done = () => { executeSend.busy = false; button && button.removeAttribute("disabled"); button && button.querySelector("svg").classList.remove("spin"); };
  try {
    const ok = await Core.confirmFingerprint(`Send ${fmt(amount)}`);
    if (ok === false) return toast("Not confirmed");
    button && button.querySelector("svg").classList.add("spin");
    const a = big.toString();   // digits: the node takes them exactly
    let r;
    if (who.adr && !S.sourceMesh) r = await Core.pay(who.adr, amount).catch((e) => ({ ok: false, text: errText(e) }));   // the older core: one ask
    else if (!who.meshNode) r = { ok: false, text: "No route to this device" };
    else if (window.payWithRef) r = await payWithRef({ to: who.meshNode, amount: a, gift: true, ref: newPayRef() });
    else r = await MeshNode.pay(who.meshNode, a).catch((e) => ({ ok: false, text: errText(e) }));
    if (!r || r.ok === false) {
      // nothing is booked: the node said no, or it never answered (then History tells, never a second send by guesswork)
      (S.unreachable = S.unreachable || {})[to] = Date.now() + 30000;
      return toast(r && r.lost ? "No answer from the BYTE node · nothing is booked here; check History before you send again" : (r && r.text) || `${to} is not reachable right now`);
    }
    S.unreachable && delete S.unreachable[to];
    button && button.isConnected && flight(button, document.querySelector(`[data-to="${CSS.escape(to)}"] .round`) || $("#header h1"));
    toast(`Sent · ${fmt(amount)}`);
    await refresh();
    if (S.page === "send") setTimeout(() => (after ? after(r) : (S.back = [], go("history", { noHistory: true }))), 700);
  } finally { done(); }
}
function flight(from, to) {
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const p = document.createElement("div"); p.className = "flight"; document.body.appendChild(p);
  p.animate([{ left: a.left + a.width / 2 - 8 + "px", top: a.top + a.height / 2 - 8 + "px", transform: "scale(1.4)" },
    { left: b.left + b.width / 2 - 8 + "px", top: b.top + b.height / 2 - 8 + "px", transform: "scale(.6)" }], { duration: 650, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => p.remove();
}

// What the sender has to do, in the words of the person who receives (owner 1.1.2027 14:41: «Ready · Ultrabook Air ·
// nothing received yet», unclear what the sender does; task c716). The identity is the @name, not the device name. Since
// 1.1.2027 15:43 anyone sends to the name (no contact needed): like Twint, the page shows the name as a code to scan.
function receiveHow(s) {
  const nk = window.NK && NK.info && NK.info.nick;
  if (window.NK && !NK.info && !receiveHow.asked) { receiveHow.asked = true; NK.load().then(() => { if (S.page === "receive") draw(true); }); }
  if (!nk) return `<p>Anyone types your @name under Send, or scans your code, and taps the amount.</p>`;
  return `<p>Your name: <b>${esc(nk)}</b></p>
  <div class="center" style="margin:10px 0"><div id="rcv-qr" style="background:#fff;padding:12px;border-radius:20px;line-height:0;display:inline-block" aria-label="Code with your name"></div></div>
  <p><small>Anyone with BYTE sends to this name: they type ${esc(nk)} under Send or scan this code. No contact needed.</small></p>
  <div class="center" style="margin-top:6px"><button class="chip on" id="rcv-share">${ic("send", "i")} Share ${esc(nk)}</button></div>`;
}
AFTER.receive = () => {
  const b = $("#rcv-share"); if (b && window.NK) b.onclick = () => NK.share(NK.info.nick);
  const q = $("#rcv-qr"); if (q && window.qrSvg && window.NK && NK.info && NK.info.nick) q.innerHTML = qrSvg(NK.payCode(NK.info.nick), 168);
};
PAGES.receive = () => {
  const s = S.state || {};
  const incoming = entries(s).filter((e) => e.type === "in").slice(0, 6);
  return `<div class="center" style="margin-top:26px"><div style="position:relative"><div class="pulse-ring"></div><div class="pulse-ring b"></div><div class="round large" style="width:130px;height:130px">${ic("receive")}</div></div>
  <h2 style="margin-top:22px">Ready to receive</h2>${receiveHow(s)}</div>
  <div class="glass card"><h2>Received</h2>${incoming.length ? incoming.map((e) => `<div class="row"><div class="tile">${ic("receive")}</div><div class="t"><b title="${esc(fmtFull(e.amount))}">+${fmtShort(e.amount, 14)}</b><small>from ${esc(e.from)} · ${when(e.time)}</small></div>${stateBadge(e.kind, "in", e)}</div>`).join("") : `<div class="empty">Nothing received yet.</div>`}</div>
  `;
};

PAGES.history = () => {
  const s = S.state || {}; const f = (S.opt || {}).filter || "all";
  let l = entries(s).filter((e) => e.type === "in" || e.type === "out");
  if (f === "send") l = l.filter((e) => e.type === "out");
  if (f === "receive") l = l.filter((e) => e.type === "in");
  return `<div class="chips full" style="margin:4px 0 4px">${[["all", "All"], ["send", "Sent"], ["receive", "Received"]].map(([k, n]) => `<button class="chip ${f === k ? "on" : ""}" data-f="${k}">${n}</button>`).join("")}</div>
  <div class="glass card">${l.length ? l.slice(0, 50).map((e) => `<div class="row"><div class="tile ${e.type === "out" ? "quiet" : ""}">${ic(e.type === "out" ? "send" : "receive")}</div><div class="t"><b>${e.type === "out" ? "To " + esc(e.to) : "From " + esc(e.from)}</b><small>${when(e.time)}</small></div><div style="text-align:right"><div class="b" title="${esc(fmtExact(e.amount))}">${e.type === "out" ? "−" : "+"}${fmtShort(e.amount, 12)}</div>${stateBadge(e.kind, e.type, e)}</div></div>`).join("") : `<div class="empty">Nothing sent or received yet</div>`}</div>`;
};
AFTER.history = () => {
  document.querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { S.opt = { filter: b.dataset.f }; draw(); }));
};
function drawMeshImage() {
  const el = $("#mesh-image"); if (!el) return;
  const w = el.clientWidth || 400, h = 210, cx = w / 2, cy = h / 2;
  const nb = S.nearby.slice(0, 6);
  const pos = nb.map((n, i) => { const a = -Math.PI / 2 + (i * 2 * Math.PI) / Math.max(nb.length, 1); return [cx + Math.cos(a) * w * 0.34, cy + Math.sin(a) * 72, n]; });
  let svg = `<svg viewBox="0 0 ${w} ${h}"><defs><radialGradient id="kg" cx=".35" cy=".3"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset=".5" style="stop-color:var(--current)"/><stop offset="1" style="stop-color:var(--main)"/></radialGradient></defs>`;
  pos.forEach(([x, y], i) => {
    svg += `<path id="l${i}" class="line" d="M${cx} ${cy} Q ${(cx + x) / 2} ${(cy + y) / 2 - 18} ${x} ${y}"/>`;
    svg += `<circle r="3.2" class="data"><animateMotion dur="${2.2 + i * 0.5}s" repeatCount="indefinite"><mpath href="#l${i}"/></animateMotion></circle>`;
    if (i % 2 === 0) svg += `<circle r="2.6" class="balance"><animateMotion dur="${3.4 + i * 0.4}s" repeatCount="indefinite" keyPoints="1;0" keyTimes="0;1" calcMode="linear"><mpath href="#l${i}"/></animateMotion></circle>`;
  });
  pos.forEach(([x, y, n]) => { svg += `<circle cx="${x}" cy="${y}" r="15" fill="url(#kg)"/><text x="${x}" y="${y + 30}">${esc(n.name)}</text>`; });
  svg += `<circle cx="${cx}" cy="${cy}" r="24" fill="url(#kg)"/><text x="${cx}" y="${cy + 40}">this device</text>`;
  if (!nb.length) svg += `<text x="${cx}" y="${cy - 36}">No neighbors yet</text>`;
  el.innerHTML = svg + "</svg>";
}

// Network: internet through an exit in the BYTE network or internal BYTE pages, bandwidth adapted
const BOOKMARKS = [
  ["https://en.wikipedia.org/wiki/Computer_network", "Wikipedia · Computer network"],
  ["https://www.bbc.com/news", "BBC News"],
  ["https://example.org/", "example.org"],
  ["https://www.weather.gov/", "National Weather Service"],
];
const LEVELS = [["text", "Text"], ["read", "Read"], ["light", "Light"], ["full", "Full"]];
PAGES.mesh = () => {
  const o = S.opt || {}; const tab = o.tab || "internet";
  const pages = tab === "internal" ? (S.meshPages || []) : BOOKMARKS.map(([u, n]) => ({ target: u, name: n }));
  const level = o.level || S.autoLevel || "read";
  return `${o.exit ? `<div class="shield-status">${ic("mesh")}Internet from ${esc(o.exit.name)}</div>` : ""}<div class="chips full"><button class="chip ${tab === "internet" ? "on" : ""}" data-tab="internet">Internet</button><button class="chip ${tab === "internal" ? "on" : ""}" data-tab="internal">BYTE pages</button></div>
  <div class="glass address" style="margin-top:12px">${ic(tab === "internal" ? "share" : "mesh")}<select id="target" aria-label="Choose page">${pages.length ? pages.map((x) => `<option value="${esc(x.target)}" ${o.target === x.target ? "selected" : ""}>${esc(x.name)}${x.device ? " · " + esc(x.device) : ""}</option>`).join("") : `<option value="">No BYTE pages nearby</option>`}</select><button class="round" style="width:44px;height:44px" id="load-button" aria-label="Load">${ic("arrow")}</button></div>
  <div class="glass card"><h2>Format · ${o.level ? "chosen by you" : "automatic by connection"}</h2><div class="level">${LEVELS.map(([k, n]) => `<button class="chip ${level === k ? "on" : ""}" data-level="${k}">${n}</button>`).join("")}</div>
  <div class="costs"><div><b id="k-data">${o.data ? fmtBytes(o.data) : "–"}</b><small>Data</small></div><div><b id="k-price">${o.price !== undefined ? fmtByte(o.price) : "–"}</b><small>Price</small></div><div><b id="k-time">${o.ms ? (o.ms / 1000).toFixed(1) + " s" : "–"}</b><small>Duration</small></div><div><b id="k-route" style="font-size:14px;line-height:22px">${esc(o.route || PROFILES[S.settings.profile].name)}</b><small>Route</small></div></div></div>
  <div class="glass page-frame" id="page-frame">${o.html || `<div class="empty">${tab === "internal" ? "Pages in the BYTE network, even when you are not online" : "Choose a page"}</div>`}</div>`;
};
AFTER.mesh = () => {
  document.querySelectorAll("[data-tab]").forEach((b) => (b.onclick = async () => { S.opt = { tab: b.dataset.tab, exit: (S.opt || {}).exit }; if (b.dataset.tab === "internal") S.meshPages = (await Mesh.pages()) || []; draw(); }));
  document.querySelectorAll("[data-level]").forEach((b) => (b.onclick = () => { S.opt = Object.assign({}, S.opt, { level: b.dataset.level, html: undefined }); draw(); }));
  $("#load-button").onclick = () => loadPage($("#target").value);
};
function fmtBytes(b) { return b > 1e6 ? (b / 1e6).toFixed(1) + " MB" : b > 1e3 ? Math.round(b / 1e3) + " kB" : b + " B"; }
// The browser never uses this device's own internet (owner 11.12. 21:26): internet pages always come through the BYTE
// network from ANOTHER device that shares its internet (gateway), paid per relay and gateway at their own price (default 0).
// The own internet is only given to others. Pages of the BYTE network itself (.byte) come from the node that hosts them.
function gatewayOf(st) { const r = (st && st.route) || []; return { kind: "gateway", gateway: r.length > 1 ? r[r.length - 1] : "", relays: Math.max(0, r.length - 2), cost: (st && st.cost) || 0, route: r }; }
// while a page comes: a calm glass card with the way, the seconds and a running line (task f6a4: a lone spinner looked stuck)
function pageLoading(label) {
  clearInterval(pageLoading.t);
  const t0 = Date.now();
  pageLoading.t = setInterval(() => { const e = $("#pl-sec"); if (!e) return clearInterval(pageLoading.t); e.textContent = Math.round((Date.now() - t0) / 1000) + " s"; }, 1000);
  return `<div class="pl-wait">${ic("mesh", "i pl-icon")}<b>${esc(label)}</b><small id="pl-sec">0 s</small><i class="pl-bar"></i></div>`;
}
// an error for people (task f6a4/10b2): one icon, a few words, «Try again»; the node's raw text only when nothing fits,
// cleaned of its wrapping («<urlopen error [Errno 11001] getaddrinfo failed>» was shown as it came)
function pageError(text) {
  const t = String(text || "");
  // a relay on the way, not this device, is short of BYTE (it pays the next hop forward from its own balance, byte-mesh
  // node._relay): say so with the relay's name, never «Not enough BYTE» as if it were the surfer's balance (0.134, task 383a:
  // the Phone A phone read «own balance does not cover the relaying» of the dial-in relay with 12 BYTE as its own balance)
  const known = [[/cannot pay this page forward|does not cover the relaying/i, "mesh", "A relay cannot pay this page forward", true],
    [/Balance is not enough|not enough BYTE/i, "coin", "Not enough BYTE for this page"],
    [/relays? (reachable|available)/i, "mesh", "Too few relays in reach"],
    [/timed? ?out|no reply/i, "clock", "The gateway did not answer in time"],
    [/larger than allowed/i, "page", "This page is too big for the line"],
    [/Name or service|getaddrinfo|Errno -[23]|Try again|resolve|11001/i, "offline", "The gateway cannot reach this address"],
    [/switched off/i, "offline", "Internet over BYTE is off on this device"],
    [/HTTP Error 4\d\d|not found/i, "page", "The page does not exist there"],
    [/HTTP Error 5\d\d/i, "offline", "The web site has a problem right now"]].find(([re]) => re.test(t));
  const [, icon, head, withRaw] = known || [null, "offline", "Page not reachable"];
  const raw = known && !withRaw ? "" : t.replace(/^<urlopen error |>$/g, "").replace(/\[Errno -?\d+\]\s*/g, "").trim().slice(0, 160);
  return `<div class="empty pl-err">${ic(icon)}<b>${esc(head)}</b>${raw ? `<small>${esc(raw)}</small>` : ""}<div class="chips"><button class="chip on" id="pl-retry">${ic("fd_reload")}Try again</button></div></div>`;
}
async function loadPage(target) {
  if (!target) return;
  const o = Object.assign({}, S.opt, { target, web: null });
  if (!S.mesh) { S.opt = Object.assign(o, { html: `<div class="empty">Not on the BYTE network<small>Internet pages come only through another BYTE device that shares its internet. This device's own internet is never used by the browser.</small></div>`, way: { kind: "none" } }); return draw(); }
  let host = ""; try { host = new URL(target).hostname.replace(/^www\./, ""); } catch (e) { host = target; }
  $("#page-frame").innerHTML = pageLoading(`${host} · through ${((o.exit || {}).name) || "a gateway"}`);
  // the whole page is the default (owner 22.12.2026: example.org came as a card with one paragraph); «Reader» is a choice
  // in the browser bar (S.settings.pageMode), the old level chips (text/read/light) still mean reader mode
  const mode = o.level || pageMode();
  const form = mode === "full" ? "full" : "reader_mode";
  // «Use N relays now» holds for this page AND the links followed from it (loadPage.session, cleared when the browser view
  // is left, FD.leave): until 0.110 the first page came, but every link from it failed with «Too few relays in reach»
  // (phone A, example.org → bridge.example.org, 24.12.2026): the copy `o` kept `confirmed: true` from the first page, so the
  // link skipped the question and asked the node with the full setting, which it could not meet (task 803e).
  const session = loadPage.session && loadPage.session.relays !== undefined ? loadPage.session.relays : undefined;
  if (o.relays === undefined && session !== undefined) o.relays = session;
  if (!o.confirmed) {
    const w = await MeshNode.routes(o.exit ? { type: "web", node: o.exit.node } : { type: "web" }, 20000, o.relays);
    const g = w && w.chosen;
    if (!g && w && typeof PV !== "undefined" && PV.tooFew(w.privacy) && w.privacy.possible) {
      // owner 14.12. 18:19: fewer relays reachable than set -> ask once: continue with X (this page and its links) or wait
      const n = await PV.ask(w.privacy, "Page");
      if (n === null) { S.opt = Object.assign(o, { html: `<div class="empty">${PV.dot(PV.colorOf(w.privacy.possible.level, w.privacy.possible.relays))}Waiting for more relays<small>${esc(w.privacy.short || "")} Open the page again later, or lower Relays in Settings › Privacy.</small></div>`, way: { kind: "none" } }); return draw(); }
      loadPage.session = { relays: n };
      o.relays = n; S.opt.confirmed = true; S.opt.relays = n; return loadPage(target);
    }
    if (!g || !(g.hops || g.names || g.route || []).length) { S.opt = Object.assign(o, { html: `<div class="empty">No internet gateway in reach<small>No other BYTE device shares its internet right now. This device's own internet is never used by the browser.</small></div>`, way: { kind: "none" } }); return draw(); }
    // price_per_byte is BYTE per byte, so the cost is in BYTE: fmtByte, never fmt (units). With fmt the card showed a hundredth
    // and less of the real price, «About 0 B a page» on the rescaled units (task 0f63, 1.1.2027)
    const cost = (g.price_per_byte || 0) * 20000, gw = (g.names || g.route || []).slice(-1)[0] || "";
    // asked once per gateway while the app runs, not before every page and every link (task f6a4)
    if (cost > 0 && !(loadPage.ok || {})[gw]) {
      // the question as a calm glass card: the price, the way in one line, one button (task 10b2)
      S.opt = Object.assign(o, { html: `<div class="empty pl-err pl-ask">${ic("coin")}<b>About ${fmtByte(cost)} a page</b><small>${esc((g.names || g.route || []).join(" → "))}</small><div class="chips"><button class="chip on" id="yes-load">${ic("arrow")}Load</button></div></div>` });
      draw();
      $("#yes-load").onclick = () => { S.opt.confirmed = true; (loadPage.ok = loadPage.ok || {})[gw] = true; loadPage(target); };
      return;
    }
  }
  S.opt.confirmed = false; o.confirmed = false;   // `o` goes back into S.opt below: a stale `true` skipped the question for every link
  const once = o.relays; delete S.opt.relays; delete o.relays;   // the override of «Use X relays now» (this page and its links)
  const t0 = performance.now();
  const r = await MeshNode.browser(o.exit ? { type: "web", node: o.exit.node, max_response: PAGE_BYTES_MAX } : { type: "web", max_response: PAGE_BYTES_MAX }, target, form, once);
  clearInterval(pageLoading.t);
  if (!r || !r.html) {
    // the node itself says «too few relays» (its map changed since the route check): ask, never a dead error page
    if (r && typeof PV !== "undefined" && PV.tooFew(r.privacy) && r.privacy.possible && !o.asked) {
      const n = await PV.ask(r.privacy, "Page");
      if (n !== null) { loadPage.session = { relays: n }; S.opt.confirmed = true; S.opt.relays = n; S.opt.asked = true; return loadPage(target, true); }
    }
    delete S.opt.asked;
    S.opt = Object.assign(o, { html: pageError(r && r.error), web: null, way: { kind: "none" } }); draw(); const b = $("#pl-retry"); if (b) b.onclick = () => loadPage(target, true); return;
  }
  delete o.asked;
  const st = r.stat || {};
  S.opt = Object.assign(o, pageView(r, target), { data: st.bytes, price: st.cost || 0,
    ms: st.duration_ms || Math.round(performance.now() - t0), route: (st.route || []).join(" → "),
    way: Object.assign(gatewayOf(st), { reader: st.form !== "full", pictures: st.pictures !== false, shrunk: !!st.shrunk }) });
  return draw();
}
// what the browser may receive for one page (the gateway shrinks a bigger page: first without pictures, then reader mode);
// the node's promise covers this much, with a small balance it falls back to 400 kB by itself (mesh/node.py browse)
const PAGE_BYTES_MAX = 1000000;
function pageMode() { return S.settings.pageMode === "reader" ? "reader" : "full"; }
// the node's answer as the browser shows it: a whole page goes into the sealed frame (WEB), reader mode is simple HTML in the card
function pageView(r, target) {
  const st = r.stat || {}, url = (r.head || {}).url || target;
  if (st.form === "full") return { html: "", web: WEB.frame(r.html, url), webKey: url + "#" + Date.now() };
  return { html: sanitize(r.html, "read", url), web: null };
}
// Bandwidth adaptation: text = text only, read = text + headings + links, light = + small images, full = everything except scripts
// Security audit 6373 (26.12.2026): this HTML goes into the app's own document (not the sealed frame), and the gateway
// decides the mode by its reply header; a block list let <map>/<area href=javascript:> with usemap, <base> and other
// attributes through, so a bad gateway could run script with the owner's rights. Now an ALLOW list: only these tags
// keep only these attributes, href only on <a> (rewritten below), src only on <img> with a data: address.
const READ_KEEP_ATTR = /^(alt|title|colspan|rowspan|lang|dir|width|height|href|src)$/i;
function sanitize(html, level, base) {
  const d = new DOMParser().parseFromString(html, "text/html");
  d.querySelectorAll("script,style,noscript,iframe,frame,frameset,portal,applet,object,embed,link,meta,base,template,math,map,area,form,input,button,select,textarea,nav,footer,header,aside,svg,video,audio,source,track").forEach((x) => x.remove());
  d.querySelectorAll("*").forEach((x) => {
    [...x.attributes].forEach((a) => { if (!READ_KEEP_ATTR.test(a.name)) x.removeAttribute(a.name); });
    if (x.tagName !== "A" && x.hasAttribute("href")) x.removeAttribute("href");
    if (x.tagName !== "IMG" && x.hasAttribute("src")) x.removeAttribute("src");
  });
  // links open in the BYTE browser again (data-href, read by the browser view), never in an outside browser
  d.querySelectorAll("a[href]").forEach((a) => { const h = a.getAttribute("href"); a.removeAttribute("href"); a.removeAttribute("target"); if (/^#/.test(h || "")) return; try { const u = new URL(h, base); if (/^https?:$/.test(u.protocol)) { a.setAttribute("data-href", u.href); a.setAttribute("href", "#"); } } catch (e) { /* no link */ } });
  d.querySelectorAll("img").forEach((im) => {
    if (level === "text") return im.remove();
    if (!/^data:/i.test(im.getAttribute("src") || "")) return im.remove();   // only what the gateway brought along: nothing is loaded over this device's own internet
    im.removeAttribute("srcset"); im.loading = "lazy"; if (level === "light") im.style = "max-height:140px";
  });
  const title = (d.querySelector("title") || {}).textContent || "";
  // the reader card shows the whole body: picking the first <main>/<article> cut example.org down to one teaser card
  // (22.12.2026, task gp7-browse); the gateway's reader mode is already only text, headings and a few pictures
  const main = d.body;
  if (level === "text") return `<h2>${esc(title)}</h2>` + (main.textContent || "").replace(/\s+/g, " ").trim().slice(0, 6000).split(/(?<=\.)\s/).map((s) => `<p>${esc(s)}</p>`).join("");
  return (title ? `<h2>${esc(title)}</h2>` : "") + main.innerHTML;
}

// The whole page (form «full») in a sealed frame, like a hosted BYTE site (hosting.js SITE): srcdoc, opaque origin, no
// forms, no pop-ups, a Content-Security-Policy that allows nothing from outside. The gateway already put style sheets and
// pictures in as data: addresses and took the scripts out; here everything that could still reach out or run is removed
// again (scripts, frames, <base>, <meta http-equiv>, any src/href that is not data: or #), so this device never loads
// anything from the internet itself (owner 11.12. 21:26). Links come back to the app as a message («u:address») and
// open through BYTE again; on Android the frame runs no script at all, the app reads the clicks (Java bridge in frames).
const WEB = {
  js: () => (window.SITE ? SITE.js() : Core.hostKind() !== "android"),
  frame(html, base) {
    const d = new DOMParser().parseFromString(html, "text/html");
    d.querySelectorAll("script,noscript,iframe,frame,frameset,object,embed,portal,applet,base,link,template,meta[http-equiv]").forEach((x) => x.remove());
    d.querySelectorAll("*").forEach((x) => {
      const link = x.tagName === "A" || x.tagName === "AREA";
      for (const a of [...x.attributes]) {
        const n = a.name.toLowerCase(), v = (a.value || "").trim();
        if (/^on/.test(n) || /^(ping|formaction|srcset|integrity|crossorigin|nonce|target|download)$/.test(n)) x.removeAttribute(a.name);
        else if (/^(src|href|poster|background|data|xlink:href|action|manifest|longdesc|cite|usemap)$/.test(n) && !(link && n === "href") && !/^(data:|#)/i.test(v)) x.removeAttribute(a.name);
      }
    });
    // CSS without a way out, again (the gateway did it; an older gateway may not have): no @import, url() only data:
    const sealed = (css) => String(css || "").replace(/@import[^;]+;/gi, "").replace(/url\(\s*(?!['"]?\s*data:)[^)]*\)/gi, "none");
    d.querySelectorAll("style").forEach((s) => { s.textContent = sealed(s.textContent); });
    d.querySelectorAll("[style]").forEach((x) => x.setAttribute("style", sealed(x.getAttribute("style"))));
    // links: internet addresses -> «u:address» (the app opens them through BYTE), everything else stays still
    d.querySelectorAll("a[href], area[href]").forEach((a) => {
      const h = (a.getAttribute("href") || "").trim();
      if (h.startsWith("#")) return;
      let u = null; try { u = new URL(h, base); } catch (e) { u = null; }
      if (u && /^https?:$/.test(u.protocol)) a.setAttribute("data-bn", "u:" + u.href);
      a.setAttribute("href", "#");
    });
    const js = WEB.js(), nonce = Math.random().toString(36).slice(2) + Date.now().toString(36);
    const csp = `default-src 'none'; img-src data:; media-src data:; font-src data:; style-src 'unsafe-inline' data:; script-src ${js ? `'nonce-${nonce}'` : "'none'"}; connect-src 'none'; form-action 'none'; frame-src 'none'; child-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'`;
    const meta = d.createElement("meta"); meta.setAttribute("http-equiv", "Content-Security-Policy"); meta.setAttribute("content", csp);
    const cs = d.createElement("meta"); cs.setAttribute("charset", "utf-8");
    const head = d.head || d.documentElement.insertBefore(d.createElement("head"), d.documentElement.firstChild);
    const vp0 = d.querySelector("meta[name=viewport]");
    WEB.desktop = !vp0 || !/device-width|initial-scale/i.test(vp0.getAttribute("content") || "");   // 0.119: no phone viewport = a desktop page, shown scaled to fit (finder.js FD.wideNow)
    if (!vp0) { const vp = d.createElement("meta"); vp.setAttribute("name", "viewport"); vp.setAttribute("content", "width=device-width, initial-scale=1"); head.prepend(vp); }
    if (js) {   // the frame reports clicks on links to the app; it never goes anywhere itself
      const nav = d.createElement("script"); nav.setAttribute("nonce", nonce);
      nav.textContent = `document.addEventListener("click",function(e){var a=e.target&&e.target.closest&&e.target.closest("a[href],area[href]");if(!a)return;var b=a.getAttribute("data-bn"),h=a.getAttribute("href")||"";if(!b&&h.charAt(0)==="#"&&h.length>1)return;e.preventDefault();parent.postMessage({byteNav:b||("r:"+h)},"*");},true);document.addEventListener("submit",function(e){e.preventDefault();},true);`;
      head.prepend(cs, meta, nav);
    } else head.prepend(cs, meta);
    return "<!doctype html>\n" + d.documentElement.outerHTML;
  },
  sandbox() { return WEB.js() ? "allow-scripts" : "allow-same-origin"; },
  mount() {
    const o = S.opt || {}, fr = $("#web-frame");
    if (!fr || !o.web || fr.dataset.key === o.webKey) return;
    fr.dataset.key = o.webKey;
    let armed = false;
    fr.onload = () => {
      if (!armed || WEB.js()) return;
      try {   // scripts off (Android): the app reads the clicks, the frame itself runs nothing
        const d = fr.contentDocument; if (!d) return;
        d.addEventListener("click", (e) => {
          const a = e.target && e.target.closest && e.target.closest("a[href],area[href]"); if (!a) return;
          const b = a.getAttribute("data-bn"), h = a.getAttribute("href") || "";
          if (!b && h.charAt(0) === "#" && h.length > 1) return;
          e.preventDefault(); WEB.nav(b || "r:" + h);
        }, true);
        d.addEventListener("submit", (e) => e.preventDefault(), true);
      } catch (e) { /* not readable: links stay still */ }
    };
    armed = true; fr.srcdoc = o.web;
  },
  nav(t) {
    if (typeof t !== "string" || !t.startsWith("u:")) return;
    const u = t.slice(2).trim();
    if (!/^https?:\/\//i.test(u)) return;
    if (window.FD) FD.openAddress(u.replace(/^https?:\/\/(?=[^/]+\.byte(\/|$))/i, "")); else loadPage(u);
  },
};
window.WEB = WEB;
window.addEventListener("message", (e) => {
  const fr = $("#web-frame");
  if (!fr || e.source !== fr.contentWindow || !e.data || typeof e.data.byteNav !== "string") return;
  WEB.nav(e.data.byteNav.slice(0, 2000));
});


// Devices nearby: BYTE nodes (send) and mesh nodes (share internet) merged, by name
function allNearby() {
  const m = new Map();
  for (const n of S.nearby) m.set(n.name, { name: n.name, adr: n.adr });
  const nz = S.mesh;
  if (nz) {
    for (const e of (nz.targets || {}).recipients || []) { const x = m.get(e.name) || { name: e.name }; x.meshNode = e.node; m.set(e.name, x); }
    for (const a of (nz.targets || {}).exits || []) { const x = m.get(a.name) || { name: a.name }; x.internet = a; m.set(a.name, x); }
  }
  return [...m.values()];
}

PAGES.device = () => {
  const n = allNearby().find((x) => x.name === S.opt.name) || { name: S.opt.name };
  return `<div class="center" style="margin-top:20px"><div class="round large glassy">${ic(deviceIcon(n.name))}</div><h2>${esc(n.name)}</h2></div>
  <div class="actions">
    ${n.adr || n.meshNode ? `<div class="action"><button class="round" data-do="send" aria-label="Send">${ic("send")}</button>Send</div>` : ""}
    ${n.internet ? `<div class="action"><button class="round" data-do="internet" aria-label="Use internet">${ic("mesh")}</button>Use internet</div>` : ""}
    <div class="action"><button class="round" data-do="chat" aria-label="Chat">${ic("chat")}</button>Chat</div>
  </div>
  ${n.internet ? `<div class="glass card"><div class="row"><div class="tile">${ic("mesh")}</div><div class="t"><b>${esc(n.name)} shares internet</b><small>${PRICE.rateText(n.internet.price, E.small)}</small></div></div></div>` : ""}`;
};
AFTER.device = () => document.querySelectorAll("[data-do]").forEach((b) => (b.onclick = () => {
  const n = allNearby().find((x) => x.name === S.opt.name) || {};
  if (b.dataset.do === "send") go("send", { to: n.name });
  if (b.dataset.do === "internet") go("mesh", { exit: n.internet });
  if (b.dataset.do === "chat") go("addcontact");
}));

function earnedTodayMesh(nz) {
  const t0 = new Date(); t0.setHours(0, 0, 0, 0);
  return (nz.events || []).filter((e) => e.type === "earned" && e.t * 1000 >= t0).reduce((a, e) => a + (e.amount || 0), 0);
}
// Cellular cost protection: home country from the SIM automatically, abroad only Wi-Fi; expert mode: allow more countries
function cellularText() {
  const l = S.settings.cellularCountries || []; const h = Cellular.home(S.settings);
  return l.includes("*") ? "All countries (roaming costs possible)" : l.length ? `${flag(h)} ${countryName(h)} + ${l.length} more` : `${flag(h)} ${countryName(h)} (home country)`;
}
async function cellularRules() {
  Cellular.info = await Core.cellularInfo();
  const reason = Cellular.blocked(S.settings);
  if ((reason || "") === (S.cellularReason || "") || !S.mesh) return;
  S.cellularReason = reason;
  if (reason) {   // remember the wish (survives a restart), then pause sharing internet and relaying
    if (S.settings.beforeBlock === undefined) { S.settings.beforeBlock = { active: !!(S.mesh.exit && S.mesh.exit.active) }; save(); }
    await MeshNode.settings({ exit: { active: false }, pause_relay: true });
  } else {
    const wish = S.settings.beforeBlock ? S.settings.beforeBlock.active : !!(S.mesh.exit && S.mesh.exit.active);
    delete S.settings.beforeBlock; save();
    await MeshNode.settings({ exit: { active: wish }, pause_relay: S.settings.share === false });
  }
}
function countryRows(text) {
  const ok = S.settings.cellularCountries || []; const h = Cellular.home(S.settings);
  return searchCountries(text).map(([k, n]) => {
    const on = k === h || ok.includes(k) || ok.includes("*");
    return `<div class="row" data-country="${k}"><div class="tile quiet flag">${flag(k)}</div><div class="t"><b>${esc(n)}</b>${k === h ? "<small>Home country (SIM), always allowed</small>" : ""}</div>${on ? ic("check") : ""}</div>`;
  }).join("") || `<div class="empty">No country found. Try another name.</div>`;
}
PAGES.cellular = () => {
  const ok = S.settings.cellularCountries || [];
  return `<div class="glass card"><div class="note">${ic("lock")}<span>Mobile internet is only shared and relayed in allowed countries. Everywhere else: Wi-Fi only.</span></div>
    <div class="row" id="c-all"><div class="tile quiet">${ic("mesh")}</div><div class="t"><b>All countries</b><small>can get expensive abroad</small></div><button class="switch ${ok.includes("*") ? "on" : ""}" aria-label="All countries"></button></div></div>
  <div class="glass card"><input class="input-field" id="c-search" type="search" placeholder="Search country" autocomplete="off" aria-label="Search country">
    <div id="c-list" style="margin-top:8px">${countryRows("")}</div></div>`;
};
AFTER.cellular = () => {
  const bind = () => document.querySelectorAll("[data-country]").forEach((z) => (z.onclick = () => {
    const k = z.dataset.country; if (k === Cellular.home(S.settings)) return toast("The home country is always allowed");
    const l = S.settings.cellularCountries || [];
    if (l.includes(k)) S.settings.cellularCountries = l.filter((x) => x !== k);
    else { S.settings.cellularCountries = l.concat([k]); toast("Careful: cellular data can be expensive abroad"); }
    save(); $("#c-list").innerHTML = countryRows($("#c-search").value); bind(); cellularRules();
  }));
  $("#c-search").oninput = () => { $("#c-list").innerHTML = countryRows($("#c-search").value); bind(); };
  $("#c-all button").onclick = () => {
    const l = S.settings.cellularCountries || []; const on = !l.includes("*");
    S.settings.cellularCountries = on ? ["*"] : []; if (on) toast("Careful: roaming costs are possible"); save(); cellularRules(); draw();
  };
  bind();
};

// Telephony cost protection: default "Home country only"; abroad only when ticked; special numbers always blocked.
function callSettings() { return S.settings.calls || { mode: "home", countries: [] }; }
function callText() { const a = callSettings(); return a.mode === "countries" && a.countries.length ? `Home country + ${a.countries.length} countries` : "Home country only"; }
// Full country list (ISO 3166-1, English names, A-Z, search field); all 249 entries can be picked
function callRows(text, mode) {
  const a = callSettings(), home = phoneHome(S.settings);
  const rows = searchCountries(text).filter(([k]) => mode === "home" || k !== home);
  return rows.map(([k, n]) => {
    const on = mode === "home" ? k === home : a.countries.includes(k);
    return `<div class="row" data-${mode === "home" ? "home-pick" : "country-pick"}="${k}"><div class="tile quiet flag">${flag(k)}</div><div class="t"><b>${esc(n)}</b><small>${dialCodeOf(k) ? "+" + dialCodeOf(k) : "no own dial code"}</small></div>${on ? ic("check") : ""}</div>`;
  }).join("") || `<div class="empty">No country found. Try another name.</div>`;
}
function callChoice(after) {
  const a = callSettings(); const home = phoneHome(S.settings);
  const picked = a.countries.filter((k) => k !== home);
  if (!home) S.homePick = true;   // no factory home country: the list is open until the user picks one
  return `<div class="glass card"><h2>Calls for BYTE</h2>
    <div class="row" id="home-row"><div class="tile quiet flag">${home ? flag(home) : ic("phone")}</div><div class="t"><b style="font-size:17px">Home country</b><small>${home ? esc(countryName(home)) + (S.homePick ? "" : " · tap to change") : "Choose yours: calls and SMS only work after that"}</small></div>${ic(S.homePick ? "back" : "arrow")}</div>
    ${S.homePick ? `<input class="input-field" id="call-search" type="search" placeholder="Search country" autocomplete="off" aria-label="Search country" style="width:100%;box-sizing:border-box"><div id="call-list" style="margin-top:8px">${callRows("", "home")}</div>` : ""}
    <div class="row" data-call="home"><div class="tile ${a.mode !== "countries" ? "" : "quiet"}">${ic("phone")}</div><div class="t"><b style="font-size:17px">Home country only</b><small>Recommended. No roaming costs.</small></div>${a.mode !== "countries" ? ic("check") : ""}</div>
    <div class="row" data-call="countries"><div class="tile ${a.mode === "countries" ? "" : "quiet"}">${ic("mesh")}</div><div class="t"><b style="font-size:17px">Home country + these countries</b><small>only what your plan includes at no extra charge</small></div>${a.mode === "countries" ? ic("check") : ""}</div>
    ${a.mode === "countries" && !S.homePick ? `<div style="margin:8px 0"><button class="chip" id="eu-bundle">Tick the EU/Europe bundle</button></div>
      ${picked.length ? `<div class="chips" id="call-picked">${picked.map((k) => `<button class="chip on" data-country-pick="${k}">✓ ${esc(countryName(k))}</button>`).join("")}</div>` : ""}
      <input class="input-field" id="call-search" type="search" placeholder="Search country" autocomplete="off" aria-label="Search country" style="margin-top:8px;width:100%;box-sizing:border-box"><div id="call-list" style="margin-top:8px">${callRows("", "pick")}</div>` : ""}
    <div class="note" style="margin-top:12px">${ic("lock")}<span>All other countries and all expensive special numbers (e.g. 0900) are always blocked. The app never dials them.</span></div>
    ${after ? `<div class="center" style="margin:14px 0 2px"><button class="round large" id="call-ok" aria-label="Continue">${ic("arrow")}</button></div>` : ""}</div>`;
}
function callChoiceActive(after) {
  const set = (a) => { S.settings.calls = a; save(); draw(); };
  document.querySelectorAll("[data-call]").forEach((z) => (z.onclick = () => set(Object.assign({}, callSettings(), { mode: z.dataset.call }))));
  const toggle = (k) => { const a = callSettings(); set(Object.assign({}, a, { countries: a.countries.includes(k) ? a.countries.filter((x) => x !== k) : a.countries.concat([k]) })); };
  const bind = () => {
    document.querySelectorAll("[data-country-pick]").forEach((b) => (b.onclick = () => toggle(b.dataset.countryPick)));
    document.querySelectorAll("[data-home-pick]").forEach((b) => (b.onclick = () => { S.settings.home = b.dataset.homePick; S.homePick = false; save(); syncPhoneHome(); draw(); }));
  };
  const hr = $("#home-row"); if (hr) hr.onclick = () => { S.homePick = !S.homePick; draw(); };
  const q = $("#call-search"); if (q) q.oninput = () => { $("#call-list").innerHTML = callRows(q.value, S.homePick ? "home" : "pick"); bind(); };
  bind();
  const eu = $("#eu-bundle"); if (eu) eu.onclick = () => set(Object.assign({}, callSettings(), { countries: COUNTRIES.filter((l) => l[3]).map((l) => l[0]) }));
  const ok = $("#call-ok"); if (ok && after) ok.onclick = after;
}
// The node checks every number it saves or dials against the same home country (byte-mesh mesh/numberplan.py)
function syncPhoneHome() { const h = phoneHome(S.settings); return h ? meshRaw("/api/settings", { phone_home: h }).catch(() => {}) : Promise.resolve(); }
PAGES.calls = () => callChoice(false);
AFTER.calls = () => callChoiceActive();

// Backup / Restore outside the desktop shell (Android, browser): the node hands the words of this device's account
// (byte-mesh mesh/words.py, GET /api/account/words): 24 words = the account key itself, so every account has them from its
// first second, nothing new is stored; the 12 words of a desktop account restore here as well (POST /api/account/restore,
// the node replaces its account key and restarts). The desktop shell replaces both pages with the profile words (ui/profiles.js).
const NO_BACKUP_HERE = "The node of this device does not answer right now, so the words of its account cannot be shown. Try again in a moment.";
const wordGridHere = (w) => `<ol class="word-grid">${w.map((x, i) => `<li><small>${i + 1}</small>${esc(x)}</li>`).join("")}</ol>`;
const shuffleHere = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
PAGES.backup = () => {
  const o = S.opt || {}, w = o.words;
  if (w === undefined) return `<div class="glass card"><div class="empty">Loading …</div></div>`;
  if (!w) return `<div class="glass card"><h2>Backup</h2><div class="row"><div class="tile warn">${ic("lock")}</div><div class="t"><b>No words right now</b><small>${NO_BACKUP_HERE}</small></div></div></div>`;
  if (o.quiz) {
    const q = o.quiz[o.qi];
    return `<div class="glass card"><h2>Check your paper</h2><p class="quiz-ask">Which is word <b>#${q.pos + 1}</b>?</p>
      <div class="chips full quiz">${q.choices.map((c) => `<button class="chip" data-pick="${esc(c)}">${esc(c)}</button>`).join("")}</div>
      <div class="quiz-dots">${o.quiz.map((_, i) => `<span class="${i < o.qi ? "done" : i === o.qi ? "now" : ""}"></span>`).join("")}</div></div>
      <div class="center"><button class="chip" id="b-again">${ic("eye")} Show the words again</button></div>`;
  }
  const n = w.length;
  return `<div class="glass card"><h2>Your ${n} words</h2>
    ${o.shown ? wordGridHere(w) : `<button class="row words-hidden" id="b-show"><div class="tile">${ic("eye")}</div><div class="t"><b>Show the ${n} words</b><small>Make sure nobody is watching your screen</small></div></button>`}
    <div class="note">${ic("lock")}<span><b>Write them on paper, in this order.</b> They are the key to the account of ${deviceWord()}: with them it comes back on any BYTE device, with its BYTE and its names. Whoever has the words owns the account. Never type them into a website or send them to anyone.</span></div></div>
    ${o.shown ? `<div class="center"><button class="round large" id="b-wrote" aria-label="I wrote them down">${ic("check")}</button><p>I wrote them down</p></div>` : ""}`;
};
AFTER.backup = async () => {
  const o = S.opt;
  if (o.words === undefined) { const r = await MeshNode.words(); if (S.page !== "backup") return; o.words = r && Array.isArray(r.words) && r.words.length ? r.words : null; return draw(); }
  const b = $("#b-show"); if (b) b.onclick = () => { o.shown = true; draw(); };
  const again = $("#b-again"); if (again) again.onclick = () => { o.quiz = null; o.shown = true; draw(); };
  const wrote = $("#b-wrote"); if (wrote) wrote.onclick = () => {
    const w = o.words, pos = shuffleHere([...Array(w.length).keys()]).slice(0, 3).sort((a, c) => a - c);
    o.quiz = pos.map((p) => ({ pos: p, choices: shuffleHere([w[p], ...shuffleHere([...new Set(w.filter((x) => x !== w[p]))]).slice(0, 5)]) }));
    o.qi = 0; draw();
  };
  document.querySelectorAll("[data-pick]").forEach((btn) => (btn.onclick = () => {
    const q = o.quiz[o.qi];
    if (btn.dataset.pick !== o.words[q.pos]) { btn.classList.add("wrong"); return toast(`Not word #${q.pos + 1}. Look at your paper`); }
    if (o.qi + 1 < o.quiz.length) { o.qi += 1; return draw(); }
    o.quiz = null; o.shown = false; toast("Your paper is right. Keep it safe"); draw();
  }));
};
PAGES.restore = () => {
  const o = S.opt || {};
  if (o.wait) return `<div class="glass card"><h2>Restoring …</h2><div class="row"><div class="tile">${ic("load", "i spin")}</div><div class="t"><b>The node starts again with the restored account</b><small>Account ${esc(o.wait.slice(0, 6) + "…" + o.wait.slice(-4))}. This takes a few seconds.</small></div></div></div>`;
  return `<div class="glass card"><h2>Restore an account</h2>
    <textarea id="r-words" class="field words-field" rows="4" placeholder="Type or paste its 12 or 24 words" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Words">${esc(o.text || "")}</textarea>
    <div class="row" id="r-state"><div class="tile quiet">${ic("key")}</div><div class="t"><b>0 of 12 words</b><small>Separate them with spaces</small></div></div></div>
    <div class="glass card"><div class="note">${ic("lock")}<span><b>This replaces the account of ${deviceWord()}.</b> Its BYTE and names stay with the old account: write down <a href="#" data-go-backup>its words</a> first, or they are gone. Chats and contacts stay on this device.</span></div></div>
    <div class="center"><button class="round large" id="r-go" style="opacity:.45" aria-label="Restore">${ic("check")}</button><p>Restore</p></div>`;
};
AFTER.restore = () => {
  const o = S.opt;
  const gb = $("[data-go-backup]"); if (gb) gb.onclick = (e) => { e.preventDefault(); go("backup"); };
  const ta = $("#r-words"), st = $("#r-state"), go_ = $("#r-go");
  if (!ta) {
    if (o.wait && !o.poll) {   // the node is away for a moment: back when /info names the restored account
      o.poll = setInterval(async () => { const i = await meshRaw("/info").catch(() => null); if (S.page !== "restore" || !S.opt.wait) return clearInterval(o.poll); if (i && i.account === o.wait) { clearInterval(o.poll); toast("Account restored"); S.opt = {}; go("home", { noHistory: true }); } }, 1500);
    }
    return;
  }
  let ok = null, seq = 0, busy = false;
  const paint = (good, title, sub) => { st.innerHTML = `<div class="tile ${good ? "" : "quiet"}">${ic(good ? "check" : "key")}</div><div class="t"><b>${esc(title)}</b><small>${esc(sub)}</small></div>`; go_.style.opacity = good ? 1 : .45; };
  const test = async () => {
    o.text = ta.value; const n = ta.value.toLowerCase().split(/[^a-z]+/).filter(Boolean).length, want = n > 12 ? 24 : 12; ok = null;
    if (n !== 12 && n !== 24) return paint(false, `${n} of ${want} words`, "12 words of a computer account, or the 24 words of a phone");
    const my = ++seq, r = await MeshNode.restore({ words: ta.value });
    if (my !== seq) return;
    if (!r || !r.ok) return paint(false, (r && r.text) || "Could not check the words", "Check the order and each word");
    if (r.same) return paint(false, "This account is already here", "Nothing to restore");
    ok = r; paint(true, `${r.count} words fit`, "Account " + r.account.slice(0, 6) + "…" + r.account.slice(-4));
  };
  ta.oninput = test; if (ta.value) test();
  go_.onclick = async () => {
    if (!ok) return toast("Type all the words first");
    if (busy) return; busy = true;
    const r = await MeshNode.restore({ words: ta.value, confirm: true });
    busy = false;
    if (!r || !r.ok || !r.restored) return toast((r && r.text) || "Could not restore");
    ta.value = ""; o.text = ""; o.wait = r.account; draw();
  };
};

// --- Chat: end-to-end, anonymous, offline from device to device, store and forward on the way ---
// The chat list is the tab Chat (ui/chatui.js, PAGES.contacts; «chat» is an alias there), adding a contact is
// PAGES.addcontact (ui/contacts.js + ui/mychat.js: invitation, @name, code). The older pages «chat» (list with
// «Read a letter from e-mail»), «contact» (QR with the address) and «chatsend» (amount chips) left the bundle with
// task 909d (T15): no entry led to them any more, Send BYTE is the sheet of ui/sendbyte.js.

PAGES.conversation = () => {
  const k = S.chats[S.opt.adr] || { messages: [] };
  return `<div id="messages" style="display:flex;flex-direction:column;gap:8px;padding-bottom:84px">
    <div class="pill" style="align-self:center;margin:4px 0 8px">${ic("lock", "i")}Encrypted, nobody on the way can read along</div>
    ${k.messages.map((m) => bubble(m)).join("") || `<div class="empty">Write the first message.</div>`}</div>
  <div class="glass" style="position:fixed;left:50%;transform:translateX(-50%);width:min(calc(100% - 28px),452px);bottom:calc(84px + var(--sab));display:flex;gap:8px;align-items:center;padding:7px;border-radius:99px;z-index:6">
    <button class="round glassy" style="width:42px;height:42px" id="c-share-file" aria-label="Share a file">${ic(I.fl_share ? "fl_share" : "image")}</button>
    <button class="round glassy" style="width:42px;height:42px" id="c-balance" aria-label="Send balance">${ic("coin")}</button>
    <button class="round glassy" style="width:42px;height:42px" id="c-mail" aria-label="Send by e-mail">${ic("share")}</button>
    <input id="c-text" placeholder="Message" autocomplete="off" style="flex:1;min-width:0;background:transparent;border:0;outline:0;color:var(--text);font:inherit;font-size:15px">
    <button class="round" style="width:42px;height:42px" id="c-go" aria-label="Send">${ic("send")}</button>
    <input type="file" id="c-file" hidden></div>`;
};
function bubble(m) {
  const st = m.me ? (m.delivered ? ic("check", "i") + " delivered" : ic("clock", "i") + " on its way") : when(m.time) + (m.verified ? " · " + ic("check", "i") + " sender checked" : "");
  const content = m.image ? `<img src="${m.image}" style="max-width:220px;border-radius:14px;display:block">` : m.amount ? `<b class="number" style="font-size:22px" title="${esc(fmtExact(m.amount))}">${m.me ? "−" : "+"}${fmtShort(m.amount, 14)}</b>${window.PayState ? `<div style="margin-top:4px">${PayState.badge(m.state)}</div>` : ""}` : esc(m.text);
  // long words, keys and links wrap inside the bubble instead of running out of it (owner 15.12. 18:36, «BPPPPPP» on the Laptop)
  return `<div style="align-self:${m.me ? "flex-end" : "flex-start"};max-width:78%;min-width:0"><div class="${m.me ? "" : "glass"}" style="padding:10px 14px;border-radius:22px;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word;${m.me ? "border-bottom-right-radius:8px;color:#fff;background:linear-gradient(140deg,var(--vaf),var(--vbf));box-shadow:0 6px 14px color-mix(in srgb,var(--main) 30%,transparent)" : "border-bottom-left-radius:8px"}">${content}</div><small style="display:flex;gap:4px;align-items:center;justify-content:${m.me ? "flex-end" : "flex-start"};color:var(--text3);font-size:11px;margin-top:3px">${st.replace('class="i"', 'class="i" style="width:12px;height:12px"')}</small></div>`;
}
AFTER.conversation = () => {
  const adr = S.opt.adr; const k = S.chats[adr];
  const n = $("#messages"); $("#content").scrollTo({ top: 1e9, behavior: "instant" });
  const post = async (m) => {
    Object.assign(m, { me: true, time: now(), seq: Date.now() });
    k.messages.push(m); k.last = m.time; save(); draw();
    const r = await Chat.send(adr, m);
    if (r && r.id) m.bid = r.id;
    if (r && r.delivered) m.delivered = true;
    save(); if (S.page === "conversation") draw();
  };
  $("#c-go").onclick = () => { const t = $("#c-text").value.trim(); if (t) post({ text: t }); };
  $("#c-text").onkeydown = (e) => { if (e.key === "Enter") $("#c-go").click(); };
  // files are never sent, the contact gets them: «Share file» shares it with this contact only (ui/files.js, owner 12.12.2026)
  $("#c-share-file").onclick = () => (window.FL ? FL.pick(k) : toast("This device cannot share files yet"));
  // the real Send sheet (it sent nothing before, task eedf); a contact without a device address: SendByte says so (task 909d)
  $("#c-balance").onclick = () => (window.SendByte ? SendByte.open({ name: S.opt.name || k.name, node: k.node, adr }) : toast("Send BYTE from the contact's head"));
  $("#c-mail").onclick = () => go("mailletter", { adr, name: S.opt.name });
  void n;
};
// Letters by e-mail: an extra free route next to phone to phone. The text block is sealed for the recipient (nobody reading the mail can read it) and the
// receiver checks the sender. Messages that have not arrived directly and receipts for letters you read wait in the outbox; "Send by e-mail" packs them.
PAGES.mailletter = () => {
  const adr = S.opt.adr, name = S.opt.name || "this contact";
  return `${adr ? `<div class="glass card"><h2>Send to ${esc(name)} by e-mail</h2>
    <p>Packs every letter that is still waiting for ${esc(name)} (messages and receipts) into one text block. Send it with any e-mail; only ${esc(name)} can open it.</p>
    <textarea id="ml-out" readonly rows="4" style="width:100%;box-sizing:border-box" placeholder="Nothing is waiting for this contact."></textarea>
    <div class="chips" style="margin-top:8px"><button class="chip on" id="ml-copy">Copy</button><button class="chip" id="ml-mail">Open e-mail</button><button class="chip" id="ml-file">Save as file</button></div></div>` : ""}
  <div class="glass card"><h2>Read a letter</h2>
    <p>Paste the text block from the e-mail, or load the attached file. The app opens your letters, checks the sender and shows the messages.</p>
    <textarea id="ml-in" rows="4" style="width:100%;box-sizing:border-box" placeholder="BYTE-LETTER-1:…"></textarea>
    <div class="chips" style="margin-top:8px"><button class="chip on" id="ml-read">Read</button><button class="chip" id="ml-load">Load file</button></div><input type="file" id="ml-pick" hidden></div>`;
};
AFTER.mailletter = async () => {
  const adr = S.opt.adr;
  if (adr) {
    const r = await Chat.mail("export", { to: adr }); const out = $("#ml-out");
    const text = r && r.text || ""; if (out) out.value = text;
    $("#ml-copy").onclick = async () => { if (!text) return toast("Nothing is waiting"); try { await navigator.clipboard.writeText(text); toast("Copied"); } catch (e) { out.select(); toast("Select and copy"); } };
    $("#ml-mail").onclick = () => { if (!text) return toast("Nothing is waiting"); if (text.length > 1800) { toast("Long letter: copy it or save the file and attach it"); return; } location.href = "mailto:?subject=" + encodeURIComponent("BYTE letter") + "&body=" + encodeURIComponent(text); };
    $("#ml-file").onclick = () => { if (!text) return toast("Nothing is waiting"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" })); a.download = "letter.byteletter"; a.click(); };
  }
  const read = async (t) => {
    const r = await Chat.mail("import", { text: t });
    if (!r) return toast("This device cannot read letters from e-mail yet");
    if (!r.ok) return toast(r.text || "This is not a BYTE letter");
    await Chat.collect(); toast(r.new ? r.new + " new message" + (r.new > 1 ? "s" : "") : r.for_me ? "Nothing new (already read)" : "Kept to pass on, none is for you");
    go("contacts");
  };
  $("#ml-read").onclick = () => read($("#ml-in").value);
  $("#ml-load").onclick = () => $("#ml-pick").click();
  $("#ml-pick").onchange = async (e) => { const f = e.target.files[0]; if (f) read(await f.text()); };
};
// Chat transport: node or shell (/chat/*); without a route the message stays "on its way" and goes out at the next contact.
const Chat = {
  async nearby() {
    try {
      if (Core.hostKind() === "android" && window.BYTEHost.chatNearby) return JSON.parse(window.BYTEHost.chatNearby());
      if (Core.hostKind() === "shell") { const r = await fetch("/host/chat/nearby", { cache: "no-store" }); if (r.ok) return r.json(); }
    } catch (e) { /* no chat service */ }
    return null;
  },
  async send(to, m) {
    try {
      if (Core.hostKind() === "android" && window.BYTEHost.chatSend) return JSON.parse(window.BYTEHost.chatSend(to, JSON.stringify(m)));
      const r = await fetch((Core.hostKind() === "shell" ? "/host" : "http://127.0.0.1:8470") + "/chat/send", { method: "POST", body: JSON.stringify({ to, m }) });
      if (r.ok) return r.json();
    } catch (e) { /* no route: stays on its way */ }
    return { delivered: false };
  },
  // Letters by e-mail: waiting letters of one contact as a text block / read a pasted or loaded block (desktop app; other builds: not yet)
  async mail(path, body) {
    try { if (Core.hostKind() !== "shell") return null; const r = await fetch("/host/chat/" + path, { method: "POST", body: JSON.stringify(body) }); return r.ok ? r.json() : null; } catch (e) { return null; }
  },
  async state() {
    try {
      if (Core.hostKind() === "android" && window.BYTEHost.chatState) return JSON.parse(window.BYTEHost.chatState()).delivered || [];
      if (Core.hostKind() === "shell") { const r = await fetch("/host/chat/state", { cache: "no-store" }); if (r.ok) return (await r.json()).delivered || []; }
    } catch (e) { /* quiet */ }
    return [];
  },
  async collect() {
    try {
      let l;
      if (Core.hostKind() === "android" && window.BYTEHost.chatInbox) l = JSON.parse(window.BYTEHost.chatInbox());
      else { const r = await fetch((Core.hostKind() === "shell" ? "/host" : "http://127.0.0.1:8470") + "/chat/inbox", { cache: "no-store" }); if (!r.ok) return; l = await r.json(); }
      let fresh = false;
      for (const x of l || []) {
        if (window.NrApp && await NrApp.incoming(x)) continue;   // contact reconciliation through phone numbers (numbers.js), no chat text
        const k = S.chats[x.from] || (S.chats[x.from] = { adr: x.from, name: x.name || "Unknown", node: x.node || "", messages: [] });
        if (x.node && !k.node) k.node = x.node;
        if (k.messages.some((m) => m.id && m.id === x.id)) continue;
        k.messages.push(Object.assign({ me: false }, x.m, { id: x.id, time: x.time || now(), verified: x.verified })); k.last = now(); fresh = true;
      }
      const st = await Chat.state();
      for (const k of Object.values(S.chats)) for (const m of k.messages) if (m.me && !m.delivered && m.bid && st.includes(m.bid)) { m.delivered = true; fresh = true; }
      if (fresh) { save(); if (["chat", "conversation"].includes(S.page)) draw(); else toast("New message"); }
    } catch (e) { /* quiet */ }
  },
};

// --- Start ---------------------------------------------------------------------------------------
// One round at a time, all questions at once: before, six questions waited for each other (6.2 s per round on the PC,
// three of them for a core that does not run) and a new round started every 3 s on top of the unfinished one.
async function refresh() {
  if (refresh.busy) return refresh.busy;
  refresh.busy = (async () => {
    const core = (async () => {   // the core first answers status: Core.preview (demo) decides what nearby/account answer
      const st = await Core.status();
      const [nb, acc] = await Promise.all([Core.nearby(), Core.account()]);
      return [st, nb, acc];
    })();
    // the Core Wallet has no chat (a service of the app on top, ui/flavor.js): it never asks the shell for chat neighbours
    const chatNearby = typeof FLV !== "undefined" && FLV.isCore() ? Promise.resolve([]) : Chat.nearby();
    [[S.state, S.nearby, S.account], S.chatNearby, S.mesh, S.nodeInfo] = await Promise.all([core, chatNearby, MeshNode.status(), NodeRun.info()]);
    try { await probeInternet(); } catch (e) { /* a failed probe must never stop the refresh */ }
    refreshData();
  })();
  try { await refresh.busy; } finally { refresh.busy = null; }
}
function refreshData() {
  if (S.mesh) {   // node reports payments as "sent" / "received" events: they become the entries of History and Wallet
    // every payment carries its class from the node (owner 14.12. 18:14): «secure» or «offline» (an offline payment, unconfirmed)
    const pay = (S.mesh.events || []).filter((e) => (e.type === "sent" || e.type === "received" || e.type === "pending") && e.amount).map((e) => (e.type === "sent"
      ? { type: "out", time: e.t, amount: e.amount, to: ((e.text || "").match(/ to (.+?) via /) || [])[1] || "a device", waiting: e.state === "offline", state: e.state, rid: e.rid, cert: e.cert }
      : { type: "in", time: e.t, amount: e.amount, from: "a device", chip: false, state: e.state || (e.type === "pending" ? "offline" : undefined), rid: e.rid, cert: e.cert }));
    // balance = secure money only; offline payments (not confirmed yet) stay apart in `pending` and are never spendable
    S.state = { name: S.mesh.name, balance: S.mesh.balance || 0, online: !!S.mesh.online, events: pay, waiting: [],
      pending: S.mesh.pending_in || { total: 0, items: [] }, paymentsOut: S.mesh.payments_out || [] };
    S.nearby = []; S.account = null; S.sourceMesh = true;
    if (typeof EARN !== "undefined") EARN.note(S.mesh);   // a line per day for Earn «7 days» (ui/home.js)
  } else S.sourceMesh = false;
}
window.__fingerprintReply = null;
async function start() {
  applyDesign(); buildNav();
  // draw at once, data follows (a slow node must not hold the app up)
  const target = new URLSearchParams(location.search).get("page") || location.hash.slice(1);
  S.page = !S.settings.setUp && !target ? "setup" : (target || "home");
  draw();
  S.device = await Core.deviceInfo();
  await refresh();
  draw();
  // every 3 s after the end of the previous round (never two at once); a hidden app (minimized, screen off) asks only every
  // 30 s, but the cellular rule runs every round: a phone that falls back to mobile data in the pocket stops relaying at once
  let hiddenRounds = 0;
  const round = async () => {
    try {
      if (!document.hidden || ++hiddenRounds % 10 === 0) {
        await refresh(); if (!(typeof FLV !== "undefined" && FLV.isCore())) Chat.collect();
        if (!document.hidden) { hiddenRounds = 0; if (["home", "relay", "earn", "start", "history", "receive"].includes(S.page)) draw(true); else header(); }   // earn: the Relay, Earnings and Staking segments (five tabs)
      }
      await cellularRules();
    } finally { setTimeout(round, typeof Power !== "undefined" ? Power.interval(3000) : 3000); }   // 10 s while saving or resting (task 5194)
  };
  setTimeout(round, 3000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh().then(() => header()); });
}
window.addEventListener("DOMContentLoaded", start);
// the desktop shell opens the page with the session token in the address (?t=…, it becomes the HttpOnly cookie): the
// token leaves the address at once, so no script, history or log reads it later (security audit 6373)
window.addEventListener("DOMContentLoaded", () => {
  try {
    const q = new URLSearchParams(location.search);
    if (q.has("t")) { q.delete("t"); history.replaceState(null, "", location.pathname + (q.toString() ? "?" + q : "") + location.hash); }
  } catch (e) { /* no history API */ }
});
