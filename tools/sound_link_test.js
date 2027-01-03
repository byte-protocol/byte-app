// Test of ui/soundlink.js («Send by sound»): envelope -> frames -> modem samples (48 kHz) -> channel (noise, attenuation, a small time
// offset, clock drift) -> the receiver's windows (on time and with late decodes) -> frames -> identical bytes, in Ultrasound (u19) and Audible (high), several
// sizes; a lost frame is reported and filled by «Play again»; WAV files of full transfers are written and decoded back.
// Only files, never plays or records. Run: node tools/sound_link_test.js [folder for the WAV files]
// Prints the net rate per band (envelope bytes / seconds of sound).
"use strict";
const fs = require("fs");
const path = require("path");
const M = require("../ui/sound-modem.js");
const L = require("../ui/soundlink.js");

const OUT = process.argv[2] || null;
function wavWrite(file, x) {
  const b = Buffer.alloc(44 + x.length * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(M.SM_RATE, 24); b.writeUInt32LE(M.SM_RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2); fs.writeFileSync(file, b);
}
function wavRead(file) {
  const b = fs.readFileSync(file); let p = 12, data = null;
  while (p < b.length) { const id = b.toString("ascii", p, p + 4), n = b.readUInt32LE(p + 4); if (id === "data") data = b.subarray(p + 8, p + 8 + n); p += 8 + n + (n & 1); }
  const x = new Float32Array(data.length / 2); for (let i = 0; i < x.length; i++) x[i] = data.readInt16LE(i * 2) / 32768; return x;
}
let seed = 11; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
// air between two devices: attenuation, a time offset, clock drift, white noise at snr dB (to the attenuated signal), a hum
function channel(x, { snr = 10, clock = 0, delay = 0.43, gain = 0.2, hum = 0.002 } = {}) {
  const n = Math.round(x.length * (1 + clock)), d = Math.round(delay * M.SM_RATE), y = new Float32Array(n + d + 24000);
  let p = 0; for (const v of x) p += v * v; const sd = Math.sqrt(p / x.length / 10 ** (snr / 10)) * gain;
  for (let i = 0; i < n; i++) { const t = i / (1 + clock), a = Math.floor(t), f = t - a; y[i + d] = gain * ((x[a] || 0) * (1 - f) + (x[a + 1] || 0) * f); }
  for (let i = 0; i < y.length; i++) y[i] += sd * gauss() + hum * Math.sin((2 * Math.PI * 50 * i) / M.SM_RATE);
  return y;
}
const envelope = (n, s = 1) => Array.from({ length: n }, (_, i) => (i * 37 + s * 101 + (i >> 3)) & 255);
const same = (a, b) => a && b && a.length === b.length && a.every((v, i) => v === b[i]);

let ok = 0, bad = 0;
const check = (name, cond, extra = "") => { if (cond) ok++; else bad++; console.log(`${cond ? "ok  " : "FAIL"} ${name} ${extra}`); };

// pure framing
check("frames: 100 bytes -> 2 frames of 64", L.slFrames(envelope(100)).length === 2 && L.slFrames(envelope(100)).every((f) => f.length === 64));
check("join: frames back to the same bytes", same(L.slJoin(L.slFrames(envelope(300))).bytes, envelope(300)));
{ const f = L.slFrames(envelope(90)); f[1][5] ^= 1; check("join: a flipped bit is caught by the envelope CRC", !!L.slJoin(f).error); }
{ let e = ""; try { L.slFrames(envelope(L.SL_MAX_FRAMES * 64)); } catch (x) { e = x.message; } check("too long is refused in plain words", /Too long for sound/.test(e), `(${e})`); }
check("line: sending 3 of 5", L.slSendLine({ playing: true, at: 2, total: 5, left: 20 }) === "Sending 3 of 5 · 20 s left");

const rates = {};
const sizes = [40, 180, 420];    // a short message, a longer one, a payment with a long proof
for (const band of ["u19", "high"]) {
  const g = band === "u19" ? 0.05 : 0.2;      // ultrasound loses more on the way (small speakers roll off above 18 kHz)
  for (const [i, n] of sizes.entries()) {
    const env = envelope(n, i + 1), t = L.slEncode(env, band, { level: 0.3 });
    const snr = [12, 6, 4][i], clock = [0, 0.00015, -0.0002][i];
    const y = channel(t.x, { snr, clock, gain: g, delay: 0.2 + 0.31 * i });
    const t0 = Date.now(), c = L.slCollector(); c.add(L.slScan(y));
    const st = c.state();
    check(`${band} ${n} bytes, ${t.total} frames, snr ${snr} dB, clock ${clock}`, st.done && same(st.bytes, env),
      `(${(y.length / M.SM_RATE).toFixed(1)} s of sound, decoded in ${Date.now() - t0} ms, ${st.have}/${st.total})`);
    if (i === sizes.length - 1) rates[band] = { bytes: n, seconds: +t.seconds.toFixed(2), bit_s: +((8 * n) / t.seconds).toFixed(1) };
  }
  // a lost frame: frame 2 of 4 drowned by a loud bang -> reported missing, «Play again» of the whole transfer fills it
  const env = envelope(200, 9), t = L.slEncode(env, band, { level: 0.3, xid: 99 }), y = channel(t.x, { snr: 8, gain: g });
  const m = t.marks[1], a = Math.round((m.from + 0.2) * M.SM_RATE);
  for (let k = a; k < a + Math.round(2.5 * M.SM_RATE); k++) y[k] += 0.8 * gauss();
  const c = L.slCollector(); c.add(L.slScan(y)); const st1 = c.state();
  check(`${band} lost frame reported: part 2 of ${st1.total} missing`, !st1.done && st1.missing.length === 1 && st1.missing[0] === 1 && /part 2 missing/.test(L.slRecvLine({ ...st1, last: Date.now() - 30000 })),
    `(${L.slRecvLine({ ...st1, last: Date.now() - 30000 })})`);
  c.add(L.slScan(channel(L.slEncode(env, band, { level: 0.3, xid: 99 }).x, { snr: 8, gain: g })));
  const st2 = c.state();
  check(`${band} Play again fills the missing part`, st2.done && same(st2.bytes, env));
}
// late decodes (a busy phone): the receiver's windows with gaps of 6 s now and then still find every frame
for (const band of ["u19", "high"]) {
  const env = envelope(330, 7), t = L.slEncode(env, band, { level: 0.3 }), y = channel(t.x, { snr: 8, gain: band === "u19" ? 0.05 : 0.2, delay: 0.9 });
  for (const steps of [[3, 3, 6.1, 2.8, 3.1], [3.4, 5.9, 2.6], [8, 3]]) {
    const c = L.slCollector(); c.add(L.slScan(y, undefined, steps)); const st = c.state();
    check(`${band} late decodes ${JSON.stringify(steps)} s: every frame found`, st.done && same(st.bytes, env), `(${st.have}/${st.total})`);
  }
}
// a second transfer does not mix with the first; the sound search beacon (16 bytes) is ignored
{
  const a = L.slEncode(envelope(70, 3), "high", { xid: 41 }).x, b = L.slEncode(envelope(70, 4), "high", { xid: 42 }).x, beacon = M.smEncode(M.smBeacon("ab12", "", false), "high");
  const x = new Float32Array(a.length + beacon.length + b.length); x.set(a); x.set(beacon, a.length); x.set(b, a.length + beacon.length);
  const c = L.slCollector(); c.add(L.slScan(channel(x, { snr: 12 }))); const st = c.state();
  check("two transfers apart, newest shown, beacon ignored", st.done && st.xid === 42 && same(st.bytes, envelope(70, 4)) && Object.keys(c.tx).length === 2);
}
check("nothing in noise", L.slScan(Float32Array.from({ length: 48000 * 14 }, () => 0.05 * gauss())).length === 0);

// WAV files of full transfers, decoded back from the file
if (OUT) {
  fs.mkdirSync(OUT, { recursive: true });
  for (const band of ["u19", "high"]) {
    const env = envelope(180, 5), t = L.slEncode(env, band, { level: 0.3 }), f = path.join(OUT, `w11_transfer_${band}.wav`);
    wavWrite(f, channel(t.x, { snr: 10, gain: band === "u19" ? 0.08 : 0.25, clock: 0.0001 }));
    const c = L.slCollector(); c.add(L.slScan(wavRead(f))); const st = c.state();
    check(`WAV ${path.basename(f)} decodes back`, st.done && same(st.bytes, env), `(${(fs.statSync(f).size / 1024).toFixed(0)} KB)`);
  }
}
// The live receiver of the app (SoundLink.feed / tick: 40 s ring, window = new audio + 12 s, decode, collect, open at the node),
// run in a small window stand-in: chunks of 2048 samples like the AudioWorklet, a tick every 3 s of audio, some ticks late.
async function live() {
  const vm = require("vm"), UI = path.join(__dirname, "../ui");
  const ctx = { console, Math, Date, Float32Array, Float64Array, Uint32Array, Array, Object, JSON, Promise, String, Number, Error, setTimeout, clearTimeout,
    setInterval: () => 0, clearInterval() {}, btoa: (s) => Buffer.from(s, "binary").toString("base64"), atob: (b) => Buffer.from(b, "base64").toString("binary") };
  ctx.window = ctx; ctx.document = { addEventListener() {}, getElementById() { return null; }, querySelector() { return null; }, body: { appendChild() {} }, createElement() { return { classList: { toggle() {} } }; } };
  let opened = null; ctx.esc = String; ctx.ic = () => ""; ctx.toast = () => {};
  ctx.meshRaw = async (p, d) => { opened = { p, d }; return { kind: "message", from: "@lab", from_id: "ab".repeat(32), result: { state: "added" } }; };
  vm.createContext(ctx);
  for (const f of ["sound-tables.js", "sound-modem.js", "soundlink.js"]) vm.runInContext(fs.readFileSync(path.join(UI, f), "utf8"), ctx, { filename: f });
  const S = ctx.SoundLink, env = envelope(640, 12);
  for (const [band, late] of [["u19", []], ["high", [9, 21, 36]]]) {
    const y = channel(L.slEncode(env, band, { level: 0.3 }).x, { snr: 8, gain: band === "u19" ? 0.05 : 0.2 });
    Object.assign(S, { mode: "recv", result: null, worker: null, col: vm.runInContext("slCollector()", ctx), rec: { buf: new Float32Array(48000 * 40), pos: 0, total: 0, done: 0 } });
    opened = null;
    let next = 3 * 48000;
    for (let p = 0; p < y.length + 4 * 48000 && !S.result; p += 2048) {
      const c = y.subarray(p, p + 2048); S.feed(c.length === 2048 ? c : new Float32Array(2048));
      if (S.rec && S.rec.total >= next) { const s = Math.round(next / 48000); next += 3 * 48000; if (!late.includes(s)) await S.tick(); }
    }
    const got = opened && Buffer.from(opened.d.data, "base64");
    check(`live receiver ${band}${late.length ? ", some decodes late" : ""}: envelope handed to /offline/unpack, line for the owner`,
      opened && opened.p === "/offline/unpack" && same([...got], env) && S.result && S.result.line === "Message from @lab received by sound", `(${S.result && S.result.line})`);
  }
}

(async () => {
await live();
for (const [band, r] of Object.entries(rates)) console.log(`rate ${band}: ${r.bytes} bytes in ${r.seconds} s of sound = ${r.bit_s} bit/s net`);
console.log(`${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
})();
