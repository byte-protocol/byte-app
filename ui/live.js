// BYTE app · Live: every source of this device becomes a named live channel others fetch and pay for per byte
// (owner 14.12.2026 18:24; byte-mesh mesh/livestream.py, docs/LIVE.md). Sources today: Location (GPS), Battery, Motion
// (acceleration + rotation), Camera (pictures as a video stream) and, on a PC, the Screen. Every channel: one switch, who may
// watch (Anyone / Contacts only), one wage slider (0 Free · 100 % = 1:1 · up to 500 %). Location and Camera are «Contacts only»
// from the factory and ask once with a plain warning before they go on. Watching: pick a channel of another device, see the
// values or the picture live, the line (kbit/s, relays) and what it costs. Pictures adapt to the slowest viewer's line
// (`demand_kbit` from the node); a line too slow for pictures is said plainly, nothing crashes.
// Stream (1.1.2027, task 2b3b): camera and screen send up to 12 pictures a second and, when «Sound» is on, the sound
// in pieces of 0.8 s (Opus from MediaRecorder, each piece plays on its own); «Sound» is a source of its own too (the
// microphone only). The viewer's player (LIVE.Player) fetches every piece from its own node (/live/media) and plays
// pictures and sound in step with a short buffer. An old WebView without MediaRecorder or Web Audio says so plainly
// and keeps the pictures.
// Runs after app.js, hosting.js (uses $, ic, I, esc, fmt, fmtBytes, E, PAGES, AFTER, TITLES, NAV_SUB, S, draw, go, toast, meshRaw).
"use strict";

Object.assign(I, {
  lv_live: '<circle cx="12" cy="12" r="2.5"/><path d="M8.5 15.5a5 5 0 0 1 0-7"/><path d="M15.5 8.5a5 5 0 0 1 0 7"/><path d="M5.5 18.5a9 9 0 0 1 0-13"/><path d="M18.5 5.5a9 9 0 0 1 0 13"/>',
  lv_pin: '<path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.5"/>',
  lv_battery: '<rect x="3.5" y="7.5" width="15" height="9" rx="2"/><path d="M20.5 10.5v3"/><path d="M6.5 10.5v3M9.5 10.5v3"/>',
  lv_motion: '<path d="M4 15.5c2.5 0 2.5-7 5-7s2.5 7 5 7 2.5-7 5-7"/><path d="M4 19.5h16"/>',
  lv_cam: '<rect x="3.5" y="6" width="12.5" height="12" rx="2.5"/><path d="m16 10.5 4.5-2.5v8l-4.5-2.5"/>',
  lv_screen: '<rect x="3.5" y="4.5" width="17" height="11.5" rx="2"/><path d="M9 19.5h6M12 16v3.5"/>',
  lv_eye: '<path d="M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z"/><circle cx="12" cy="12" r="2.8"/>',
  lv_mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21"/>',
  lv_snd: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/>',
  lv_mute: '<path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4z"/><path d="m16 9.5 5 5M21 9.5l-5 5"/>',
});

