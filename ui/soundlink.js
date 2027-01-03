// BYTE app · «Send by sound» / «Receive by sound» (task 2b3b W11): a small sealed envelope of the node (a short chat message or an
// offline payment, POST /api/offline/pack of byte-mesh mesh/offline.py) goes from one device to another over speaker and microphone
// with the app's sound modem (ui/sound-modem.js). The receiver decodes it and hands the bytes to its own node (POST /api/offline/unpack).
// Transfer: stream = "S", version 1, length (2 bytes), envelope, CRC32 of the envelope; cut into frames of 64 bytes. Every frame is one
// modem frame (its own header: seq, total, transfer id in «ident»; its own CRC32 and error correction). The receiver collects frames
// over every play, so a part lost once comes with the next «Play again». Bands: Ultrasound (u19, inaudible) or Audible (high).
// Pure parts (slFrames, slJoin, slEncode, slCollector, slScan, slLine) are tested in Node: tools/sound_link_test.js.
// Runs after sound-tables.js, sound-modem.js (and in the app after core.js/app.js: S, $, esc, ic, toast, meshRaw, go).
"use strict";

const SL_FRAME = 64;                 // bytes per modem frame (table in ui/sound-tables.js)
const SL_MAX_FRAMES = 32;            // one transfer at most 32 frames = 2040 bytes (about 5 min of sound; a message is 10-13, a payment about 16)
const SL_TEXT_MAX = 200;             // «up to 200 characters by sound»
const SL_KEEP_S = 15, SL_STEP_S = 3; // the receiver decodes every 3 s: the new audio plus 12 s before it (one frame is 9.75 s: 2 s margin)
const SL_RING_S = 40;                // microphone ring: a late decode (busy phone, 9 s gap seen in the lab) still covers what came meanwhile
const SL_EDGE_S = 0.15;              // silence kept before and after every frame (the modem makes 0.3/0.35 s)
const SL_BANDS = [
  { id: "u19", label: "Ultrasound", hint: "Inaudible · needs a microphone that hears above 18 kHz" },
  { id: "high", label: "Audible", hint: "A soft chirp · works with every microphone" },
];
const SL_RATE = typeof SM_RATE !== "undefined" ? SM_RATE : 48000;
const slM = typeof smEncode !== "undefined" ? { smEncode, smDecode, smCrc32 } : require("./sound-modem.js");

// ---------------------------------------------------------------- pure: envelope <-> frames
function slFrames(bytes) {
  const n = bytes.length;
  if (!n) throw new Error("Nothing to send");
  const s = [0x53, 1, n >> 8, n & 255, ...bytes, ...slM.smCrc32(bytes)], total = Math.ceil(s.length / SL_FRAME);
  if (n > 65535 || total > SL_MAX_FRAMES) throw new Error(`Too long for sound (${n} bytes, at most ${SL_MAX_FRAMES * SL_FRAME - 8})`);
  const out = [];
  for (let i = 0; i < total; i++) { const f = s.slice(i * SL_FRAME, (i + 1) * SL_FRAME); while (f.length < SL_FRAME) f.push(0); out.push(f); }
  return out;
}
// frames in order -> {bytes} or {error}
function slJoin(parts) {
  const s = [].concat(...parts);
  if (s[0] !== 0x53 || s[1] !== 1) return { error: "Not a BYTE sound envelope" };
  const n = (s[2] << 8) | s[3], bytes = s.slice(4, 4 + n), crc = s.slice(4 + n, 8 + n);
  if (bytes.length !== n || slM.smCrc32(bytes).some((v, i) => v !== crc[i])) return { error: "The envelope arrived damaged" };
  return { bytes };
}
function slXid() { let v = 7; while (v === 7) v = 32 + Math.floor(Math.random() * 220); return v; }   // 7 = the sound search beacon
function slSecondsFor(nbytes) { const f = Math.ceil((nbytes + 8) / SL_FRAME); return Math.round(f * (9.45 + 2 * SL_EDGE_S) + 0.3); }

