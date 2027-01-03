// BYTE app · Network Explorer, map part: world map (offline vector map) and live location with friends (Explorer tabs: explorer-tabs.js).
// Runs after app.js (uses $, ic, esc, I, PAGES, AFTER, NAV, TITLES, S, draw, toast, save, Core, Chat, MeshNode, fmt).
// Privacy rules that hold in code, not only in the design:
//  - The map shows other people's regions only while YOU share your own rough region (opt-in, off by default).
//    Without sharing, only network-wide totals are shown. MapData is the only way to get cells and checks this itself.
//  - A region is a 2-degree grid cell (about 200 km). Exact coordinates are rounded the moment they arrive and never stored.
//  - Cells with fewer than K_MIN devices are never shown. No IP addresses anywhere.
//  - Live location (exact GPS) is a separate feature: end-to-end encrypted chat letters to chosen friends only, never on this map.
"use strict";

Object.assign(I, {
  explorer: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17M3.5 12h17"/><circle cx="12" cy="12" r="2.4"/><path d="M7 7l2 2M17 7l-2 2M7 17l2-2M17 17l-2-2" opacity=".6"/>',
  pin: '<path d="M12 21s6-5.6 6-10.5A6 6 0 0 0 6 10.5C6 15.4 12 21 12 21z"/><circle cx="12" cy="10.5" r="2.2"/>',
  stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/>',
});
// Explorer is no menu entry: Settings > Explorer (expert mode)
Object.assign(TITLES, { explorer: "Explorer", live: "Live location" });

const K_MIN = 3;          // a region with fewer devices is never shown (nobody stands out)
const GRID = 2;           // degrees per cell
const ago = (t) => { const d = Math.max(0, Date.now() / 1000 - t); return d < 45 ? "just now" : d < 3600 ? Math.round(d / 60) + " min ago" : d < 86400 ? Math.round(d / 3600) + " h ago" : new Date(t * 1000).toLocaleDateString("en-US"); };
const remaining = (until) => { const s = Math.max(0, Math.round((until - Date.now()) / 1000)); return s >= 3600 ? Math.floor(s / 3600) + " h " + Math.round((s % 3600) / 60) + " min" : s >= 60 ? Math.round(s / 60) + " min" : s + " s"; };
const cellOf = (lat, lon) => [Math.max(-88, Math.min(86, Math.floor(lat / GRID) * GRID)), Math.floor(lon / GRID) * GRID];   // south-west corner

// --- Map data: the only door to other people's regions -------------------------------------------------------
const MapData = (() => {
  const PREVIEW_CELLS = [[48, 8, 41], [46, 6, 12], [48, 10, 27], [48, 2, 19], [52, 12, 33], [52, -2, 22], [40, -4, 15], [40, 14, 18], [58, 18, 6], [60, 24, 5],
    [40, -74, 24], [36, -122, 17], [32, -98, 9], [44, -80, 8], [-24, -46, 14], [-34, -60, 7], [34, 134, 16], [36, 138, 13], [22, 112, 11], [28, 76, 19],
    [-34, 150, 8], [-2, 36, 5], [30, 30, 7], [56, 36, 6], [24, 54, 4]];
  const PREVIEW_TOTAL = { devices: 12480, nodes: 913, regions: 37 };
  let cache = { t: 0, d: null };
  async function fetchMap() {
    if (cache.d && Date.now() - cache.t < 4000) return cache.d;
    let d = null;
    try { d = await meshRaw("/map"); } catch (e) { /* node has no map endpoint yet */ }
    if (!d || !Array.isArray(d.cells)) d = null;
    if (!d) d = Core.demo ? { preview: true, cells: PREVIEW_CELLS, ...PREVIEW_TOTAL } : { empty: true, cells: [], devices: 0, nodes: 0, regions: 0 };
    cache = { t: Date.now(), d };
    return d;
  }
  const own = () => (S.settings.map && S.settings.map.share && Array.isArray(S.settings.map.cell)) ? S.settings.map.cell : null;
  return Object.freeze({
    shared: () => !!own(),
    ownCell: own,
    // totals only: allowed without sharing
    async totals() {
      const d = await fetchMap();
      return { devices: d.devices || d.cells.reduce((a, c) => a + c[2], 0), nodes: d.nodes || 0, regions: d.regions || d.cells.length, preview: !!d.preview, empty: !!d.empty };
    },
    // cells: null unless the user shares their own rough region
    async cells() {
      const e = own();
      if (!e) return null;
      const d = await fetchMap();
      const list = d.cells.filter((c) => c[2] >= K_MIN).map((c) => [c[0], c[1], c[2]]);
      const mine = list.find((c) => c[0] === e[0] && c[1] === e[1]);
      if (mine) mine.own = true; else list.push(Object.assign([e[0], e[1], 1], { own: true }));
      return list;
    },
    async share(z) {   // z = [lat0, lon0] or null; sends the cell only (no IP is in the payload, the node sees the connection anyway)
      S.settings.map = { share: !!z, cell: z || null }; save(); cache.t = 0;
      try { await meshRaw("/map/share", { cell: z }); } catch (e) { /* best effort */ }
    },
  });
})();