const LIVE = {
  z: null, timer: 0, err: "", open: {}, pub: {}, cap: {}, consent: null, lastAt: 0, players: {}, offAt: {},
  SOURCES: [
    { id: "gps", title: "Location", kind: "sensor", icon: "lv_pin", private: true, line: "Where this device is, live",
      warn: "Live location: whoever may watch sees where this device is, right now and as long as it is on. What is fetched once can be kept by the viewer. Only your contacts can watch unless you change «Who». Your choice, your responsibility." },
    { id: "battery", title: "Battery", kind: "sensor", icon: "lv_battery", line: "Level and charging" },
    { id: "motion", title: "Motion", kind: "sensor", icon: "lv_motion", line: "Acceleration and rotation" },
    { id: "camera", title: "Camera", kind: "video", icon: "lv_cam", private: true, line: "Live video, with sound if you want",
      warn: "Live camera: whoever may watch sees what this camera sees, as long as it is on. A viewer can keep the pictures. Only your contacts can watch unless you change «Who»." },
    { id: "screen", title: "Screen", kind: "video", icon: "lv_screen", private: true, pc: true, line: "This screen as live video",
      warn: "Live screen: whoever may watch sees everything on this screen, as long as it is on. A viewer can keep the pictures. Only your contacts can watch unless you change «Who»." },
    { id: "sound", title: "Sound", kind: "audio", icon: "lv_mic", private: true, line: "What the microphone hears, live",
      warn: "Live sound: whoever may watch hears what this microphone hears, as long as it is on. A viewer can record it. Only your contacts can listen unless you change «Who»." },
  ],
  WAGE_MAX: 500,
  src(id) { return this.SOURCES.find((s) => s.id === id); },
  sources() { const pc = Core.hostKind() !== "android"; return this.SOURCES.filter((s) => !s.pc || pc); },
  mine(id) { return ((this.z || {}).mine || []).find((c) => c.name === id) || null; },
  on(id) { const c = this.mine(id); return !!(c && c.on); },

  async load() {
    try {
      const r = await meshRaw("/live");
      if (r && Array.isArray(r.mine)) { this.z = r; this.err = ""; this.resume(); }
      else if (!r) this.err = "No node on this device";
    } catch (e) { this.err = "No node on this device"; }
    if (S.page === "live") draw(true);
    return this.z;
  },
  // after a restart of the app the node still says «on»: the capture starts again by itself
  resume() {
    for (const c of this.z.mine) if (c.on && this.src(c.name) && !this.cap[c.name]) this.capture(c.name);
  },
  async set(id, d) {
    try {
      const r = await meshRaw("/live/channel", Object.assign({ channel: id }, d));
      if (r && r.error) { toast(r.error); return null; }
      return r;
    } catch (e) { toast("No node on this device"); return null; }
  },
  async toggle(id) {
    const s = this.src(id);
    if (this.on(id)) { this.stop(id); await this.set(id, { on: false }); return this.load(); }
    if (s.private && !this.consentGiven(id)) { this.consent = id; draw(true); return; }
    const r = await this.set(id, { on: true, kind: s.kind, title: s.title });
    if (r) { this.open[id] = true; this.capture(id); }
    this.load();
  },
  consentGiven(id) { try { return !!JSON.parse(localStorage.getItem("byte.live.consent") || "{}")[id]; } catch (e) { return false; } },
  async agree(id) {
    try { const d = JSON.parse(localStorage.getItem("byte.live.consent") || "{}"); d[id] = Date.now(); localStorage.setItem("byte.live.consent", JSON.stringify(d)); } catch (e) { /* display only */ }
    this.consent = null;
    const s = this.src(id);
    const r = await this.set(id, { on: true, kind: s.kind, title: s.title });
    if (r) { this.open[id] = true; this.capture(id); }
    this.load();
  },
  async wage(id, w) { await this.set(id, { wage: Math.max(0, Math.min(this.WAGE_MAX, Math.round(+w || 0))) }); this.load(); },
  async who(id, who) { await this.set(id, { who }); this.load(); },
  async watch(a, on) {
    try {
      const r = await meshRaw("/live/watch", { node: a.node, channel: a.channel, on });
      if (r && r.error) toast(r.error);
    } catch (e) { toast("No node on this device"); }
    this.load();
  },
  async publish(id, data, blob, extra) {
    try {
      const r = await meshRaw("/live/publish", Object.assign({ channel: id }, data === undefined ? {} : { data }, blob ? { blob } : {}, extra || {}));
      if (r && !r.error) { this.pub[id] = { viewers: r.viewers || 0, demand: r.demand_kbit || null, t: Date.now() }; return r; }
      if (r && r.error) this.pubErr = r.error;
      if (r && /off/.test(r.error || "")) this.stop(id);   // switched off elsewhere (another window): the capture stops too
    } catch (e) { /* node away: the next value tries again */ }
    return null;
  },

  // ---- sources ---------------------------------------------------------------------------------------------------
  capture(id) {
    if (this.cap[id]) return;
    const h = { stop() {} };
    this.cap[id] = h;
    try {
      if (id === "gps") this.capGps(h);
      else if (id === "battery") this.capBattery(h);
      else if (id === "motion") this.capMotion(h);
      else if (id === "camera" || id === "screen") this.capVideo(h, id);
      else if (id === "sound") this.capSound(h);
    } catch (e) { h.note = String(e.message || e); }
  },
  stop(id) { const h = this.cap[id]; if (h) { try { h.stop(); } catch (e) { /* already gone */ } delete this.cap[id]; } },
  capGps(h) {
    if (!navigator.geolocation) { h.note = "No location on this device"; return; }
    let last = 0;
    const id = navigator.geolocation.watchPosition((p) => {
      if (Date.now() - last < 2000) return; last = Date.now();
      const c = p.coords;
      h.note = "";
      LIVE.publish("gps", { lat: +c.latitude.toFixed(6), lon: +c.longitude.toFixed(6), acc: Math.round(c.accuracy || 0),
        alt: c.altitude == null ? null : Math.round(c.altitude), speed: c.speed == null ? null : +c.speed.toFixed(1) });
    }, (e) => { h.note = e.code === 1 ? "Location permission denied: allow it in the system settings" : "Location: " + (e.message || "not available"); if (S.page === "live") draw(true); },
    { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    h.stop = () => navigator.geolocation.clearWatch(id);
  },
  capBattery(h) {
    if (!navigator.getBattery) { h.note = "No battery reading in this browser"; return; }
    let b = null, t = 0;
    const send = () => { if (b) LIVE.publish("battery", { level: Math.round(b.level * 100), charging: !!b.charging }); };
    navigator.getBattery().then((x) => { b = x; send(); t = setInterval(send, 10000); b.onlevelchange = send; b.onchargingchange = send; }).catch(() => { h.note = "No battery reading here"; });
    h.stop = () => { clearInterval(t); if (b) { b.onlevelchange = null; b.onchargingchange = null; } };
  },
  capMotion(h) {
    let acc = [0, 0, 0], rot = [0, 0, 0], n = 0, seen = false;
    const on = (e) => {
      const a = e.accelerationIncludingGravity || e.acceleration || {}, r = e.rotationRate || {};
      acc = [acc[0] + (a.x || 0), acc[1] + (a.y || 0), acc[2] + (a.z || 0)];
      rot = [rot[0] + (r.alpha || 0), rot[1] + (r.beta || 0), rot[2] + (r.gamma || 0)];
      n++; seen = true;
    };
    const ask = window.DeviceMotionEvent && typeof DeviceMotionEvent.requestPermission === "function" ? DeviceMotionEvent.requestPermission().catch(() => "denied") : Promise.resolve("granted");
    ask.then((st) => { if (st === "granted") window.addEventListener("devicemotion", on); else h.note = "Motion permission denied"; });
    const t = setInterval(() => {
      if (!n) { if (!seen) h.note = "No motion sensor here"; return; }
      h.note = "";
      LIVE.publish("motion", { ax: +(acc[0] / n).toFixed(2), ay: +(acc[1] / n).toFixed(2), az: +(acc[2] / n).toFixed(2),
        rx: +(rot[0] / n).toFixed(1), ry: +(rot[1] / n).toFixed(1), rz: +(rot[2] / n).toFixed(1), n });
      acc = [0, 0, 0]; rot = [0, 0, 0]; n = 0;
    }, 1000);
    h.stop = () => { clearInterval(t); window.removeEventListener("devicemotion", on); };
  },
  // Camera / screen: pictures as JPEG, size and rate follow the slowest viewer's line (demand_kbit from the node) in steps:
  // [width, quality, pictures per second]. Nobody watching: one small picture a second (the node keeps it for the first viewer).
  LADDER: [[160, 0.4, 2], [240, 0.45, 4], [320, 0.5, 6], [480, 0.55, 8], [640, 0.6, 10], [800, 0.65, 12]],
  // «Sound» of camera / screen (per device, off from the factory: the microphone is asked only when it is switched on)
  soundOn(id) { try { return !!JSON.parse(localStorage.getItem("byte.live.sound") || "{}")[id]; } catch (e) { return false; } },
  setSound(id, on) {
    try { const d = JSON.parse(localStorage.getItem("byte.live.sound") || "{}"); d[id] = !!on; localStorage.setItem("byte.live.sound", JSON.stringify(d)); } catch (e) { /* display only */ }
    if (this.cap[id]) { this.stop(id); this.capture(id); }
    draw(true);
  },
  // What this WebView can do. Best: WebCodecs (Chromium 94+: PC, phone C 97) encodes the microphone to Opus without a
  // break; older (phone B: Chromium 81): MediaRecorder pieces; neither: no sound, the pictures go anyway.
  codecs() { return typeof AudioEncoder !== "undefined" && typeof MediaStreamTrackProcessor !== "undefined" && typeof AudioData !== "undefined"; },
  recMime() {
    if (this.codecs()) return "audio/ogg;codecs=opus";
    if (typeof MediaRecorder === "undefined") return "";
    const l = ["audio/webm;codecs=opus", "audio/ogg;codecs=opus", "audio/mp4", "audio/webm"];
    for (const m of l) { try { if (!MediaRecorder.isTypeSupported || MediaRecorder.isTypeSupported(m)) return m; } catch (e) { /* next */ } }
    return "";
  },
  canPlaySound() { return !!(window.AudioContext || window.webkitAudioContext); },
  NO_REC: "Sound needs a newer Android System WebView on this device · pictures only",
  NO_PLAY: "This device cannot play the sound · pictures only",
  SEG_MS: 500,
  recordSound(h, id, tracks) {
    h.soundPieces = 0; h.soundBytes = 0; h.soundNote = "";
    if (this.codecs()) { try { return this.recordOpus(h, id, tracks[0]); } catch (e) { /* the pieces below */ } }
    return this.recordPieces(h, id, tracks);
  },
  // WebCodecs: one Opus encoder for the whole time, its 20 ms packets are packed every SEG_MS into a small Ogg file of
  // their own (OpusHead, OpusTags, one page of packets, pre-skip 0): every piece plays on its own in any viewer
  // (decodeAudioData knows Ogg Opus), and the pieces join sample for sample. Reading and encoding run in a worker, so
  // a busy page (pictures, the rest of the app) never holds the sound up; a piece carries when it began by the sound's
  // own clock (first sample + samples since), so a piece posted late is still placed right.
  recordOpus(h, id, track) {
    const proc = new MediaStreamTrackProcessor({ track });
    let w = null, stopped = false;
    const take = (e) => {
      const d = e.data || {};
      if (d.error) { h.soundNote = this.NO_REC; return; }
      if (!d.ogg || stopped) return;
      h.soundPieces++; h.soundBytes += d.ogg.length;
      LIVE.publish(id, undefined, null, { audio: LIVE.Ogg.b64(d.ogg), audio_mime: "audio/ogg", dur_ms: Math.round(d.ms), ago_ms: Math.max(0, Math.round(Date.now() - d.at)) });
    };
    try {
      const src = "const Ogg = " + LIVE.oggSource() + ";\n(" + LIVE.opusWorker.toString().replace(/^opusWorker/, "function") + ")(self, Ogg);";
      w = new Worker(URL.createObjectURL(new Blob([src], { type: "text/javascript" })));
      w.onerror = () => { h.soundNote = this.NO_REC; };
      w.onmessage = take;
      w.postMessage({ readable: proc.readable, seg: this.SEG_MS }, [proc.readable]);
      h.soundWay = "worker";
    } catch (e) {   // no streams to a worker: the same in the page
      w = null;
      const port = { postMessage: (d) => take({ data: d }) };
      LIVE.opusWorker(port, LIVE.Ogg).start(proc.readable, this.SEG_MS);
      h.soundWay = "page";
      h.stopSound = () => { stopped = true; port.stop && port.stop(); };
      return;
    }
    h.stopSound = () => { stopped = true; try { w.postMessage({ stop: true }); setTimeout(() => w.terminate(), 300); } catch (e) { /* gone */ } };
  },
  // runs in the worker (self) or in the page (a port): AudioData in, Ogg pieces out
  opusWorker(self, Ogg) {
    // the time of a piece = the time of its first sample by the encoder's timestamps, tied to Date.now() once (the first
    // packet = the first sample read; encoders count from their own zero): a piece posted late is placed right, sound
    // the device dropped leaves its true gap
    let enc = null, pk = [], ch = 1, rate = 48000, t = 0, first = 0, clock = null, reader = null, stopped = false;
    const flush = () => {
      if (!pk.length) return;
      const ogg = Ogg.opus(pk, ch, rate), ms = pk.reduce((a, p) => a + p.samples, 0) / 48;
      // the device lost sound (a busy phone): its timestamps fall behind the clock; the next pieces start from now again
      const behind = Date.now() - (pk[0].at + ms);
      if (behind > 250) clock += behind - 30;
      self.postMessage({ ogg, ms, at: pk[0].at, behind: Math.round(behind) });
      pk = [];
    };
    const out = (chunk) => {
      const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
      if (clock === null) clock = first - chunk.timestamp / 1000;
      pk.push({ data: b, samples: Math.max(120, Math.round((chunk.duration || 20000) * 48 / 1000)), at: clock + chunk.timestamp / 1000 });
    };
    const pump = () => reader.read().then((r) => {
      const value = r.value;
      if (r.done || stopped) { if (value) value.close(); return; }
      if (!enc) {
        ch = value.numberOfChannels || 1; rate = value.sampleRate || 48000;
        first = Date.now() - (value.numberOfFrames || 0) / rate * 1000;
        enc = new AudioEncoder({ output: out, error: () => self.postMessage({ error: true }) });
        enc.configure({ codec: "opus", sampleRate: rate, numberOfChannels: ch, bitrate: 32000 });
        t = setInterval(flush, seg);
      }
      try { enc.encode(value); } finally { value.close(); }
      return pump();
    }).catch(() => { if (!stopped) self.postMessage({ error: true }); });
    let seg = 500;
    const api = {
      start(readable, s) { seg = s || 500; reader = readable.getReader(); pump(); },
    };
    self.stop = () => { stopped = true; clearInterval(t); try { reader.cancel(); } catch (e) { /* gone */ } try { if (enc && enc.state !== "closed") enc.close(); } catch (e) { /* gone */ } };
    if (typeof self.addEventListener === "function" && typeof self.importScripts === "function") {
      self.onmessage = (e) => { if (e.data.stop) self.stop(); else if (e.data.readable) api.start(e.data.readable, e.data.seg); };
    }
    return api;
  },
  // the Ogg writer as source text for the worker
  oggSource() {
    const o = LIVE.Ogg;
    return "{crcT: null, crc: " + o.crc.toString().replace(/^crc/, "function") + ", page: " + o.page.toString().replace(/^page/, "function") +
      ", opus: " + o.opus.toString().replace(/^opus/, "function") + "}";
  },
  // MediaRecorder (older WebViews): a new recorder every SEG_MS on the same track, so every piece is a whole little file
  // any viewer can play on its own; the next recorder starts before the last one stops. Short breaks between pieces are
  // possible (a recorder needs a moment to start).
  recordPieces(h, id, tracks) {
    const mime = this.recMime();
    if (!mime) { h.soundNote = this.NO_REC; return; }
    const ms = new MediaStream(tracks);
    let cur = null, t = 0, stopped = false;
    const start = () => {
      let r;
      try { r = new MediaRecorder(ms, { mimeType: mime, audioBitsPerSecond: 32000 }); } catch (e) { try { r = new MediaRecorder(ms); } catch (e2) { h.soundNote = this.NO_REC; return null; } }
      const parts = [], t0 = Date.now();
      r.ondataavailable = (e) => { if (e.data && e.data.size) parts.push(e.data); };
      r.onstop = () => {
        const dur = Date.now() - t0;
        if (!parts.length) return;
        const b = new Blob(parts, { type: r.mimeType || mime }), fr = new FileReader();
        fr.onload = () => {
          h.soundPieces++; h.soundBytes += b.size;
          LIVE.publish(id, undefined, null, { audio: fr.result, audio_mime: (r.mimeType || mime), dur_ms: dur });
        };
        fr.readAsDataURL(b);
      };
      r.start();
      return r;
    };
    cur = start();
    if (!cur) return;
    t = setInterval(() => { if (stopped) return; const next = start(); try { cur.stop(); } catch (e) { /* gone */ } cur = next; }, Math.max(this.SEG_MS, 1000));
    h.stopSound = () => { stopped = true; clearInterval(t); try { if (cur && cur.state !== "inactive") cur.stop(); } catch (e) { /* gone */ } };
  },
  capSound(h) {
    const md = navigator.mediaDevices;
    if (!md || !md.getUserMedia) { h.note = "No microphone access in this app"; return; }
    if (!this.recMime()) { h.note = this.NO_REC; return; }
    let stream = null;
    md.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 }, video: false }).then((st) => {
      stream = st; h.note = "";
      this.recordSound(h, "sound", st.getAudioTracks());
      if (h.soundNote) h.note = h.soundNote;
      if (S.page === "live") draw(true);
    }, (e) => { h.note = (e && e.name === "NotAllowedError") ? "Microphone permission denied: allow it in the system settings" : "Microphone: " + ((e && e.message) || "not available"); if (S.page === "live") draw(true); });
    h.stop = () => { if (h.stopSound) h.stopSound(); if (stream) stream.getTracks().forEach((t) => t.stop()); };
  },
  capVideo(h, id) {
    const md = navigator.mediaDevices;
    if (!md || (id === "screen" ? !md.getDisplayMedia : !md.getUserMedia)) { h.note = id === "screen" ? "Screen capture is not available here" : "No camera access in this app"; return; }
    const video = document.createElement("video"); video.muted = true; video.playsInline = true; video.setAttribute("playsinline", ""); video.style.cssText = "position:fixed;width:1px;height:1px;opacity:0;pointer-events:none;left:-9px;top:-9px";
    document.body.appendChild(video);
    const canvas = document.createElement("canvas");
    let stream = null, timer = 0, step = 2, lastBytes = 0, busy = false;
    h.step = () => step; h.lastBytes = () => lastBytes;
    const frame = () => {
      if (busy || !stream || video.readyState < 2 || !video.videoWidth) return;
      const p = LIVE.pub[id] || {};
      if (!p.viewers && h.lastAt && Date.now() - h.lastAt < 1000) return;   // nobody watching: one picture a second
      h.lastAt = Date.now();
      const [w, q] = LIVE.LADDER[step];
      const ratio = video.videoHeight / video.videoWidth || 0.75;
      canvas.width = w; canvas.height = Math.round(w * ratio);
      const c0 = performance.now();
      canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", q);
      h.work = 0.8 * (h.work || 0) + 0.2 * (performance.now() - c0);   // ms this device needs per picture
      lastBytes = Math.round((url.length - 23) * 0.75);
      busy = true;
      h.frames = (h.frames || 0) + 1; h.bytes = (h.bytes || 0) + lastBytes;
      LIVE.publish(id, { w: canvas.width, h: canvas.height, bytes: lastBytes, step }, url).then(() => { busy = false; adapt(); });
    };
    const adapt = () => {
      const p = LIVE.pub[id] || {}, fps = LIVE.LADDER[step][2], need = lastBytes * 8 * fps / 1000;   // kbit/s this step needs
      // a slow phone: the pictures must not take more than a third of its time (the page and the sound need the rest);
      // one step up costs about (next width / width)² as much per picture
      const L = LIVE.LADDER, up = L[Math.min(step + 1, L.length - 1)], work = h.work || 0;
      const busyCpu = work * fps > 330, roomCpu = work * Math.pow(up[0] / L[step][0], 2) * up[2] < 250;
      if (busyCpu && step > 0) step--;
      else if (p.demand) {
        if (need > p.demand * 0.7 && step > 0) step--;
        else if (need < p.demand * 0.3 && step < L.length - 1 && lastBytes && roomCpu) step++;
      } else if (!p.viewers && step > 2) step = 2;   // nobody watching: a small picture is enough
      else if (p.viewers && !p.demand && step < 3 && lastBytes && roomCpu) step = 3;   // a viewer, its line not told yet: 480 px, 8/s
      const want = 1000 / LIVE.LADDER[step][2];
      if (timer && h.gap !== want) { clearInterval(timer); timer = setInterval(frame, want); h.gap = want; }
    };
    const sound = LIVE.soundOn(id);
    const got = (st) => {
      stream = st; video.srcObject = st; video.play().catch(() => {});
      h.gap = 1000 / LIVE.LADDER[step][2]; timer = setInterval(frame, h.gap); h.note = "";
      const at = st.getAudioTracks();
      if (sound && at.length) LIVE.recordSound(h, id, at);
      else if (sound) h.soundNote = id === "screen" ? "No sound from this screen: pick a tab or window with sound and tick «Share audio»" : "No microphone here · pictures only";
      st.getVideoTracks().forEach((t) => (t.onended = () => { LIVE.stop(id); LIVE.set(id, { on: false }).then(() => LIVE.load()); }));
      if (S.page === "live") draw(true);
    };
    const fail = (e) => { h.note = (e && e.name === "NotAllowedError") ? (id === "screen" ? "Screen capture was not allowed" : "Camera permission denied: allow it in the system settings") : (id === "screen" ? "Screen" : "Camera") + ": " + ((e && e.message) || "not available"); if (S.page === "live") draw(true); };
    const mic = { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 };
    const ask = (withSound) => (id === "screen" ? md.getDisplayMedia({ video: { frameRate: 12 }, audio: withSound })
      : md.getUserMedia({ video: { facingMode: { ideal: "environment" }, width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 15 } }, audio: withSound ? mic : false }));
    // the microphone refused or missing: the pictures go anyway, the line says why there is no sound
    ask(sound && !!LIVE.recMime()).then(got, (e) => (sound && id === "camera" ? ask(false).then((st) => { got(st); h.soundNote = "Microphone not allowed · pictures only"; }, fail) : fail(e)));
    if (sound && !LIVE.recMime()) h.soundNote = LIVE.NO_REC;
    h.stop = () => { clearInterval(timer); if (h.stopSound) h.stopSound(); if (stream) stream.getTracks().forEach((t) => t.stop()); video.remove(); };
  },

  // ---- texts -----------------------------------------------------------------------------------------------------
  rateText(rate) { const r = Math.round(+rate || 0); return r <= 0 ? "free" : r === 100 ? "1 " + E.name + " per byte" : (r / 100).toLocaleString("en-US", { maximumFractionDigits: 2 }) + " " + E.name + " per byte"; },
  wageText(w) { return w === 0 ? "Free" : w === 100 ? "1:1" : w + " %"; },
  value(kind, ch, d) {
    if (d === null || d === undefined) return "";
    if (typeof d !== "object") return esc(String(d));
    if ("lat" in d) return `${(+d.lat).toFixed(5)}, ${(+d.lon).toFixed(5)}${d.acc ? ` · ±${d.acc} m` : ""}${d.speed ? ` · ${d.speed} m/s` : ""}`;
    if ("level" in d) return `${d.level} %${d.charging ? " · charging" : ""}`;
    if ("ax" in d) return `a ${d.ax} / ${d.ay} / ${d.az} m/s² · turn ${d.rx} / ${d.ry} / ${d.rz} °/s`;
    if ("w" in d && "bytes" in d) return `${d.w}×${d.h} · ${fmtBytes(d.bytes)} per picture`;
    return esc(Object.entries(d).slice(0, 6).map(([k, v]) => `${k} ${typeof v === "number" ? +v.toFixed(2) : v}`).join(" · "));
  },
  mineLine(s, c) {
    const h = this.cap[s.id] || {}, p = this.pub[s.id] || {};
    if (!c || !c.on) return s.line;
    if (h.note) return h.note;
    const v = Math.max(c.viewers || 0, p.viewers || 0);
    const parts = [v ? `${v} watching` : "Live, nobody watching yet", c.bytes_served ? `${fmtBytes(c.bytes_served)} fetched` : "", c.earned ? `earned ${fmtByte(c.earned)}` : ""];
    if (s.kind === "video" && h.step !== undefined) parts.push(`${LIVE.LADDER[h.step()][0]} px · ${v ? LIVE.LADDER[h.step()][2] : 1}/s${p.demand ? ` · viewer line ${Math.round(p.demand)} kbit/s` : ""}`);
    if (s.kind === "video" && this.soundOn(s.id)) parts.push(h.soundNote || (h.soundPieces ? "with sound" : "sound starting…"));
    return parts.filter(Boolean).join(" · ");
  },
  rowMine(s) {
    const c = this.mine(s.id), on = !!(c && c.on), open = on && this.open[s.id];
    const addr = c && c.address ? c.address : `${(S.mesh || {}).name || "this device"}/${s.id}`;
    return `<div class="lv-src ${on ? "on" : ""}" data-lv-src="${s.id}">
      <div class="row lv-row"><div class="tile ${on ? "" : "quiet"}">${ic(s.icon)}</div><div class="t"><b>${s.title}</b><small>${esc(this.mineLine(s, c))}</small></div>
        ${on ? `<button class="round glassy small-round lv-more ${open ? "on" : ""}" data-lv-open="${s.id}" aria-label="Settings of ${s.title}">${ic("settings")}</button>` : ""}
        <button class="switch ${on ? "on" : ""}" data-lv-toggle="${s.id}" aria-label="${s.title} live"></button></div>
      ${open ? `<div class="lv-opts">
        <div class="lv-addr">${ic("lv_live")}<span>${esc(addr)}</span></div>
        ${s.kind === "video" ? `<div class="chips lv-who"><span class="lv-lbl">Sound</span><button class="chip ${this.soundOn(s.id) ? "" : "on"}" data-lv-sound="${s.id}" data-on="0">Off</button><button class="chip ${this.soundOn(s.id) ? "on" : ""}" data-lv-sound="${s.id}" data-on="1">${s.id === "screen" ? "On (sound of the screen)" : "On (microphone)"}</button></div>` : ""}
        <div class="chips lv-who"><span class="lv-lbl">Who</span><button class="chip ${c.who === "anyone" ? "on" : ""}" data-lv-who="${s.id}" data-who="anyone">Anyone</button><button class="chip ${c.who === "contacts" ? "on" : ""}" data-lv-who="${s.id}" data-who="contacts">Contacts only</button></div>
        <label class="lv-wage"><span class="lv-lbl">Price <b>${this.wageText(c.wage)}</b></span>
          <input type="range" data-lv-wage="${s.id}" min="0" max="${this.WAGE_MAX}" step="1" value="${c.wage}" aria-label="Price in percent of the bytes a viewer fetches">
          <div class="cn-marks" aria-hidden="true"><span>0<br>Free</span><span>100 %<br>1:1</span><span>${this.WAGE_MAX} %</span></div></label>
        <small class="lv-fine">Viewers pay the relays on the way plus this. ${this.rateText(c.rate)}.</small>
      </div>` : ""}
    </div>`;
  },
  rowWatch(a, w) {
    const k = a.kind === "video" ? (a.channel === "screen" ? "lv_screen" : "lv_cam") : a.kind === "audio" ? "lv_mic" : a.channel === "gps" ? "lv_pin" : a.channel === "battery" ? "lv_battery" : a.channel === "motion" ? "lv_motion" : "lv_live";
    const on = !!(w && w.on);
    let body = "";
    if (on && w) {
      const st = w.state === "live" ? "" : w.state === "refused" ? (w.note || "Refused") : (w.note || "Waiting for a route…");
      const pl = this.players[a.key];
      if (w.kind === "video" && (pl && pl.src || w.frame_b64)) body += `<div class="lv-pic" data-lv-player="${esc(a.key)}"><img data-keep src="${pl && pl.src ? pl.src : "data:image/jpeg;base64," + w.frame_b64}" alt="Live picture of ${esc(a.title)}"></div>`;
      if ((w.kind === "video" || w.kind === "audio") && pl) body += this.soundChip(a.key, pl, w);
      if (w.kind !== "video" && w.kind !== "audio" && w.last) body += `<div class="lv-val number">${this.value(w.kind, a.channel, w.last.data)}</div>`;
      const shown = pl && pl.shownFps ? pl.shownFps : w.fps;
      const line = [w.relays === null || w.relays === undefined ? "" : `${w.relays} relay${w.relays === 1 ? "" : "s"}`, w.kbit ? `${w.kbit} kbit/s` : "", w.rtt_ms ? `${w.rtt_ms} ms` : "",
        w.kind === "video" && shown ? `${shown} pictures/s` : "", w.bytes ? fmtBytes(w.bytes) : "", `paid ${(+w.cost || 0).toLocaleString("en-US", { maximumFractionDigits: 1 })} ${E.name}`].filter(Boolean).join(" · ");
      body += `<small class="lv-line ${w.slow ? "warn" : ""}">${esc(st || line)}</small>`;
      if (w.slow && !st) body += `<small class="lv-line warn">${esc(w.note)}</small>`;
    }
    return `<div class="lv-watch ${on ? "on" : ""}">
      <div class="row lv-row"><div class="tile ${on ? "" : "quiet"}">${ic(k)}</div><div class="t"><b>${esc(a.title)}</b><small>${esc(a.owner)} · ${this.rateText(a.rate)}${a.who === "contacts" ? " · contacts only" : ""}</small></div>
        <button class="switch ${on ? "on" : ""}" data-lv-watch="${esc(a.key)}" aria-label="Watch ${esc(a.title)} of ${esc(a.owner)}"></button></div>
      ${body}
    </div>`;
  },
  sheet() {
    const s = this.src(this.consent);
    return `<div class="lv-sheet" id="lv-sheet"><div class="glass card lv-consent" role="dialog" aria-label="Before ${s.title} goes live">
      <div class="row"><div class="tile">${ic(s.icon)}</div><div class="t"><b>Before ${s.title} goes live</b><small>Read once, then decide</small></div></div>
      <p>${esc(s.warn)}</p>
      <div class="lv-btns"><button class="chip" id="lv-no">Not now</button><button class="chip on" id="lv-yes">${ic("check")}Switch on</button></div>
    </div></div>`;
  },
  soundChip(key, pl, w) {
    const has = !!(w.sound || pl.heard);
    if (!has) return w.kind === "audio" ? `<small class="lv-line">Waiting for sound…</small>` : "";
    if (pl.noPlay) return `<small class="lv-line warn">${esc(this.NO_PLAY)}</small>`;
    const on = pl.soundOn && pl.ctx && pl.ctx.state === "running";
    return `<div class="chips lv-snd"><button class="chip ${on ? "on" : ""}" data-lv-hear="${esc(key)}" aria-label="${on ? "Mute" : "Sound on"}">${ic(on ? "lv_snd" : "lv_mute")}${on ? "Sound on" : "Tap for sound"}</button></div>`;
  },
  // ---- the viewer's player: pictures and sound of one watched channel, in step, a short buffer behind -----------
  player(a) {
    let p = this.players[a.key];
    if (!p) { p = new LIVE.Player(a); this.players[a.key] = p; }
    return p;
  },
  dropPlayer(key) { const p = this.players[key]; if (p) { p.stop(); delete this.players[key]; } },
  hostCard() {
    const z = this.z || {}, on = (z.mine || []).filter((c) => c.on).length, w = (z.watching || []).filter((x) => x.on).length, av = (z.available || []).length;
    const small = on ? `${on} live channel${on === 1 ? "" : "s"} of yours` : w ? `Watching ${w}` : av ? `${av} live channel${av === 1 ? "" : "s"} in your network` : "Publish sensors or camera, earn per viewer";   // Publish = into the network (byte-begriffe), never «Share» here
    return `<button class="glass card row lv-hostcard" data-push="live"><div class="tile">${ic("lv_live")}</div><div class="t"><b>Go live</b><small>${esc(small)}</small></div>${ic("arrow")}</button>`;
  },
  tick() {
    if (S.page !== "live") { clearInterval(this.timer); this.timer = 0; for (const k in this.players) this.dropPlayer(k); return; }
    this.load().then(() => this.syncPlayers());
  },
  // a player for every watched picture or sound channel that is live, none for the others
  syncPlayers() {
    const z = this.z || {};
    const want = (z.watching || []).filter((w) => w.on && (w.kind === "video" || w.kind === "audio"));
    for (const w of want) if (!(Date.now() - (this.offAt[w.key] || 0) < 5000)) this.player(w);   // not the one just switched off
    for (const k in this.players) if (!want.find((w) => w.key === k) && Date.now() - this.players[k].born > 8000) this.dropPlayer(k);
  },
};
window.LIVE = LIVE;