// Envelope -> samples (48 kHz) of the whole transfer. `only` = frame numbers to play (default all).
// Returns {x, marks: [{seq, from, to} seconds], total, seconds}
function slEncode(bytes, band = "u19", { level = 0.3, xid = slXid(), only = null } = {}) {
  const frames = slFrames(bytes), total = frames.length, parts = [], marks = [];
  const lead = Math.round(0.3 * SL_RATE) - Math.round(SL_EDGE_S * SL_RATE), tail = Math.round(0.35 * SL_RATE) - Math.round(SL_EDGE_S * SL_RATE);
  let at = Math.round(0.3 * SL_RATE);
  parts.push(new Float32Array(at));
  frames.forEach((f, seq) => {
    if (only && !only.includes(seq)) return;
    const y = slM.smEncode(f, band, level, xid, seq, total).subarray(lead);
    const z = y.subarray(0, y.length - tail);
    parts.push(z); marks.push({ seq, from: at / SL_RATE, to: (at + z.length) / SL_RATE }); at += z.length;
  });
  const x = new Float32Array(at); let p = 0; for (const z of parts) { x.set(z, p); p += z.length; }
  return { x, marks, total, xid, seconds: at / SL_RATE };
}

// Collects frames (smDecode results) of any number of transfers; the newest transfer is the one shown
function slCollector() {
  return {
    tx: {}, cur: null,
    add(frames) {
      let fresh = 0;
      for (const f of frames || []) {
        if (!f || !f.data || f.data.length !== SL_FRAME || !(f.total >= 1) || f.seq >= f.total) continue;
        const t = this.tx[f.ident] || (this.tx[f.ident] = { xid: f.ident, total: f.total, parts: {}, band: f.band, last: 0 });
        if (t.total !== f.total) continue;
        if (!t.parts[f.seq]) { t.parts[f.seq] = f.data.slice(); fresh++; t.last = Date.now(); t.band = f.band; this.cur = f.ident; }
      }
      return fresh;
    },
    state() {
      const t = this.cur !== null && this.tx[this.cur];
      if (!t) return { have: 0, total: 0, missing: [], done: false };
      const missing = []; for (let i = 0; i < t.total; i++) if (!t.parts[i]) missing.push(i);
      const out = { xid: t.xid, band: t.band, have: t.total - missing.length, total: t.total, missing, done: !missing.length, last: t.last };
      if (out.done) { const j = slJoin(Array.from({ length: t.total }, (_, i) => t.parts[i])); if (j.error) out.error = j.error; else out.bytes = j.bytes; }
      return out;
    },
  };
}

// The receiver's windows on a whole recording, exactly as the live receiver takes them from its ring: every step (seconds, the list
// is used in turn: [3] = on time, [3, 3, 6.1, 2.8] = a late decode now and then) the new audio plus the 12 s before it
function slScan(x, bands = SL_BANDS.map((b) => b.id), steps = [SL_STEP_S]) {
  const over = Math.round((SL_KEEP_S - SL_STEP_S) * SL_RATE), out = [];
  let t = 0, done = 0, i = 0;
  while (t < x.length) {
    t = Math.min(x.length, t + Math.round(steps[i++ % steps.length] * SL_RATE));
    const n = Math.min(t, t - done + over);
    done = t;
    out.push(...slM.smDecode(x.subarray(t - n, t), bands, [SL_FRAME], true));
  }
  return out;
}

