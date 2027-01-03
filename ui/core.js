// Core interface of the BYTE app: the one place through which every UI talks to the BYTE node.
// Ways to the node (in this order):
//   1. Android shell: window.BYTEHost.call(path, json) (synchronous, runs in the background thread of the WebView)
//   2. Desktop/iPhone shell: fetch("/core" + path) over the app's own scheme, the shell forwards to the node
//   3. In a normal browser (development): directly to http://127.0.0.1:8470
// If no node answers, the app shows honest empty states. Sample values exist only in the explicit demo mode (?demo).

const NODE_DIRECT = "http://127.0.0.1:8470";

function hostKind() {
  if (window.BYTEHost && window.BYTEHost.call) return "android";
  if (window.BYTE_SHELL) return "shell";
  return "browser";
}

// No core running (normal on PC, Ultrabook and Phone B: they run the mesh node only): Windows needs about 2 s to refuse a
// connection to a closed local port, and the app asked three times every 3 s (6 s per round, measured 11.12.).
// After a failed call the core is left alone for CORE_REST_MS, then tried once again. A core that never answered gets
// CORE_FIRST_MS (a running local core answers in milliseconds), one that answered before the usual 4 s.
const CORE_REST_MS = 60000, CORE_FIRST_MS = 1000;
let coreRestUntil = 0, coreSeen = false;
async function raw(path, data) {
  const kind = hostKind();
  const body = data === undefined ? null : JSON.stringify(data);
  if (Date.now() < coreRestUntil) throw new Error("no node");
  try {
    if (kind === "android") {
      const t = window.BYTEHost.call(path, body || "");
      if (!t) throw new Error("no node");
      return JSON.parse(t);
    }
    const url = kind === "shell" ? "/core" + path : NODE_DIRECT + path;
    const r = await fetch(url, {
      method: body ? "POST" : "GET", cache: "no-store",
      headers: body ? { "Content-Type": "application/json" } : {}, body,
      signal: AbortSignal.timeout ? AbortSignal.timeout(coreSeen || body ? 4000 : CORE_FIRST_MS) : undefined,
    });
    if (r.status === 502 || r.status === 504) throw new Error("no node");   // the shell found no core behind /core
    if (!r.ok) throw new Error("HTTP " + r.status);
    coreSeen = true;
    return r.json();
  } catch (e) {
    if (e && (e.message === "no node" || e.name === "TypeError" || e.name === "TimeoutError" || e.name === "AbortError")) coreRestUntil = Date.now() + (coreSeen ? 5000 : CORE_REST_MS);   // a core that answered before: short pause only
    throw e;
  }
}

