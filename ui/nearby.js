// BYTE app · Nearby: the surroundings scan. The Connect button on Home starts it (connect.js), this page shows what it found (like the Wi-Fi list on a phone):
// every BYTE node nearby with the way it was found on, signal bars and a tick when connected. Tap one for details and Connect / Disconnect.
// Runs after home.js and paths.js (uses $, ic, esc, I, PAGES, AFTER, TITLES, S, draw, go, toast, meshRaw, HM, Ways). The scan itself runs in the node
// (byte-mesh, mesh/nearby.py); only the routes allowed in Settings > Ways to connect are used.
"use strict";

Object.assign(I, {
  nb_laser: '<path d="M3 12h11"/><circle cx="17.5" cy="12" r="3.2"/><path d="M17.5 5.5v2M17.5 16.5v2M22 12h-1.5M11 6.5l1.4 1.4M11 17.5l1.4-1.4"/>',
  nb_nearby: '<circle cx="12" cy="12" r="2.4"/><path d="M7.2 7.2a6.8 6.8 0 0 0 0 9.6M16.8 7.2a6.8 6.8 0 0 1 0 9.6M4.2 4.2a11 11 0 0 0 0 15.6M19.8 4.2a11 11 0 0 1 0 15.6"/>',
});
TITLES.nearby = "Look around";
// No list of who is around (owner 15.12.2026 01:26: it destroys the anonymity): the scan still finds links for the mesh
// (Wi-Fi, Bluetooth, sound ...), this page shows only how many BYTE devices it reaches, never a name or a device.

const NB_ICON = { wifi: "wp_wifi", lan: "wp_network", bluetooth: "bluetooth", sound: "mic", radio: "wp_signal", esp32: "wp_usb", mobile: "wp_signal", laser: "nb_laser" };
const NB_TITLE = { wifi: "Wi-Fi", lan: "Cable", bluetooth: "Bluetooth", sound: "Sound", radio: "Radio", esp32: "ESP32", mobile: "Mobile data", laser: "Laser" };

