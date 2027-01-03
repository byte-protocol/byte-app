// BYTE app · sound modem in the app: the same sound protocol as the desktop (byte-routes routes/phone modem.py, robust profile,
// shifted into a band by acoustics.py): 16 tones 100 Hz apart, 30 ms per symbol, preamble/postamble of 12 tones, header + CRC32,
// convolutional code K=7 r=1/2 with soft Viterbi, interleaving, Gray mapping. Built straight at 48 kHz (tone + band shift),
// received by tone energies at the shifted frequencies (non-coherent, like the desktop after mixing down).
// The receiver listens in every band at once, so both sides understand whatever band the sender picked.
// Pure functions, testable in Node (tools/sound_modem_test.js); never plays or records by itself (sound-search.js does that).
"use strict";

const SM_RATE = 48000;
const SM_UP = SM_RATE / 8000;                       // modem runs at 8 kHz, the app at 48 kHz
const SM_N = 240 * SM_UP, SM_W = 160 * SM_UP;       // symbol 30 ms, evaluation window 20 ms
const SM_BINS = Array.from({ length: 16 }, (_, i) => 12 + 2 * i);   // robust profile: 600 .. 2100 Hz (bin * 50 Hz)
const SM_SYNC = 12, SM_HEADER = 4;
// Bands (shift of the modem tones, as acoustics.py BANDS). The quick choice at the sound switch uses four of them.
const SM_BANDS = { u21: 19700, u19: 17700, u17: 15700, u15: 13700, u13: 11700, high: 1000, low: 0 };
const SM_CHOICES = [
  { id: "u19", label: "Ultrasound", hint: "18.3-19.9 kHz, inaudible" },
  { id: "u17", label: "High", hint: "16.3-17.9 kHz, hardly audible" },
  { id: "u13", label: "Medium", hint: "12.3-13.9 kHz, audible to most" },
  { id: "high", label: "Audible", hint: "1.6-3.1 kHz, a soft chirp" },
];
const SM_AUTO_ORDER = ["u19", "u17", "u13", "high"];
const SM_TABLES = typeof SOUND_TABLES !== "undefined" ? SOUND_TABLES : require("./sound-tables.js").SOUND_TABLES;