// Plain words for a failed call (release run 18, task b5c1). The raw text of a transport error («TypeError: Failed to
// fetch», «HTTP 500», «no node», «TimeoutError») tells nobody what to do next, and a bare quoted word is a field the node
// missed; the node's own sentences («Unknown recipient», «The code has 8 characters») pass through. `fallback` is the
// caller's own sentence for a text that is still no sentence.
function errText(e, fallback) {
  const raw = e == null ? "" : (typeof e === "string" ? e : (e.message || String(e))).replace(/^\w*Error:\s*/, "").trim();
  if (!raw || raw === "no node" || /failed to fetch|networkerror|load failed|network request failed|ERR_CONNECTION/i.test(raw))
    return "The BYTE node on this device does not answer · open the app again; History shows what was booked";
  if (/^(TimeoutError|AbortError)|timed? ?out|aborted/i.test(raw)) return "The BYTE node took too long to answer · try again in a moment";
  const m = /^HTTP (\d{3})$/.exec(raw);
  if (m) return m[1] === "403" ? "Not allowed from here" : m[1] === "404" ? "The node does not know this request · update the app and the node to the same version"
    : `The node answered with an error (HTTP ${m[1]}) · try again; if it stays, restart BYTE`;
  if (/^'[^']*'$/.test(raw)) return `missing field ${raw}`;
  if (/^\[object|^undefined$|^null$|^\w*Error$/.test(raw)) return fallback || "That did not work · try again";
  return raw;
}
window.errText = errText;

// Device: chip check and fingerprint come from the shell (not from the node).
async function deviceInfo() {
  try {
    if (hostKind() === "android") return JSON.parse(window.BYTEHost.device());
    if (hostKind() === "shell") { const r = await fetch("/host/device", { cache: "no-store" }); if (r.ok) return r.json(); }
  } catch (e) { /* fall through */ }
  return { platform: "Browser", chip: { kind: "none", one_shot: false, attested: false, text: "A browser has no chip." }, fingerprint: false };
}

// Cellular situation (Android only; otherwise null = no cellular, nothing to protect)
async function cellularInfo() {
  try { if (hostKind() === "android") return JSON.parse(window.BYTEHost.cellular()); } catch (e) { /* no cellular knowledge */ }
  return null;
}

async function confirmFingerprint(reason) {
  try {
    if (hostKind() === "android") {
      return await new Promise((ok) => { window.__fingerprintReply = ok; window.BYTEHost.fingerprint(reason); });
    }
    if (hostKind() === "shell") {
      const r = await fetch("/host/fingerprint", { method: "POST", body: JSON.stringify({ reason }) });
      if (r.ok) return (await r.json()).ok;
    }
  } catch (e) { /* fallback below */ }
  return null; // no biometrics: the UI confirms with a button
}

// --- Preview without a node (clearly labeled) -----------------------------------------------------
const PREVIEW = {
  name: "This device", security: "software", proof: "", online: false, balance: 125000, receipts: 4,
  waiting: [{ id: "v1", from: "Ultrabook", amount: 25000 }], price: 1,
  events: [
    { seq: 1, type: "in", time: Date.now() / 1000 - 3600, from: "Phone Lea", amount: 100000, chip: true },
    { seq: 2, type: "reconcile", time: Date.now() / 1000 - 1800, peer: "Router", new_here: 2 },
    { seq: 3, type: "in", time: Date.now() / 1000 - 600, from: "Ultrabook", amount: 25000, chip: false },
    { seq: 4, type: "out", time: Date.now() / 1000 - 120, to: "Router", amount: 3800, waiting: false, via: "" },
  ],
};
const PREVIEW_ACCOUNT = { balance: 840000, words_saved: true };
const PREVIEW_NEARBY = [
  { name: "Ultrabook", adr: "a", security: "tpm", proof: "", price: 0, via: "" },
  { name: "Phone Lea", adr: "b", security: "tee", proof: "Google root", price: 1, via: "" },
  { name: "Router", adr: "c", security: "software", proof: "", price: 2, via: "Ultrabook" },
];

// Honest empty state when no node answers (normal operation)
const EMPTY_STATE = { name: "This device", security: "software", proof: "", online: false, balance: 0, receipts: 0, waiting: [], events: [], price: 0 };
// Lite view thresholds (see LITE below): one repaint over 2.5 s, or three over 0.8 s
const LITE_ONE_MS = 2500, LITE_SLOW_MS = 800, LITE_SLOW_N = 3;
// Sample values only on request: ?demo in the address or localStorage byte.demo = "1" (development), never by default
const DEMO = (() => { try { return new URLSearchParams(location.search).has("demo") || localStorage.getItem("byte.demo") === "1"; } catch (e) { return false; } })();
// Lite view: same layout, flat surfaces without blur, glass, shadows or motion (ui/style.css, html.lite). On by itself as soon as
// a repaint takes too long (weak device, painting in software: one tap cost 6.5 s on the Phone B), remembered in localStorage
// byte.lite = "1"; also forced by ?lite in the address (the desktop app sets it with BYTE_LITE=1).
const LITE = (() => {
  const html = document.documentElement;
  const on = () => { html.classList.add("lite"); try { localStorage.setItem("byte.lite", "1"); } catch (e) { /* private mode */ } };
  // An old engine (index.html marks the root .oldengine: Chromium 81 on the phone B) paints the shadows, the page fade and the
  // transitions slowly: four tab switches cost its main thread 2.5 s, in the lite view 1.1 s (CDP, 31.12.2026, task 5ba4).
  // There the lite view is on from the start without being remembered, so a WebView update brings the full look back;
  // the owner can switch it off (Settings > Appearance, byte.lite = "0") or on (byte.lite = "1") on any device.
  const oldEngine = html.classList.contains("oldengine");
  let stored = null; try { stored = localStorage.getItem("byte.lite"); } catch (e) { /* no storage */ }
  const st = { slow: 0, oldEngine,
    on() { return html.classList.contains("lite"); },
    set(v) { html.classList.toggle("lite", !!v); stored = v ? "1" : "0"; try { localStorage.setItem("byte.lite", stored); } catch (e) { /* private mode */ } },
  };
  try { if (new URLSearchParams(location.search).has("lite") || stored === "1" || (oldEngine && stored !== "0")) { html.classList.add("lite"); return st; } } catch (e) { /* no storage */ }
  // Time from now until the frame after the next one is painted (covers script, layout and paint); hidden windows do not count
  // The one-shot rule (one very slow repaint) is for taps only: the first paint after a fresh install or update is slow on any
  // phone once (cold caches) and switched the Phone C to the lite view at every install (12.12.); from load it only counts as one slow.
  const measure = (ev) => {
    const fromLoad = ev === true;
    if (html.classList.contains("lite") || stored === "0" || document.visibilityState !== "visible") return;   // «off» by the owner stays off
    const t0 = performance.now();
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const dt = performance.now() - t0;
      if (document.visibilityState !== "visible") return;
      if ((dt > LITE_ONE_MS && !fromLoad) || (dt > LITE_SLOW_MS && ++st.slow >= LITE_SLOW_N)) on();
    }));
  };
  addEventListener("load", () => setTimeout(() => measure(true), 300));
  addEventListener("click", measure, true);   // capture: before the page reacts, so the measurement covers its repaint
  return st;
})();

