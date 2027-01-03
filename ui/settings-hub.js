// BYTE app · Settings: a short first screen (profile card + a few groups), one sub page per group.
// Loaded right after app.js. Every module adds its own card or row to a group with Hub.add(group, order, html, bind),
// the hub draws the pages: settings (overview) and set_connection, set_devices, set_appearance, set_account,
// set_privacy, set_updates, set_advanced. Back goes one level up (S.back), a sub page keeps its scroll position when redrawn.
// No page set_sound any more (task 909d, T26): the sound band sits in Ways to connect (its sheet); a title without a page
// fell back to the wallet.
"use strict";

const Hub = {
  parts: {},
  // group: id of the group · order: small first · html(): string · bind(): optional, runs after the page is drawn
  add(group, order, html, bind) { (this.parts[group] = this.parts[group] || []).push({ order, html, bind }); },
  list(group) { return (this.parts[group] || []).slice().sort((a, b) => a.order - b.order); },
  isSettings() { return S.page === "settings" || /^set_/.test(S.page); },
  expert() { return !!S.settings.expert; },
  row(icn, title, small, attr, right) {
    return `<div class="row hub-row" ${attr}><div class="tile quiet">${ic(icn)}</div><div class="t"><b>${title}</b>${small ? `<small>${small}</small>` : ""}</div>${right === undefined ? ic("arrow") : right}</div>`;
  },
  card(inner) { return `<div class="glass card hub-card">${inner}</div>`; },
  sw(id, on, label) { return `<button class="switch ${on ? "on" : ""}" id="${id}" aria-label="${label}"></button>`; },
};

Object.assign(TITLES, { set_connection: "Ways to connect", set_devices: "Linked devices", set_appearance: "Appearance", set_account: "Profile & names", set_privacy: "Privacy", set_updates: "Updates", set_advanced: "Advanced" });

function nodeText() {
  const i = S.nodeInfo, on = S.settings.runAsNode !== false;
  if (!on) return "Off. This device is not part of the network.";
  if (i && i.running) return i.own ? "On. This app started the node, so the Explorer shows real numbers." : "On. A node is already running here and is used.";
  return !i || i.supported === false ? "On, but this device cannot start the node from the app yet (Android and Linux builds come later)." : "On. The node starts with the app.";
}

// ---- Groups of the overview: id, icon, title, one line of status ----
const HUB_GROUPS = [
  // 0.51: one plain line each; internet over BYTE and relaying are on Home, not here
  ["connection", "router", "Ways to connect", () => {
    const w = typeof Ways !== "undefined" && Ways.z;
    const on = w && w.paths ? w.paths.filter((p) => p.allowed && p.present !== false) : [];
    const names = on.map((p) => (typeof CNX !== "undefined" && CNX.WAY_TITLE[p.id]) || p.title || p.id).filter((x, i, a) => a.indexOf(x) === i);
    const clock = typeof Connection !== "undefined" && Connection.clockOff() ? " · check this device's clock" : "";   // node status.clock (task 909d)
    return (names.length ? `${names.slice(0, 3).join(", ")}${names.length > 3 ? ` +${names.length - 3}` : ""} · on` : "Wi-Fi, Bluetooth, hotspot, cable …") + clock;
  }],
  ["devices", "laptop", "Linked devices", () => "Your chats and contacts on all your devices"],
  // Apps on the core (ui/apps.js, byte-mesh docs/CORE-API.md): what the owner allowed, who asks
  ["apps", "apps", "Apps", () => (typeof APPS !== "undefined" ? APPS.line() : "Apps that use this device's core")],
  ["account", "person", "Profile & names", () => "Names, backup, restore"],   // not on the overview since 0.24: its rows sit on My profile (task 9158)
  ["appearance", "image", "Appearance", () => ({ system: "Light / dark: automatic", dark: "Dark", light: "Light" }[S.settings.design || "system"] || "Design and motion")],
  ["privacy", "shield", "Privacy", () => S.settings.anonymous ? "Anonymous mode is on" : "Anonymous mode, search, statistics"],
  // 0.169 (task 8e40): the same words as the card: a new trusted version, or up to date; no «whom you follow» on the overview
  ["updates", "load", "Updates", () => (typeof UP !== "undefined" && UP.s && UP.offer() ? `New version ${UP.s.latest_name || ""} available · tap to install` : typeof UP !== "undefined" && UP.s && UP.s.app_name ? `Version ${UP.s.app_name} · up to date` : window.BYTE_BUILD && window.BYTE_BUILD.version ? `Version ${window.BYTE_BUILD.version}` : "Install new versions")],
  ["advanced", "settings", "Advanced", () => (S.settings.expert ? "Expert mode is on" : "Expert mode, technical details")],
];
const hubGroup = (id) => HUB_GROUPS.find((g) => g[0] === id);