// ---------------------------------------------------------------- error correction (fec.py)
const SM_G = [0o171, 0o133];
function smParity(x) { let p = 0; while (x) { p ^= x & 1; x >>= 1; } return p; }
const SM_NEXT = [], SM_OUT = [];
for (let s = 0; s < 64; s++) { SM_NEXT.push([0, 1].map((b) => ((b << 6) | s) >> 1)); SM_OUT.push([0, 1].map((b) => SM_G.map((g) => smParity(((b << 6) | s) & g)))); }
const SM_PRED = [], SM_PRED_OUT = [];
for (let z = 0; z < 64; z++) {
  const b = z >> 5, pair = [];
  for (let s = 0; s < 64; s++) if (SM_NEXT[s][b] === z) pair.push(s);
  SM_PRED.push(pair); SM_PRED_OUT.push(pair.map((s) => SM_OUT[s][b].map((o) => 2 * o - 1)));
}
const SM_CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function smCrc32(bytes) { let c = 0xffffffff; for (const v of bytes) c = SM_CRC[(c ^ v) & 0xff] ^ (c >>> 8); c = (c ^ 0xffffffff) >>> 0; return [c >>> 24, (c >>> 16) & 255, (c >>> 8) & 255, c & 255]; }
function smBits(bytes) { const o = []; for (const v of bytes) for (let k = 7; k >= 0; k--) o.push((v >> k) & 1); return o; }
function smBytes(bits) { const o = []; for (let i = 0; i + 8 <= bits.length; i += 8) { let v = 0; for (let k = 0; k < 8; k++) v = (v << 1) | bits[i + k]; o.push(v); } return o; }
function smConv(bits) { let s = 0; const o = []; for (const b of [...bits, 0, 0, 0, 0, 0, 0]) { o.push(...SM_OUT[s][b]); s = SM_NEXT[s][b]; } return o; }
function smViterbi(soft, nInfo) {
  const steps = nInfo + 6; let metric = new Float64Array(64).fill(-1e18); metric[0] = 0;
  const choice = [];
  for (let t = 0; t < steps; t++) {
    const w0 = soft[2 * t] || 0, w1 = soft[2 * t + 1] || 0, next = new Float64Array(64), ch = new Uint8Array(64);
    for (let z = 0; z < 64; z++) {
      const p = SM_PRED[z], o = SM_PRED_OUT[z];
      const c0 = metric[p[0]] + o[0][0] * w0 + o[0][1] * w1, c1 = metric[p[1]] + o[1][0] * w0 + o[1][1] * w1;
      if (c1 > c0) { next[z] = c1; ch[z] = 1; } else { next[z] = c0; ch[z] = 0; }
    }
    metric = next; choice.push(ch);
  }
  const bits = new Array(steps); let z = 0;
  for (let t = steps - 1; t >= 0; t--) { bits[t] = z >> 5; z = SM_PRED[z][choice[t][z]]; }
  return bits.slice(0, nInfo);
}
const smInfoBits = (len) => 8 * (SM_HEADER + len + 4);
const smDataSymbols = (len) => Math.ceil((2 * (smInfoBits(len) + 6)) / 4);
// Gray: tone t carries the value t ^ (t >> 1)
const SM_LABEL = Array.from({ length: 16 }, (_, t) => t ^ (t >> 1));
const SM_TONE_OF = []; SM_LABEL.forEach((v, t) => { SM_TONE_OF[v] = t; });

// ---------------------------------------------------------------- send
// Bytes -> samples at 48 kHz in `band` (peak = level). One frame (payload 16 or 64 bytes, lengths with a table only).
// seq/total: header bytes of frame seq of total (one frame = 0 of 1; «Send by sound» numbers its frames, ui/soundlink.js).
function smEncode(payload, band = "u19", level = 0.3, ident = 7, seq = 0, total = 1) {
  const len = payload.length, perm = SM_TABLES.perm[String(len)];
  if (!perm) throw new Error(`sound modem: no table for ${len} bytes`);
  const raw = [len, seq & 255, total & 255, ident & 255, ...payload]; raw.push(...smCrc32(raw));
  const code = smConv(smBits(raw)), il = perm.map((p) => code[p]);
  while (il.length % 4) il.push(0);
  const syms = [...SM_TABLES.pre];
  for (let i = 0; i < il.length; i += 4) syms.push(SM_TONE_OF[(il[i] << 3) | (il[i + 1] << 2) | (il[i + 2] << 1) | il[i + 3]]);
  syms.push(...SM_TABLES.post);
  const lead = Math.round(0.3 * SM_RATE), tail = Math.round(0.35 * SM_RATE), body = syms.length * SM_N;
  const x = new Float32Array(lead + body + tail), shift = SM_BANDS[band];
  if (shift === undefined) throw new Error(`sound modem: unknown band ${band}`);
  let ph = 0; const fade = Math.round(0.03 * SM_RATE);
  for (let k = 0; k < syms.length; k++) {
    const f = SM_BINS[syms[k]] * 50 + shift, inc = (2 * Math.PI * f) / SM_RATE;
    for (let i = 0; i < SM_N; i++) {
      ph += inc; const j = k * SM_N + i;
      const h = Math.min(1, j / fade, (body - 1 - j) / fade);
      x[lead + j] = level * (h >= 1 ? 1 : 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, h))) * Math.sin(ph);
    }
  }
  return x;
}

