// BYTE app · Sound of the speaking receipt: choice (ultrasound, voice, melody, dial-up modem), slider, "Play test", green/red.
// Runs after app.js (uses $, esc, PAGES, AFTER, S, save, toast). The sounds themselves are built by the receipt sound tool
// (same options and bands: ultrasound 12000..19700 Hz, modem uses f..f+1550, test tone in the middle f+775).
"use strict";

const RS_OPTIONS = [
  { id: "ultrasonic", label: "Ultrasonic (inaudible)", standard: true, slider: [12000, 19700] },
  { id: "voice", label: "Voice: \"BYTE, sent\"" },
  { id: "melody", label: "Melody (brand jingle)" },
  { id: "modem", label: "Dial-up modem (nostalgia, about 18 s)" },
];
const RS_DEFAULT = { style: "ultrasonic", hz: 18300 };
const RS_RATE = 48000;

// Goertzel: strength at frequency f in a segment (pure function, testable in Node)
function rsGoertzel(x, f, rate) {
  const k = 2 * Math.cos((2 * Math.PI * f) / rate); let s1 = 0, s2 = 0;
  for (let i = 0; i < x.length; i++) { const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (x.length - 1)); const s0 = x[i] * w + k * s1 - s2; s2 = s1; s1 = s0; }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - k * s1 * s2)) / x.length;
}
// green if the test tone at f+775 clearly stands out from the noise next to it (factor 6 = about 15 dB)
function rsTestOk(x, hz, rate = RS_RATE) {
  const f = hz + 775, tone = rsGoertzel(x, f, rate);
  const ref = [f - 1200, f - 900, f + 900, f + 1200].filter((g) => g > 100 && g < rate / 2 - 100).map((g) => rsGoertzel(x, g, rate));
  const noise = ref.reduce((a, b) => a + b, 0) / (ref.length || 1);
  return { ok: tone > 0.0005 && tone > 6 * noise, tone, noise };
}
function rsTestTone(hz, s = 0.6, rate = RS_RATE) {
  const n = Math.floor(s * rate), x = new Float32Array(n), r = Math.floor(0.03 * rate);
  for (let i = 0; i < n; i++) { const h = Math.min(1, i / r, (n - i) / r); x[i] = 0.3 * h * Math.sin((2 * Math.PI * (hz + 775) * i) / rate); }
  return x;
}
// Sound of each style as a buffer: ultrasound = the test tone (inaudible by design), the others are audible previews
function rsSound(style, hz, rate = RS_RATE) {
  const tone = (x, f, t0, d, a) => { for (let i = 0; i < Math.floor(d * rate); i++) { const k = Math.floor(t0 * rate) + i; if (k >= x.length) break; const h = Math.min(1, i / (0.01 * rate), (d * rate - i) / (0.03 * rate)); x[k] += a * h * Math.sin((2 * Math.PI * f * i) / rate); } };
  if (style === "melody") { const x = new Float32Array(Math.floor(1.2 * rate)); [523.25, 659.25, 783.99, 1046.5].forEach((f, n) => tone(x, f, n * 0.25, 0.3, 0.35)); return rsBuf(x, rate); }
  if (style === "modem") { const x = new Float32Array(Math.floor(1.6 * rate)); for (let n = 0; n < 16; n++) tone(x, n % 2 ? 1300 : 2100, n * 0.1, 0.1, 0.3); return rsBuf(x, rate); }
  if (style === "voice") { const x = new Float32Array(Math.floor(0.5 * rate)); tone(x, 880, 0, 0.12, 0.2); return rsBuf(x, rate); } // short cue, the spoken "BYTE, sent" follows via speech
  return rsBuf(rsTestTone(hz, 0.8, rate), rate);
}
function rsBuf(x, rate) { const b = new AudioBuffer({ length: x.length, sampleRate: rate }); b.copyToChannel(x, 0); return b; }
function rsLevel(an) { const x = new Float32Array(an.fftSize); an.getFloatTimeDomainData(x); let m = 0; for (let i = 0; i < x.length; i++) m += x[i] * x[i]; return Math.sqrt(m / x.length); }
function rsRead() { return Object.assign({}, RS_DEFAULT, (S.settings || {}).receiptSound || {}); }

if (typeof module !== "undefined") { module.exports = { RS_OPTIONS, rsGoertzel, rsTestOk, rsTestTone } }

