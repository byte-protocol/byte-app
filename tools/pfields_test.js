// Test of the profile fields pages (ui/pfields.js) and the History row of a profile view (ui/history.js), task 2b3b W3.
// Node only, no browser, no node of the mesh: the page globals are stubbed, the files run unchanged. Usage: node tools/pfields_test.js
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
let chain = Promise.resolve();   // one test after the other, also the async ones
const test = (n, f) => { chain = chain.then(f).then(() => console.log("ok  ", n), (e) => { console.log("FAILED", n, e.message); process.exitCode = 1; }); };

const store = {};
const g = globalThis;
g.window = g; g.document = { querySelectorAll: () => [], addEventListener: () => {}, activeElement: null };
g.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
g.I = {}; g.PAGES = {}; g.AFTER = {}; g.TITLES = {}; g.S = { mesh: null, chats: {}, opt: {}, page: "pfields" };
g.HS = { rows: () => [] }; g.DN = { apply: (x) => x }; g.WA = { open() {} }; g.PayState = { check() {} };
g.now = () => Math.floor(Date.now() / 1000);
g.esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
g.ic = (n) => `<svg data-icon="${n}"></svg>`;
g.fmtShort = (u) => `${Number(BigInt(String(u).split(".")[0] || 0)) / 100} B`;
g.fmtExact = g.fmtShort; g.fmtAmount = g.fmtShort;
g.FR = { label: (u) => (+u ? g.fmtShort(u) : "Free"), parse: (t) => (/^\d+$/.test(String(t)) ? String(t) : null) };
const added = [];
g.Hub = { add: (grp, o, html, bind) => added.push({ grp, html, bind }), row: (icn, t, s) => `<row>${t}|${s}</row>`, card: (x) => x };
g.$ = () => null; g.draw = () => {}; g.refreshData = () => "refreshed"; g.toast = () => {};
const calls = [];
g.meshRaw = async (p, d) => { calls.push([p, d]); return d && !d.consent && d.who === "free" ? { error: "consent needed" } : OWN; };
g.window.UNIT = { per: 100 };
const load = (f) => vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "ui", f), "utf8"), { filename: f });
load("history.js"); load("pfields.js");

const F = (id, label, parts, steps, words, who, extra) => Object.assign({ id, label, parts, steps, step_words: words, who, price: 10000000, precision: steps[0], value: {}, shown: "" }, extra || {});
const OWN = { fields: [
  F("name", "Name", ["real"], ["nickname", "real"], ["Nickname only", "Real name"], "private", { shown: "fox" }),
  F("address", "Home address", ["country", "city", "street"], ["country", "city", "street"], ["Country only", "City", "Full address"], "free", { precision: "city", shown: "Bern, Switzerland", value: { city: "Bern", country: "Switzerland" } }),
  F("birthday", "Birthday", ["date"], ["age_group", "age", "date"], ["Age group", "Age", "Full date"], "paid", { shown: "25-34" }),
], risk: { level: "low", text: "Low: these public fields say little about who you are." }, earned: "700", views: 1 };

test("My profile page: the four levels in plain words, what others see, the price of a paid field, earned", () => {
  g.PF.s = OWN;
  const h = g.PAGES.pfields();
  for (const w of ["Only me", "Contacts", "Everyone", "For BYTE"]) assert.ok(h.includes(`>${w}</button>`), "level " + w);
  assert.ok(h.includes("Others see: Bern, Switzerland"), "what leaves the device");
  assert.ok(h.includes("Nobody else sees this"), "a private field says so");
  assert.ok(h.includes("Earned from profile views") && h.includes("7 B · 1 view<"), "earned and views");
  assert.ok(h.includes("Price of one look") && h.includes("pays you 100000 B to see it"), "paid: price chips and the line");
  assert.ok(h.includes("Make everything private"), "panic off while something is shared");
  assert.ok(!/pre-launch|owner/i.test(h), "no forbidden words");
});

test("Going public asks the consent text first, then sends the same change with consent", async () => {
  g.PF.s = OWN; calls.length = 0;
  await g.PF.set({ field: "address", who: "free" });
  assert.deepStrictEqual(g.PF.consent, { field: "address", who: "free" });
  const h = g.PAGES.pfields();
  assert.ok(h.includes("Before this goes public") && h.includes("who you are and where you are") && h.includes("kept by them"), "the consent text");
  assert.ok(h.includes(">Not now</button>") && h.includes("Share</button>"), "two buttons");
  await g.PF.set(Object.assign({}, g.PF.consent, { consent: true }));
  assert.strictEqual(g.PF.consent, null);
  assert.deepStrictEqual(calls[calls.length - 1], ["/profile_fields/set", { field: "address", who: "free", consent: true }]);
});

test("Looking up a profile: free value at once, a paid field with «Show for X», bought fields show their value", () => {
  g.PF.look = { device: "d", name: "fox", fields: [
    { id: "address", label: "Home address", who: "free", precision: "City", value: "Bern, Switzerland" },
    { id: "birthday", label: "Birthday", who: "paid", precision: "Full date", price: 700 },
    { id: "company", label: "Work address", who: "paid", precision: "City", price: 500, value: "Acme, Zug", bought: 1, paid: 500 },
  ] };
  const h = g.PAGES.pfview();
  assert.ok(h.includes("Bern, Switzerland"), "free value");
  assert.ok(h.includes(">Show for 7 B</button>"), "the price on the button: " + h);
  assert.ok(h.includes("Acme, Zug") && h.includes("bought for 5 B"), "a bought field");
  assert.ok(!h.includes("1990"), "no value of an unpaid field");
});

test("History: the owner reads «Earned from profile views», the viewer «Profile view»", () => {
  const t = g.now();
  store["byte.history.net"] = "[]";
  g.S.mesh = { network_id: "73403ab1db7cf5973e39872d962849fb", rounds: { start: t - 86400 }, counters: null, events: [] };
  g.HS.rows = () => [{ kind: "pay", out: false, time: t - 10, who: "Ultrabook Air", amount: 700, state: "secure", rid: "r1", note: "Profile view · Birthday · 3fa9c21b0e44" },
    { kind: "pay", out: true, time: t - 5, who: "PC", amount: 500, state: "secure", rid: "r2", note: "Profile view · Work address" }];
  g.refreshData();
  const h = g.PAGES.history();
  assert.ok(h.includes("<b>Earned from profile views</b>") && h.includes("Birthday · seen by Ultrabook Air") && !h.includes("3fa9c2"), "owner's row, the tag is not shown");
  assert.ok(h.includes("<b>Profile view</b>") && h.includes("Work address · paid to PC"), "viewer's row");
});

test("The entry row sits in the group of My profile", () => {
  const r = added.find((x) => x.grp === "account");
  assert.ok(r && r.html().includes("Profile: who sees what"));
});
