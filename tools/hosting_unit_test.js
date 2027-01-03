// Publish and the visitor price when the node does not answer (task 0f63, 1.1.2027). Usage: node tools/hosting_unit_test.js
// Before: SH.api gave null on Android and «const { upload } = null» showed «Cannot destructure property 'upload' …»;
// the price toast said «Visitors pay …» although nothing was saved.
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
let failures = 0;
const later = [];
const test = (n, f) => later.push(Promise.resolve().then(f).then(() => console.log("ok  ", n), (e) => { console.log("FAILED", n, e.message); failures++; }));

function load(meshRaw, settings) {
  const toasts = [];
  const ctx = {
    console, setTimeout, clearTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, Number, Error, RegExp, Uint8Array, atob: (x) => x,
    I: {}, PAGES: {}, AFTER: {}, TITLES: {}, NAV: [], S: { page: "hosting", settings: {}, mesh: { name: "PC", host: { wage_bp: 10000 } } },
    ic: () => "", esc: (x) => String(x), toast: (t) => toasts.push(t), draw() {}, go() {}, save() {},
    errText: (e, d) => (e && e.message) || d, meshRaw,
    MeshNode: { settings },
    CNX: { hostKnown: () => true, wageRound: (v) => v, hostBody: (w) => ({ host: { wage_bp: w } }), wageText: (w) => `${w / 100} %` },
    SH: { PART: 786432, api: async (p, d) => { const r = await meshRaw("/shares" + p, d); if (r && r.error) throw new Error(r.error); return r; }, fileB64: async () => "", load: async () => {}, data: { mine: [] } },
    document: { querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
  };
  ctx.$ = () => null; ctx.window = ctx; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/hosting.js"), "utf8"), ctx);
  return { HO: ctx.HO, SITE: ctx.SITE, ctx, toasts };
}

test("site with a price behind too few relays: the node's privacy answer becomes the «Continue with N relays» sheet, the answer goes into the next quote and every file (task 37d2)", async () => {
  const calls = [];
  const quote = (p, d) => p === "/site/quote" ? (calls.push(d), d.relays === undefined ? { id: d.id, own: false, node: null, hosts: [{ node: "h", name: "PC", rate: 1 }], privacy: { fallback: "too_few", possible: { relays: 1, level: "yellow" }, short: "Only 1 of 3 relays reachable right now." } }
    : { id: d.id, own: false, node: "h", host: "PC", cost: 3.2, relays: d.relays }) : p === "/site/file" ? (calls.push(d), { data: "", stat: { cost: 1 } }) : null;
  const { SITE, ctx } = load(async (p, d) => quote(p, d), async () => null);
  assert.ok(SITE, "SITE reachable for the test");
  let asked = null;
  ctx.PV = { tooFew: (pv) => !!(pv && pv.fallback === "too_few"), ask: async (pv, what) => { asked = [pv, what]; return 1; } };
  const q0 = await SITE.quote("s1");
  const r = await SITE.relaysFor(q0, "s1");
  assert.ok(asked && asked[1] === "Site", "PV.ask was shown for a site");
  assert.strictEqual(SITE.relays.s1, 1, "the answer is kept for this site");
  assert.strictEqual(r.q.node, "h", "the second quote (with relays) found the way");
  assert.strictEqual(calls[1].relays, 1, "the second quote carried the answer");
  SITE.paid.s1 = r.q;
  try { await SITE.fetch("s1", "index.html"); } catch (e) { /* no data in the stub */ }
  assert.strictEqual(calls[2].relays, 1, "the file request carries the answer too");
  // «Wait»: nothing is loaded
  ctx.PV.ask = async () => null;
  const w = await SITE.relaysFor(q0, "s2");
  assert.ok(w.waiting && w.q === null, "wait = no site");
});

test("publish: a node that does not answer gives a sentence, not «Cannot destructure …»", async () => {
  const { HO } = load(async () => null, async () => null);
  HO.pkg = { files: [{ name: "index.html", type: "text/html", blob: { size: 0 } }], size: 0, title: "t" };
  HO.check = { ok: true, name: "shop" };
  HO.ready = () => true;
  await HO.publish();
  assert.strictEqual(HO.err, "The node on this device is not reachable");
  assert.ok(!/destructure/i.test(HO.err));
  assert.strictEqual(HO.busy, false);
});

test("publish: the node's own refusal reaches the user", async () => {
  const { HO } = load(async (p) => (p === "/shares/upload/begin" ? { error: "storage is full" } : null), async () => null);
  HO.pkg = { files: [], size: 0 }; HO.check = { ok: true, name: "shop" }; HO.ready = () => true;
  await HO.publish();
  assert.strictEqual(HO.err, "storage is full");
});

test("visitor price: no answer = «Not saved», never «Visitors pay …»", async () => {
  const { HO, toasts } = load(async () => null, async () => null);
  await HO.setPrice(10000);
  assert.strictEqual(toasts.length, 1);
  assert.ok(/^Not saved/.test(toasts[0]), toasts[0]);
});

test("visitor price: saved = the confirmation", async () => {
  const { HO, toasts } = load(async () => null, async (b) => ({ name: "PC", host: b.host }));
  await HO.setPrice(0);
  assert.strictEqual(toasts[0], "Your pages are free for visitors");
});

test("browser price card: BYTE per byte goes through fmtByte, not fmt (units)", () => {
  const src = fs.readFileSync(path.join(__dirname, "../ui/app.js"), "utf8");
  assert.ok(/About \$\{fmtByte\(cost\)\} a page/.test(src), "the page price question formats the BYTE amount with fmtByte");
});

Promise.all(later).then(() => { console.log(failures ? `${failures} FAILED` : "ALL OK"); process.exit(failures ? 1 : 0); });