// --- Vector world map (Natural Earth, public domain; ui/world.js) with pan and zoom, no tile server, no network ----
// The country outlines (ui/world.js, 1 MB) are loaded only when a map is first drawn (12.12.2026): before, every start parsed
// them (618 ms of the 700 ms to DOMContentLoaded on the PC, seconds on a phone) although most people never open the map.
let WORLD = [];
function worldBuild(raw) {
  const list = raw.map(([iso, name, rings]) => ({ iso, name: iso ? countryName(iso) : name, rings: rings.map((flat) => {
    const n = flat.length / 2, lon = new Float32Array(n), lat = new Float32Array(n);
    let x = 0, y = 0;
    for (let i = 0; i < n; i++) { x += flat[2 * i]; y += flat[2 * i + 1]; lon[i] = x / 50; lat[i] = y / 50; }
    return { lon, lat };
  }) }));
  for (const c of list) {   // label spot = middle of the biggest ring's box
    let best = null, area = -1;
    for (const r of c.rings) {
      let a = 1e9, b = -1e9, d = 1e9, e = -1e9; for (let i = 0; i < r.lon.length; i++) { a = Math.min(a, r.lon[i]); b = Math.max(b, r.lon[i]); d = Math.min(d, r.lat[i]); e = Math.max(e, r.lat[i]); }
      if ((b - a) * (e - d) > area) { area = (b - a) * (e - d); best = [(a + b) / 2, (d + e) / 2, b - a]; }
    }
    c.label = best || [0, 0, 0];
  }
  return list;
}
const WorldData = {
  p: null,
  load() {   // once; resolves with the list (empty when world.js is missing: the map then shows the grid and the markers only)
    if (this.p) return this.p;
    this.p = new Promise((ok) => {
      const done = () => { WORLD = worldBuild(window.BYTE_WORLD || []); ok(WORLD); };
      if (window.BYTE_WORLD || typeof document === "undefined") return done();
      const s = document.createElement("script"); s.src = "world.js"; s.async = true; s.onload = done; s.onerror = done;
      document.head.appendChild(s);
    });
    return this.p;
  },
};
if (typeof window !== "undefined") window.WorldData = WorldData;
const mercY = (lat) => { const p = Math.max(-85.05, Math.min(85.05, lat)) * Math.PI / 180; return 0.5 - Math.log(Math.tan(Math.PI / 4 + p / 2)) / (2 * Math.PI); };
const mercLat = (v) => (2 * Math.atan(Math.exp((0.5 - v) * 2 * Math.PI)) - Math.PI / 2) * 180 / Math.PI;

