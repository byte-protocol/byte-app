// Go live with sound (ui/live.js, task 2b3b, 1.1.2027): the pieces the app sends must be whole little Ogg Opus files
// (RFC 7845) any viewer can play on its own, and the player must chain them without a break. Usage: node tools/live_ogg_test.js
// - LIVE.Ogg.opus: OpusHead (version 1, pre-skip 0), OpusTags, packet pages; every page CRC right (Ogg polynomial
//   0x04c11db7, CRC field zero while computed), granule = 48 kHz samples, BOS on the first page, EOS on the last;
//   more than 255 segments make a second page; the worker gets the same writer as source text;
// - the player's sound chain: pieces that arrive early or late play one right after the other; a piece far too late
//   starts the chain again at its time; a sender on an old WebView gets a plain English note.
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
let bad = 0, chain = Promise.resolve();
const test = (n, f) => { chain = chain.then(f).then(() => console.log("ok  ", n), (e) => { console.log("FAILED", n, e.message); bad++; }); };

const ctx = {
  console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, JSON, Math, String, Set, Map, Promise, Date, Object, Array,
  Number, Error, RegExp, Uint8Array, Uint32Array, DataView, ArrayBuffer, btoa: (s) => Buffer.from(s, "binary").toString("base64"),
  atob: (s) => Buffer.from(s, "base64").toString("binary"),
  I: {}, PAGES: { hosting: () => '<div class="ho"></div>' }, AFTER: {}, TITLES: {}, NAV_SUB: {}, S: { page: "home" }, E: { name: "BYTE" },
  ic: () => "", esc: (x) => String(x), toast() {}, draw() {}, go() {}, meshRaw: async () => null, fmtBytes: (b) => b + " B", fmtByte: (b) => String(b),
  Core: { hostKind: () => "browser" }, localStorage: { getItem: () => null, setItem() {} }, performance: { now: () => 0 },
  document: { querySelector: () => null, querySelectorAll: () => [], createElement: () => ({ style: {}, setAttribute() {} }), body: { appendChild() {} } },
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "ui", "live.js"), "utf8"), ctx);
const LIVE = ctx.LIVE;

function crc(b) {   // independent of the app's table: bit by bit
  let c = 0;
  for (const x of b) { c ^= x << 24; for (let i = 0; i < 8; i++) c = (c & 0x80000000) ? ((c << 1) ^ 0x04c11db7) >>> 0 : (c << 1) >>> 0; }
  return c >>> 0;
}
function pages(u8) {
  const out = [];
  let o = 0;
  while (o < u8.length) {
    assert.strictEqual(Buffer.from(u8.subarray(o, o + 4)).toString(), "OggS", "page starts with OggS at " + o);
    const v = new DataView(u8.buffer, u8.byteOffset + o), n = u8[o + 26], lace = Array.from(u8.subarray(o + 27, o + 27 + n));
    const len = 27 + n + lace.reduce((a, x) => a + x, 0), pg = u8.slice(o, o + len), want = v.getUint32(22, true);
    pg[22] = pg[23] = pg[24] = pg[25] = 0;
    out.push({ type: u8[o + 5], granule: v.getUint32(6, true) + v.getUint32(10, true) * 4294967296, seq: v.getUint32(18, true), serial: v.getUint32(14, true),
      crcOk: crc(pg) === want, lace, body: u8.subarray(o + 27 + n, o + len) });
    o += len;
  }
  return out;
}
const pkt = (n, size) => ({ data: Uint8Array.from({ length: size }, (_, i) => (i * 7 + n) & 255), samples: 960 });

