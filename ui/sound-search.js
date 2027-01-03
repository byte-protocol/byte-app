// BYTE app · sound search: while the Sound way is on, the app listens with the microphone in every band (sound-modem.js) and now and
// then plays a short call (beacon: own key + address). Who hears a call answers once in the same band, so both sides agree on a band
// that works in both directions. Loud or often only while nothing is connected: unlinked a call every 30 s, linked one quiet call
// every 10 min (listening is silent and goes on). Devices heard are reported to the node as way "sound" (/nearby/report).
// Interface for the Connect page: window.SoundSearch.status(), .choices, .setBand(id) (docs/SOUND-SEARCH.md).
// Runs after core.js and nearby.js (uses S, save, meshRaw, NB, Ways); in Node only the pure parts are loaded (tests).
"use strict";

const SS_SEND_FREE_S = 30, SS_SEND_LINKED_S = 600;      // call interval: nothing connected / something connected (as SOUND_QUIET_EVERY)
const SS_LEVEL_FREE = 0.35, SS_LEVEL_LINKED = 0.12;     // peak level of the call
const SS_KEEP_S = 7;                                     // the listener keeps the last 7 s (one call is about 4.4 s)

// Pure: when is the next call due, how loud, which band (testable)
function ssPlan(st, now) {
  const linked = st.links > 0, every = linked ? SS_SEND_LINKED_S : SS_SEND_FREE_S;
  const agreed = Object.values(st.agreed || {}).sort((a, b) => b.t - a.t)[0];
  let band = st.band === "auto" ? SM_AUTO_ORDER[(st.sent || 0) % SM_AUTO_ORDER.length] : st.band;
  if (agreed) band = agreed.band;                         // a band both sides already understood wins
  if (st.band !== "auto" && agreed && agreed.band !== st.band) band = st.band;   // a fixed choice by the owner wins over everything
  return { due: now - (st.lastSend || 0) >= every * 1000, every, level: linked ? SS_LEVEL_LINKED : SS_LEVEL_FREE, band, linked };
}
// Pure: the line next to the Sound switch
function ssLine(st) {
  if (!st.on) return { state: "off", line: "Off" };
  if (st.denied) return { state: "warn", line: "Allow the microphone to search by sound" };
  if (!st.mic) return { state: "warn", line: st.error ? "No microphone · sending only" : "Starting the microphone …" };
  const name = (b) => (SM_CHOICES.find((c) => c.id === b) || { label: b }).label;
  const heard = Object.keys(st.heard || {}).length;
  const deaf = st.ultra === false && ["u19", "u17", "u21"].includes(ssPlan(st, 0).band);
  if (deaf) return { state: "warn", line: "This microphone filters ultrasound · it can only send there, pick Medium or Audible to receive" };
  if (heard) return { state: "on", line: `Heard ${heard} device${heard > 1 ? "s" : ""} by sound · ${name(ssPlan(st, 0).band)}` };
  return st.links > 0 ? { state: "wait", line: "Listening · one quiet call every 10 min while connected" }   // linked over other ways, not by sound: not green
    : { state: "searching", line: `Listening · calls every ${SS_SEND_FREE_S} s in ${st.band === "auto" ? "every band in turn" : name(st.band)}` };
}

if (typeof module !== "undefined" && typeof window === "undefined") {
  global.SM_AUTO_ORDER = require("./sound-modem.js").SM_AUTO_ORDER; global.SM_CHOICES = require("./sound-modem.js").SM_CHOICES;
  module.exports = { ssPlan, ssLine };
}

