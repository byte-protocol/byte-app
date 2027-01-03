// BYTE app · Ways to connect: every route this device has (Wi-Fi, LAN, Bluetooth, sound, ultrasound, radio module, ESP32, mobile data),
// what the device says (present, switched on at the device) and its own switch "BYTE may use this route" (saved).
// Rights are only asked when a route is switched on (Windows: the one firewall rule for Wi-Fi/LAN, Android: permission of that route).
// Runs after app.js (uses $, ic, esc, I, PAGES, AFTER, draw, toast, Core). The logic is in desktop/src/paths.rs and android/.../Connection.java.
"use strict";

Object.assign(I, {
  wp_wifi: '<path d="M3 9.5a14 14 0 0 1 18 0M6 13a9.5 9.5 0 0 1 12 0M9 16.5a5 5 0 0 1 6 0"/><circle cx="12" cy="19.5" r="1" fill="currentColor"/>',
  wp_network: '<rect x="9" y="3" width="6" height="5" rx="1.2"/><rect x="3" y="16" width="6" height="5" rx="1.2"/><rect x="15" y="16" width="6" height="5" rx="1.2"/><path d="M12 8v4M6 16v-4h12v4"/>',
  wp_signal: '<path d="M5 19v-3M10 19v-7M15 19V8M20 19V4"/>',
  wp_usb: '<path d="M12 21V5M12 5l-2.5 2.5M12 5l2.5 2.5M12 14l-5-3v-2M12 16l5-3v-2"/><circle cx="7" cy="8" r="1.2"/><rect x="15.6" y="8.6" width="2.8" height="2.8"/>',
});