const NB = {
  z: null, open: null, busy: false, sig: "", ways: "",
  // Signal bars, 0-4
  bars(n) { return `<svg class="nb-bars" viewBox="0 0 20 14" aria-label="${n} of 4 bars">${[0, 1, 2, 3].map((i) => `<rect x="${i * 5}" y="${10 - i * 3}" width="3.4" height="${4 + i * 3}" rx="1" opacity="${i < n ? 1 : 0.22}" fill="currentColor"/>`).join("")}</svg>`; },
  async load() {
    let r = null;
    try { r = await meshRaw("/nearby"); } catch (e) { /* no node on this device */ }
    this.z = r && !r.error && r.ways ? r : null;
    const sig = JSON.stringify(this.z && { ...this.z, next_scan: 0, last_scan: 0, nodes: (this.z.nodes || []).map((n) => ({ ...n, since: 0 })) });
    if (sig !== this.sig) { this.sig = sig; if (S.page === "nearby" || S.page === "home" || S.page === "relay" || (S.page === "set_connection" && document.activeElement?.id !== "wp-slider")) draw(true); }
  },
  // Only the routes the owner allowed (Settings > Ways to connect); "ultrasound" is the same family as "sound" for the node
  allowedWays() {
    const z = typeof Ways !== "undefined" && Ways.z;
    if (!z || !z.paths) return null;
    // the sound family counts only while all of it is on (CNX.soundOn): Sound off means silent, whatever ultrasound says
    const sound = CNX.soundOn(z.paths);
    return [...new Set(z.paths.filter((p) => p.allowed && !CNX.SOUND_IDS.includes(p.id)).map((p) => p.id).concat(sound ? ["sound"] : []))].sort();
  },
  // The node enforces the monthly mobile data limit, so it gets the limit (MB, 0 = no limit) together with the routes
  // The desktop shell scans nothing itself: it tells the node which hardware route is really there (the ESP32 board on USB), every 30 s
  async reportBoard() {
    const p = typeof Ways !== "undefined" && Ways.z && (Ways.z.paths || []).find((x) => x.id === "esp32");
    if (!p || Date.now() - (this.boardAt || 0) < 30000) return;
    this.boardAt = Date.now();
    const on = !!(p.present && p.allowed);
    try { await meshRaw("/nearby/report", { way: "esp32", present: on, state: on ? "ready" : "absent" }); } catch (e) { /* next time */ }
  },
  async syncWays() {
    this.reportBoard();
    const a = this.allowedWays();
    if (!a) return;
    const m = Ways.z.paths.find((p) => p.id === "mobile"), lim = m ? m.limit_mb || 0 : 0, key = JSON.stringify([a, lim]);
    if (key === this.ways) return;
    try { const r = await meshRaw("/nearby/ways", { allowed: a, limit_mb: lim }); if (r && !r.error) { this.ways = key; this.z = r; this.sig = ""; } } catch (e) { /* later */ }
  },
  blur() { if (document.activeElement) document.activeElement.blur(); },   // a focused button keeps its card from being refreshed softly
  async set(on) {
    this.blur();
    if (on) await this.syncWays();
    try { const r = await meshRaw("/nearby/on", { on }); if (r && !r.error) { this.z = r; this.sig = ""; } } catch (e) { toast("Could not reach the BYTE node"); }
    draw(true);
  },
  async scan() { try { await meshRaw("/nearby/scan", {}); } catch (e) { /* ignore */ } setTimeout(() => this.load(), 1500); toast("Looking around …"); },
  async link(key, on) {
    if (this.busy) return; this.busy = true; this.blur();
    try { const r = await meshRaw("/nearby/link", { key, on }); if (r && r.error) toast(r.error); else if (r) { this.z = r; this.sig = ""; } } catch (e) { toast("Could not do that"); }   // sig reset: the next load compares with this answer
    this.busy = false; draw(true);
    setTimeout(() => this.load(), 1800);
  },
  // The Connect button on Home: scan on with it, off with it
  async apply(on) { await this.set(on); },
  wayLine(n) {
    const rtt = n.rtt_ms ? ` · ${Math.round(n.rtt_ms)} ms` : "";
    return `${esc(NB_TITLE[n.way] || n.way_title || "")}${rtt}`;
  },
  detail(n) {
    const fmtKbit = (k) => (k ? (k >= 1000 ? (k / 1000).toFixed(1) + " Mbit/s" : k + " kbit/s") : "not measured yet");
    const since = n.since != null ? (n.since < 90 ? `${n.since} s` : `${Math.round(n.since / 60)} min`) : "";
    return `<div class="nb-detail">
      ${(n.ways || []).map((w) => `<div class="nb-way"><span class="nb-wi">${ic(NB_ICON[w.way] || "nb_nearby")}</span><span>${esc(NB_TITLE[w.way] || w.title)}</span>${this.bars(w.bars)}<span class="nb-muted">${w.rtt_ms ? Math.round(w.rtt_ms) + " ms" : ""}</span></div>`).join("")}
      <div class="nb-facts"><span>Speed</span><b>${fmtKbit(n.kbit)}</b><span>Cost</span><b>${n.cost === "free" ? "Free" : "Uses mobile data"}</b>${n.connected ? `<span>Connected for</span><b>${since}</b>` : ""}</div>
      <div class="chips" style="margin-top:10px"><button class="chip ${n.connected ? "" : "on"}" data-nb-link="${esc(n.key)}" data-on="${n.connected ? 0 : 1}">${n.connected ? "Disconnect" : "Connect"}</button></div></div>`;
  },
  row(n) {
    const open = this.open === n.key;
    return `<div class="nb-item ${n.connected ? "linked" : ""}"><div class="row" data-nb-open="${esc(n.key)}" style="cursor:pointer">
      <div class="tile ${n.connected ? "" : "quiet"}">${ic(NB_ICON[n.way] || "nb_nearby")}</div>
      <div class="t"><b>${esc(n.name)}</b><small>${this.wayLine(n)}</small></div>
      ${this.bars(n.bars)}${n.connected ? `<span class="nb-tick" aria-label="Connected">${ic("check")}</span>` : ""}</div>${open ? this.detail(n) : ""}</div>`;
  },
  empty(z) {
    const net = z.bootstrap && !z.bootstrap_allowed
      ? `<div class="chips" style="justify-content:center;margin-top:12px"><button class="chip on" id="nb-bootstrap">Find nodes over the internet</button></div>` : "";
    return `<div class="glass card nb-empty"><div class="round large glassy">${ic("nb_nearby")}</div>
      <h2>${z.on ? "Nobody nearby yet" : "Looking around is off"}</h2>
      <p>${z.on ? "BYTE keeps looking in the background. Links to other BYTE devices count here as soon as they are close." : "Switch it on or tap Connect on Home to find links for the mesh."}</p>
      ${z.on ? (z.bootstrap_allowed ? `<p class="nb-muted">Mobile data is allowed, so BYTE also asks the internet for a start node.</p>` : net) : ""}</div>`;
  },
  page() {
    const z = this.z;
    if (!z) return `<div class="glass card nb-empty"><div class="round large glassy">${ic("nb_nearby")}</div><h2>BYTE node not running</h2><p>Nearby needs the BYTE node of this device. Turn on "Run as node" in Settings.</p></div>`;
    const on = z.ways.filter((w) => w.allowed && w.present);
    const sub = !z.on ? "Off" : z.scanning ? "Looking around …" : `Looking over ${on.map((w) => NB_TITLE[w.id] || w.title).join(", ") || "no route"} · next look in ${z.next_scan} s`;
    return `<div class="glass card"><div class="row"><div class="tile ${z.on ? "" : "quiet"}">${ic("nb_nearby")}</div><div class="t"><b>Look around</b><small>${esc(sub)}</small></div>
        <button class="switch large ${z.on ? "on" : ""}" id="nb-switch" aria-label="Look around"></button></div>
      <div class="nb-ways">${z.ways.map((w) => `<span class="nb-chip ${w.allowed && w.present ? "on" : ""}" title="${esc(w.title)}${w.planned ? " (planned)" : !w.present ? " (not on this device)" : w.allowed ? "" : " (off in Settings)"}">${ic(NB_ICON[w.id] || "nb_nearby")}</span>`).join("")}</div>
      ${z.on ? `<div class="chips" style="margin-top:8px"><button class="chip" id="nb-scan">Look now</button><button class="chip" data-push="set_connection">Ways to connect</button></div>` : ""}</div>
      ${z.nodes.length ? `<div class="glass card"><div class="row"><div class="tile">${ic("check")}</div><div class="t"><b>${z.nodes.length} BYTE ${z.nodes.length === 1 ? "link" : "links"} in reach</b><small>They carry the mesh in the background. Nobody is listed by name: contacts come by QR code, invitation or BYTE name.</small></div></div></div>` : this.empty(z)}`;
  },
};

