// Test of ui/sound-modem.js (node tools/sound_modem_test.js): loopback in every quick-choice band with noise and clock drift,
// beacon round trip, ultrasound check. With arguments: `decode FILE.wav` prints the frames found in a 48 kHz mono 16-bit WAV,
// `encode BAND HEX FILE.wav` writes one (cross check against the desktop modem: tools/sound_modem_cross.py).
"use strict";
const fs = require("fs");
const M = require("../ui/sound-modem.js");

function wavRead(path) {
  const b = fs.readFileSync(path); let p = 12, rate = 0, ch = 1, bits = 16, data = null;
  while (p < b.length) { const id = b.toString("ascii", p, p + 4), n = b.readUInt32LE(p + 4); if (id === "fmt ") { ch = b.readUInt16LE(p + 10); rate = b.readUInt32LE(p + 12); bits = b.readUInt16LE(p + 22); } if (id === "data") data = b.subarray(p + 8, p + 8 + n); p += 8 + n + (n & 1); }
  if (rate !== M.SM_RATE || bits !== 16) throw new Error(`need 48 kHz 16 bit, got ${rate} Hz ${bits} bit`);
  const x = new Float32Array(data.length / 2 / ch); for (let i = 0; i < x.length; i++) x[i] = data.readInt16LE(i * 2 * ch) / 32768; return x;
}
function wavWrite(path, x) {
  const b = Buffer.alloc(44 + x.length * 2); b.write("RIFF", 0); b.writeUInt32LE(36 + x.length * 2, 4); b.write("WAVEfmt ", 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(M.SM_RATE, 24); b.writeUInt32LE(M.SM_RATE * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write("data", 36); b.writeUInt32LE(x.length * 2, 40);
  for (let i = 0; i < x.length; i++) b.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(x[i] * 32767))), 44 + i * 2); fs.writeFileSync(path, b);
}
let seed = 7; const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
function channel(x, { snr = 10, clock = 0, delay = 0.7, gain = 0.2 } = {}) {
  const n = Math.round(x.length * (1 + clock)), y = new Float32Array(n + Math.round(delay * M.SM_RATE) + 4800);
  let p = 0; for (const v of x) p += v * v; const sd = Math.sqrt(p / x.length / 10 ** (snr / 10)) * gain;
  for (let i = 0; i < n; i++) { const t = i / (1 + clock), a = Math.floor(t), f = t - a; y[i + Math.round(delay * M.SM_RATE)] = gain * ((x[a] || 0) * (1 - f) + (x[a + 1] || 0) * f); }
  for (let i = 0; i < y.length; i++) y[i] += sd * gauss();
  return y;
}

const [cmd, ...a] = process.argv.slice(2);
if (cmd === "decode") { console.log(JSON.stringify(M.smDecode(wavRead(a[0])).map((r) => ({ ...r, data: Buffer.from(r.data).toString("hex") })))); process.exit(0); }
if (cmd === "encode") { wavWrite(a[2], M.smEncode([...Buffer.from(a[1], "hex")], a[0], 0.5)); console.log("written", a[2]); process.exit(0); }

let ok = 0, bad = 0;
const check = (name, cond, extra = "") => { if (cond) ok++; else bad++; console.log(`${cond ? "ok  " : "FAIL"} ${name} ${extra}`); };
const beacon = M.smBeacon("5967e1cd3d179e997320226eb9a47743", "192.168.137.1", false);
for (const c of M.SM_CHOICES) {
  // sound cards differ by well under 0.02 % (the codec drift of a phone call does not apply to sound through the air)
  for (const [snr, clock] of [[20, 0], [6, 0.0002], [3, -0.0002]]) {
    const t0 = Date.now(), r = M.smDecode(channel(M.smEncode(beacon, c.id), { snr, clock }));
    const hit = r.find((f) => f.band === c.id), b = hit && M.smReadBeacon(hit.data);
    check(`${c.id} snr ${snr} dB clock ${clock}`, b && b.key === "5967e1cd3d179e99" && b.ip === "192.168.137.1", `(${Date.now() - t0} ms, found in ${r.map((f) => f.band).join(",") || "-"})`);
  }
}
check("no frame in pure noise", M.smDecode(channel(new Float32Array(48000 * 5), { snr: 0 }).map(() => 0.05 * gauss())).length === 0);
check("answer flag", M.smReadBeacon(M.smBeacon("ab", "", true)).answer === true && M.smReadBeacon(M.smBeacon("ab")).ip === "");
const noise = Float32Array.from({ length: 4096 }, () => 0.01 * gauss()), low = Float32Array.from({ length: 4096 }, (_, i) => [440, 3100, 6000, 8000, 9900].reduce((v, f) => v + 0.01 * Math.sin((2 * Math.PI * f * i) / 48000 + f), 0));
check("ultrasound check: white noise hears it, low-passed does not", M.smHearsUltrasound(noise) === true && M.smHearsUltrasound(low) === false);
console.log(`${ok} ok, ${bad} failed`);
process.exit(bad ? 1 : 0);