test("a 0.5 s piece: OpusHead (pre-skip 0), OpusTags, one page of 25 packets, CRCs right, granule 24000", () => {
  const ogg = LIVE.Ogg.opus(Array.from({ length: 25 }, (_, i) => pkt(i, 80)), 1, 48000), p = pages(ogg);
  assert.strictEqual(p.length, 3);
  assert.ok(p.every((x) => x.crcOk), "every CRC");
  assert.deepStrictEqual(p.map((x) => x.type), [2, 0, 4], "BOS, -, EOS");
  assert.deepStrictEqual(p.map((x) => x.seq), [0, 1, 2]);
  assert.ok(p.every((x) => x.serial === p[0].serial));
  const h = p[0].body;
  assert.strictEqual(Buffer.from(h.subarray(0, 8)).toString(), "OpusHead");
  assert.strictEqual(h[8], 1); assert.strictEqual(h[9], 1);
  assert.strictEqual(h[10] | (h[11] << 8), 0, "pre-skip 0: the piece is exactly as long as its packets");
  assert.strictEqual(Buffer.from(p[1].body.subarray(0, 8)).toString(), "OpusTags");
  assert.strictEqual(p[2].granule, 25 * 960);
  assert.strictEqual(p[2].lace.length, 25);
});
test("packets of 255 bytes and more are laced right, more than 255 segments make a second page", () => {
  const ogg = LIVE.Ogg.opus([pkt(1, 255), pkt(2, 600)].concat(Array.from({ length: 300 }, (_, i) => pkt(i, 40))), 2, 44100), p = pages(ogg);
  assert.ok(p.every((x) => x.crcOk));
  assert.deepStrictEqual(p[2].lace.slice(0, 5), [255, 0, 255, 255, 90]);
  assert.strictEqual(p.length, 4, "two packet pages");
  assert.strictEqual(p[3].granule, 302 * 960);
  assert.strictEqual(p[3].type, 4);
  assert.strictEqual(p[0].body[9], 2, "channels");
});
test("the worker gets the same writer as source text (same bytes but the serial)", () => {
  const W = vm.runInContext("(" + LIVE.oggSource() + ")", ctx), pk = Array.from({ length: 10 }, (_, i) => pkt(i, 70));
  const a = pages(LIVE.Ogg.opus(pk, 1, 48000)), b = pages(W.opus(pk, 1, 48000));
  assert.ok(b.every((x) => x.crcOk));
  assert.deepStrictEqual(a.map((x) => Buffer.from(x.body).toString("hex")), b.map((x) => Buffer.from(x.body).toString("hex")));
  assert.ok(LIVE.opusWorker.toString().replace(/^opusWorker/, "function").startsWith("function(self, Ogg)"));
});

// the sound chain, with a fake Web Audio clock
function player() {
  const started = [];
  const p = Object.create(LIVE.Player.prototype);
  Object.assign(p, { key: "k", node: "n", channel: "c", n: 0, q: [], src: "", off: null, delay: 0.6, soundOn: true, heard: 0, noPlay: false, aNext: 0,
    av: undefined, avAt: 0, shown: [], shownFps: 0, late: 0, played: 0, decoded: 0, bad: 0, tooLate: 0, log: [], needs: [], shrinkAt: 0, run: false });
  const ctxA = { currentTime: 100, state: "running", createBufferSource: () => ({ connect() {}, start: (w) => started.push(w) }),
    decodeAudioData: (buf, yes) => { yes({ duration: 0.5 }); return null; } };
  p.ctx = ctxA; p.gain = {}; p.clock = 0; p.now = () => p.clock;
  return { p, started, ctxA };
}
test("sound pieces play one right after the other, early or late, a piece far too late starts again at its time", async () => {
  const { p, started, ctxA } = player();
  const piece = (t) => ({ tr: "a", t, dur: 500, b64: "AAAA" });
  p.take(piece(1000.0));
  await p.decQ;
  p.clock = 0.3; ctxA.currentTime = 100.3; p.take(piece(1000.5)); await p.decQ;   // a little late: still right after the first
  p.clock = 0.35; ctxA.currentTime = 100.35; p.take(piece(1001.0)); await p.decQ;  // early: right after, no overlap
  assert.strictEqual(started.length, 3);
  assert.ok(Math.abs(started[1] - (started[0] + 0.5)) < 1e-9 && Math.abs(started[2] - (started[1] + 0.5)) < 1e-9, started.join(" "));
  p.clock = 10; ctxA.currentTime = 110; p.take(piece(1009.8)); await p.decQ;        // after a long break: a new chain now
  assert.ok(started[3] >= 110.05 - 1e-9, "starts again from now: " + started[3]);
  assert.strictEqual(p.played, 4);
});
test("an old WebView: no recorder, no Web Audio -> plain English notes", () => {
  assert.ok(/^Sound needs a newer Android System WebView/.test(LIVE.NO_REC));
  assert.ok(/^This device cannot play the sound/.test(LIVE.NO_PLAY));
  assert.strictEqual(LIVE.recMime(), "", "this sandbox has neither WebCodecs nor MediaRecorder");
  assert.strictEqual(LIVE.canPlaySound(), false);
});
chain.then(() => { console.log(bad ? bad + " FAILED" : "ALL OK"); process.exit(bad ? 1 : 0); });