// Plain lines for the sheets
const slPart = (n) => (n === 1 ? "part" : "parts");
function slSendLine(s) {
  if (!s) return "";
  if (s.error) return s.error;
  if (s.playing) return s.total > 1 ? `Sending ${s.at + 1} of ${s.total} · ${s.left} s left` : `Sending · ${s.left} s left`;
  if (s.done) return "Sent by sound · if the other device did not get everything, tap Play again";
  return s.total ? `${s.total} ${slPart(s.total)} · about ${s.seconds} s of sound` : "";
}
function slRecvLine(st, mic) {
  if (mic && mic.denied) return "Allow the microphone to receive by sound";
  if (mic && mic.error) return "No microphone found";
  if (!st.total) return "Listening · hold this device near the other one";
  if (st.done) return st.error || "Received · opening the envelope …";
  const quiet = st.last && Date.now() - st.last > 25000;
  const miss = st.missing.map((i) => i + 1).join(", ");
  return quiet ? `Got ${st.have} of ${st.total} · ${slPart(st.missing.length)} ${miss} missing, ask the sender to tap Play again` : `Receiving ${st.have} of ${st.total} · about ${Math.round(st.missing.length * 9.8)} s left`;
}
function slB64(bytes) { let s = ""; for (const v of bytes) s += String.fromCharCode(v); return typeof btoa !== "undefined" ? btoa(s) : Buffer.from(bytes).toString("base64"); }
function slUnB64(b) { const s = typeof atob !== "undefined" ? atob(b) : Buffer.from(b, "base64").toString("binary"); return Array.from(s, (c) => c.charCodeAt(0)); }

// The plain result line of POST /api/offline/unpack ({kind, from, from_id, result, line, duplicate} of byte-mesh mesh/offline.py)
function slResult(r) {
  if (!r || r.error) return { error: true, line: `Could not open the envelope · ${(r && r.error) || "no answer from the node"}` };
  if (r.duplicate) return { line: "Already received · this envelope was opened here before, nothing changed" };
  const who = r.from || "someone", res = r.result || {}, chat = r.from_id || null, from = r.from || "";
  if (r.kind === "payment") {
    const how = res.state === "secure" ? "it is secure" : "it becomes final when you are online";
    return { line: `${res.amount_text ? `${res.amount_text} BYTE` : "A payment"} from ${who} received by sound · ${how}`, chat, from, pay: true };
  }
  return { line: `Message from ${who} received by sound`, chat, from, text: res.text || "" };
}

if (typeof module !== "undefined" && typeof window === "undefined") {
  module.exports = { SL_FRAME, SL_MAX_FRAMES, SL_TEXT_MAX, SL_BANDS, slFrames, slJoin, slEncode, slCollector, slScan, slSendLine, slRecvLine, slSecondsFor, slB64, slUnB64, slResult };
}

