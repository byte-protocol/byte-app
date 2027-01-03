// BYTE app · Connection: self-test in plain language, a "Repair" button and (Android) the one-time permissions dialog.
// Runs after app.js (uses $, ic, esc, I, PAGES, AFTER, S, draw, toast, Core). The technical part is in desktop/src/setup.rs
// and android/.../Connection.java; this only shows it. Normal case: nothing to see as long as everything works.
"use strict";

Object.assign(I, {
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  bluetooth: '<path d="m7 7 10 10-5 4V3l5 4L7 17"/>',
  location: '<path d="M12 21s6-5.6 6-10.5A6 6 0 0 0 6 10.5C6 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l1.5 2h-15z"/><path d="M10 21h4"/>',
  tool: '<path d="M14.5 6.5a4 4 0 0 0-5 5L4 17l3 3 5.5-5.5a4 4 0 0 0 5-5l-2.5 2.5-2.5-.5-.5-2.5z"/>',
});

const Connection = {
  z: null, running: false,
  hostKind() { return Core.hostKind(); },
  async read() {
    try {
      if (this.hostKind() === "android" && window.BYTEHost.connection) return JSON.parse(window.BYTEHost.connection());
      if (this.hostKind() === "shell") { const r = await fetch("/host/connection", { cache: "no-store" }); if (r.ok) return r.json(); }
    } catch (e) { /* no self-test on this device */ }
    return null;
  },
  async repair() {
    this.running = true; draw(true);
    let r = null;
    try {
      if (this.hostKind() === "android" && window.BYTEHost.repair) r = JSON.parse(window.BYTEHost.repair());
      else if (this.hostKind() === "shell") { const a = await fetch("/host/repair", { method: "POST", body: "{}" }); if (a.ok) r = await a.json(); }
    } catch (e) { /* continue */ }
    this.running = false;
    toast(r && r.text ? r.text : "Repair did not work");
    await this.refresh(true);
  },
  async refresh(force) {
    const fresh = await this.read(); const old = this.z && this.z.status;
    this.z = fresh;
    if (fresh && (force || fresh.status !== old) && S.page === "start" || S.page === "set_connection") draw(true);
  },
  // The only elevated step is the one firewall rule; name it so the Windows prompt is no surprise
  label() { return this.hostKind() === "shell" && this.z && (this.z.missing || []).some((m) => /^Firewall/.test(m)) ? "Allow BYTE (one time)" : "Repair"; },
  color(s) { return s === "good" ? "var(--current)" : s === "searching" ? "var(--text2)" : "#F2A65A"; },
  title(s) {
    return { good: "Connection good", searching: "Searching for devices …", restricted: "Running over a fallback route", problem: "Connection restricted" }[s] || "Connection";
  },
  // «restricted» (desktop setup.rs check): neighbours seen, none reached this device inbound for 30 s, outbound works; BYTE
  // fetches itself. Nothing to repair unless `missing` names something (task 909d: phone B showed «Running over a fallback
  // route · Tap Repair» for good on the Wallet; Repair = the firewall rule, which was not the cause)
  restrictedLine() { return "Others cannot reach this device directly · BYTE fetches itself, it works"; },
  // Repair only when something is really wrong: not good, not searching, and `missing` names what Repair can set up
  // (the laptop showed «Connection good» and a Repair button side by side; G18 + the phone-B case above)
  fixable(z) { return !!(z && z.repair && z.status !== "good" && z.status !== "searching" && (z.missing || []).length); },
  // The node's clock against its neighbours' (byte-mesh /api/status `clock`: drift_s, n, warn; task 909d, N7). Rounds,
  // commits and reveals go by the clock, so a device an hour off misses them: one plain line, no rule, nothing switched.
  clock() { return (S.mesh && S.mesh.clock) || null; },
  clockOff() { const c = this.clock(); return !!(c && c.warn); },
  clockLine() {
    const c = this.clock(); if (!c || !c.warn) return "";
    const d = Math.round(Math.abs(c.drift_s)), m = d >= 120 ? `${Math.round(d / 60)} min` : `${d} s`;
    return `This clock is about ${m} ${c.drift_s > 0 ? "behind" : "ahead of"} ${c.n} other BYTE device${c.n === 1 ? "" : "s"}. Set the time of this device (automatic time), or rounds are missed.`;
  },
  clockCard() {
    if (!this.clockOff()) return "";
    return `<div class="glass card" style="border-color:#F2A65A"><div class="row"><div class="tile quiet">${ic("clock")}</div><div class="t"><b style="color:#F2A65A">Check this device's clock</b><small>${esc(this.clockLine())}</small></div></div></div>`;
  },
  // Small note at the top of the start page: the clock card when the clock is off, the Repair card only when something is
  // missing that Repair can set up
  banner() {
    const z = this.z, clock = this.clockCard();
    if (!this.fixable(z)) return clock;
    return clock + `<div class="glass card" style="border-color:#F2A65A"><div class="row"><div class="tile quiet">${ic("tool")}</div><div class="t"><b>${this.title(z.status)}</b><small>${esc(z.missing[0])}</small></div><button class="chip on" data-repair>${this.label()}</button></div></div>`;
  },
  short() {
    const z = this.z;
    if (!z) return this.clockCard();
    const line = z.status === "good" ? "Devices find each other" : z.status === "searching" ? "Open BYTE on another device nearby" : esc((z.missing || [])[0] || (z.status === "restricted" ? this.restrictedLine() : "Tap Repair"));
    const fix = this.fixable(z);
    return this.clockCard() + `<div class="glass card"><div class="row"><div class="tile ${z.status === "good" ? "" : "quiet"}">${ic(z.status === "good" ? "check" : "router")}</div><div class="t"><b style="color:${this.color(z.status)}">${this.title(z.status)}</b><small>${line}</small></div>${fix ? `<button class="chip on" data-repair ${this.running ? "disabled" : ""}>${this.label()}</button>` : ""}</div></div>`;
  },
  card() {
    const z = this.z;
    if (!z) return "";
    const rows = (z.points || []).map((p) => `<div class="row"><div class="tile ${p.ok ? "" : "quiet"}">${ic(p.ok ? "check" : "clock")}</div><div class="t"><small style="margin:0;color:var(--text)">${esc(p.text)}</small></div></div>`).join("");
    return `<div class="glass card"><h2 style="color:${this.color(z.status)}">${this.title(z.status)}</h2>${rows}
      <div class="row"><div class="t"><small>Checks reachability and permissions. "Repair" sets everything up once more.</small></div><button class="chip ${z.repair ? "on" : ""}" data-repair ${this.running ? "disabled" : ""}>${this.running ? "Running …" : this.label()}</button></div></div>`;
  },
  bind() { document.querySelectorAll("[data-repair]").forEach((b) => (b.onclick = () => this.repair())); },
};