if (typeof window !== "undefined" && typeof meshRaw !== "undefined") {
window.SoundSearch = {
  st: { on: false, mic: false, denied: false, error: "", ultra: null, band: "auto", links: 0, sent: 0, lastSend: 0, heard: {}, agreed: {} },
  choices: [{ id: "auto", label: "Auto", hint: "tries every band until a device answers" }, ...SM_CHOICES],
  ctx: null, buf: null, pos: 0, filled: 0, busy: false, playingUntil: 0, me: "", ip: "",
  band() { return this.st.band; },
  setBand(id) {
    if (!this.choices.some((c) => c.id === id)) return false;
    this.st.band = id; this.st.agreed = {}; this.st.lastSend = 0;
    S.settings.soundSearch = { band: id }; if (typeof save === "function") save();
    return true;
  },
  // Everything the Connect page needs for the Sound switch (line, state, band, who was heard and agreed)
  status() {
    const now = Date.now(), p = ssPlan(this.st, now);
    return { ...ssLine(this.st), on: this.st.on, band: this.st.band, sending_band: p.band, quiet: p.linked, every_s: p.every,
      next_call_s: this.st.on ? Math.max(0, Math.round(((this.st.lastSend || 0) + p.every * 1000 - now) / 1000)) : null,
      hears_ultrasound: this.st.ultra, heard: Object.entries(this.st.heard).map(([key, h]) => ({ key, band: h.band, ago: Math.round((now - h.t) / 1000) })),
      agreed: Object.fromEntries(Object.entries(this.st.agreed).map(([k, a]) => [k, a.band])) };
  },
  allowed() { const a = typeof NB !== "undefined" && NB.allowedWays && NB.allowedWays(); return !!(a && a.includes("sound")); },
  async startMic() {
    if (this.ctx || this.starting) return; this.starting = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: SM_RATE } });
      const ctx = new AudioContext({ sampleRate: SM_RATE }), src = ctx.createMediaStreamSource(stream), proc = ctx.createScriptProcessor(4096, 1, 1);
      this.buf = new Float32Array(SM_RATE * SS_KEEP_S); this.pos = 0; this.filled = 0;
      proc.onaudioprocess = (e) => { const x = e.inputBuffer.getChannelData(0); for (let i = 0; i < x.length; i++) { this.buf[this.pos] = x[i]; this.pos = (this.pos + 1) % this.buf.length; } this.filled += x.length; };
      src.connect(proc); proc.connect(ctx.destination);   // the processor only runs when connected; it writes silence
      this.ctx = ctx; this.stream = stream; this.st.mic = true; this.st.denied = false; this.st.error = "";
    } catch (e) {
      this.st.mic = false; this.st.denied = e && e.name === "NotAllowedError"; this.st.error = String(e && e.message || e);
    }
    this.starting = false;
  },
  stopMic() {
    try { this.stream && this.stream.getTracks().forEach((t) => t.stop()); this.ctx && this.ctx.close(); } catch (e) { /* gone */ }
    this.ctx = null; this.stream = null; this.st.mic = false; this.filled = 0;
  },
  recent() { const b = this.buf, n = b.length, out = new Float32Array(n); out.set(b.subarray(this.pos)); out.set(b.subarray(0, this.pos), n - this.pos); return out; },
  // Decode off the interface thread (ui/sound-worker.js); without workers (very old WebView) the modem runs here as before.
  decode(x, ultra) {
    if (this.worker === undefined) {
      try {
        const w = new Worker("sound-worker.js"); w.onmessage = (e) => { const cb = this.pending && this.pending[e.data.id]; if (cb) { delete this.pending[e.data.id]; cb(e.data); } };
        w.onerror = () => { this.worker = null; for (const cb of Object.values(this.pending || {})) cb({ frames: [] }); this.pending = {}; };
        this.worker = w; this.pending = {};
      } catch (e) { this.worker = null; }
    }
    if (!this.worker) {
      const out = { frames: smDecode(x, SM_AUTO_ORDER, undefined, true) };
      if (ultra) out.ultra = smHearsUltrasound(x.subarray(x.length - 4096));
      return Promise.resolve(out);
    }
    return new Promise((ok) => {
      const id = "d" + (++this.decodeSeq || (this.decodeSeq = 1));
      this.pending[id] = ok;
      this.worker.postMessage({ id, x, bands: SM_AUTO_ORDER, ultra }, [x.buffer]);
    });
  },
  play(bytes, band, level) {
    if (!this.allowed()) return;   // switched off meanwhile (a delayed answer): nothing leaves the speaker
    const ctx = this.ctx || (this.outCtx = this.outCtx || new AudioContext({ sampleRate: SM_RATE }));
    const x = smEncode(bytes, band, level), b = ctx.createBuffer(1, x.length, SM_RATE); b.copyToChannel(x, 0);
    const s = ctx.createBufferSource(); s.buffer = b; s.connect(ctx.destination); s.start();
    this.playingUntil = Date.now() + (x.length / SM_RATE) * 1000 + 300;
  },
  async tick() {
    if (this.busy) return; this.busy = true;
    try {
      this.st.on = this.allowed();
      if (!this.st.on) { if (this.ctx) this.stopMic(); if (this.outCtx) { try { this.outCtx.close(); } catch (e) { /* gone */ } this.outCtx = null; } return; }
      if (!this.me || Date.now() - (this.meAt || 0) > 30000) {
        const s = await meshRaw("/status").catch(() => null);
        if (s && s.id) { this.me = s.id; this.st.links = (s.links || []).length; this.meAt = Date.now(); this.ip = (s.addresses || [])[0] || ""; }
      }
      await this.startMic();
      let now = Date.now();
      // listen: decode the last seconds, not while our own call is playing
      if (this.st.mic && this.filled >= SM_RATE * 3 && now > this.playingUntil) {
        const x = this.recent();
        this.filled = 0;     // the next decode only after new audio
        const r = await this.decode(x, this.st.ultra === null);   // in the worker (sound-worker.js): the interface never waits for it
        if (r.ultra !== undefined) this.st.ultra = r.ultra;
        now = Date.now();
        for (const f of r.frames) {
          const b = smReadBeacon(f.data);
          if (!b || this.me.startsWith(b.key.slice(0, 12))) continue;
          const seen = this.st.heard[b.key];
          if (seen && now - seen.t < 5000 && seen.band === f.band) continue;
          if (!seen) this.reportedAt = 0;                                          // tell the node at once about a new device
          this.st.heard[b.key] = { band: f.band, t: now, ip: b.ip };
          if (b.answer) this.st.agreed[b.key] = { band: f.band, t: now };          // our call came through, theirs too
          else if (now - (this.st.answeredAt || 0) > 8000) {                       // answer once in the band we heard
            this.st.agreed[b.key] = { band: f.band, t: now }; this.st.answeredAt = now;
            setTimeout(() => this.play(smBeacon(this.me, this.ip, true), f.band, ssPlan(this.st, Date.now()).level), 800);
          }
        }
      }
      const p = ssPlan(this.st, now);
      if (p.due && now > this.playingUntil) { this.play(smBeacon(this.me, this.ip, false), p.band, p.level); this.st.lastSend = now; this.st.sent++; }
      for (const [k, h] of Object.entries(this.st.heard)) if (now - h.t > 20 * 60000) delete this.st.heard[k];
      if (now - (this.reportedAt || 0) > 10000) {
        this.reportedAt = now;
        const found = Object.entries(this.st.heard).filter(([, h]) => now - h.t < 120000)
          .map(([k, h]) => ({ id: k, name: `BYTE ${k.slice(0, 4)}`, signal: 40, band: h.band, ...(h.ip ? { host: h.ip } : {}) }));
        meshRaw("/nearby/report", { way: "sound", present: true, state: this.st.mic ? "ready" : "needs_permission", found }).catch(() => {});
      }
    } finally { this.busy = false; }
  },
};
{ const c = (typeof S !== "undefined" && S.settings && S.settings.soundSearch) || {}; if (c.band) window.SoundSearch.st.band = c.band; }
setInterval(() => window.SoundSearch.tick(), 3000);
}