const Core = {
  connected: false,
  preview: false,
  demo: DEMO,
  // Diagnosis for the owner's own tools: on Android the shell writes it into the app's own folder (Diag.java,
  // docs/DIAGNOSE.md); on every other host this does nothing.
  diag(key, o) { try { if (hostKind() === "android" && window.BYTEHost.diag) window.BYTEHost.diag(key, JSON.stringify(o || {})); } catch (e) { /* diagnosis only */ } },
  // State of the node inside the Android app ({state, log}); null on other hosts
  nodeState() { try { return hostKind() === "android" && window.BYTEHost.nodeRun ? JSON.parse(window.BYTEHost.nodeRun()) : null; } catch (e) { return null; } },

  async status() {
    try {
      const s = await raw("/status"); this.connected = true; this.preview = false;
      if (s && s.unit && window.UNIT && UNIT.apply) UNIT.apply(s.unit);   // the unit of this network (units:8 or legacy, task 44bc)
      return s;
    } catch (e) { this.connected = false; this.preview = DEMO; return DEMO ? PREVIEW : EMPTY_STATE; }
  },
  async nearby() {
    if (this.preview) return PREVIEW_NEARBY;
    try { return await raw("/nearby"); } catch (e) { return []; }
  },
  async pay(adr, amount) {
    if (this.preview) {
      if (amount > PREVIEW.balance) return { ok: false, text: "That is more than you have." };
      PREVIEW.balance -= amount;
      const n = PREVIEW_NEARBY.find((x) => x.adr === adr);
      PREVIEW.events.push({ seq: Date.now(), type: "out", time: Date.now() / 1000, to: n ? n.name : "?", amount, waiting: !PREVIEW.proof });
      return { ok: true, preview: true };
    }
    return raw("/action/pay", { to: adr, amount });
  },
  // Account (online, 12 words; core module): /account/status, /action/move
  async account() {
    if (this.preview) return PREVIEW_ACCOUNT;
    try { const k = await raw("/account/status"); return k && k.balance !== undefined ? k : null; } catch (e) { return null; }
  },
  async move(from, amount) {
    if (this.preview) {
      const source = from === "purse" ? PREVIEW : PREVIEW_ACCOUNT, target = from === "purse" ? PREVIEW_ACCOUNT : PREVIEW;
      if (amount > source.balance) return { ok: false, text: "That is more than you have." };
      source.balance -= amount; target.balance += amount; return { ok: true, preview: true };
    }
    return raw("/action/move", { from, amount });
  },
  async words() {
    if (this.preview) return null;
    try { const r = await raw("/account/words"); return r && r.words ? r.words : null; } catch (e) { return null; }
  },
  async info() { try { return await raw("/info"); } catch (e) { return null; } },
  deviceInfo, cellularInfo, confirmFingerprint, hostKind,
};

// A payment from a device with an attested one-shot key counts offline (single rule), otherwise it is a cheque.
function hasChip(x) { return !!(x && x.proof); }