class WorldMap {
  constructor(el, o = {}) {
    this.el = el; this.c = el.getContext("2d"); this.o = o; this.maxZ = o.maxZ || 8;
    this.u = 0.5; this.v = 0.38; this.z = 0; this.cells = []; this.markers = []; this.pointers = new Map();
    this.resize(); this.z = this.minZ(); this.set(o.lon ?? 10, o.lat ?? 30, o.z);
    el.style.touchAction = "none";
    el.addEventListener("wheel", (e) => { e.preventDefault(); this.zoomAt(e.offsetX, e.offsetY, -e.deltaY * 0.0022); }, { passive: false });
    el.addEventListener("dblclick", (e) => this.zoomAt(e.offsetX, e.offsetY, 1));
    el.addEventListener("pointerdown", (e) => { el.setPointerCapture(e.pointerId); this.pointers.set(e.pointerId, [e.offsetX, e.offsetY]); this.moved = false; this.dist = null; });
    el.addEventListener("pointermove", (e) => this.pointer(e));
    const end = (e) => { if (this.pointers.has(e.pointerId) && this.pointers.size === 1 && !this.moved && o.onTap) { const [x, y] = this.pointers.get(e.pointerId); o.onTap(...this.fromScreen(x, y)); } this.pointers.delete(e.pointerId); this.dist = null; };
    el.addEventListener("pointerup", end); el.addEventListener("pointercancel", end);
    new ResizeObserver(() => { this.resize(); this.z = Math.max(this.z, this.minZ()); this.draw(); }).observe(el);
  }
  resize() { const r = this.el.getBoundingClientRect(), d = window.devicePixelRatio || 1; this.w = Math.max(10, r.width); this.h = Math.max(10, r.height); this.el.width = Math.round(this.w * d); this.el.height = Math.round(this.h * d); this.c.setTransform(d, 0, 0, d, 0, 0); }
  minZ() { return Math.max(0, Math.log2(this.w / 256), Math.log2(this.h / 256) - 0.15); }
  W() { return 256 * Math.pow(2, this.z); }
  set(lon, lat, z) { if (z !== undefined) this.z = Math.max(this.minZ(), Math.min(this.maxZ, z)); this.u = (lon + 180) / 360; this.v = mercY(lat); this.clamp(); this.draw(); }
  clamp() { const W = this.W(); this.v = Math.max(this.h / 2 / W, Math.min(1 - this.h / 2 / W, this.v)); this.u = ((this.u % 1) + 1) % 1; }
  fromScreen(x, y) { const W = this.W(); return [mercLat(this.v + (y - this.h / 2) / W), ((this.u + (x - this.w / 2) / W) * 360 - 180 + 540) % 360 - 180]; }
  toScreen(lat, lon, off = 0) { const W = this.W(); return [this.w / 2 + (((lon + 180) / 360) - this.u + off) * W, this.h / 2 + (mercY(lat) - this.v) * W]; }
  zoomAt(x, y, dz) {
    const old = this.W(), mx = this.u + (x - this.w / 2) / old, my = this.v + (y - this.h / 2) / old;
    this.z = Math.max(this.minZ(), Math.min(this.maxZ, this.z + dz));
    const fresh = this.W(); this.u = mx - (x - this.w / 2) / fresh; this.v = my - (y - this.h / 2) / fresh; this.clamp(); this.draw();
  }
  pointer(e) {
    if (!this.pointers.has(e.pointerId)) return;
    const old = this.pointers.get(e.pointerId), fresh = [e.offsetX, e.offsetY];
    if (Math.hypot(fresh[0] - old[0], fresh[1] - old[1]) > 0 || this.pointers.size > 1) this.moved = this.moved || Math.hypot(fresh[0] - old[0], fresh[1] - old[1]) > 2;
    this.pointers.set(e.pointerId, fresh);
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (this.dist) this.zoomAt((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, Math.log2(d / this.dist));
      this.dist = d; this.moved = true; return;
    }
    const W = this.W(); this.u -= (fresh[0] - old[0]) / W; this.v -= (fresh[1] - old[1]) / W; this.clamp(); this.draw();
  }
  fit(points) {   // fit the view to [lat, lon] points
    if (!points.length) return;
    const lats = points.map((p) => p[0]), lons = points.map((p) => p[1]);
    const la0 = Math.min(...lats), la1 = Math.max(...lats), lo0 = Math.min(...lons), lo1 = Math.max(...lons);
    const spanU = Math.max((lo1 - lo0) / 360, 1e-6), spanV = Math.max(mercY(la0) - mercY(la1), 1e-6);
    const z = Math.log2(Math.min(this.w * 0.55 / spanU, this.h * 0.55 / spanV) / 256);
    this.set((lo0 + lo1) / 2, (la0 + la1) / 2, Math.min(z, 13));
  }
  color(n, f) { return getComputedStyle(this.el).getPropertyValue(n).trim() || f; }
  draw() {
    if (!WORLD.length && !this.waiting) { this.waiting = true; WorldData.load().then(() => { this.waiting = false; if (WORLD.length) this.draw(); }); }   // outlines arrive, then once more
    const c = this.c, W = this.W(), w = this.w, h = this.h;
    c.clearRect(0, 0, w, h);
    const current = this.color("--current", "#5BE0D0"), main = this.color("--main", "#5B7CFA"), land = main + "30", edge = main + "99", text2 = this.color("--text2", "#aab");
    const offsets = []; for (let k = -1; k <= 1; k++) { const x0 = w / 2 + (k - this.u) * W; if (x0 < w && x0 + W > 0) offsets.push(k); }
    // graticule: finer lines the closer you are
    const step = [0.005, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 45, 90].find((s) => s / 360 * W > 70) || 90;
    c.lineWidth = 1; c.strokeStyle = this.color("--edge", "rgba(255,255,255,.14)"); c.beginPath();
    const l0 = (this.u - w / 2 / W) * 360 - 180, l1 = (this.u + w / 2 / W) * 360 - 180;
    for (let lon = Math.floor(l0 / step) * step; lon <= l1 + step; lon += step) { const x = w / 2 + ((lon + 180) / 360 - this.u) * W; c.moveTo(x, 0); c.lineTo(x, h); }
    for (let lat = -85; lat <= 85; lat += step) { const y = this.toScreen(lat, 0)[1]; if (y > -2 && y < h + 2) { c.moveTo(0, y); c.lineTo(w, y); } }
    c.stroke();
    // land
    c.fillStyle = land; c.strokeStyle = edge; c.lineWidth = 0.8; c.lineJoin = "round";
    const dots = [], names = [];
    for (const k of offsets) for (const co of WORLD) {
      let seen = false;
      for (const r of co.rings) {
        let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; const n = r.lon.length, px = new Float32Array(n), py = new Float32Array(n);
        for (let i = 0; i < n; i++) {
          const x = w / 2 + ((r.lon[i] + 180) / 360 - this.u + k) * W, y = h / 2 + (mercY(r.lat[i]) - this.v) * W;
          px[i] = x; py[i] = y; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
        if (x1 < 0 || x0 > w || y1 < 0 || y0 > h) continue;
        seen = true;
        if (x1 - x0 < 0.8 && y1 - y0 < 0.8) continue;
        c.beginPath(); c.moveTo(px[0], py[0]); let last = 0;
        for (let i = 1; i < n; i++) { if (Math.abs(px[i] - px[last]) + Math.abs(py[i] - py[last]) < 0.6 && i < n - 1) continue; c.lineTo(px[i], py[i]); last = i; }
        c.closePath(); c.fill(); c.stroke();
      }
      if (!seen) continue;
      const [ln, lt, span] = co.label, sx = w / 2 + ((ln + 180) / 360 - this.u + k) * W, sy = h / 2 + (mercY(lt) - this.v) * W;
      if (sx < 0 || sx > w || sy < 0 || sy > h) continue;
      const big = span / 360 * W;
      if (big < 6) dots.push([sx, sy]);   // very small country or island: keep it visible as a dot
      if (big > 5 || this.z > 5) names.push([co.name, sx, sy, big]);
    }
    c.fillStyle = edge; for (const [x, y] of dots) { c.beginPath(); c.arc(x, y, 2.2, 0, 7); c.fill(); }
    // country names: biggest first, skip a name if it would overlap one already drawn
    c.font = "600 10.5px system-ui,sans-serif"; c.textAlign = "center"; c.fillStyle = text2;
    const used = []; names.sort((p, q) => q[3] - p[3]);
    for (const [nm, x, y, big] of names) {
      const tw = c.measureText(nm).width; if (tw > big * 1.6 && big > 6 && this.z < 6) continue;
      const box = [x - tw / 2 - 2, y - 7, x + tw / 2 + 2, y + 7];
      if (used.some((u) => box[0] < u[2] && box[2] > u[0] && box[1] < u[3] && box[3] > u[1])) continue;
      used.push(box); c.fillText(nm, x, y + 3.5);
    }
    // cells (network map)
    for (const k of offsets) for (const z of this.cells) {
      const [x0, y1] = this.toScreen(z[0], z[1], k), [x1, y0] = this.toScreen(z[0] + GRID, z[1] + GRID, k);
      if (x1 < 0 || x0 > w || y1 < 0 || y0 > h) continue;
      const m = [(x0 + x1) / 2, (y0 + y1) / 2], r = Math.max(7, Math.min(Math.abs(x1 - x0) / 2, 60) * (0.55 + Math.min(1, Math.log10(z[2] + 1) / 2) * 0.45));
      const g = c.createRadialGradient(m[0], m[1], 0, m[0], m[1], r * 1.8);
      g.addColorStop(0, current + "dd"); g.addColorStop(0.45, current + "55"); g.addColorStop(1, current + "00");
      c.fillStyle = g; c.beginPath(); c.arc(m[0], m[1], r * 1.8, 0, 7); c.fill();
      c.fillStyle = z.own ? "#fff" : current; c.beginPath(); c.arc(m[0], m[1], z.own ? 5 : 3.2, 0, 7); c.fill();
      if (z.own) { c.strokeStyle = main; c.lineWidth = 2; c.stroke(); }
      if (r > 14 && Math.abs(x1 - x0) > 34) { c.fillStyle = text2; c.font = "600 11px system-ui,sans-serif"; c.textAlign = "center"; c.fillText(z[2] > 1 ? String(z[2]) : "you", m[0], m[1] - r * 0.9 - 4); }
    }
    // exact markers (live location view only)
    for (const m of this.markers) {
      const [x, y] = this.toScreen(m.lat, m.lon);
      if (x < -20 || x > w + 20 || y < -20 || y > h + 20) continue;
      if (m.accuracy) { const rr = Math.max(8, m.accuracy / (40075016 * Math.cos(m.lat * Math.PI / 180) / W)); c.fillStyle = main + "22"; c.beginPath(); c.arc(x, y, Math.min(rr, 140), 0, 7); c.fill(); }
      c.fillStyle = m.me ? "#fff" : current; c.strokeStyle = main; c.lineWidth = 2.5; c.beginPath(); c.arc(x, y, 7, 0, 7); c.fill(); c.stroke();
      c.fillStyle = this.color("--text", "#fff"); c.font = "600 12px system-ui,sans-serif"; c.textAlign = "center"; c.fillText(m.name, x, y - 13);
    }
  }
}

// --- Live location -----------------------------------------------------------------------------------------
const DURATIONS = [[15, "15 min"], [60, "1 hour"], [480, "8 hours"]];
const LiveLocation = {
  s: JSON.parse(localStorage.getItem("byte.live") || "null"),   // my running share {until, contacts, route, id}
  selected: new Set(), duration: 60, route: "direct", seen: new Map(), fix: null, watch: null, timer: null, error: "", sent: {},
  persist() { if (this.s) localStorage.setItem("byte.live", JSON.stringify(this.s)); else localStorage.removeItem("byte.live"); },
  contacts() { return Object.values(S.chats || {}).filter((k) => k && k.adr); },
  isNear(adr) { const l = S.chatNearby || S.nearby || []; return !!l.find((n) => n.adr === adr); },
  running() { return !!(this.s && this.s.until > Date.now()); },
  async start() {
    if (!this.selected.size) return toast("Tap at least one friend first");
    if (!navigator.geolocation) return toast("This device has no location sensor");
    this.s = { id: Math.random().toString(36).slice(2, 10), until: Date.now() + this.duration * 60000, contacts: [...this.selected], route: this.route, since: Date.now() };
    this.persist(); this.error = ""; this.begin(); draw();
  },
  begin() {
    if (!this.running()) return this.end(false);
    if (!this.watch && navigator.geolocation) this.watch = navigator.geolocation.watchPosition(
      (p) => { this.fix = { lat: p.coords.latitude, lon: p.coords.longitude, acc: Math.round(p.coords.accuracy || 0), time: Date.now() / 1000 }; this.error = ""; },
      (e) => { this.error = e && e.code === 1 ? "Location permission is off. Allow it in the system settings." : "No location fix yet"; },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 });
    if (!this.timer) { this.timer = setInterval(() => this.tick(), 5000); this.tick(); }
  },
  async tick() {
    if (!this.running()) return this.end(true);
    if (!this.fix) return;
    const s = this.s;
    for (const adr of s.contacts) {
      // default: phone to phone. Without a direct link nothing is sent (no queueing at carriers); via BYTE network only if chosen.
      if (s.route !== "mesh" && !this.isNear(adr)) { this.sent[adr] = "waiting for a direct link"; continue; }
      const r = await Chat.send(adr, { live: { t: "pos", id: s.id, lat: +this.fix.lat.toFixed(6), lon: +this.fix.lon.toFixed(6), acc: this.fix.acc, time: this.fix.time, until: s.until }, routes: s.route === "mesh" ? ["bluetooth", "wifi", "direct", "internet"] : ["bluetooth", "wifi", "direct"] });
      this.sent[adr] = r && r.delivered ? "delivered " + ago(this.fix.time) : "on its way";
    }
    if (S.page === "live") this.refresh();
  },
  async end(sendStop) {
    const s = this.s;
    if (this.watch != null && navigator.geolocation) navigator.geolocation.clearWatch(this.watch);
    this.watch = null; clearInterval(this.timer); this.timer = null; this.fix = null;
    if (s && sendStop) for (const adr of s.contacts) await Chat.send(adr, { live: { t: "stop", id: s.id }, routes: s.route === "mesh" ? ["bluetooth", "wifi", "direct", "internet"] : ["bluetooth", "wifi", "direct"] });
    this.s = null; this.sent = {}; this.persist(); if (S.page === "live") draw();
  },
  // incoming: only exact data of friends who chose me, kept in memory only, gone when their time is over
  incoming(x) {
    const m = x.m.live, from = x.from;
    if (!m || typeof m !== "object") return;
    if (m.t === "stop") { this.seen.delete(from); }
    else if (m.t === "pos" && Number.isFinite(m.lat) && Number.isFinite(m.lon) && Math.abs(m.lat) <= 90 && Math.abs(m.lon) <= 180) {
      const fresh = !this.seen.has(from);
      this.seen.set(from, { name: x.name || (S.chats[from] && S.chats[from].name) || "Friend", lat: m.lat, lon: m.lon, acc: m.acc || 0, time: m.time || Date.now() / 1000, until: Math.min(+m.until || 0, Date.now() + 8 * 3600e3) });
      if (fresh) toast((x.name || "A friend") + " is sharing a live location with you");
    }
    if (S.page === "live") this.refresh();
  },
  cleanup() { for (const [k, v] of this.seen) if (v.until < Date.now()) this.seen.delete(k); },
  updateMap() {
    const kk = this.map; if (!kk) return;
    this.cleanup();
    kk.markers = [...this.seen.values()].map((v) => ({ lat: v.lat, lon: v.lon, name: v.name, accuracy: v.acc }));
    if (this.fix && this.running()) kk.markers.push({ lat: this.fix.lat, lon: this.fix.lon, name: "You", me: true, accuracy: this.fix.acc });
    if (!this.fitted && kk.markers.length) { kk.fit(kk.markers.map((m) => [m.lat, m.lon])); this.fitted = true; }
    kk.draw();
  },
  refresh() {
    const r = $("#lv-status"); if (!r) return;
    this.cleanup();
    r.innerHTML = this.statusHtml(); this.bind(); this.updateMap();
  },
  statusHtml() {
    const own = this.running() ? `<div class="row"><div class="tile">${ic("pin")}</div><div class="t"><b>You are sharing</b><small>${remaining(this.s.until)} left · ${this.s.contacts.length} friend${this.s.contacts.length > 1 ? "s" : ""} · ${this.s.route === "mesh" ? "direct + BYTE network" : "phone to phone"}</small></div><button class="chip on" id="lv-stop">${ic("stop")} Stop</button></div>
      ${this.s.contacts.map((a) => `<div class="row"><div class="t"><small style="margin:0;color:var(--text)">${esc((S.chats[a] || {}).name || "Friend")} · ${esc(this.sent[a] || (this.fix ? "sending…" : "waiting for a location fix"))}</small></div></div>`).join("")}
      ${this.error ? `<div class="row"><div class="t"><small style="color:#F2A65A;margin:0">${esc(this.error)}</small></div></div>` : ""}` : "";
    const others = [...this.seen.entries()].map(([a, v]) => `<div class="row"><div class="tile quiet">${ic("pin")}</div><div class="t"><b>${esc(v.name)}</b><small>updated ${ago(v.time)} · ends in ${remaining(v.until)}</small></div><button class="chip" data-lv-show="${esc(a)}">Show</button></div>`).join("");
    return (own || others) ? `<div class="glass card"><h2>Live now</h2>${own}${others}</div>` : "";
  },
  bind() {
    const stp = $("#lv-stop"); if (stp) stp.onclick = () => this.end(true);
    document.querySelectorAll("[data-lv-show]").forEach((b) => (b.onclick = () => { const v = this.seen.get(b.dataset.lvShow); if (v && this.map) this.map.set(v.lon, v.lat, 15); }));
  },
};
// letters of this feature never show up in the chat history
{
  const old = window.NrApp && window.NrApp.incoming ? window.NrApp.incoming.bind(window.NrApp) : null;
  window.NrApp = window.NrApp || {};
  window.NrApp.incoming = async (x) => {
    if (x && x.m && x.m.live) { LiveLocation.incoming(x); return true; }
    return old ? old(x) : false;
  };
}
if (LiveLocation.s) { if (LiveLocation.running()) window.addEventListener("DOMContentLoaded", () => LiveLocation.begin()); else { LiveLocation.s = null; LiveLocation.persist(); } }