// Hook into the wallet start page and settings without changing app.js
{
  const start = PAGES.start, afterStart = AFTER.start;
  PAGES.start = (...a) => Connection.banner() + start(...a);
  AFTER.start = (...a) => { if (afterStart) afterStart(...a); Connection.bind(); };
  // Settings > Connection: one line (state + Repair when something is wrong); the full check list only in Settings > Advanced (expert, task 9158)
  Hub.add("connection", 10, () => Connection.short(), () => Connection.bind());
  Hub.add("advanced", 35, () => (Hub.expert() ? Connection.card() : ""), () => Connection.bind());
}

// --- Android: one single permissions dialog on first start --------------------------------------------------------
const PERMISSION_ICON = { microphone: "mic", bluetooth: "bluetooth", location: "location", notification: "bell" };
const Permissions = {
  open: false,
  read() { try { return JSON.parse(window.BYTEHost.permissions()); } catch (e) { return { missing: [] }; } },
  show(r) {
    if (!r.missing.length) return this.close();
    let d = $("#permissions-dialog");
    if (!d) { d = document.createElement("div"); d.id = "permissions-dialog"; document.body.appendChild(d); }
    const hard = r.permanent;
    d.innerHTML = `<div class="glass card permissions-box">
      <img src="${logo()}" alt="BYTE" style="width:84px;height:auto;display:block;margin:0 auto 6px">
      <h2 style="text-align:center;font-size:19px;color:var(--text);margin:6px 0 4px">So BYTE works right away</h2>
      <p style="text-align:center;color:var(--text2);font-size:13.5px;margin:0 0 8px">One tap and everything is set up. None of this leaves your device.</p>
      ${r.missing.map((g) => `<div class="row"><div class="tile">${ic(PERMISSION_ICON[g.id] || "shield")}</div><div class="t"><b>${esc(g.title)}</b><small>${esc(g.text)}</small></div></div>`).join("")}
      <div style="display:grid;gap:8px;margin-top:12px"><button class="chip on" id="permissions-yes" style="padding:14px">${hard ? "Open settings" : "Allow everything"}</button><button class="chip" id="permissions-later">Later</button></div>
      ${hard ? `<p style="text-align:center;color:var(--text2);font-size:12.5px;margin:10px 0 0">Android does not ask anymore. In the settings under "Permissions", allow everything.</p>` : ""}</div>`;
    d.style.display = "flex"; this.open = true;
    $("#permissions-yes").onclick = () => { if (hard) window.BYTEHost.repair(); else window.BYTEHost.askPermissions(); };
    $("#permissions-later").onclick = () => { this.done(); this.close(); };
  },
  answered() { try { return localStorage.getItem("byte.permissionsAsked") === "1" || !!sessionStorage.getItem("byte.permissionsLater"); } catch (e) { return false; } },
  done() { try { localStorage.setItem("byte.permissionsAsked", "1"); } catch (e) { /* kept for this run */ } },
  close() { const d = $("#permissions-dialog"); if (d) d.style.display = "none"; this.open = false; },
  start() {
    if (Core.hostKind() !== "android" || !window.BYTEHost.permissions) return;
    const st = document.createElement("style");
    // The box is a sheet with an opaque ground (owner 30.12.2026, Phone C: «still transparent and hard to read»): the page
    // never shows through it, also in a WebView without color-mix() or backdrop-filter (Chromium 81 on the Phone B, 97 on the Phone C)
    st.textContent = `#permissions-dialog{position:fixed;top:0;right:0;bottom:0;left:0;z-index:50;display:none;padding:18px;background:rgba(8,12,30,.86);overflow:auto}
      .glass.permissions-box{max-width:420px;width:100%;margin:auto;background:linear-gradient(rgba(255,255,255,.1),rgba(255,255,255,.1)),var(--ground);backdrop-filter:none;-webkit-backdrop-filter:none}
      .permissions-box .row .tile{margin-right:12px}`;
    document.head.appendChild(st);
    // Asked once, never again by itself (owner 30.12.2026: «the app keeps asking for permissions»): after «Later», after
    // Android's answer (allowed or not) or when Android does not ask any more, the dialog stays away for good; each feature
    // asks for its own permission when it is switched on (just in time, task e3f6).
    window.__permissionsReply = (r) => { this.done(); this.close(); Connection.refresh(true); };
    const r = this.read();
    if (!this.answered() && !r.permanent) this.show(r);
    // Permissions can change in the settings: only close the dialog when they are all there now, never open it again
    document.addEventListener("visibilitychange", () => { if (!document.hidden && this.open && !this.read().missing.length) this.close(); });
  },
};

window.addEventListener("DOMContentLoaded", () => {
  Permissions.start();
  Connection.refresh(true);
  setInterval(() => Connection.refresh(false), 6000);
});