// ---------------------------------------------------------------- receive
// Energy of each tone of `band` in the window starting at sample `pos` (20 ms)
function smEnergyTables(band) {
  const shift = SM_BANDS[band];
  return SM_BINS.map((b) => { const w = (2 * Math.PI * (b * 50 + shift)) / SM_RATE, c = new Float32Array(SM_W), s = new Float32Array(SM_W); for (let i = 0; i < SM_W; i++) { c[i] = Math.cos(w * i); s[i] = Math.sin(w * i); } return [c, s]; });
}
const SM_ET = {};
function smEnergies(x, pos, band) {
  const tab = SM_ET[band] || (SM_ET[band] = smEnergyTables(band)), e = new Float64Array(16);
  if (pos < 0 || pos + SM_W > x.length) return e;
  for (let t = 0; t < 16; t++) { const [c, s] = tab[t]; let re = 0, im = 0; for (let i = 0; i < SM_W; i++) { const v = x[pos + i]; re += v * c[i]; im += v * s[i]; } e[t] = re * re + im * im; }
  return e;
}
const smNorm = (e) => { let s = 1e-12; for (const v of e) s += v; return e.map((v) => v / s); };

function smTryFrame(x, a, ratio, m, len, band) {
  const h = SM_N / 8, off = (SM_N - SM_W) / 2;
  const at = (p) => Math.round(a + (p + off) * ratio);
  let best = 0, bestQ = -1;
  for (let d = -h; d <= h; d += 3 * SM_UP) {
    let q = 0; for (let k = 0; k < m; k++) { const n = smNorm(smEnergies(x, at(d + (SM_SYNC + k) * SM_N), band)); q += Math.max(...n); }
    if (q / m > bestQ) { bestQ = q / m; best = d; }
  }
  const soft = [];
  for (let k = 0; k < m; k++) {
    const e = smEnergies(x, at(best + (SM_SYNC + k) * SM_N), band), amp = Array.from(e, Math.sqrt), mx = Math.max(...amp) + 1e-12;
    for (let b = 0; b < 4; b++) {
      let one = 0, zero = 0;
      for (let t = 0; t < 16; t++) { const v = amp[t] / mx; if ((SM_LABEL[t] >> (3 - b)) & 1) { if (v > one) one = v; } else if (v > zero) zero = v; }
      soft.push(one - zero);
    }
  }
  const perm = SM_TABLES.perm[String(len)], nbits = smInfoBits(len), ncode = 2 * (nbits + 6), de = new Array(ncode);
  for (let i = 0; i < ncode; i++) de[perm[i]] = soft[i];
  const raw = smBytes(smViterbi(de, nbits)), body = raw.slice(0, -4), crc = smCrc32(body);
  if (crc.some((v, i) => v !== raw[raw.length - 4 + i]) || raw[0] !== len) return null;
  return { data: body.slice(SM_HEADER), seq: raw[1], total: raw[2], ident: raw[3], quality: +bestQ.toFixed(3) };
}

// Find every frame in `x` (48 kHz) in the given bands. Returns [{band, data: [bytes], start_s, quality, clock}]
// Quick look before the full search (gate): one 20 ms window per symbol (stride 8 hops) in the band; a tone of ours makes one
// bin carry most of the energy (normalized > 0.4). Fewer than 6 such windows in the whole buffer = nothing there, the band is
// skipped (a preamble alone gives 12). Cuts the decoder's work by about 8x on silence or speech; a real call still passes.
function smBandActive(x, band) {
  const h = SM_N / 8, off = (SM_N - SM_W) / 2, cnt = Math.max(0, Math.floor((x.length - SM_N) / h) + 1);
  let hits = 0;
  for (let k = 0; k < cnt; k += 8) { const n = smNorm(smEnergies(x, k * h + off, band)); if (Math.max(...n) > 0.4 && ++hits >= 6) return true; }
  return false;
}