PAGES.settings = () => {
  const pr = (window.Profiles && Profiles.active()) || { id: "main", name: "Me", icon: "person" };
  const ico = I[pr.icon] ? pr.icon : "person";
  // the Core Wallet (ui/flavor.js) shows its groups only: no names, no chat prices; Apps sits with the devices
  const rows = (ids) => { ids = FLV.groups(ids); return ids.length ? Hub.card(ids.map((id) => { const g = hubGroup(id); return Hub.row(g[1], g[2], g[3](), `data-push="${id === "devices" && !FLV.isCore() && PAGES.owndevices ? "owndevices" : `set_${id}`}" style="cursor:pointer"`); }).join("")) : ""; };
  const apps = FLV.isCore() || (typeof APPS !== "undefined" && APPS.owner()) ? ["apps"] : [];   // the owner's interface only (an app on the core cannot see the list)
  // My profile left this page (owner 1.1.2027 19:56: «Me and Publish in Settings = the wrong place»): the round picture at the
  // top right of every main page opens it; the Core Wallet (no profile page) keeps the card
  const meCard = FLV.isCore() || !PAGES.myprofile ? `<div class="glass card hub-profile" data-go-me="1" style="cursor:pointer"><div class="tile hub-avatar">${ic(ico)}</div><div class="t"><b>${esc(pr.name)}</b><small>${FLV.meLine()}</small></div>${ic("arrow")}</div>` : "";
  return `${meCard}
  ${window.Profiles && Profiles.rowHtml && Profiles.rowHtml() ? Hub.card(Profiles.rowHtml()) : ""}
  ${rows(["connection", "devices", ...apps])}${rows(["privacy", "appearance"])}${rows(["updates", "advanced"])}`;
};
AFTER.settings = () => {
  document.querySelectorAll("[data-go-me]").forEach((x) => (x.onclick = () => go(PAGES.myprofile && !FLV.isCore() ? "myprofile" : "set_account")));
  document.querySelectorAll("[data-profile-sheet]").forEach((x) => (x.onclick = () => Profiles.open(x)));   // 0.117: the profile switcher lives here, not in a head
};

// One sub page per group: the parts of the modules, in their order
HUB_GROUPS.forEach(([id]) => {
  PAGES["set_" + id] = () => Hub.list(id).map((p) => p.html()).filter(Boolean).join("") || `<div class="glass card"><div class="empty">Nothing to set here yet.</div></div>`;
  AFTER["set_" + id] = () => Hub.list(id).forEach((p) => p.bind && p.bind());
});
// an old deep link «set_sound» (0.24-0.105) lands on Ways to connect, where the sound band sits (its sheet); without a page
// the key fell back to the wallet (task 909d, T26)
PAGES.set_sound = (...a) => PAGES.set_connection(...a); AFTER.set_sound = (...a) => AFTER.set_connection(...a); TITLES.set_sound = TITLES.set_connection;

// ---- Connection: status + repair, ways to connect, node, earning, cellular ----
Hub.add("advanced", 32, () => (!Hub.expert() ? "" : Hub.card(`<div class="row"><div class="tile quiet">${ic("share")}</div><div class="t"><b>Run as node</b><small>${nodeText()}</small></div>${Hub.sw("s-node", S.settings.runAsNode !== false, "Run as node")}</div>`)), () => {
  const b = $("#s-node");
  if (b) b.onclick = async () => { const on = !(S.settings.runAsNode !== false); S.settings.runAsNode = on; save(); S.nodeInfo = await NodeRun.set(on); S.mesh = await MeshNode.status(); draw(); };
});
Hub.add("advanced", 33, () => (Hub.expert() ? Hub.card(Hub.row("phone", "Cellular allowed in", cellularText(), `data-go-cell="1" style="cursor:pointer"`)) : ""),
  () => document.querySelectorAll("[data-go-cell]").forEach((b) => (b.onclick = () => go("cellular"))));