// --- Pages ---------------------------------------------------------------------------------------------------
const EX = { map: null, picking: false, data: null, timer: null };

async function drawExplorerMap() {
  const cv = $("#ex-canvas"); if (!cv) return;
  if (!EX.map || EX.map.el !== cv) {
    EX.map = new WorldMap(cv, { onTap: (lat, lon) => { if (EX.picking) pickRegion(lat, lon); } });
    $("#ex-plus").onclick = () => EX.map.zoomAt(EX.map.w / 2, EX.map.h / 2, 1);
    $("#ex-minus").onclick = () => EX.map.zoomAt(EX.map.w / 2, EX.map.h / 2, -1);
    const e = MapData.ownCell(); if (e) EX.map.set(e[1] + 1, e[0] + 1, 3);
  }
  const cells = await MapData.cells();   // null unless I share my own region
  EX.totals = await MapData.totals();
  EX.map.cells = cells || [];
  EX.map.draw();
  const hint = $("#ex-hint");
  if (hint) hint.innerHTML = (!S.mesh && !Core.connected && !Core.demo && !(EX.totals && EX.totals.devices)) ? `<div class="glass exk-map-hint"><b>Not on BYTE yet, no data</b><small>The map fills as soon as your node sees the network.</small></div>` : cells ? "" : EX.picking ? `<div class="glass exk-map-hint"><b>Tap the map where you are</b><small>Only the region (about 200 km) is kept.</small></div>` : `<div class="glass exk-map-hint"><b>${ic("lock")} Share your location to see the network map</b><small>Only a rough region, never an exact spot. You can stop any time.</small></div>`;
  const t = $("#ex-share");
  if (t) {
    const z = MapData.ownCell();
    t.innerHTML = `<div class="row"><div class="t"><b>Show my region on the map</b><small>${z ? "Sharing a region of about 200 km. No exact position, no IP address." : "Off. Others cannot see you, and you see only totals."}</small></div><button class="switch ${z ? "on" : ""}" id="ex-switch" aria-label="Share my rough region"></button></div>
      ${z ? `<div class="chips" style="margin-top:6px"><button class="chip" id="ex-again">Use my device region</button><button class="chip" id="ex-pick">Pick on map</button></div>` : EX.picking ? `<div class="chips" style="margin-top:6px"><button class="chip" id="ex-cancel">Cancel</button></div>` : ""}`;
    $("#ex-switch").onclick = () => { if (MapData.shared()) { MapData.share(null).then(drawExplorerMap); } else startSharing(); };
    const n = $("#ex-again"); if (n) n.onclick = startSharing;
    const w = $("#ex-pick"); if (w) w.onclick = () => { EX.picking = true; drawExplorerMap(); };
    const a = $("#ex-cancel"); if (a) a.onclick = () => { EX.picking = false; drawExplorerMap(); };
  }
}
function pickRegion(lat, lon) {   // exact tap is rounded at once and dropped
  EX.picking = false; MapData.share(cellOf(lat, lon)).then(() => { const e = MapData.ownCell(); EX.map.set(e[1] + 1, e[0] + 1, 3); drawExplorerMap(); });
}
function startSharing() {
  if (!navigator.geolocation) { EX.picking = true; toast("No location sensor: tap the map to pick your region"); return drawExplorerMap(); }
  navigator.geolocation.getCurrentPosition(
    (p) => pickRegion(p.coords.latitude, p.coords.longitude),
    () => { EX.picking = true; toast("No location available: tap the map to pick your region"); drawExplorerMap(); },
    { enableHighAccuracy: false, maximumAge: 600000, timeout: 8000 });
}
// The Explorer page itself (tabs, transactions, accounts) is in explorer-tabs.js; its Map tab draws with drawExplorerMap.

