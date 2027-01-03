// BYTE app · Calls: a call button at every reachable device, the ringing screen, accept / decline, mute, hang up.
// The node does the call (byte-mesh mesh/call, docs/CALLS.md): signalling, end-to-end key, codec, jitter buffer, way.
// The app only records and plays: microphone PCM (16 kHz, 16 bit) goes to POST /mesh/call/audio, what comes back is played.
// No call support on this device (no node, an older node, Android without a node): no button, nothing shown.
// Runs after app.js and core.js (uses $, ic, I, esc, toast, meshRaw, deviceIcon, CNX if present).
"use strict";

Object.assign(I, {
  call: '<path d="M6.6 3.5h2.6l1.5 4-2 1.3a11 11 0 0 0 6.5 6.5l1.3-2 4 1.5v2.6a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.6 5.7a2 2 0 0 1 2-2.2z"/>',
  call_end: '<path d="M3.2 14.2c-.6-.6-.6-1.6.1-2.2a13 13 0 0 1 17.4 0c.7.6.7 1.6.1 2.2l-1.6 1.6-3.6-1.4-.2-2.4a8.8 8.8 0 0 0-6.8 0l-.2 2.4-3.6 1.4z"/>',
  mic_off: '<path d="M3 3l18 18M9 9v2a3 3 0 0 0 5.1 2.1M15 10.5V6a3 3 0 0 0-5.7-1.3M5.5 11a6.5 6.5 0 0 0 10.6 5M18.5 11c0 .9-.2 1.8-.5 2.6M12 17.5V21"/>',
});
if (!I.mic) I.mic = '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>';

// ---- Recording and playing (WebAudio) ------------------------------------------------------------------------------
const CallAudio = {
  RATE: 16000,
  ctx: null, stream: null, proc: null, mic: [], pos: 0, next: 0, timer: null, busy: false, peak: 0,

  // Called in a tap (Call / Accept): browsers start sound only after a gesture
  prepare() {
    if (!this.ctx) { try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; } }
    if (this.ctx.state === "suspended") this.ctx.resume();
  },

  async start() {
    if (this.stream) return true;
    this.prepare();
    if (!this.ctx || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return false;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    } catch (e) { return false; }
    const src = this.ctx.createMediaStreamSource(this.stream);
    this.proc = this.ctx.createScriptProcessor(2048, 1, 1);
    this.proc.onaudioprocess = (e) => this.take(e.inputBuffer.getChannelData(0));
    src.connect(this.proc);
    this.proc.connect(this.ctx.destination);   // the processor only runs when connected; it outputs silence
    this.next = 0;
    this.timer = setInterval(() => this.exchange(), 40);
    return true;
  },

  // Microphone samples (sound card rate) -> 16 kHz 16-bit, averaged over each step (a simple low-pass)
  take(x) {
    const step = this.ctx.sampleRate / this.RATE;
    let t = this.pos;
    for (; t + step <= x.length; t += step) {
      let s = 0, n = 0;
      for (let i = Math.floor(t); i < Math.floor(t + step); i++) { s += x[i]; n++; }
      const v = Math.max(-1, Math.min(1, n ? s / n : 0));
      this.mic.push(v < 0 ? v * 32768 : v * 32767);
    }
    this.pos = t - x.length;
    if (this.mic.length > this.RATE) this.mic.splice(0, this.mic.length - this.RATE / 2);   // tab slept: keep it short
  },

  async exchange() {
    if (this.busy) return;
    this.busy = true;
    try {
      const pcm = new Int16Array(this.mic.splice(0));
      const r = await meshRaw("/call/audio", { mic: this.b64(new Uint8Array(pcm.buffer)) });
      if (r && r.play) this.play(r.play);
    } catch (e) { /* the next round tries again */ }
    this.busy = false;
  },

  play(b64) {
    const bin = atob(b64), n = bin.length >> 1;
    if (!n || !this.ctx) return;
    const buf = this.ctx.createBuffer(1, n, this.RATE), ch = buf.getChannelData(0);
    let peak = 0;
    for (let i = 0; i < n; i++) { const v = bin.charCodeAt(2 * i) | (bin.charCodeAt(2 * i + 1) << 8); ch[i] = (v > 32767 ? v - 65536 : v) / 32768; peak = Math.max(peak, Math.abs(ch[i])); }
    this.peak = Math.max(this.peak * 0.9, peak);   // loudest sample heard lately (0..1)
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.ctx.destination);
    const now = this.ctx.currentTime;
    let t = Math.max(now + 0.03, this.next);
    if (this.next - now > 0.3) t = now + 0.03;   // too far behind: drop the backlog, keep the delay short
    src.start(t);
    this.next = t + n / this.RATE;
  },

  b64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },

  stop() {
    clearInterval(this.timer); this.timer = null;
    if (this.proc) { try { this.proc.disconnect(); } catch (e) { /* gone */ } this.proc = null; }
    if (this.stream) { this.stream.getTracks().forEach((t) => t.stop()); this.stream = null; }
    this.mic = []; this.pos = 0;
  },
};