// ---- Profile & names: names, backup, restore, calls ----
Hub.add("account", 10, () => Hub.card(
  (FLV.isCore() ? "" : Hub.row("star", "My names", "One name for contacts and your web site", `data-go-names="1" style="cursor:pointer"`)) +   // names are a service of the app, not of the core
  // the desktop shell keeps 12 words per profile (ui/profiles.js); everywhere else the node hands the 24 words of the account (ui/app.js)
  Hub.row("lock", "Backup", hostKind() === "shell" ? "12 words for your account" : "24 words for your account", `data-push="backup" style="cursor:pointer"`) +
  Hub.row("load", "Restore", hostKind() === "shell" ? "Bring the account back on this device" : "Bring an account back with its words", `data-push="restore" style="cursor:pointer"`)),
  () => document.querySelectorAll("[data-go-names]").forEach((b) => (b.onclick = () => { if (typeof NM !== "undefined") NM.info = null; go("names"); })));

// ---- Appearance: light/dark, calm motion, designs ----
Hub.add("appearance", 10, () => {
  const e = S.settings;
  return Hub.card(`<div class="row hub-stack"><div class="t"><b>Light / Dark</b></div><div class="chips">${[["system", "Auto"], ["dark", "Dark"], ["light", "Light"]].map(([k, n]) => `<button class="chip ${(e.design || "system") === k ? "on" : ""}" data-design="${k}">${n}</button>`).join("")}</div></div>
    <div class="row"><div class="t"><b>Calm motion</b><small>Fewer moving things</small></div>${Hub.sw("s-calm", !!e.calm, "Calm motion")}</div>
    <div class="row"><div class="t"><b>Flat view</b><small>${LITE.on() ? "No shadows, no fading: faster on a weak phone" + (LITE.oldEngine ? " · on by itself, this phone's browser engine is old" : "") : "Shadows and motion as designed"}</small></div>${Hub.sw("s-lite", LITE.on(), "Flat view")}</div>`);
}, () => {
  document.querySelectorAll("[data-design]").forEach((b) => (b.onclick = () => { S.settings.design = b.dataset.design; save(); applyDesign(); draw(); }));
  const c = $("#s-calm"); if (c) c.onclick = () => { S.settings.calm = !S.settings.calm; save(); applyDesign(); draw(); };
  const l = $("#s-lite"); if (l) l.onclick = () => { LITE.set(!LITE.on()); draw(); };   // task 5ba4: the lite view as the owner's choice (core.js LITE)
});
Hub.add("appearance", 20, () => Hub.card(`<h2>Design</h2><div class="ci-choice">${CI_VARIANTS.map(([k, n, z]) => `<button class="ci-tile ${(S.settings.ci || "network") === k ? "on" : ""}" data-ci="${k}" aria-label="Design ${n}"><img src="images/preview-${k}.png" alt="">${n}<small>${z}</small></button>`).join("")}</div>`),
  () => document.querySelectorAll(".ci-tile[data-ci]").forEach((b) => (b.onclick = () => { S.settings.ci = b.dataset.ci; save(); applyDesign(); buildNav(); draw(); })));

// ---- Privacy: anonymous mode first, internet results (finder.js adds it), statistics, encryption ----
Hub.add("privacy", 5, () => !Hub.expert() ? "" : Hub.card(`<div class="row"><div class="tile quiet">${ic("shield")}</div><div class="t"><b>Anonymous mode</b><small>${S.settings.anonymous ? "On. Pages only load through another BYTE node, never over your own connection." : "Off. Pages may load over your own connection."}</small></div>${Hub.sw("s-anon", !!S.settings.anonymous, "Anonymous mode")}</div>`),
  () => { const b = $("#s-anon"); if (b) b.onclick = () => { S.settings.anonymous = !S.settings.anonymous; save(); draw(); }; });
Hub.add("privacy", 20, () => !Hub.expert() ? "" : Hub.card(`<div class="row"><div class="t"><b>Anonymous statistics</b><small>Help improve BYTE, no personal data</small></div>${Hub.sw("s-stats", !!S.settings.stats, "Statistics")}</div>
  <div class="row"><div class="tile quiet">${ic("lock")}</div><div class="t"><b>Encrypted and anonymous</b><small>Always on. Devices that relay only see where it goes, never the content.</small></div></div>`),
  () => { const b = $("#s-stats"); if (b) b.onclick = () => { S.settings.stats = !S.settings.stats; save(); draw(); }; });

// ---- Advanced: expert mode first, then the technical parts ----
Hub.add("advanced", 10, () => Hub.card(`<div class="row"><div class="tile quiet">${ic("settings")}</div><div class="t"><b>Expert mode</b><small>Countries, percent sliders and network details</small></div>${Hub.sw("s-expert", Hub.expert(), "Expert mode")}</div>`),
  () => { const b = $("#s-expert"); if (b) b.onclick = () => { S.settings.expert = !S.settings.expert; save(); draw(); }; });