PAGES.live = () => `<div id="lv-status"></div>
  <div class="glass card"><h2>Share my live location</h2>
    ${LiveLocation.contacts().length ? `<small class="exk-attr">Tap the friends who may see where you are.</small><div class="who" id="lv-contacts" style="margin-top:8px">${LiveLocation.contacts().map((k) => `<button class="device ${LiveLocation.selected.has(k.adr) ? "selected" : ""}" data-lv-k="${esc(k.adr)}"><span class="round glassy">${ic("phone")}</span>${esc(k.name)}</button>`).join("")}</div>
    <h2 style="margin-top:14px">For how long</h2><div class="chips full" id="lv-duration">${DURATIONS.map(([m, n]) => `<button class="chip ${LiveLocation.duration === m ? "on" : ""}" data-lv-d="${m}">${n}</button>`).join("")}</div>
    <h2 style="margin-top:14px">Route</h2><div class="chips full" id="lv-route"><button class="chip ${LiveLocation.route === "direct" ? "on" : ""}" data-lv-w="direct">Phone to phone</button><button class="chip ${LiveLocation.route === "mesh" ? "on" : ""}" data-lv-w="mesh">+ BYTE network</button></div>
    <small class="exk-attr">Phone to phone uses Bluetooth, Wi-Fi or sound and needs the friend nearby. The BYTE network is optional.</small>
    <div style="margin-top:12px"><button class="chip on" id="lv-start" style="width:100%;padding:13px" ${LiveLocation.running() ? "disabled" : ""}>${LiveLocation.running() ? "Already sharing" : "Start sharing"}</button></div>` : `<div class="empty">Add a friend in Chat first, then you can share your live location with them.</div>`}
    <small class="exk-attr" style="display:flex;gap:6px;align-items:center;margin-top:10px">${ic("lock", "i")} End-to-end encrypted, only to the friends you pick. Never public, never on the network map. Stop any time.</small></div>
  <div class="glass card exk"><h2>Live map</h2><div class="exk-frame" style="height:260px"><canvas id="lv-canvas" aria-label="Live map"></canvas>
    <div class="exk-buttons"><button class="round glassy" id="lv-plus" aria-label="Zoom in">${ic("plus")}</button><button class="round glassy" id="lv-minus" aria-label="Zoom out"><svg class="i" viewBox="0 0 24 24"><path d="M5 12h14"/></svg></button></div></div></div>`;