PAGES.nearby = () => NB.page();
AFTER.nearby = () => {
  const sw = $("#nb-switch"); if (sw) sw.onclick = () => NB.set(!NB.z.on);
  const sc = $("#nb-scan"); if (sc) sc.onclick = () => NB.scan();
  const bs = $("#nb-bootstrap"); if (bs) bs.onclick = async () => { NB.blur(); if (typeof Ways !== "undefined") { await Ways.toggle("mobile", true); await NB.syncWays(); } NB.scan(); };
  document.querySelectorAll("[data-nb-open]").forEach((r) => (r.onclick = () => { NB.open = NB.open === r.dataset.nbOpen ? null : r.dataset.nbOpen; draw(true); }));
  document.querySelectorAll("[data-nb-link]").forEach((b) => (b.onclick = () => NB.link(b.dataset.nbLink, b.dataset.on === "1")));
};

// Relay switch (Home > This device, Earn): also starts / stops the scan; the status line says what the scan sees
{
  const toggle = HM.toggle, line = HM.line;
  HM.toggle = async function () {
    if (document.activeElement) document.activeElement.blur();   // a focused button keeps its card from being refreshed softly
    await toggle.call(HM); if (S.mesh) await NB.apply(HM.on());
  };
  HM.line = function () {
    const z = NB.z;
    if (HM.on() && z && z.on && !HM.neighbours()) return z.nodes.length ? `Relaying · ${z.nodes.length} nearby, connecting …` : "Relaying · looking around …";
    return line.call(HM);
  };
}
// Settings: one row to the page
Hub.add("advanced", 50, () => !Hub.expert() ? "" : `<div class="glass card hub-card"><div class="row" data-push="nearby" style="cursor:pointer"><div class="tile quiet">${ic("nb_nearby")}</div><div class="t"><b>Look around</b><small>Links for the mesh: Wi-Fi, Bluetooth and more</small></div>${ic("arrow")}</div></div>`);

window.addEventListener("DOMContentLoaded", () => {
  NB.load();
  setInterval(() => { if (S.mesh && !document.hidden) { NB.syncWays(); if (S.page === "nearby" || (NB.z && NB.z.on)) NB.load(); } }, 3000);   // not while hidden
  // Battery: in the background the node looks around less often
  document.addEventListener("visibilitychange", () => { meshRaw("/nearby/background", { on: document.hidden }).catch(() => {}); });
});
