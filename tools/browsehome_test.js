// The Browse start page (ui/browsehome.js, task 2b3b W7): «Popular in BYTE» by paid visits, «New in BYTE», the empty state
// with «Publish the first one», the old start list on an older node, a typed search untouched. Usage: node tools/browsehome_test.js
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
let failures = 0;
const later = [];
const test = (n, f) => later.push(() => Promise.resolve().then(f).then(() => console.log("ok  ", n), (e) => { console.log("FAILED", n, e.message); failures++; }));
const tick = () => new Promise((r) => setTimeout(r, 0));

function load(answer) {
  const calls = [], went = [], opened = [], els = {};
  const FD = {
    q: "", scope: "byte", token: 0, busy: false, error: "", res: null, painted: 0,
    run(q) { calls.push(["old-run", q]); },
    resHtml() { return "<old start list>"; },
    bindRes() { calls.push(["old-bind"]); },
    paintRes() { FD.painted++; FD.last = FD.resHtml(); FD.bindRes(); },
    ago: (t) => (t ? "today" : ""), dom: (id) => (id === "s1" ? "garden" : ""), face: () => "<face>", skeleton: () => "<skeleton>",
    open(h) { opened.push(h.id); }, publish() { went.push("hosting"); },
  };
  const ctx = {
    console, setTimeout, JSON, Math, String, Promise, Date, Object, Array, Number,
    I: {}, ic: (n) => `[${n}]`, esc: (x) => String(x).replace(/</g, "&lt;"), FD, AFTER: { mesh() {} },
    meshRaw: async (p, d) => { calls.push([p, d]); return typeof answer === "function" ? answer(p) : answer; },
    $: (s) => els[s] || null,
    document: { querySelectorAll: (s) => (s === "[data-bh]" ? (els.rows || []) : []) },
  };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/browsehome.js"), "utf8"), ctx);
  return { ctx, FD, BH: ctx.BH, calls, went, opened, els };
}
const site = (id, title, visits, time) => ({ id, title, text: "About " + title, kind: "page", source: "share", time: time || 1, visits: visits || 0, domain: id + ".share.byte" });

test("an empty field asks the node for the start page (free GET), not a paid empty search", async () => {
  const { FD, calls } = load({ popular: [], new: [], sites: 0 });
  FD.run("", "all");
  await tick(); await tick();
  assert.deepStrictEqual(calls.filter((c) => c[0] !== "old-bind").map((c) => c[0]), ["/browse/home"]);
  assert.strictEqual(calls.find((c) => c[0] === "/browse/home")[1], undefined, "a GET (no body)");
  assert.ok(!calls.some((c) => c[0] === "old-run"), "the old empty search did not run");
});

test("no sites: «Publish a site» on top and «No sites yet»; the button opens Publish", async () => {
  const { FD, BH, went, els } = load({ popular: [], new: [], sites: 0 });
  await BH.load();
  const h = FD.resHtml();
  assert.ok(h.includes("<b>No sites yet</b>"), h);
  assert.ok(h.includes("<b>Publish a site</b>") && h.indexOf("Publish a site") < h.indexOf("No sites yet"), h);   // on top since 1.1.2027 19:56
  assert.ok(!/Popular in BYTE|New in BYTE|sample|example/i.test(h), "no section and nothing made up when there is nothing");
  els["#bh-publish"] = {};
  FD.bindRes();
  els["#bh-publish"].onclick();
  assert.deepStrictEqual(went, ["hosting"]);
});

test("real sites: Popular by paid visits, then New; the node's order is kept; rows open the site", async () => {
  const d = { popular: [site("s2", "Bakery", 5), site("s1", "Garden", 1)], new: [site("s3", "Fresh news", 0, 99)], sites: 3 };
  const { FD, BH, opened, els } = load(d);
  await BH.load();
  const h = FD.resHtml();
  const iP = h.indexOf("Popular in BYTE"), iN = h.indexOf("New in BYTE");
  assert.ok(iP >= 0 && iN > iP, "Popular first, then New");
  assert.ok(h.indexOf("Bakery") < h.indexOf("Garden") && h.indexOf("Garden") < h.indexOf("Fresh news"));
  assert.ok(h.includes("5 paid visits") && h.includes("1 paid visit<"), h);
  assert.ok(h.includes("by paid visits"), "the heading says what the order means");
  assert.ok(h.includes("garden.byte"), "a named site shows its name.byte");
  assert.ok(h.includes("Published today"), "New says when");
  assert.ok(h.includes("Publish a site") && h.indexOf("Publish a site") < iP, "«Publish a site» on top, before Popular");
  assert.ok(!h.includes("No sites yet"));
  els.rows = [0, 1, 2].map((i) => ({ dataset: { bh: String(i) } }));
  FD.bindRes();
  els.rows[2].onclick(); els.rows[0].onclick();
  assert.deepStrictEqual(opened, ["s3", "s2"]);
});

test("only New when nobody paid for a visit yet (no empty Popular heading)", async () => {
  const { FD, BH } = load({ popular: [], new: [site("s1", "Garden")], sites: 1 });
  await BH.load();
  const h = FD.resHtml();
  assert.ok(!h.includes("Popular in BYTE") && h.includes("New in BYTE") && h.includes("Garden"));
});

test("a typed search and the internet scope keep the old results", async () => {
  const { FD, BH, calls } = load({ popular: [], new: [], sites: 0 });
  await BH.load();
  FD.q = "tomatoes";
  assert.strictEqual(FD.resHtml(), "<old start list>");
  FD.run("tomatoes", "all");
  assert.ok(calls.some((c) => c[0] === "old-run" && c[1] === "tomatoes"));
  FD.q = ""; FD.scope = "web";
  assert.strictEqual(FD.resHtml(), "<old start list>");
});

test("an older node without the route: the old start list, once", async () => {
  const { FD, BH, calls } = load({ error: "not found" });
  FD.run("", "all");
  await tick(); await tick(); await tick();
  assert.strictEqual(BH.data, false);
  assert.ok(calls.some((c) => c[0] === "old-run" && c[1] === ""), "fell back to the old empty search");
  assert.strictEqual(FD.resHtml(), "<old start list>");
});

test("the words are plain English (5-second test)", async () => {
  const src = fs.readFileSync(path.join(__dirname, "../ui/browsehome.js"), "utf8");
  const shown = (src.match(/`[^`]*`|"[^"]*"/g) || []).join(" ");
  assert.ok(!/\b(node|index|consensus|receipt|mint|gateway|relay|hash)\b/i.test(shown.replace(/meshRaw\("[^"]*"\)/g, "")), "no technical word in what is shown");
});

(async () => { for (const t of later) await t(); if (failures) { console.log(failures + " failed"); process.exit(1); } console.log("all ok"); })();
