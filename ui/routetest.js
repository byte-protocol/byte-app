// BYTE app · Connection test: pick two devices, tap a route, get green/red with throughput.
// Runs after app.js (uses $, ic, esc, I, PAGES, AFTER, TITLES, S, draw, go, Core). The measuring is done by
// the route test tool of byte-routes through the desktop shell (desktop/src/route_test.rs); this file only shows it.
"use strict";

Object.assign(I, {
  rt_sound: '<path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  rt_ultra: '<path d="M3 12h2.5l2-6 3 12 3-12 2 6H21"/>',
  rt_voice: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  rt_wifi: '<path d="M3 9.5a14 14 0 0 1 18 0M6 13a9.5 9.5 0 0 1 12 0M9 16.5a5 5 0 0 1 6 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/>',
  rt_bt: '<path d="m7 7 10 10-5 4V3l5 4L7 17"/>',
  rt_radio: '<path d="M12 12v9M8 21h8"/><circle cx="12" cy="10" r="2"/><path d="M7.5 5.5a6.5 6.5 0 0 0 0 9M16.5 5.5a6.5 6.5 0 0 1 0 9"/>',
  rt_chip: '<rect x="6" y="6" width="12" height="12" rx="2"/><path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3"/>',
  rt_cross: '<path d="M6 6l12 12M18 6 6 18"/>',
});

TITLES.routetest = "Connection test";

const RT = {
  info: null, mine: null, from: null, to: null, results: {}, running: null, error: "",
  ICON: { wifi: "rt_wifi", sound: "rt_sound", ultrasound: "rt_ultra", voice: "rt_voice", bluetooth: "rt_bt", radio: "rt_radio", esp32: "rt_chip" },
  OSICON: { windows: "laptop", linux: "laptop", darwin: "laptop", android: "phone" },
  DEVICE_ICON: { pc: "laptop", laptop: "laptop", laptop: "laptop", phone_a: "phone" },
  // Routes that do not depend on the chosen pair (hardware fixed to the PC or not present at all)
  FIXED: { esp32: "PC ↔ ESP32 (USB)", radio: "Radio module", voice: "Voice" },
  host() { return Core.hostKind() === "shell"; },
  // Developer option: the old fixed list of the test tool (localStorage byte.dev.fallbackDevices = "1")
  fallback() { try { return localStorage.getItem("byte.dev.fallbackDevices") === "1"; } catch (e) { return false; } },
  // Id the test tool knows a paired device by (it reaches devices by kind: Windows = pc, Linux/Mac = laptop, Android = phone_a)
  testId(d) { return d.fixed || (d.os === "windows" ? "pc" : d.os === "android" ? "phone_a" : "laptop"); },
  devices() {
    if (this.fallback()) return ((this.info && this.info.devices) || []).map((d) => ({ id: d.id, name: d.name, os: "", fixed: d.id, online: true }));
    return this.mine || [];
  },
  device(id) { return this.devices().find((d) => d.id === id); },
  async refreshMine() {
    if (this.fallback()) return;
    const prev = JSON.stringify(this.mine);
    this.mine = await OD.mine();
    const list = this.mine;
    if (!this.device(this.from)) this.from = (list.find((d) => d.self) || list[0] || {}).id || null;
    if (!this.device(this.to)) this.to = (list.find((d) => !d.self && d.online) || list.find((d) => !d.self) || {}).id || null;
    if (S.page === "routetest" && prev !== JSON.stringify(this.mine)) draw(true);
  },
  async call(path, data) {
    const r = await fetch("/host/routetest/" + path, { method: "POST", body: JSON.stringify(data || {}) });
    return r.json();
  },
  async load() {
    if (!this.host() || this.info) return;
    try { this.info = await this.call("list"); } catch (e) { this.info = { routes: [], devices: [] }; this.error = "Test tool not reachable"; }
    if (S.page === "routetest") draw(true);
  },
  key(w) { return this.FIXED[w] ? w : `${w}|${this.from}|${this.to}`; },
  async test(w) {
    if (this.running) return;
    const a = this.device(this.from), b = this.device(this.to);
    if (!this.FIXED[w] && (!a || !b || this.from === this.to)) { toast("Pick two different devices"); return; }
    if (!this.FIXED[w] && (!a.online || !b.online)) { toast(`${(a.online ? b : a).name} is not reachable right now`); return; }
    const k = this.key(w);
    this.running = k; this.results[k] = { running: true }; draw(true);
    try {
      const { id } = await this.call("start", { route: w, from: a ? this.testId(a) : "pc", to: b ? this.testId(b) : "laptop" });
      for (;;) {
        await new Promise((r) => setTimeout(r, 1500));
        const s = await this.call("state", { id });
        if (!s.running) { this.results[k] = s; break; }
      }
    } catch (e) { this.results[k] = { ok: false, text: "The test could not run" }; }
    this.running = null; if (S.page === "routetest") draw(true);
  },
  speed(bps) { return bps >= 1048576 ? (bps / 1048576).toFixed(1) + " MB/s" : bps >= 1024 ? (bps / 1024).toFixed(1) + " KB/s" : bps + " B/s"; },
  pick(kind, active) {
    const list = this.devices();
    const gone = list.filter((d) => !d.online && d.id === active).map((d) => `<small style="color:#E5574F">${esc(d.name)} is not reachable right now. Switch it on and connect it to the same network.</small>`).join("");
    return `<div class="glass card"><small>${kind === "from" ? "From" : "To"}</small><div class="row" style="flex-wrap:wrap;gap:8px">${list.map((d) =>
      `<button class="chip ${d.id === active ? "on" : ""}" ${d.online ? "" : 'style="opacity:.45"'} data-rt-${kind}="${d.id}">${ic(this.DEVICE_ICON[d.id] || this.OSICON[d.os] || "phone")} ${esc(d.name)}${d.self ? " (this device)" : ""}</button>`).join("")}</div>${gone}</div>`;
  },
  tile(r) {
    const e = this.results[this.key(r.id)];
    const color = !e || e.running ? "var(--text2)" : e.ok ? "var(--current)" : "#E5574F";
    const dot = !e ? "" : e.running ? ic("load") : ic(e.ok ? "check" : "rt_cross");
    const line2 = !e ? esc(this.FIXED[r.id] || r.hint) : e.running ? "Testing …" : e.ok ? `${e.bps ? this.speed(e.bps) + " · " : ""}${(e.ms / 1000).toFixed(1)} s` : esc(e.text);
    const more = e && !e.running && e.ok ? `<small>${esc(e.text)}</small>` : "";
    return `<div class="glass card" data-rt-route="${r.id}" style="${e && !e.running ? `border-color:${color};` : ""}cursor:pointer"><div class="row"><div class="tile ${e && !e.running && e.ok ? "" : "quiet"}" ${e && !e.running && e.ok ? "" : `style="color:${color}"`}>${ic(this.ICON[r.id] || "mesh")}</div><div class="t"><b>${esc(r.name)}${r.sound ? " 🔊" : ""}</b><small style="color:${e && !e.running ? color : "var(--text2)"}">${line2}</small>${more}</div><div style="color:${color}">${dot}</div></div></div>`;
  },
};