// A self-contained Ogg Opus file (RFC 7845) from raw Opus packets: OpusHead (pre-skip 0, so a piece is exactly as
// long as its packets), OpusTags, then the packets in pages of at most 255 segments; granule = 48 kHz samples.
LIVE.Ogg = {
  crcT: null,
  crc(b) {
    if (!this.crcT) { this.crcT = new Uint32Array(256); for (let i = 0; i < 256; i++) { let r = i << 24; for (let j = 0; j < 8; j++) r = r & 0x80000000 ? (r << 1) ^ 0x04c11db7 : r << 1; this.crcT[i] = r >>> 0; } }
    let c = 0;
    for (let i = 0; i < b.length; i++) c = ((c << 8) ^ this.crcT[((c >>> 24) ^ b[i]) & 255]) >>> 0;
    return c >>> 0;
  },
  page(packets, type, granule, serial, seq) {
    const lace = [];
    for (const p of packets) { let n = p.length; while (n >= 255) { lace.push(255); n -= 255; } lace.push(n); }
    const body = packets.reduce((a, p) => a + p.length, 0), b = new Uint8Array(27 + lace.length + body), v = new DataView(b.buffer);
    b.set([79, 103, 103, 83], 0); b[4] = 0; b[5] = type;
    v.setUint32(6, granule % 4294967296, true); v.setUint32(10, Math.floor(granule / 4294967296), true);
    v.setUint32(14, serial, true); v.setUint32(18, seq, true); b[26] = lace.length;
    b.set(lace, 27);
    let o = 27 + lace.length;
    for (const p of packets) { b.set(p, o); o += p.length; }
    v.setUint32(22, this.crc(b), true);
    return b;
  },
  opus(pk, ch, rate) {
    const head = new Uint8Array(19), hv = new DataView(head.buffer);
    head.set([79, 112, 117, 115, 72, 101, 97, 100], 0); head[8] = 1; head[9] = ch; hv.setUint16(10, 0, true); hv.setUint32(12, rate, true); hv.setInt16(16, 0, true); head[18] = 0;
    const tags = new Uint8Array(8 + 4 + 4 + 4), tv = new DataView(tags.buffer);
    tags.set([79, 112, 117, 115, 84, 97, 103, 115], 0); tv.setUint32(8, 4, true); tags.set([66, 89, 84, 69], 12); tv.setUint32(16, 0, true);
    const serial = (Math.random() * 4294967295) >>> 0, pages = [this.page([head], 2, 0, serial, 0), this.page([tags], 0, 0, serial, 1)];
    let g = 0, seq = 2, cur = [], segs = 0;
    pk.forEach((p, i) => {
      const n = Math.floor(p.data.length / 255) + 1;
      if (segs + n > 255) { pages.push(this.page(cur, 0, g, serial, seq++)); cur = []; segs = 0; }
      cur.push(p.data); segs += n; g += p.samples;
      if (i === pk.length - 1) pages.push(this.page(cur, 4, g, serial, seq++));
    });
    const all = new Uint8Array(pages.reduce((a, x) => a + x.length, 0));
    let o = 0;
    for (const x of pages) { all.set(x, o); o += x.length; }
    return all;
  },
  b64(u8) { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); },
};