// ---------------------------------------------------------------- the app: sheets, speaker, microphone
if (typeof window !== "undefined" && typeof document !== "undefined") {
window.SoundLink = {
  mode: null, to: null, name: "", kind: "message", band: "u19", text: "", amount: "", snd: null, busy: false,
  rec: null, col: null, mic: {}, result: null,
  // Ultrasound is the default; Audible if this device's microphone was found deaf above 17 kHz (the other one likely is alike)
  defaultBand() { const ss = window.SoundSearch; return ss && ss.st && ss.st.ultra === false ? "high" : "u19"; },
  // Entry points: SoundLink.send({to, name, kind: "message"|"payment"}) and SoundLink.receive()
  send(o = {}) {
    this.stopAll(); this.mode = "send"; this.to = o.to || ""; this.name = o.name || o.to || ""; this.kind = o.kind === "payment" ? "payment" : "message";
    this.band = this.defaultBand(); this.text = ""; this.amount = ""; this.toTyped = ""; this.snd = null; this.paint();
  },
  receive() { this.stopAll(); this.mode = "recv"; this.result = null; this.col = slCollector(); this.paint(); this.listen(); },
  close() { this.stopAll(); this.mode = null; const el = document.getElementById("sl-sheet"); if (el) el.remove(); },
  stopAll() { this.stopPlay(); this.stopMic(); },
  // ---- sheet
  html() {
    const bands = `<div class="sl-bands" role="radiogroup" aria-label="Sound">${SL_BANDS.map((b) => `<button class="chip ${b.id === this.band ? "on" : ""}" data-sl-band="${b.id}" role="radio" aria-checked="${b.id === this.band}"><b>${esc(b.label)}</b><small>${esc(b.hint)}</small></button>`).join("")}</div>`;
    let title, body;
    if (this.mode === "send") {
      const s = this.snd, who = esc(this.name || "");
      title = `${ic("mic")}Send by sound`;
      const kinds = `<div class="chips sl-kinds">${[["message", "Message"], ["payment", `Send ${typeof E !== "undefined" ? E.name : "BYTE"}`]].map(([k, l]) => `<button class="chip ${this.kind === k ? "on" : ""}" data-sl-kind="${k}">${esc(l)}</button>`).join("")}</div>`;
      const field = this.kind === "message"
        ? `<textarea id="sl-text" maxlength="${SL_TEXT_MAX}" rows="3" placeholder="Message" aria-label="Message">${esc(this.text)}</textarea><small class="sl-count">${this.text.length} / ${SL_TEXT_MAX} · up to ${SL_TEXT_MAX} characters by sound</small>`
        : `<input id="sl-amount" inputmode="decimal" placeholder="Amount in ${typeof E !== "undefined" ? E.name : "BYTE"}" aria-label="Amount" value="${esc(this.amount)}"><small class="sl-count">An offline payment: it counts for ${who} once one of you is back online</small>`;
      const playing = s && s.playing;
      const contacts = typeof CT !== "undefined" && CT.s ? CT.others((CT.s.contacts || []).filter((c) => c.state === "accepted")).slice(0, 6) : [];
      const toRow = this.to ? `<p>To <b>${who}</b> · hold both devices close together, the other one taps <b>Receive by sound</b></p>`
        : `<p>Hold both devices close together, the other one taps <b>Receive by sound</b></p><input id="sl-to" placeholder="To: @name" aria-label="To" value="${esc(this.toTyped || "")}" autocomplete="off">
          ${contacts.length ? `<div class="chips sl-kinds">${contacts.map((c) => `<button class="chip" data-sl-to="${esc(c.id)}" data-sl-name="${esc(c.name)}">${esc(c.name)}</button>`).join("")}</div>` : ""}`;
      body = `${toRow}
        ${s && (s.playing || s.done) ? "" : kinds + field}${s && s.playing ? "" : bands}
        ${s ? "" : `<p class="cn-facts">A message takes about 2 minutes of sound, a payment about 3 · keep both devices close and still</p>`}
        ${s ? `<p class="cn-facts sl-line" id="sl-line">${esc(slSendLine(s))}</p>${playing ? `<div class="sl-bar"><i style="width:${Math.round(100 * (s.pos || 0))}%"></i></div>` : ""}` : ""}
        <div class="cn-sheet-acts">${playing ? `<button class="chip" data-sl-stop>Stop</button>` : s && s.done ? `<button class="chip on" data-sl-again>Play again</button><button class="chip" data-sl-close>Done</button>` : `<button class="chip on" data-sl-play ${this.busy ? "disabled" : ""}>${this.busy ? "Sealing …" : "Play by sound"}</button>`}</div>`;
    } else {
      const st = this.col ? this.col.state() : { total: 0, missing: [] }, r = this.result;
      title = `${ic("mic")}Receive by sound`;
      if (r) body = `<p class="sl-result ${r.error ? "bad" : "ok"}">${esc(r.line)}</p><div class="cn-sheet-acts">${r.chat ? `<button class="chip on" data-sl-chat="${esc(r.chat)}" data-sl-name="${esc(r.from || "")}">Open chat</button>` : ""}<button class="chip" data-sl-recv>Receive another</button><button class="chip" data-sl-close>Done</button></div>`;
      else body = `<p>The other device taps <b>Send by sound</b> · Ultrasound and Audible are both heard</p>
        <p class="cn-facts sl-line" id="sl-line">${esc(slRecvLine(st, this.mic))}</p>${st.total ? `<div class="sl-bar"><i style="width:${Math.round((100 * st.have) / st.total)}%"></i></div>` : `<div class="sl-wave"><i></i><i></i><i></i><i></i><i></i></div>`}
        <div class="cn-sheet-acts"><button class="chip" data-sl-close>Stop</button></div>`;
    }
    return `<div class="cn-sheet-back" data-sl-close></div><div class="glass cn-sheet sl-sheet" role="dialog" aria-label="${this.mode === "send" ? "Send by sound" : "Receive by sound"}">
      <div class="cn-sheet-head"><b>${title}</b><button class="cn-x" data-sl-close aria-label="Close">×</button></div><div class="cn-sheet-body">${body}</div></div>`;
  },
  paint() {
    if (!this.mode) return;
    let el = document.getElementById("sl-sheet");
    const open = !!el;
    if (!el) { el = document.createElement("div"); el.id = "sl-sheet"; document.body.appendChild(el); }
    el.classList.toggle("sl-still", open);   // a repaint of an open sheet does not slide it in again
    const focus = document.activeElement && document.activeElement.id, caret = focus && document.activeElement.selectionStart;
    el.innerHTML = this.html();
    if (focus) { const f = document.getElementById(focus); if (f) { f.focus(); try { f.setSelectionRange(caret, caret); } catch (e) { /* no caret */ } } }
  },
  // ---- send: seal at the node, then play
  async play(again) {
    if (again && this.snd && this.snd.bytes) return this.start(this.snd.bytes, this.snd.xid);   // the same transfer id: the receiver merges the parts
    const body = { kind: this.kind, to: this.to || (this.toTyped || "").trim() };
    if (!body.to) return toast("Choose who gets it");
    if (this.kind === "message") { const t = this.text.trim(); if (!t) return toast("Type a message first"); body.text = t; }
    else { const a = typeof toUnits === "function" ? toUnits(this.amount) : Math.round(parseFloat(this.amount) * ((typeof E !== "undefined" && E.per) || 1)); if (!(Number(a) > 0)) return toast("Type an amount first"); body.amount = a; }
    this.busy = true; this.paint();
    let r = null;
    try { r = await meshRaw("/offline/pack", body); } catch (e) { r = { error: String(e && e.message || e) }; }
    this.busy = false;
    if (!r || r.error || !r.data) { this.snd = { error: (r && r.error) || "Could not seal the envelope" }; return this.paint(); }
    const bytes = slUnB64(r.data);
    if (bytes.length + 8 > SL_MAX_FRAMES * SL_FRAME) { this.snd = { error: "Too long for sound · make the message shorter" }; return this.paint(); }
    this.start(bytes);
  },
  start(bytes, xid) {
    this.stopPlay();
    const t = slEncode(bytes, this.band, { level: 0.3, ...(xid ? { xid } : {}) });
    this.snd = { bytes, xid: t.xid, total: t.total, seconds: Math.round(t.seconds), marks: t.marks, playing: true, at: 0, left: Math.round(t.seconds), pos: 0 };
    try {
      const ctx = this.outCtx || (this.outCtx = new AudioContext({ sampleRate: SL_RATE }));
      const b = ctx.createBuffer(1, t.x.length, SL_RATE); b.copyToChannel(t.x, 0);
      const src = ctx.createBufferSource(); src.buffer = b; src.connect(ctx.destination);
      if (ctx.state === "suspended") ctx.resume();
      const t0 = ctx.currentTime; src.start(); this.src = src;
      src.onended = () => { if (this.src !== src) return; this.src = null; clearInterval(this.timer); Object.assign(this.snd, { playing: false, done: true }); this.paint(); };
      this.timer = setInterval(() => {
        const e = ctx.currentTime - t0, m = this.snd.marks.findIndex((k) => e < k.to);
        Object.assign(this.snd, { at: m < 0 ? this.snd.total - 1 : this.snd.marks[m].seq, left: Math.max(0, Math.round(t.seconds - e)), pos: Math.min(1, e / t.seconds) });
        const l = document.getElementById("sl-line"); if (l) l.textContent = slSendLine(this.snd);
        const bar = document.querySelector(".sl-sheet .sl-bar i"); if (bar) bar.style.width = `${Math.round(100 * this.snd.pos)}%`;
      }, 500);
    } catch (e) { this.snd = { bytes, xid: t.xid, error: "This device cannot play sound here" }; }
    this.paint();
  },
  stopPlay() { clearInterval(this.timer); if (this.src) { try { this.src.onended = null; this.src.stop(); } catch (e) { /* ended */ } this.src = null; if (this.snd) Object.assign(this.snd, { playing: false, done: true }); } },
  // ---- receive: microphone ring buffer, decode in the worker, collect, open at the node
  async listen() {
    this.mic = {};
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, sampleRate: SL_RATE } });
      if (this.mode !== "recv") { stream.getTracks().forEach((t) => t.stop()); return; }
      const ctx = new AudioContext({ sampleRate: SL_RATE }), src = ctx.createMediaStreamSource(stream);
      this.rec = { ctx, stream, buf: new Float32Array(Math.round(SL_RATE * SL_RING_S)), pos: 0, total: 0, done: 0, rate: ctx.sampleRate, t0: Date.now() };
      // The microphone samples are taken on the audio thread (AudioWorklet) and queued to this page as messages: a busy page
      // (the app redrawing, in the lab a 6 s hole every run) never drops audio. A ScriptProcessor runs on the page's thread and
      // lost a frame there; it stays only as the fallback for a web view without AudioWorklet.
      let worklet = false;
      if (ctx.audioWorklet && typeof AudioWorkletNode !== "undefined") {
        try {
          const code = `registerProcessor("sl-tap", class extends AudioWorkletProcessor { constructor() { super(); this.b = new Float32Array(2048); this.n = 0; }
            process(i) { const x = i[0] && i[0][0]; if (x) for (let k = 0; k < x.length; k++) { this.b[this.n++] = x[k]; if (this.n === this.b.length) { this.port.postMessage(this.b); this.b = new Float32Array(2048); this.n = 0; } } return true; } });`;
          const url = URL.createObjectURL(new Blob([code], { type: "application/javascript" }));
          await ctx.audioWorklet.addModule(url); URL.revokeObjectURL(url);
          const node = new AudioWorkletNode(ctx, "sl-tap", { numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1 });
          node.port.onmessage = (e) => this.feed(e.data);
          src.connect(node); node.connect(ctx.destination);   // outputs silence; connected so the graph pulls it
          worklet = true;
        } catch (e) { worklet = false; }
      }
      if (!worklet) {
        const proc = ctx.createScriptProcessor(4096, 1, 1);
        proc.onaudioprocess = (e) => this.feed(e.inputBuffer.getChannelData(0));
        src.connect(proc); proc.connect(ctx.destination);   // the processor only runs when connected; it writes silence
      }
      this.rec.tap = worklet ? "worklet" : "script";
      this.mic = { on: true };
    } catch (e) {
      this.mic = { denied: e && e.name === "NotAllowedError", error: String(e && e.message || e) };
      if (!this.rec) this.rec = { buf: new Float32Array(Math.round(SL_RATE * SL_RING_S)), pos: 0, total: 0, done: 0 };   // feed() still works
    }
    this.paint();
    clearInterval(this.tickT); this.tickT = setInterval(() => this.tick(), SL_STEP_S * 1000);
  },
  // Samples in (48 kHz mono); the microphone calls it, a test may too
  feed(x) {
    const r = this.rec; if (!r) return;
    const now = Date.now(); if (r.at && now - r.at > 250) r.late = (r.late || 0) + 1; r.at = now;   // a chunk came late (a busy page)
    for (let i = 0; i < x.length; i++) { r.buf[r.pos] = x[i]; r.pos = (r.pos + 1) % r.buf.length; } r.total += x.length; },
  stopMic() {
    clearInterval(this.tickT); this.tickT = null;
    const r = this.rec; this.rec = null; if (r) this.lastRec = { tap: r.tap, late: r.late, total: r.total, t0: r.t0 };   // kept for a diagnosis
    if (r) try { r.stream && r.stream.getTracks().forEach((t) => t.stop()); r.ctx && r.ctx.close(); } catch (e) { /* gone */ }
  },
  decode(x) {
    if (this.worker === undefined) {
      try { const w = new Worker("sound-worker.js"); w.onmessage = (e) => { const cb = this.wait; this.wait = null; if (cb) cb(e.data.frames || []); }; w.onerror = () => { this.worker = null; if (this.wait) this.wait([]); this.wait = null; }; this.worker = w; } catch (e) { this.worker = null; }
    }
    if (!this.worker) return Promise.resolve(slM.smDecode(x, SL_BANDS.map((b) => b.id), [SL_FRAME], true));
    return new Promise((ok) => { this.wait = ok; this.worker.postMessage({ id: "sl", x, bands: SL_BANDS.map((b) => b.id) }, [x.buffer]); });
  },
  async tick() {
    const r = this.rec;
    if (this.busyDecode || !r || this.mode !== "recv" || this.result) return;
    if (r.total - r.done < SL_RATE * SL_STEP_S * 0.9) { this.paintLine(); return; }
    // the window: everything since the last decode plus the 12 s before it (a frame that started just before), at most the ring
    const n = Math.min(r.buf.length, r.total, r.total - r.done + Math.round((SL_KEEP_S - SL_STEP_S) * SL_RATE));
    r.done = r.total; this.busyDecode = true;
    try {
      const x = new Float32Array(n), a = (r.pos - n + r.buf.length) % r.buf.length;
      if (a + n <= r.buf.length) x.set(r.buf.subarray(a, a + n)); else { x.set(r.buf.subarray(a)); x.set(r.buf.subarray(0, r.pos), r.buf.length - a); }
      const frames = await this.decode(x);
      if (this.col.add(frames)) this.paint(); else this.paintLine();
      const st = this.col.state();
      if (st.done && !this.result) await this.open(st);
    } finally { this.busyDecode = false; }
  },
  paintLine() { const l = document.getElementById("sl-line"); if (l && this.col) l.textContent = slRecvLine(this.col.state(), this.mic); },
  async open(st) {
    if (st.error) { this.result = { error: true, line: `${st.error} · ask the sender to tap Play again` }; this.col = slCollector(); this.result.retry = true; return this.paint(); }
    this.stopMic();
    let r = null;
    try { r = await meshRaw("/offline/unpack", { data: slB64(st.bytes) }); } catch (e) { r = { error: String(e && e.message || e) }; }
    this.result = this.resultLine(r || { error: "No answer from the node" });
    if (typeof refresh === "function") refresh().then(() => typeof draw === "function" && draw()).catch(() => {});
    this.paint();
  },
  // The plain result of /offline/unpack: {kind, from, from_id, result, line, duplicate?} (byte-mesh mesh/offline.py)
  resultLine(r) { return slResult(r); },
};
// Hooks (task 2b3b W11): «Send by sound» in the head of a chat and in a contact's profile, next to Call / Chat / Send BYTE.
// «Receive by sound» / «Send by sound» sit in the Sound sheet of Connect (CN.sheetHtml kind "sound" wrapped here).
if (typeof I !== "undefined") I.sl_sound = '<path d="M4 10v4M8 7v10M12 4v16M16 8v8M20 11v2"/>';
window.SoundLink.acts = () => `<div class="cn-sheet-acts sl-acts"><button class="chip on" data-sl-receive>${ic("mic")} Receive by sound</button><button class="chip" data-sl-send>${ic("sl_sound")} Send by sound</button></div>`;
if (window.CN && window.CN.sheetHtml) {   // the Sound sheet of Connect (band badge at the Sound tile): the two actions under the bands
  const CNx = window.CN, sheetHtml = CNx.sheetHtml;
  CNx.sheetHtml = function () {
    const h = sheetHtml.apply(this, arguments), end = "</div></div>";
    return this.sheet && this.sheet.kind === "sound" && h.endsWith(end) ? h.slice(0, -end.length) + window.SoundLink.acts() + end : h;
  };
}
if (typeof WA !== "undefined" && WA.head) {
  const head = WA.head.bind(WA);
  WA.head = (adr, name) => {
    const h = head(adr, name), c = (typeof CT !== "undefined" && CT.find(adr)) || null;
    if (c && c.state !== "accepted") return h;
    const nm = name || (c && c.name) || "";
    return h.replace(/(<button class="round wa-ic" data-ct-open=)/, `<button class="round wa-ic" data-sl-send="${esc(adr)}" data-sl-name="${esc(nm)}" aria-label="${esc(`Send by sound to ${nm || "this contact"}`)}" title="Send by sound">${ic("sl_sound")}</button>$1`);
  };
}
if (typeof PAGES !== "undefined" && PAGES.cprofile) {
  const prof = PAGES.cprofile;
  PAGES.cprofile = function () {
    const html = prof.apply(this, arguments), c = (typeof CT !== "undefined" && CT.find((S.opt || {}).id)) || null;
    const mark = `</button>Send ${typeof E !== "undefined" ? E.name : "BYTE"}</div>`;
    if (!c || c.state !== "accepted" || !html.includes(mark)) return html;
    return html.replace(mark, `${mark}<div class="action"><button class="round" data-sl-send="${esc(c.id)}" data-sl-name="${esc(c.name)}" aria-label="${esc(`Send by sound to ${c.name}`)}">${ic("sl_sound")}</button>By sound</div>`);
  };
}
document.addEventListener("click", (e) => {
  const t = e.target.closest && e.target.closest("[data-sl-close],[data-sl-band],[data-sl-kind],[data-sl-play],[data-sl-again],[data-sl-stop],[data-sl-recv],[data-sl-chat],[data-sl-send],[data-sl-receive],[data-sl-to]");
  if (!t) return;
  const L = window.SoundLink, d = t.dataset;
  if (d.slSend !== undefined || d.slReceive !== undefined) {   // the entry points; the Connect sheet under ours closes
    if (window.CN && window.CN.sheet) { window.CN.sheet = null; if (typeof draw === "function") draw(true); }
    if (d.slSend !== undefined) L.send({ to: d.slSend, name: d.slName, kind: d.slKind2 || "message" }); else L.receive();
  } else if (d.slClose !== undefined) L.close();
  else if (d.slBand) { L.band = d.slBand; L.paint(); }
  else if (d.slKind) { L.kind = d.slKind; L.paint(); }
  else if (d.slPlay !== undefined) L.play(false);
  else if (d.slAgain !== undefined) L.play(true);
  else if (d.slStop !== undefined) { L.stopPlay(); L.paint(); }
  else if (d.slRecv !== undefined) L.receive();
  else if (d.slTo) { L.to = d.slTo; L.name = d.slName || d.slTo; L.paint(); }
  else if (d.slChat) { const who = d.slChat; L.close(); if (typeof WA !== "undefined" && WA.open) WA.open(who, d.slName || undefined); else if (typeof go === "function") go("chat", { adr: who }); }
});
document.addEventListener("input", (e) => {
  const L = window.SoundLink;
  if (e.target.id === "sl-text") { L.text = e.target.value.slice(0, SL_TEXT_MAX); const c = document.querySelector(".sl-count"); if (c) c.textContent = `${L.text.length} / ${SL_TEXT_MAX} · up to ${SL_TEXT_MAX} characters by sound`; }
  else if (e.target.id === "sl-amount") L.amount = e.target.value;
  else if (e.target.id === "sl-to") L.toTyped = e.target.value;
});
}