Hub.add("advanced", 20, () => {
  if (!Hub.expert()) return "";
  const e = S.settings;
  return Hub.card(`<h2>Routes</h2><div class="row" style="flex-wrap:wrap"><div class="t" style="flex-basis:100%"><b>Route</b></div><div class="chips">${Object.entries(PROFILES).map(([k, p]) => `<button class="chip ${e.profile === k ? "on" : ""}" data-profile="${k}">${p.name}</button>`).join("")}</div></div>
    ${Object.entries({ send: "Send", chat: "Chat", browse: "Browse" }).map(([b, n]) => `<div class="row" style="flex-wrap:wrap"><div class="t" style="flex-basis:100%"><small>${n}</small></div><div class="chips">${Object.entries(ROUTES).map(([w, wn]) => `<button class="chip ${e.routes[b].includes(w) ? "on" : ""}" data-route="${b}:${w}">${wn}</button>`).join("")}</div></div>`).join("")}`);
}, () => {
  document.querySelectorAll("[data-profile]").forEach((z) => (z.onclick = () => { S.settings.profile = z.dataset.profile; save(); draw(); }));
  document.querySelectorAll("[data-route]").forEach((b) => (b.onclick = () => {
    const [area, w] = b.dataset.route.split(":"); const l = S.settings.routes[area];
    S.settings.routes[area] = l.includes(w) ? l.filter((x) => x !== w) : l.concat([w]); save(); draw();
  }));
});
Hub.add("advanced", 34, () => (Hub.expert() ? Hub.card(Hub.row("phone", "Calls for BYTE", callText(), `data-push="calls" style="cursor:pointer"`)) : ""));
// Developer: Chrome DevTools on the Android WebView (security audit 6373 G6, task 3812). Until then a release build opened
// it whenever USB debugging was on; now only this switch does (a debuggable build is always open). The shell keeps the value
// too (MainActivity.setWebDebug), so it holds at the next start before the page has loaded.
const WebDebug = {
  on() { return !!S.settings.webdebug; },
  apply() { if (hostKind() === "android" && window.BYTEHost && typeof window.BYTEHost.setWebDebug === "function") { try { window.BYTEHost.setWebDebug(this.on()); } catch (e) { /* older shell */ } } },
};
Hub.add("advanced", 36, () => (Hub.expert() && hostKind() === "android" ? Hub.card(`<div class="row"><div class="tile quiet">${ic("settings")}</div><div class="t"><b>Developer: WebView debugging</b><small>${WebDebug.on() ? "On. A computer connected over USB debugging can look into and control this app." : "Off. Nobody can look into this app over USB debugging."}</small></div>${Hub.sw("s-webdebug", WebDebug.on(), "WebView debugging")}</div>`) : ""),
  () => { const b = $("#s-webdebug"); if (b) b.onclick = () => { S.settings.webdebug = !WebDebug.on(); save(); WebDebug.apply(); draw(); }; });
if (typeof document !== "undefined" && document.addEventListener) document.addEventListener("DOMContentLoaded", () => WebDebug.apply());
// the chip line reads the node's place like the Relay page (ui/place.js): the PC's TPM is a verified place while
// `S.device.chip` (the shell's one-shot attestation) stays empty, so it said «none» under «Verified device · TPM» (task 4c8f, P2)
function chipLine() {
  const p = (S.mesh && S.mesh.place) || null;
  if (p && p.own_place) return p.kind === "tpm" ? "TPM 2.0 of this computer · verified place" : p.kind === "lab" ? "lab place · verified" : `${p.level === "strongbox" ? "StrongBox" : "security chip"} of this phone · verified place`;
  if (hasSecurityChip()) return "present";
  if (p && p.have) return `present · not verified${p.why && typeof plainWhy === "function" ? ": " + plainWhy(p.why) : ""}`;
  return "none";
}
Hub.add("advanced", 30, () => {
  if (!Hub.expert()) return "";
  return Hub.card(`<h2>This device</h2><div class="row"><div class="t"><b>Security chip</b><small>${esc(chipLine())}</small></div></div>
    <div class="row"><div class="t"><b>Device</b><small>${esc((S.device || {}).platform || "")} · ${Core.preview ? "Demo (sample values)" : S.mesh ? "node \"" + esc(S.mesh.name || "") + "\" running" : !Core.connected ? "no node running" : "connected as \"" + esc((S.state || {}).name) + "\""}</small></div></div>`);
});
