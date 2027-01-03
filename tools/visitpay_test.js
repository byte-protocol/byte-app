// «Visitors get paid» (ui/visitpay.js, task 2b3b): the three choices on Publish, the amount and budget in units, the line
// before a site loads and the claim after it is shown. Usage: node tools/visitpay_test.js
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
let failures = 0;
const later = [];
const test = (n, f) => later.push(Promise.resolve().then(f).then(() => console.log("ok  ", n), (e) => { console.log("FAILED", n, e.message); failures++; }));

function load(meshRaw, opt) {
  opt = opt || {};
  const toasts = [], calls = [], els = {};
  const el = (id) => els[id] || (els[id] = { id, value: "", textContent: "", dataset: {}, querySelector: () => null, remove() { delete els[id]; } });
  const ctx = {
    console, setTimeout, clearTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, Number, Error, RegExp, parseFloat, isFinite,
    S: { page: "hosting", mesh: { name: "PC", host: { wage_bp: opt.wage === undefined ? 10000 : opt.wage } }, opt: {} },
    ic: () => "", esc: (x) => String(x), toast: (t) => toasts.push(t), draw() {},
    meshRaw: async (p, d, r) => { calls.push([p, d]); return meshRaw(p, d, r); },
    MeshNode: { settings: async (b) => { calls.push(["/settings", b]); return { name: "PC", host: b.host }; } },
    CNX: { hostOf: (m) => (m.host.free ? 0 : m.host.wage_bp / 100), hostKnown: () => true, hostBody: (w) => ({ host: w <= 0 ? { free: true } : { wage_bp: w * 100 } }) },
    HO: { payHtml: () => "<per-byte card>", setPrice: async (v) => calls.push(["setPrice", v]) },
    AFTER: {},
    SITE: { cur: null, mount: opt.mount || (async () => calls.push(["mount"])) },
    document: { querySelector: (s) => (s === "#site-frame" ? el("site-frame") : null), querySelectorAll: () => [], createElement: () => el("vp-banner") },
  };
  ctx.$ = (s) => (s === "#site-frame" ? el("site-frame") : s === "#page-frame" ? el("page-frame") : els[s.slice(1)] || null);
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/visitpay.js"), "utf8"), ctx);
  return { ctx, VP: ctx.VP, toasts, calls, els };
}
const INFO = { amount: 0, budget: 0, spent: 0, left: 0, visits: 0, unit: 100000000, min: 100000000, amount_text: "0.00", budget_text: "0.00", left_text: "0.00" };

test("Publish shows Free / Visitors pay / Visitors get paid; the per-byte card only under «Visitors pay»", async () => {
  const { ctx, VP } = load(async () => INFO);
  await VP.load();
  let h = ctx.HO.payHtml();
  for (const w of ["Free", "Visitors pay", "Visitors get paid"]) assert.ok(h.includes(`>${w}</button>`), w);
  assert.ok(h.includes("<per-byte card>"), "1:1 by default = Visitors pay");
  VP.mode = "paid"; h = ctx.HO.payHtml();
  assert.ok(!h.includes("<per-byte card>"));
  assert.ok(h.includes("BYTE per visit") && h.includes("Budget"), h);
  assert.ok(!/pre-launch|planned|in development/i.test(h));
});

test("the line under «Visitors get paid» says it in one plain sentence", () => {
  const { VP } = load(async () => INFO);
  VP.info = INFO;
  assert.strictEqual(VP.paidLine(2e8, 10e8), "Each visitor gets 2 BYTE once a day · 5 visits for 10 BYTE · paid from your balance");
  assert.strictEqual(VP.paidLine(0, 0), "Set how much one visit earns");
});

test("Save sends units, makes the pages free, and says what it did", async () => {
  const { ctx, VP, toasts, calls, els } = load(async (p, d) => (p === "/visitpay/set" ? Object.assign({}, INFO, { amount: d.amount, budget: d.budget, left: d.budget }) : INFO));
  await VP.load(); VP.mode = "paid";
  els["vp-amount"] = { value: "2.5" }; els["vp-budget"] = { value: "50" };
  await VP.save();
  const set = calls.find((c) => c[0] === "/visitpay/set");
  assert.deepStrictEqual(JSON.parse(JSON.stringify(set[1])), { amount: 250000000, budget: 5000000000 });
  assert.ok(calls.some((c) => c[0] === "/settings" && c[1].host.free), "per-byte price off");
  assert.strictEqual(toasts.pop(), "Visitors get 2.5 BYTE for a visit · up to 50 BYTE in total");
  assert.strictEqual(ctx.S.mesh.host.free, true);
});