function smDecode(x, bands = Object.keys(SM_BANDS), lengths = Object.keys(SM_TABLES.perm).map(Number), gate = false) {
  const h = SM_N / 8, out = [];
  for (const band of bands) {
    if (gate && !smBandActive(x, band)) continue;
    const cnt = Math.max(0, Math.floor((x.length - SM_N) / h) + 1), en = new Array(cnt), off = (SM_N - SM_W) / 2;
    for (let k = 0; k < cnt; k++) en[k] = smNorm(smEnergies(x, k * h + off, band));
    const score = (pat) => { const n = cnt - 8 * pat.length, s = new Float64Array(Math.max(0, n)); for (let k = 0; k < n; k++) { let v = 0; pat.forEach((t, j) => { v += en[k + 8 * j][t]; }); s[k] = v / pat.length; } return s; };
    const peaks = (s) => { const c = []; s.forEach((v, k) => { if (v > 0.45) c.push(k); }); c.sort((p, q) => s[q] - s[p]); const o = []; for (const k of c) if (o.every((j) => Math.abs(k - j) >= SM_SYNC * 8)) o.push(k); return o.sort((p, q) => p - q); };
    const pPre = peaks(score(SM_TABLES.pre)), pPost = peaks(score(SM_TABLES.post));
    for (const k1 of pPre) {
      let hit = null;
      for (const k2 of pPost) {
        if (k2 <= k1 || hit) continue;
        for (const len of lengths) {
          const m = smDataSymbols(len), ratio = ((k2 - k1) * h) / ((SM_SYNC + m) * SM_N);
          if (Math.abs(ratio - 1) > 0.012) continue;
          const r = smTryFrame(x, k1 * h, ratio, m, len, band);
          if (r) { hit = { band, ...r, start_s: +((k1 * h) / SM_RATE).toFixed(3), clock: +(ratio - 1).toFixed(5) }; break; }
        }
      }
      if (hit) out.push(hit);
    }
  }
  return out;
}

// Spectrum check of a quiet recording: does this microphone hear anything above 17 kHz? (the ME6S on the PC filters it away)
function smHearsUltrasound(x) {
  const n = 2048; if (x.length < n) return null;
  const at = (f) => { let re = 0, im = 0; for (let i = 0; i < n; i++) { const w = (2 * Math.PI * f * i) / SM_RATE; re += x[i] * Math.cos(w); im += x[i] * Math.sin(w); } return Math.hypot(re, im); };
  const mid = (at(6000) + at(8000) + at(10000)) / 3, top = (at(18500) + at(19500) + at(20500)) / 3;
  if (mid < 1e-6) return null;                     // silence (digital zero): cannot tell
  return top / mid > 0.005;                        // a real ultrasound-capable microphone keeps a noise floor up there (> -46 dB)
}

// Beacon (16 bytes): "BYT", flags (bit 0 = answer to a beacon just heard), first 8 bytes of the node key, IPv4 (0.0.0.0 = none)
function smBeacon(keyHex, ip = "", answer = false) {
  const k = (keyHex || "").replace(/[^0-9a-f]/gi, "").padEnd(16, "0").slice(0, 16);
  const ipb = /^\d+\.\d+\.\d+\.\d+$/.test(ip) ? ip.split(".").map(Number) : [0, 0, 0, 0];
  return [66, 89, 84, answer ? 1 : 0, ...k.match(/../g).map((v) => parseInt(v, 16)), ...ipb];
}
function smReadBeacon(b) {
  if (!b || b.length !== 16 || b[0] !== 66 || b[1] !== 89 || b[2] !== 84) return null;
  const ip = b.slice(12, 16).join(".");
  return { answer: !!(b[3] & 1), key: b.slice(4, 12).map((v) => v.toString(16).padStart(2, "0")).join(""), ip: ip === "0.0.0.0" ? "" : ip };
}

if (typeof module !== "undefined") module.exports = { SM_RATE, SM_BANDS, SM_CHOICES, SM_AUTO_ORDER, smEncode, smDecode, smBandActive, smCrc32, smConv, smViterbi, smBeacon, smReadBeacon, smHearsUltrasound };