AFTER.live = () => {
  const L = LiveLocation;
  L.map = new WorldMap($("#lv-canvas"), { maxZ: 17, lon: 10, lat: 40, z: 2 }); L.fitted = false;
  $("#lv-plus").onclick = () => L.map.zoomAt(L.map.w / 2, L.map.h / 2, 1);
  $("#lv-minus").onclick = () => L.map.zoomAt(L.map.w / 2, L.map.h / 2, -1);
  document.querySelectorAll("[data-lv-k]").forEach((b) => (b.onclick = () => { const a = b.dataset.lvK; L.selected.has(a) ? L.selected.delete(a) : L.selected.add(a); b.classList.toggle("selected"); }));
  document.querySelectorAll("[data-lv-d]").forEach((b) => (b.onclick = () => { L.duration = +b.dataset.lvD; document.querySelectorAll("[data-lv-d]").forEach((x) => x.classList.toggle("on", x === b)); }));
  document.querySelectorAll("[data-lv-w]").forEach((b) => (b.onclick = () => { L.route = b.dataset.lvW; document.querySelectorAll("[data-lv-w]").forEach((x) => x.classList.toggle("on", x === b)); }));
  const st = $("#lv-start"); if (st) st.onclick = () => L.start();
  L.refresh();
  clearInterval(L.display); L.display = setInterval(() => { if (S.page === "live") L.refresh(); else clearInterval(L.display); }, 2000);
};