if (typeof PAGES !== "undefined") {
const ReceiptSound = {
  result: null, running: false, note: "",
  set(part) { S.settings.receiptSound = Object.assign(rsRead(), part); this.result = null; save(); },
  card() {
    const c = rsRead(), o = RS_OPTIONS.find((q) => q.id === c.style) || RS_OPTIONS[0];
    const rows = RS_OPTIONS.map((q) => `<label class="row"><input type="radio" name="rs-style" value="${q.id}" ${q.id === c.style ? "checked" : ""}><div class="t"><b>${esc(q.label)}</b></div></label>`).join("");
    const slider = o.slider ? `<div class="row"><div class="t"><small>Pitch: <span id="rs-hz" style="display:inline;font-weight:700;color:var(--text)">${c.hz}</span> Hz</small><input id="rs-slider" type="range" min="${o.slider[0]}" max="${o.slider[1]}" step="100" value="${c.hz}" style="width:100%"></div></div>` : "";
    const color = this.result === null ? "var(--text2)" : this.result ? "#3DD68C" : "#F25F5C";
    const text = this.running ? "Playing …" : this.result === null ? (this.note || "Not tested yet") : this.result ? "Tone received" : "Tone not received, pick another pitch";
    return `<div class="glass card" id="rs-card"><h2>Receipt sound</h2>${rows}${slider}
      <div class="row"><div class="t"><small id="rs-status" style="color:${color}">● ${text}</small></div><button class="chip" id="rs-test" ${this.running ? "disabled" : ""}>Play test</button></div></div>`;
  },
  bind() {
    document.querySelectorAll("input[name=rs-style]").forEach((r) => (r.onclick = () => { this.set({ style: r.value }); draw(true); }));
    const rg = $("#rs-slider");
    if (rg) { rg.oninput = () => { $("#rs-hz").textContent = rg.value; }; rg.onchange = () => { this.set({ hz: +rg.value }); draw(true); }; }
    const pb = $("#rs-test"); if (pb) pb.onclick = () => this.test();
  },
  // Plays the sound of the chosen style through the speaker (only on the user's tap) and listens with the microphone.
  // The sound is played FIRST: a missing or refused microphone must never keep the speaker silent. Green only if really heard.
  async test() {
    const c = rsRead();
    this.running = true; this.result = null; this.note = ""; draw(true);
    let ok = false, ctx = null, mic = null;
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)({ sampleRate: RS_RATE });
      if (ctx.state !== "running") await ctx.resume();
      const buffer = rsSound(c.style, c.hz, ctx.sampleRate);
      const s = ctx.createBufferSource(); s.buffer = buffer; s.connect(ctx.destination);
      let an = null;
      try {
        mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
        an = ctx.createAnalyser(); an.fftSize = 8192; ctx.createMediaStreamSource(mic).connect(an);
      } catch (e) { this.note = "Played, but the microphone is not available, so it cannot be checked"; }
      const quiet = an ? rsLevel(an) : 0;
      s.start(ctx.currentTime + 0.15);
      if (c.style === "voice" && window.speechSynthesis) { try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance("BYTE, sent")); } catch (e) {} }
      if (an) {
        if (c.style === "ultrasonic") {
          await new Promise((r) => setTimeout(r, 450));
          const x = new Float32Array(an.fftSize); an.getFloatTimeDomainData(x);
          ok = rsTestOk(x, c.hz, ctx.sampleRate).ok;
        } else {
          let peak = 0; const t0 = Date.now();
          while (Date.now() - t0 < Math.min(2500, buffer.duration * 1000 + 300)) { await new Promise((r) => setTimeout(r, 80)); peak = Math.max(peak, rsLevel(an)); }
          ok = peak > 0.004 && peak > 3 * quiet;
        }
      } else await new Promise((r) => setTimeout(r, Math.min(2500, buffer.duration * 1000 + 300)));
    } catch (e) { ok = false; this.note = "Sound output failed: " + (e && e.message || e); }
    try { if (mic) mic.getTracks().forEach((t) => t.stop()); if (ctx) ctx.close(); } catch (e) {}
    this.running = false; this.result = this.note.startsWith("Played") ? null : ok; draw(true);
  },
};

{
  Hub.add("advanced", 40, () => (Hub.expert() ? ReceiptSound.card() : ""), () => ReceiptSound.bind());   // expert (task 9158)
}
}