// Mesh (internet exit, BYTE pages): the node offers /mesh/*. No fetch by the shell itself any more: the browser loads only
// through a BYTE gateway (docs/HOSTING.md); the unused direct way (/host/fetch, BYTEHost.fetch) went with audit 6373 G9 (task 3812).
const Mesh = {
  async pages() {
    try { return await raw("/mesh/pages"); } catch (e) { return null; }
  },
  async measure() {
    // small probe to the node: round trip and roughly the rate
    const t0 = performance.now();
    try { await raw("/status"); } catch (e) { return null; }
    return { ms: Math.round(performance.now() - t0) };
  },
};

// Mesh node (byte-network, docs/INTERFACE.md): share internet, relay, browser through an exit.
// The access token lives only in the shell; the UI calls /mesh/<path> or BYTEHost.mesh(path, json).
// One answer for everybody who asks the same thing at the same time (12.12.2026): Home, Earn, the call screen, the whole-device
// strip and the nearby list each poll the node every 1.5-3 s and asked the same path twice within a second (5.3 requests/s on the
// PC at rest). A GET in flight is shared and its answer kept for SHARE_MS; any POST (a change) forgets everything, so the next read
// is fresh. Every caller gets its own copy, nobody can change another one's data.
const meshShared = { live: new Map(), SHARE_MS: 900, copy: (r) => (r === null || r === undefined ? r : JSON.parse(JSON.stringify(r))) };
async function meshRaw(path, data, read) {
  // a POST is an action: the shared GETs are fresh after it. `read` = a query sent as POST (Explorer search), no action:
  // it keeps the shared GETs (0.64 cleared them every 5 s while the Explorer was open, task 27a7)
  if (data !== undefined) { if (!read) meshShared.live.clear(); return meshRawOnce(path, data); }
  const now = Date.now(), k = meshShared.live.get(path);
  if (k && (k.pending || now - k.t < meshShared.SHARE_MS)) return k.p.then(meshShared.copy);
  const e = { t: now, pending: true, p: null };
  e.p = meshRawOnce(path).then((r) => { e.pending = false; e.t = Date.now(); return r; }, (err) => { meshShared.live.delete(path); throw err; });
  meshShared.live.set(path, e);
  return e.p.then(meshShared.copy);
}
// The same for the shell's /host/* reads that several pollers share (chat neighbours and state, node, connection, internet);
// the chat inbox is not shared (reading it takes the letters out).
(() => {
  if (typeof window === "undefined" || typeof window.fetch !== "function") return;
  const orig = window.fetch.bind(window), live = new Map(), SHARE = ["/host/node", "/host/chat/nearby", "/host/chat/state", "/host/connection", "/host/internet"];
  window.fetch = (url, opt) => {
    const u = typeof url === "string" ? url : (url && url.url) || "";
    if (!u.startsWith("/host/")) return orig(url, opt);
    const get = !opt || !opt.method || String(opt.method).toUpperCase() === "GET";
    if (!get) { live.clear(); return orig(url, opt); }
    if (!SHARE.includes(u.split("?")[0])) return orig(url, opt);
    const now = Date.now(), k = live.get(u);
    if (k && (k.pending || now - k.t < meshShared.SHARE_MS)) return k.p.then((r) => r.clone());
    const e = { t: now, pending: true, p: null };
    e.p = orig(url, opt).then((r) => { e.pending = false; e.t = Date.now(); return r; }, (err) => { live.delete(u); throw err; });
    live.set(u, e);
    return e.p.then((r) => r.clone());
  };
})();
async function meshRawOnce(path, data) {
  const body = data === undefined ? null : JSON.stringify(data);
  if (hostKind() === "android") {
    // asynchronous, so the UI does not freeze while loading
    if (window.BYTEHost.meshAsync) {
      return new Promise((ok) => {
        const id = "n" + Math.random().toString(36).slice(2);
        (window.__mesh = window.__mesh || {})[id] = (t) => { delete window.__mesh[id]; ok(t ? JSON.parse(t) : null); };
        window.BYTEHost.meshAsync(id, path, body || "");
      });
    }
    if (!window.BYTEHost.mesh) return null;
    const t = window.BYTEHost.mesh(path, body || "");
    return t ? JSON.parse(t) : null;
  }
  if (hostKind() !== "shell") return null;
  const r = await fetch("/mesh" + path, { method: body ? "POST" : "GET", cache: "no-store", headers: body ? { "Content-Type": "application/json" } : {}, body });
  if (!r.ok) { try { return { error: (await r.json()).error || ("HTTP " + r.status) }; } catch (e) { return null; } }
  return r.json();
}
const MeshNode = {
  async status() {
    try {
      const s = await meshRaw("/status");
      if (s && s.unit && window.UNIT && UNIT.apply) UNIT.apply(s.unit);   // the unit of this network (units:8 or legacy, task 44bc)
      return s && s.name ? s : null;
    } catch (e) { return null; }
  },
  async settings(d) { try { return await meshRaw("/settings", d); } catch (e) { return null; } },
  // amount: units as a Number or a digit string (exact above 2^53); ref: the app's reference, the node answers the same
  // ref with the payment made before instead of a second one (byte-mesh node.pay, task eedf)
  async pay(node, amount, ref) {
    if (!node) return { ok: false, text: "No route to this device" };
    const r = await meshRaw("/pay", Object.assign({ to: node, amount, gift: true }, ref ? { ref } : {}));
    if (!r || r.error) return { ok: false, text: (r && r.error) || "Sending did not work" };
    const st = r.stat || {};
    return { ok: true, state: st.state, rid: st.rid, repeat: !!st.repeat };
  },
  async routes(target, bytes, relays) { try { return await meshRaw("/routes", Object.assign({ area: "browse", target, bytes }, relays !== undefined && relays !== null ? { relays } : {})); } catch (e) { return null; } },   // relays = the override of «Use X relays now» (0.111)
  // the account's words (byte-mesh mesh/words.py): 24 words = the account key of this device, 12 = a desktop account; owner only
  async words() { try { return await meshRaw("/account/words"); } catch (e) { return null; } },
  async restore(d) { try { return await meshRaw("/account/restore", d); } catch (e) { return null; } },
  async browser(target, address, form, relays) { try { return await meshRaw("/browser", Object.assign({ target, address, form }, relays !== undefined && relays !== null ? { relays } : {})); } catch (e) { return null; } },
};
// "Run as node": the app starts the mesh node of this device itself (default on); a running node is used as it is.
const NodeRun = {
  async info() { try { if (hostKind() !== "shell") return null; const r = await fetch("/host/node", { cache: "no-store" }); return r.ok ? r.json() : null; } catch (e) { return null; } },
  async set(on) { try { const r = await fetch("/host/node", { method: "POST", body: JSON.stringify({ on }) }); return r.ok ? r.json() : null; } catch (e) { return null; } },
};
window.NodeRun = NodeRun;
// Decorative animations rest while nobody looks (12.12.2026): the connect ring and the pulse are two composited animations, yet
// 60 frames a second cost ~8 % of a PC core at rest (measured, GPU compositing on). After REST_MS without focus and without a
// pointer over the window, :root gets data-rest and the CSS pauses them; any focus, pointer, key or touch continues them at once.
// A phone is always focused and in front, so until 0.107 it never rested: phone B's RenderThread ran at 73 % of a core
// for hours with the app open and nobody touching it (task 5194, 24.12.2026). Now a device with a coarse pointer (touch)
// rests after REST_MS without a touch, key or scroll, focus or not; the first touch continues everything. Nothing is removed.
const Rest = {
  MS: 30000, timer: 0,
  touch() { try { return window.matchMedia && window.matchMedia("(pointer: coarse)").matches; } catch (e) { return false; } },
  wake() { if (document.documentElement.dataset.rest) delete document.documentElement.dataset.rest; clearTimeout(this.timer); this.timer = setTimeout(() => this.check(), this.MS); },
  check() { if (!document.hasFocus() || document.hidden || this.touch()) document.documentElement.dataset.rest = "1"; else this.timer = setTimeout(() => this.check(), this.MS); },
  start() {
    if (typeof document === "undefined") return;
    for (const ev of ["focus", "pointermove", "pointerdown", "keydown", "touchstart", "wheel"]) window.addEventListener(ev, () => this.wake(), { passive: true, capture: true });
    document.addEventListener("visibilitychange", () => this.wake());
    window.addEventListener("blur", () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.check(), this.MS); });
    this.wake();
  },
};
Rest.start();
window.Rest = Rest;

window.MeshNode = MeshNode;
window.Core = Core; window.Mesh = Mesh; window.hasChip = hasChip;

// Hidden page = no motion: when the app is in the background (Android WebView.onPause, desktop minimised) every endless
// CSS animation pauses (class «still» on <body>, layout.css), so the compositor sleeps too (16.12.2026, task b17c).
document.addEventListener("visibilitychange", () => document.body.classList.toggle("still", document.hidden));
if (document.hidden) document.body.classList.add("still");