{
  const st = document.createElement("style");
  st.textContent = `
  .exk-tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin-bottom:6px}
  .exk-tiles>div{background:var(--card);border:1px solid var(--edge);border-radius:20px;padding:10px 6px;text-align:center}
  .exk-tiles b{display:block;font-size:22px}.exk-tiles small{display:block;color:var(--text2);font-size:11.5px;margin-top:2px}
  .exk-id{font-size:12.5px;padding:4px 10px;border-radius:99px;background:var(--card);border:1px solid var(--edge);color:var(--text)}
  .exk-paths{display:flex;flex-wrap:wrap;gap:8px}
  .exk-path{display:flex;align-items:center;gap:7px;padding:8px 12px;border-radius:99px;background:var(--card);border:1px solid var(--edge);font-size:13px}
  .exk-path b{font-weight:600}.exk-path small{color:var(--text2);font-size:11.5px}
  .exk-path .dot{width:8px;height:8px;border-radius:50%;background:var(--text3)}
  .exk-path.on{border-color:color-mix(in srgb,var(--current) 60%,var(--edge))}.exk-path.on .dot{background:var(--current);box-shadow:0 0 0 4px color-mix(in srgb,var(--current) 20%,transparent)}
  .exk-frame{position:relative;height:300px;border-radius:24px;overflow:hidden;border:1px solid var(--edge);background:color-mix(in srgb,var(--ground) 55%,transparent)}
  .exk-frame canvas{width:100%;height:100%;display:block;cursor:grab}
  .exk-buttons{position:absolute;right:10px;bottom:10px;display:grid;gap:8px}.exk-buttons .round{width:40px;height:40px}.exk-buttons svg{width:18px;height:18px;stroke:var(--text)}
  .exk-hint{position:absolute;left:10px;right:60px;top:10px;pointer-events:none}
  .exk-map-hint{padding:10px 14px;border-radius:20px}.exk-map-hint b{display:flex;gap:6px;align-items:center;font-size:14px}.exk-map-hint b svg{width:16px;height:16px;stroke:var(--text)}
  .exk-map-hint small{display:block;color:var(--text2);font-size:12px;margin-top:2px}
  .exk-attr{color:var(--text3);font-size:11.5px;display:block;margin-top:6px}
  .device.selected .round{background:linear-gradient(140deg,var(--vaf),var(--vbf));border-color:transparent}.device.selected .round svg{stroke:#fff}`;
  document.head.appendChild(st);
}

// The Explorer is no own tab any more (owner 12.12. 09:02, app.js navList): it opens from the Wallet
{
  const wallet = PAGES.start;
  PAGES.start = (...a) => wallet(...a) + `<div class="glass card"><div class="row" data-push="explorer" style="cursor:pointer"><div class="tile quiet">${ic("explorer")}</div><div class="t"><b>Explorer</b><small>Rounds, payments and devices of the network</small></div>${ic("arrow")}</div></div>`;
}
