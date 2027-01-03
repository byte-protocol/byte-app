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

test("Publish page (c33b): price lines say what one visit and 1,000 visits bring, Free says nothing is paid, a chip sets the wage", async () => {
  const { HO, ctx } = load(async () => null, async () => null);
  ctx.fmtByte = (b) => b + " B"; ctx.CNX.wageRound = (v) => parseFloat(v); ctx.CNX.fee = () => true; ctx.CNX.WAGE_MAX = 200; ctx.CNX.hostOf = () => 1;
  assert.ok(/Visitors pay you ≈ <b>500 B<\/b> per visit/.test(HO.priceLines(50000, 1)) && /1,000 visits ≈ 500000 B/.test(HO.priceLines(50000, 1)), HO.priceLines(50000, 1));
  assert.ok(/Free/.test(HO.priceLines(50000, 0)) && /pay nothing/.test(HO.priceLines(50000, 0)));
  assert.strictEqual(HO.choice(), "custom", "the node holds 1 %: no chip, Custom");
  ctx.CNX.hostOf = () => 10; assert.strictEqual(HO.choice(), "small", "10 % is the Small chip");
  HO.sel = "free"; assert.strictEqual(HO.wage(), 0);
  HO.sel = "std"; assert.strictEqual(HO.wage(), 100, "Standard is 1:1, with or without the price rule");
  HO.sel = "custom"; HO.custom = "25"; assert.strictEqual(HO.wage(), 25);
});

test("Publish page (c33b): the address is the main name, a free address needs none, an update keeps the name", async () => {
  const { HO, ctx } = load(async () => null, async () => null);
  ctx.NK = { info: { nicks: [{ name: "@garden", entries: {} }, { name: "@second", entries: {} }], nick: "@second" } };
  HO.ensureName(); assert.strictEqual(HO.name, "second"); assert.ok(HO.check.ok && HO.check.name === "second");
  HO.name = "garden"; HO.ensureName(); assert.strictEqual(HO.name, "garden", "a chosen own name stays");
  HO.free = true; HO.ensureName(); assert.ok(HO.check.ok && HO.check.free && HO.check.name === "", "free address: ready without a name");
  HO.free = false; HO.updating = { id: "x", name: "second" }; HO.ensureName(); assert.strictEqual(HO.name, "second", "an update is locked to its name");
  HO.updating = null; ctx.NK.info = { nicks: [] }; HO.name = ""; HO.ensureName(); assert.strictEqual(HO.check, null);
  assert.strictEqual(HO.missing(), "Choose your site first");
  HO.pkg = { files: [], size: 1 }; assert.strictEqual(HO.missing(), "Pick an address");
  HO.free = true; HO.ensureName(); assert.strictEqual(HO.missing(), "");
});

test("Publish page (c33b): a site that is too big, has no index.html or a broken ZIP gets a plain problem and a hint", async () => {
  const { ctx, HO } = load(async () => null, async () => null);
  ctx.SH.size = (n) => n + " B";
  const bytes = (n) => ({ size: n });
  const many = await ctx.PKG.make([{ name: "home.html", size: 5, text: async () => "<h1>x</h1>" }, { name: "about.html", size: 5, text: async () => "y" }]);
  assert.ok(/no index.html/.test(many.err) && /Rename/.test(many.hint), many.err + " / " + many.hint);
  const big = await ctx.PKG.make([{ name: "index.html", size: 26 * 1048576, text: async () => "x" }]);
  assert.ok(/limit is/.test(big.err) && /shrink/.test(big.hint), big.err + " / " + big.hint);
  assert.ok(/ZIP/.test(HO.hintFor("This is not a ZIP file")) && /shrink/.test(HO.hintFor("This site is bigger than 25 MB, the limit")));
});

test("Publish page (c33b): a template makes a one-page site from a title and a sentence, escaped", async () => {
  const { HO, ctx } = load(async () => null, async () => null);
  ctx.Blob = Blob; ctx.esc = (x) => String(x).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");   // the app's own esc
  let got = null; HO.pick = async (l) => { got = l; };
  await HO.template("Tom <b>", "Fresh & good");
  assert.strictEqual(got.length, 1); assert.strictEqual(got[0].name, "index.html");
  const html = await got[0].text();
  assert.ok(html.includes("<title>Tom &lt;b&gt;</title>") && html.includes("Fresh &amp; good") && !html.includes("<b>"), "title and text are escaped");
});