PAGES.routetest = () => {
  if (!RT.host()) return `<div class="glass card"><div class="empty">The connection test runs in the desktop app (PC or Laptop), because it controls your other devices from there.</div></div>`;
  if (!RT.info) { RT.load(); return `<div class="center" style="margin-top:40px"><h2>Loading …</h2></div>`; }
  if (!RT.fallback()) {
    if (!RT.mine) { RT.refreshMine(); return `<div class="center" style="margin-top:40px"><h2>Loading …</h2></div>`; }
    // Routes that do not need a second device (ESP32 on the USB port, radio, voice) stay testable without a pairing
    if (RT.mine.length < 2) return `<div class="glass card"><div class="empty">Between devices, the test shows only your own devices. Pair another device first.</div><div class="row" style="margin-top:10px"><button class="chip on" data-rt-pair>My devices</button></div></div>` +
      RT.info.routes.filter((r) => RT.FIXED[r.id]).map((r) => RT.tile(r)).join("");
  }
  if (!RT.info.routes.length) return `<div class="glass card"><div class="empty">${esc(RT.info.error || RT.error || "No test tool found")}</div></div>`;
  return RT.pick("from", RT.from) + RT.pick("to", RT.to) +
    `<div class="glass card"><small>Tap a route to test it. Routes marked 🔊 play sound for about 30 seconds.</small></div>` +
    RT.info.routes.map((r) => RT.tile(r)).join("");
};
AFTER.routetest = () => {
  if (!RT.poll) RT.poll = setInterval(() => { if (S.page === "routetest") RT.refreshMine(); else { clearInterval(RT.poll); RT.poll = 0; } }, 3000);
  document.querySelectorAll("[data-rt-pair]").forEach((b) => (b.onclick = () => { OD.s = null; go("owndevices"); }));
  document.querySelectorAll("[data-rt-from]").forEach((b) => (b.onclick = () => { RT.from = b.dataset.rtFrom; draw(true); }));
  document.querySelectorAll("[data-rt-to]").forEach((b) => (b.onclick = () => { RT.to = b.dataset.rtTo; draw(true); }));
  document.querySelectorAll("[data-rt-route]").forEach((b) => (b.onclick = () => RT.test(b.dataset.rtRoute)));
};

// Entry in Settings (desktop only), without touching app.js
Hub.add("advanced", 60, () => (RT.host() && Hub.expert() ? `<div class="glass card hub-card"><div class="row" data-rt-open style="cursor:pointer"><div class="tile">${ic("rt_wifi")}</div><div class="t"><b>Connection test</b><small>Check every route between your devices</small></div>${ic("arrow")}</div></div>` : ""),
  () => document.querySelectorAll("[data-rt-open]").forEach((b) => (b.onclick = () => go("routetest"))));