const WayIcon = { wifi: "wp_wifi", network: "wp_network", signal: "wp_signal", usb: "wp_usb", bluetooth: "bluetooth", mic: "mic" };
// Monthly limit for mobile data: slider steps in MB, the last step is "No limit" (stored as 0). The node counts and enforces it (mesh/nearby.py).
const LIMITS = [[100, "100 MB"], [500, "500 MB"], [1000, "1 GB"], [2000, "2 GB"], [5000, "5 GB"], [10000, "10 GB"], [0, "No limit"]];
const limitStep = (mb) => { if (!mb) return LIMITS.length - 1; let b = 0; LIMITS.slice(0, -1).forEach(([v], i) => { if (Math.abs(v - mb) < Math.abs(LIMITS[b][0] - mb)) b = i; }); return b; };
const fmtMb = (mb) => (mb >= 1000 ? `${+(mb / 1000).toFixed(1)} GB` : `${Math.round(mb)} MB`);
const fmtDay = (iso) => { const d = new Date(iso + "T12:00:00"); return isNaN(d) ? iso : d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" }); };

const Ways = {
  z: null, busy: false,
  kind() { return Core.hostKind(); },
  async call(path, body) {
    const k = this.kind();
    if (k === "android" && window.BYTEHost && window.BYTEHost.paths) {
      if (path === "paths") return JSON.parse(window.BYTEHost.paths());
      if (path === "set") { window.BYTEHost.setPath(body.id, !!body.on, body.limit_mb == null ? -1 : body.limit_mb); await new Promise((r) => setTimeout(r, 600)); return JSON.parse(window.BYTEHost.paths()); }
      if (path === "settings") { window.BYTEHost.openPathSettings(body.id); return null; }
    }
    if (k === "shell") {
      const r = await fetch(path === "paths" ? "/host/paths" : path === "set" ? "/host/paths/set" : "/host/paths/settings", { method: "POST", body: JSON.stringify(body || {}) });
      const j = r.ok ? await r.json() : null;
      return path === "set" && j ? { ...(j.state || {}), text: j.text } : j;
    }
    return null;
  },
  async refresh(force) {
    // one read for everybody within 900 ms (the 8 s timer here and the 3 s tick on Home asked the shell 9 times in 20 s)
    const now = Date.now();
    if (!force && this.wait && now - (this.waitAt || 0) < 900) return this.wait;
    this.waitAt = now;
    this.wait = (async () => {
      try {
        const z = await this.call("paths");
        if (z && z.paths) {
          const changed = JSON.stringify(z) !== JSON.stringify(this.z);
          this.z = z;
          if (S.page === "set_connection" && typeof NB !== "undefined" && S.mesh) await NB.load();
          if ((changed || force) && S.page === "set_connection" && document.activeElement?.id !== "wp-slider") draw(true);
        }
      } catch (e) { /* no route list on this device */ }
    })();
    return this.wait;
  },
  async toggle(id, on) {
    if (this.busy) return;
    this.busy = true;
    try {
      // Sound and ultrasound switch together (CNX.SOUND_IDS): one left on kept the sound search whistling
      const fam = CNX.SOUND_IDS.includes(id) ? CNX.SOUND_IDS : [id];
      for (const k of fam) {
        const p = k === id ? null : ((this.z && this.z.paths) || []).find((x) => x.id === k);
        if (k !== id && (!p || !!p.allowed === !!on)) continue;   // the other route: only if the device has it and it differs
        const r = await this.call("set", { id: k, on });
        if (r && r.paths) this.z = r;
        if (r && r.text && k === id) toast(r.text);
      }
    } finally { this.busy = false; }
    await this.refresh(true);
  },
  row(p) {
    const status = !p.present ? "Not on this device"
      : !p.device_on && p.id !== "mobile" && ["wifi", "lan", "bluetooth"].includes(p.id) ? "Switched off on this device"
      : p.device_on ? (p.allowed ? (p.id === "esp32" ? "On, used for the connection test (forwarding over it is not built yet)" : "On, BYTE uses it") : "Available, BYTE does not use it") : (p.allowed ? "BYTE may use it" : "Off");
    const offAtDevice = p.present && !p.device_on && ["wifi", "lan", "bluetooth", "mobile"].includes(p.id);
    const hint = offAtDevice ? `<div class="row"><div class="t"><small>This is switched off on the device itself.</small></div><button class="chip" data-way-settings="${esc(p.id)}">Open settings</button></div>` : "";
    const cost = p.cost ? this.limitRow(p) : "";
    const need = p.needs && !p.allowed && p.device_on ? ` · ${esc(p.needs)} only when switched on` : "";
    const title = { lan: "Cable", esp32: "USB stick (ESP32)" }[p.id] || p.title;   // plain names (0.25, task 9158)
    const detail = p.detail && (typeof Hub === "undefined" || Hub.expert()) ? `<small>${esc(p.detail)}</small>` : "";   // port and firmware: expert
    return `<div class="row"><div class="tile ${p.allowed ? "" : "quiet"}">${ic(WayIcon[p.icon] || "mesh")}</div><div class="t"><b>${esc(title)}</b><small>${esc(status)}${need}</small>${detail}</div>
      <button class="switch large ${p.allowed ? "on" : ""}" data-way="${esc(p.id)}" aria-label="BYTE may use ${esc(p.title)}" ${p.present || p.id === "wifi" ? "" : "disabled"}></button></div>${p.allowed ? cost : ""}${hint}`;
  },
  // Used this month, counted by the node (null when there is no node or it has not answered yet)
  usage() { const m = typeof NB !== "undefined" && NB.z && NB.z.mobile; return m && typeof m.used_mb === "number" ? m : null; },
  // Text of "used this month" and the pause notice for the current limit
  limitTexts(p) {
    const i = limitStep(p.limit_mb), none = i === LIMITS.length - 1, u = this.usage();
    const used = u ? `${fmtMb(u.used_mb)} ${none ? "used this month" : `of ${LIMITS[i][1]} this month`}` : none ? "No limit set" : `Limit ${LIMITS[i][1]} per month`;
    const paused = u && u.paused && !none ? `<div class="wp-paused" role="status">${ic("lock")}<span>Mobile data limit reached – paused until ${esc(fmtDay(u.until))} or you raise the limit.</span></div>` : "";
    return { i, used, paused };
  },
  limitRow(p) {
    const { i, used, paused } = this.limitTexts(p);
    return `<div class="row wp-limit"><div class="t"><small>Uses your data plan. Monthly limit:</small>
      <div class="wp-head"><span class="wp-val" id="wp-val">${LIMITS[i][1]}</span><span class="wp-used" id="wp-used">${esc(used)}</span></div>
      <input type="range" class="wp-slider" id="wp-slider" min="0" max="${LIMITS.length - 1}" step="1" value="${i}" style="--p:${(i / (LIMITS.length - 1)) * 100}%" aria-label="Monthly mobile data limit" aria-valuetext="${LIMITS[i][1]}">
      <div class="wp-marks" aria-hidden="true">${LIMITS.map(([, n], k) => `<span class="${k === i ? "on" : ""}">${n}</span>`).join("")}</div><span id="wp-note">${paused}</span></div></div>`;
  },
  // While the slider has the focus a redraw would skip it: update the two texts in place (keyboard users keep their place)
  paintLimit() {
    const p = this.z && this.z.paths.find((x) => x.id === "mobile"), u = $("#wp-used");
    if (!p || !u) return;
    const { used, paused } = this.limitTexts(p);
    u.textContent = used; $("#wp-note").innerHTML = paused;
  },
  async setLimit(mb) {
    const mine = (this.limSeq = (this.limSeq || 0) + 1);   // keyboard steps fire several changes: only the last answer counts
    const r = await this.call("set", { id: "mobile", on: true, limit_mb: mb });
    if (mine !== this.limSeq) return;
    if (r && r.paths) this.z = r;
    if (typeof NB !== "undefined") { await NB.syncWays(); await NB.load(); }
    if (document.activeElement && document.activeElement.id === "wp-slider") this.paintLimit(); else draw(true);
  },
  card() {
    const z = this.z;
    if (typeof CN !== "undefined" && CN.connRows) return "";   // 0.37: one list «Connections» with Use + Relay per way (CN.settingsHtml), no second list
    if (!z || !(z.paths || []).length) return "";
    return `<div class="glass card" id="ways-card"><h2>This device connects over</h2><p style="color:var(--text2);font-size:13.5px;margin:0 0 6px">Which ways BYTE may use on this device. Wi-Fi, cable, mobile data and the internet are on at first.</p>${z.paths.map((p) => this.row(p)).join("")}</div>`;
  },
  bind() {
    document.querySelectorAll("[data-way]").forEach((b) => (b.onclick = () => { const on = !b.classList.contains("on"); b.classList.toggle("on", on); this.toggle(b.dataset.way, on); }));
    document.querySelectorAll("[data-way-settings]").forEach((b) => (b.onclick = () => this.call("settings", { id: b.dataset.waySettings })));
    const sl = $("#wp-slider");
    if (sl) {
      sl.oninput = () => {   // live: value, bar and marks follow the thumb, nothing is saved yet
        const i = Number(sl.value);
        sl.style.setProperty("--p", `${(i / (LIMITS.length - 1)) * 100}%`);
        $("#wp-val").textContent = LIMITS[i][1];
        sl.setAttribute("aria-valuetext", LIMITS[i][1]);
        document.querySelectorAll(".wp-marks span").forEach((m, k) => m.classList.toggle("on", k === i));
      };
      sl.onchange = () => this.setLimit(LIMITS[Number(sl.value)][0]);
    }
  },
};

{
  Hub.add("connection", 20, () => Ways.card(), () => Ways.bind());
}

window.addEventListener("DOMContentLoaded", () => {
  Ways.refresh(true);
  setInterval(() => Ways.refresh(false), 8000);
});