// One watched channel: fetches every picture and sound piece its node received (/live/media after a number), shows
// the pictures at the owner's pace and plays the sound pieces one after the other, both DELAY behind the newest piece.
// The clock: the owner's time of a piece + off = when it is due here (off from the first piece, then only later).
LIVE.Player = function (a) {
  this.key = a.key; this.node = a.node; this.channel = a.channel; this.n = 0; this.q = []; this.src = "";
  this.off = null; this.delay = 0.6; this.soundOn = true; this.ctx = null; this.gain = null; this.heard = 0;
  this.noPlay = !LIVE.canPlaySound(); this.aNext = 0; this.av = undefined; this.avAt = 0; this.shown = []; this.shownFps = 0; this.late = 0; this.played = 0; this.decoded = 0; this.bad = 0; this.tooLate = 0; this.log = []; this.needs = []; this.shrinkAt = 0;
  this.run = true; this.born = Date.now(); this.poll(); this.raf();
};
LIVE.Player.prototype = {
  POLL_MS: 120, MAX_DELAY: 4, MARGIN: 0.2,   // up to 4 s behind: a Wi-Fi with round trips of 2-5 s (measured 1.1.2027) keeps the sound whole
  now() { return (window.performance && performance.now ? performance.now() : Date.now()) / 1000; },
  stop() { this.run = false; clearTimeout(this.pt); clearTimeout(this.rt); if (this.ctx && this.ctx.close) { try { this.ctx.close(); } catch (e) { /* gone */ } } this.ctx = null; },
  // the Web Audio context needs a tap (the browsers' rule): the watch switch and the sound chip are such taps
  unlock() {
    if (this.noPlay) return;
    try {
      if (!this.ctx) { const C = window.AudioContext || window.webkitAudioContext; this.ctx = new C(); this.gain = this.ctx.createGain(); this.gain.connect(this.ctx.destination); }
      if (this.ctx.state === "suspended" && this.ctx.resume) this.ctx.resume().then(() => { if (S.page === "live") draw(true); }, () => {});
    } catch (e) { this.noPlay = true; }
  },
  toggleSound() {
    if (!this.ctx || this.ctx.state !== "running") { this.soundOn = true; this.unlock(); }
    else this.soundOn = !this.soundOn;
    if (this.gain) this.gain.gain.value = this.soundOn ? 1 : 0;
    draw(true);
  },
  async poll() {
    if (!this.run) return;
    try {
      const r = await meshRaw("/live/media", { node: this.node, channel: this.channel, since: this.n }, true);
      if (r && Array.isArray(r.items)) {
        if (r.n < this.n) { this.n = 0; this.off = null; }   // the node started again: its numbers are new
        // the clock from the freshest piece of the first answer (a new player gets the last second: the oldest would
        // put everything a second later than needed)
        if (this.off === null && r.items.length) { const now = this.now(); this.off = Math.min.apply(null, r.items.map((m) => now - m.t - (m.tr === "a" ? m.dur / 1000 : 0))); }
        for (const m of r.items) this.take(m);
        if (r.items.length) this.n = r.items[r.items.length - 1].n;
      }
    } catch (e) { /* the node is busy: the next poll */ }
    if (this.run) this.pt = setTimeout(() => this.poll(), this.POLL_MS);
  },
  due(t) { return t + this.off + this.delay; },
  take(m) {
    const now = this.now();
    if (this.off === null) this.off = now - m.t - (m.tr === "a" ? m.dur / 1000 : 0);
    // the buffer: a piece must be here MARGIN before it is due. A sound piece leaves the sender only when it is
    // recorded (dur later than its start), so with sound the buffer becomes about one piece plus the way; pictures
    // wait as long, so both stay in step. Too late: the buffer grows (at most MAX_DELAY), never shrinks while watching.
    // After a hiccup (a busy relay, a stalled phone) the buffer comes back down by 0.1 s a second, to what the pieces of
    // the last 5 s needed.
    const need = now - (m.t + this.off) + this.MARGIN;
    this.needs.push([now, need]);
    while (this.needs.length && now - this.needs[0][0] > 5) this.needs.shift();
    if (need > this.delay) {
      if (this.played || this.shown.length) this.late++;
      this.delay = Math.min(this.MAX_DELAY, need + 0.1);
    } else if (now - this.shrinkAt > 1) {
      const want = Math.max(this.MARGIN + 0.1, Math.max.apply(null, this.needs.map((x) => x[1])) + 0.1);
      if (want < this.delay - 0.2) { this.delay = Math.max(want, this.delay - 0.1); this.shrinkAt = now; }
    }
    if (m.tr === "v") { this.q.push(m); return; }
    this.heard++;
    if (this.noPlay || !this.ctx) return;
    const bin = atob(m.b64), buf = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
    const ctx = this.ctx, at = this.due(m.t);
    // the sound is ONE chain: each piece right after the one before (the pieces are cut sample for sample, so the
    // chain is the sound without a break, whatever the network did to the pieces' arrival). The chain starts, or starts
    // again after a break, at the piece's time by the clock; a chain too far ahead drops a piece to come back.
    const ok = (ab) => {
      if (!this.ctx || !this.soundOn && !this.record) return;
      const cur = ctx.currentTime;
      let from;
      if (this.aNext > cur + 0.02 && this.aNext - cur < this.MAX_DELAY + 0.5) from = this.aNext;
      else if (this.aNext - cur >= this.MAX_DELAY + 0.5) { this.tooLate++; return; }
      else from = cur + Math.max(0.05, at - this.now());
      const src = ctx.createBufferSource(); src.buffer = ab; src.connect(this.gain);
      src.start(from);
      this.log.push({ gap: this.aNext ? Math.round((from - this.aNext) * 1000) : 0, d: Math.round(ab.duration * 1000), dur: m.dur, ahead: Math.round((from - cur) * 1000) });
      if (this.log.length > 40) this.log.shift();
      this.aNext = from + ab.duration;
      this.av = from - m.t;   // audio clock = owner time + av: the pictures follow the sound (lips in step)
      this.avAt = this.now();
      this.played++;
    };
    const dec = () => new Promise((res) => {
      let done = false;
      const yes = (ab) => { if (done) return; done = true; this.decoded++; ok(ab); res(); };
      const no = () => { if (done) return; done = true; this.bad++; if (this.bad > 3 && !this.decoded) this.noPlay = true; res(); };
      try { const pr = ctx.decodeAudioData(buf.buffer, yes, no); if (pr && pr.then) pr.then(yes, no); } catch (e) { this.noPlay = true; res(); }
    });
    // a piece that does not decode is skipped; only when none ever did, the device cannot play this sound.
    // One after the other: a short piece may decode faster than the one before it.
    this.decQ = (this.decQ || Promise.resolve()).then(dec);
  },
  // pictures: the newest one that is due, once a frame. With sound playing, a picture is due when the sound of its
  // moment plays; without, by the clock.
  pictureDue(m, now) {
    if (this.ctx && this.av !== undefined && now - this.avAt < 3) return this.ctx.currentTime >= m.t + this.av;
    return this.due(m.t) <= now;
  },
  raf() {
    if (!this.run) return;
    const now = this.now();
    let show = null;
    while (this.q.length && this.pictureDue(this.q[0], now)) show = this.q.shift();
    if (this.q.length > 90) this.q.splice(0, this.q.length - 90);
    if (show) {
      this.src = "data:" + (show.mime || "image/jpeg") + ";base64," + show.b64;
      const el = document.querySelector(`[data-lv-player="${CSS && CSS.escape ? CSS.escape(this.key) : this.key}"] img`);
      if (el) el.src = this.src;
      else if (S.page === "live" && !this.drawn) { this.drawn = true; draw(true); }
      this.shown.push(now);
      while (this.shown.length && now - this.shown[0] > 3) this.shown.shift();
      this.shownFps = this.shown.length > 1 ? Math.round((this.shown.length - 1) / (now - this.shown[0]) * 10) / 10 : 0;
    }
    this.rt = setTimeout(() => this.raf(), 30);
  },
};