test("Save refuses a budget below one visit and a node that does not answer", async () => {
  const { VP, els } = load(async (p) => (p === "/visitpay/set" ? null : INFO));
  await VP.load();
  els["vp-amount"] = { value: "5" }; els["vp-budget"] = { value: "1" };
  await VP.save();
  assert.strictEqual(VP.err, "The budget must cover at least one visit");
  els["vp-budget"].value = "10";
  await VP.save();
  assert.ok(/^Not saved/.test(VP.err), VP.err);
});

test("Free switches the visit reward off and the per-byte price to 0", async () => {
  const { VP, calls } = load(async (p, d) => (p === "/visitpay/set" ? Object.assign({}, INFO, d) : Object.assign({}, INFO, { amount: 1e8 })));
  await VP.load();
  assert.strictEqual(VP.current(), "paid");
  await VP.choose("free");
  assert.ok(calls.some((c) => c[0] === "/visitpay/set" && c[1].amount === 0));
  assert.ok(calls.some((c) => c[0] === "setPrice" && c[1] === 0));
});

test("Browser: «This site pays you …» stands before the site loads, the claim follows once it is shown", async () => {
  const order = [];
  let seen = null;
  const { ctx, els, toasts } = load(async (p) => {
    order.push(p);
    if (p === "/visitpay/check") return { pays: true, amount: 5e8, amount_text: "5.00", text: "This site pays you 5.00 BYTE for visiting" };
    if (p === "/visitpay/claim") return { state: "asked", text: "on its way" };
    return INFO;
  }, { mount: async () => { order.push("mount"); seen = ctx.document.createElement().textContent; } });
  els["page-frame"] = { parentNode: { insertBefore() {} }, querySelector: () => null };
  els["site-frame"] = { dataset: { key: "" } };
  ctx.S.opt = { site: { id: "abc", path: "index.html" } };
  ctx.SITE.cur = ctx.S.opt.site;
  await ctx.SITE.mount();
  await new Promise((r) => setTimeout(r, 5));
  assert.deepStrictEqual(order, ["/visitpay/check", "mount", "/visitpay/claim"]);
  assert.strictEqual(seen, "This site pays you 5.00 BYTE for visiting", "the line stood while the site loaded");
  assert.strictEqual(els["vp-banner"].textContent, "5.00 BYTE for this visit are on their way to you");
  assert.strictEqual(toasts.pop(), "5.00 BYTE for visiting are on their way to you");
});

test("Browser: a site that pays nothing shows no line and claims nothing", async () => {
  const order = [];
  const { ctx, els } = load(async (p) => { order.push(p); return p === "/visitpay/check" ? { pays: false } : INFO; }, { mount: async () => order.push("mount") });
  els["page-frame"] = { parentNode: { insertBefore() {} }, querySelector: () => null };
  els["site-frame"] = { dataset: { key: "" } };
  ctx.S.opt = { site: { id: "abc", path: "index.html" } }; ctx.SITE.cur = ctx.S.opt.site;
  await ctx.SITE.mount();
  assert.deepStrictEqual(order, ["/visitpay/check", "mount"]);
  assert.ok(!els["vp-banner"]);
});

test("Browser: a visit earlier today says so instead of «on their way»", () => {
  const { VP } = load(async () => INFO);
  const c = { pays: true, amount_text: "5.00", state: "asked" };
  assert.strictEqual(VP.bannerText(Object.assign({ t: Date.now() / 1000 - 5 }, c)), "5.00 BYTE for this visit are on their way to you");
  assert.strictEqual(VP.bannerText(Object.assign({ t: Date.now() / 1000 - 3600 }, c)), "You got the visit reward of this site today · again tomorrow");
  assert.strictEqual(VP.bannerText({ pays: false }), "");
});

test("Browser: no claim while the paid way asks «Load?» first", async () => {
  const order = [];
  const { ctx, els } = load(async (p) => { order.push(p); return p === "/visitpay/check" ? { pays: true, amount: 5e8, amount_text: "5.00" } : INFO; },
    { mount: async () => order.push("mount") });
  els["page-frame"] = { parentNode: { insertBefore() {} }, querySelector: (q) => (q === "#site-ask" ? {} : null) };
  els["site-frame"] = { dataset: { key: "" } };
  ctx.S.opt = { site: { id: "abc", path: "index.html" } }; ctx.SITE.cur = ctx.S.opt.site;
  await ctx.SITE.mount();
  assert.deepStrictEqual(order, ["/visitpay/check", "mount"]);
});

test("History: the owner's row of a visit reward says «Paid a visitor of …»", () => {
  const src = fs.readFileSync(path.join(__dirname, "../ui/history.js"), "utf8");
  assert.ok(src.includes('"Paid a visitor of " + e.note.slice(18)'));
  assert.strictEqual("Paid for visiting ".length, 18);
});

Promise.all(later).then(() => { if (failures) { console.log(failures + " FAILED"); process.exit(1); } console.log("all ok"); });