test("publish: a node that does not answer gives a sentence, not «Cannot destructure …»", async () => {
  const { HO } = load(async () => null, async () => null);
  HO.pkg = { files: [{ name: "index.html", type: "text/html", blob: { size: 0 } }], size: 0, title: "t" };
  HO.check = { ok: true, name: "shop" };
  HO.ready = () => true;
  await HO.publish();
  assert.ok(/BYTE node is not running/.test(HO.err) && !/Cannot destructure/.test(HO.err), HO.err);   // Publish page rebuilt 1.1.2027: the person gets a sentence with what to do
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

test("«Drop it in»: a dropped folder is read to the bottom, each file keeps its path (owner 1.1.2027 18:35 «Publish does not work»)", async () => {
  const { HO } = load(async () => null, async () => null);
  const file = (name) => ({ isFile: true, isDirectory: false, name, file: (ok) => ok({ name, size: 1 }) });
  const dir = (name, kids) => ({ isFile: false, isDirectory: true, name, createReader: () => { let done = false; return { readEntries: (ok) => { const l = done ? [] : kids; done = true; ok(l); } }; } });
  const tree = dir("my-site", [file("index.html"), dir("css", [file("style.css")]), dir("img", [dir("big", [file("logo.png")])])]);
  let got = null; HO.pick = async (list) => { got = list; };
  await HO.dropped({ items: [{ webkitGetAsEntry: () => tree }], files: [] });
  assert.strictEqual(JSON.stringify(got.map((f) => f.relPath).sort()), JSON.stringify(["my-site/css/style.css", "my-site/img/big/logo.png", "my-site/index.html"]));
});
test("«Drop it in»: loose files or a ZIP without entries go the way of the file picker", async () => {
  const { HO } = load(async () => null, async () => null);
  let got = null; HO.pick = async (list) => { got = list; };
  const files = [{ name: "site.zip", size: 10 }];
  await HO.dropped({ items: [{}], files });
  assert.strictEqual(got, files);
});
test("a site piece that comes back empty is a clear sentence, never a white page of zero bytes (owner 1.1.2027 20:20)", async () => {
  const { SITE, ctx } = load(async () => null, async () => null);
  ctx.SH.PIECE = 1048576; ctx.SH.readPiece = async () => new Uint8Array(0);
  let err = null;
  try { await SITE.bytes("s9", { i: 0, size: 776, name: "index.html" }); } catch (e) { err = e; }
  assert.ok(err && err.message === "This site did not come through", String(err));
  assert.ok(/Settings › Updates/.test(err.small), err.small);
  ctx.SH.readPiece = async (id, fi, a, b) => new Uint8Array(b - a).fill(65);
  const u = await SITE.bytes("s8", { i: 0, size: 5, name: "index.html" });
  assert.strictEqual(u.length, 5);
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

test("ZIP without DecompressionStream(deflate-raw) (phone B WebView 81, phone C 97): PKG.inflate unpacks stored, fixed and dynamic blocks byte for byte, a ZIP of three entries comes out whole (1.1.2027)", async () => {
  const zlib = require("zlib");
  const { ctx } = load(async () => null, async () => null);
  Object.assign(ctx, { Blob, TextDecoder, DataView });
  const PKG = vm.runInContext("PKG", ctx);
  let words = ""; for (let i = 0; i < 4000; i++) words += ["<p>", "BYTE ", "site ", String(i * 7919 % 1000), "\n"][i % 5];
  const rnd = Buffer.alloc(70000); for (let i = 0, x = 7; i < rnd.length; i++) { x = (x * 1103515245 + 12345) >>> 0; rnd[i] = x >>> 24; }
  const cases = [["empty", Buffer.alloc(0)], ["text", Buffer.from(words)], ["random", rnd], ["html", Buffer.from("<!doctype html><title>Hi</title><h1>Hello 😀</h1>")]];
  for (const [n, data] of cases) for (const [how, opt] of [["stored", { level: 0 }], ["fixed", { strategy: zlib.constants.Z_FIXED }], ["dynamic", {}]]) {
    const got = PKG.inflate(new Uint8Array(zlib.deflateRawSync(data, opt)), data.length);
    assert.ok(Buffer.from(got).equals(data), `${n} ${how}`);
  }
  assert.throws(() => PKG.inflate(new Uint8Array(zlib.deflateRawSync(Buffer.from(words))).subarray(0, 50), words.length), /damaged/);
  // a real ZIP (central directory) with three deflated entries, unpacked the old-WebView way
  const entries = [["site/index.html", Buffer.from("<h1>Phone site</h1>")], ["site/style.css", Buffer.from("body{color:red}".repeat(50))], ["site/a.txt", rnd.subarray(0, 3000)]];
  const locals = [], central = []; let off = 0;
  for (const [name, data] of entries) {
    const c = zlib.deflateRawSync(data), nm = Buffer.from(name), h = Buffer.alloc(30);
    h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(8, 8); h.writeUInt32LE(c.length, 18); h.writeUInt32LE(data.length, 22); h.writeUInt16LE(nm.length, 26);
    const d = Buffer.alloc(46); d.writeUInt32LE(0x02014b50, 0); d.writeUInt16LE(8, 10); d.writeUInt32LE(c.length, 20); d.writeUInt32LE(data.length, 24); d.writeUInt16LE(nm.length, 28); d.writeUInt32LE(off, 42);
    locals.push(h, nm, c); central.push(d, nm); off += 30 + nm.length + c.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  const zip = Buffer.concat([...locals, cd, end]);
  const file = { name: "phone-site.zip", size: zip.length, arrayBuffer: async () => zip.buffer.slice(zip.byteOffset, zip.byteOffset + zip.length) };
  const out = await PKG.unzip(file);
  assert.strictEqual(out.map((f) => f.name).join(","), entries.map((e) => e[0]).join(","));
  for (let i = 0; i < entries.length; i++) assert.ok(Buffer.from(await out[i].blob.arrayBuffer()).equals(entries[i][1]), entries[i][0]);
});

Promise.all(later).then(() => { console.log(failures ? `${failures} FAILED` : "ALL OK"); process.exit(failures ? 1 : 0); });