TITLES.live = "Live";
NAV_SUB.live = "hosting";   // Live opens from the Host tab (publishing things), not a tab of its own
PAGES.live = () => {
  const z = LIVE.z, me = (S.mesh || {}).name || "this device";
  const mine = LIVE.sources().map((s) => LIVE.rowMine(s)).join("");
  const avail = z ? z.available : [], watching = z ? z.watching : [];
  const rows = avail.map((a) => LIVE.rowWatch(a, watching.find((w) => w.key === a.key)));
  // channels watched whose owner is out of reach right now stay in the list
  for (const w of watching) if (w.on && !avail.find((a) => a.key === w.key)) rows.push(LIVE.rowWatch({ key: w.key, node: w.node, channel: w.channel, title: w.title || w.channel, owner: w.owner, rate: w.rate || 0, kind: w.kind, who: "anyone" }, w));
  return `<div class="lv">
  <div class="glass card lv-how"><div class="ho-steps"><div class="ho-step"><span class="round glassy">${ic("lv_live")}</span><b>Switch a source on</b></div><i>${ic("arrow")}</i><div class="ho-step"><span class="round glassy">${ic("lv_eye")}</span><b>Others watch it</b></div><i>${ic("arrow")}</i><div class="ho-step"><span class="round glassy">${ic("start")}</span><b>You earn per byte</b></div></div>
    <small>No platform, no ad deals, no follower count · viewers fetch, you are paid for every byte</small></div>
  <div class="glass card lv-mine"><h2>${ic("lv_live")} Live from ${esc(me)}</h2>${LIVE.err ? `<p class="lv-empty">${esc(LIVE.err)}</p>` : ""}${mine}</div>
  <div class="glass card lv-list"><h2>${ic("lv_eye")} Watch</h2>${rows.length ? rows.join("") : `<p class="lv-empty">${z ? "No live channel in your network yet. When a connected device goes live, it shows up here." : "Looking for the node…"}</p>`}</div>
  ${LIVE.consent ? LIVE.sheet() : ""}
  </div>`;
};
AFTER.live = () => {
  document.querySelectorAll("[data-lv-toggle]").forEach((b) => (b.onclick = () => LIVE.toggle(b.dataset.lvToggle)));
  document.querySelectorAll("[data-lv-open]").forEach((b) => (b.onclick = () => { LIVE.open[b.dataset.lvOpen] = !LIVE.open[b.dataset.lvOpen]; draw(true); }));
  document.querySelectorAll("[data-lv-who]").forEach((b) => (b.onclick = () => LIVE.who(b.dataset.lvWho, b.dataset.who)));
  document.querySelectorAll("[data-lv-wage]").forEach((i) => { i.oninput = () => { const l = i.closest(".lv-wage").querySelector("b"); if (l) l.textContent = LIVE.wageText(+i.value); }; i.onchange = () => LIVE.wage(i.dataset.lvWage, +i.value); });
  document.querySelectorAll("[data-lv-watch]").forEach((b) => (b.onclick = () => {
    const a = ((LIVE.z || {}).available || []).find((x) => x.key === b.dataset.lvWatch) || ((LIVE.z || {}).watching || []).find((x) => x.key === b.dataset.lvWatch);
    if (!a) return;
    const on = !b.classList.contains("on");
    if (on && (a.kind === "video" || a.kind === "audio")) LIVE.player(a).unlock();   // this tap lets the sound play
    if (!on) { LIVE.offAt[a.key] = Date.now(); LIVE.dropPlayer(a.key); }
    LIVE.watch(a, on);
  }));
  document.querySelectorAll("[data-lv-hear]").forEach((b) => (b.onclick = () => { const p = LIVE.players[b.dataset.lvHear]; if (p) p.toggleSound(); }));
  document.querySelectorAll("[data-lv-sound]").forEach((b) => (b.onclick = () => LIVE.setSound(b.dataset.lvSound, b.dataset.on === "1")));
  const no = $("#lv-no"), yes = $("#lv-yes");
  if (no) no.onclick = () => { LIVE.consent = null; draw(true); };
  if (yes) yes.onclick = () => LIVE.agree(LIVE.consent);
  if (!LIVE.timer) { LIVE.load().then(() => LIVE.syncPlayers()); LIVE.timer = setInterval(() => LIVE.tick(), 1000); }
};

// The Host tab gets the «Go live» card on top (publishing: a site, a live channel)
(() => {
  const h = PAGES.hosting;
  if (typeof h === "function") PAGES.hosting = () => h().replace(/<\/div>\s*$/, LIVE.hostCard() + "</div>");   // at the end: Publish a site comes first (Publish page rebuilt 1.1.2027, task c33b)
  // after the app started: resume captures the node still lists as «on» (sensor channels survive an app restart);
  // the node may still be starting (an update restarts app and node): ask again until it answers
  const boot = () => LIVE.load().then(() => { if (!LIVE.z) setTimeout(boot, 8000); });
  setTimeout(boot, 4000);
})();