// ---- Ringing tone (incoming call), quiet two-tone, only while the screen shows the call ------------------------------
const CallRing = {
  timer: null,
  start() {
    if (this.timer) return;
    const beep = () => {
      const c = CallAudio.ctx; if (!c || c.state !== "running") return;
      [[0, 0.35], [0.45, 0.8]].forEach(([a, b]) => {
        const o = c.createOscillator(), g = c.createGain();
        o.frequency.value = a ? 660 : 880; g.gain.value = 0.06;
        o.connect(g); g.connect(c.destination); o.start(c.currentTime + a); o.stop(c.currentTime + b);
      });
    };
    beep(); this.timer = setInterval(beep, 2500);
  },
  stop() { clearInterval(this.timer); this.timer = null; },
};

// ---- Call state, screen, buttons --------------------------------------------------------------------------------------
const CALL = {
  ok: false,        // the node of this device can call
  z: null,          // last /call answer
  shown: null,      // call id on the screen
  ending: null,     // {id, t}: hang up / decline tapped, the node has not confirmed yet
  STATE_TEXT: { calling: "Calling …", ringing: "Ringing …", incoming: "Incoming call" },
  REASON: { declined: "Declined", busy: "Busy", "no answer": "No answer", "not reachable": "Not reachable right now",
    "connection lost": "Connection lost", "hung up": "Call ended", "the other side hung up": "Call ended", cancelled: "Call ended" },

  // The button for a device row: only when this device can call
  button(d) {
    if (!this.ok || !d || !(d.id || d.name)) return "";   // the node finds the device by id (or id start), else by name
    return `<button class="chip cl-btn" data-call="${esc(d.id || "")}" data-call-name="${esc(d.name || "")}" aria-label="Call ${esc(d.name || "device")}" title="Call">${ic("call")}</button>`;
  },

  wayTitle(w) { return (typeof CNX !== "undefined" && CNX.WAY_TITLE[CNX.WAY_OF[w] || w]) || (w ? w[0].toUpperCase() + w.slice(1) : ""); },

  clock(s) { s = Math.max(0, s | 0); return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`; },

  line(c) {
    if (c.state === "ended") return this.REASON[c.reason] || "Call ended";
    if (c.state !== "active") return this.STATE_TEXT[c.state] || "";
    return this.clock(c.seconds);
  },

  detail(c) {
    const p = [];
    if (c.way) p.push(this.wayTitle(c.way) + (c.hops > 1 ? ` · ${c.hops} hops` : ""));
    if (c.state === "active" && c.delay_ms != null) p.push(`${c.delay_ms} ms delay`);
    if (c.peer_muted) p.push("muted on their side");
    p.push("end-to-end encrypted");
    return p.join(" · ");
  },

  screen(c) {
    const big = (cls, act, icon, label) => `<button class="cl-act ${cls}" data-call-act="${act}" aria-label="${label}"><span class="cl-ball">${ic(icon)}</span><b>${label}</b></button>`;
    let acts = "";
    if (c.state === "incoming") acts = big("bad", "decline", "call_end", "Decline") + big("good", "accept", "call", "Accept");
    else if (c.state === "active") acts = big(c.muted ? "on" : "", "mute", c.muted ? "mic_off" : "mic", c.muted ? "Unmute" : "Mute") + big("bad", "hangup", "call_end", "Hang up");
    else if (c.state !== "ended") acts = big("bad", "hangup", "call_end", "Hang up");
    return `<div class="cl-card glass s-${esc(c.state)}">
      <div class="cl-who"><span class="cl-avatar">${ic(deviceIcon(c.peer_name))}</span><b>${esc(c.peer_name || "BYTE device")}</b>
      <span class="cl-line" role="status">${esc(this.line(c))}</span><small>${c.hops && typeof PV !== "undefined" ? PV.dotN(Math.max(0, c.hops - 1)) : ""}${esc(this.detail(c))}</small></div>
      <div class="cl-acts">${acts}</div></div>`;
  },

  // The buttons are built only when the state changes: rebuilding them every 400 ms swallowed clicks (press on the old
  // button, release on the new one = no click; owner 14.12.: «Hang up» did nothing on the PC). In between only the clock and the line change.
  draw() {
    const c = (this.z && (this.z.call || this.z.last)) || null;
    let el = document.getElementById("call");
    if (!c) { if (el) el.remove(); this.shown = null; return; }
    if (!el) { el = document.createElement("div"); el.id = "call"; el.className = "cl-screen"; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", "Call"); document.body.appendChild(el); }
    const key = [c.id, c.state, !!c.muted, c.peer_name].join("|"), line = el.querySelector(".cl-line"), small = el.querySelector(".cl-who small");
    if (el.dataset.key === key && line && small) {
      const t = this.line(c), d = (c.hops && typeof PV !== "undefined" ? PV.dotN(Math.max(0, c.hops - 1)) : "") + esc(this.detail(c));
      if (line.textContent !== t) line.textContent = t;
      if (small.innerHTML !== d) small.innerHTML = d;
    } else {
      el.innerHTML = this.screen(c);
      el.dataset.key = key;
    }
    this.shown = c.id;
  },

  // Hang up / decline: the screen says «Call ended» and the sound stops at once, the node confirms in the background
  endNow(reason) {
    const c = this.z && this.z.call;
    if (!c) return;
    this.ending = { id: c.id, t: Date.now() };
    this.z = Object.assign({}, this.z, { call: null, last: Object.assign({}, c, { state: "ended", reason }) });
    CallRing.stop();
    CallAudio.stop();
    this.draw();
  },

  async refresh() {
    let r = null;
    try { r = await meshRaw("/call"); } catch (e) { r = null; }
    const ok = !!(r && !r.error && "call" in r);
    if (ok !== this.ok) { this.ok = ok; if (typeof draw === "function" && S && S.page === "connect") draw(); }
    if (!ok) { this.z = null; this.draw(); return; }
    const was = this.z && this.z.call;
    const e = this.ending;
    if (e && r.call && r.call.id === e.id && Date.now() - e.t < 5000) r = Object.assign({}, r, { call: null, last: Object.assign({}, r.call, { state: "ended", reason: "hung up" }) });
    this.z = r;
    const c = r.call;
    if (c && c.state === "incoming") CallRing.start(); else CallRing.stop();
    if (c && c.state === "active") { if (!CallAudio.stream) CallAudio.start().then((on) => { if (!on) toast("No microphone: the other side cannot hear you"); }); }
    else if (CallAudio.stream) CallAudio.stop();
    if (!c && was && !r.last && !e) toast("Call ended");
    this.draw();
  },

  async act(path, body) {
    const r = await meshRaw("/call/" + path, body || {});
    if (r && r.error && path === "start" && typeof PV !== "undefined" && PV.tooFew(r.privacy) && r.privacy.possible) {
      // owner 14.12. 18:19: fewer relays reachable than set -> ask once: continue with X (this call only) or wait
      const n = await PV.ask(r.privacy, "Call");
      if (n !== null) return this.act("start", Object.assign({}, body || {}, { relays: n }));
      return this.refresh();
    }
    if (!r || r.error) { this.ending = null; toast((r && r.error) || "That did not work"); }
    else { this.z = r; this.draw(); }
    this.refresh();
  },

  start() {
    const loop = async () => {
      await this.refresh();
      const busy = this.z && (this.z.call || this.z.last);
      setTimeout(loop, !this.ok ? 10000 : busy ? 400 : document.hidden ? 6000 : 2000);   // at rest every 2 s (was 1.5), hidden app (minimized, screen off): every 6 s
    };
    loop();
    document.addEventListener("click", (e) => {
      const b = e.target.closest("[data-call]");
      if (b) { e.preventDefault(); e.stopPropagation(); CallAudio.prepare(); this.act("start", { to: b.dataset.call, name: b.dataset.callName }); return; }
      const a = e.target.closest("[data-call-act]");
      if (!a) return;
      CallAudio.prepare();
      const k = a.dataset.callAct;
      if (k === "mute") this.act("mute", { on: !(this.z && this.z.call && this.z.call.muted) });
      else {
        if (k === "hangup" || k === "decline") this.endNow(k === "decline" ? "declined" : "hung up");
        this.act(k);
      }
    }, true);
  },
};
window.CALL = CALL;
CALL.start();
