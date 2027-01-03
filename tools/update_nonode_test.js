// Settings › Updates while the node does not answer (task 0f63, 1.1.2027). Usage: node tools/update_nonode_test.js
// Before: UP.card() gave "" and the page read «Nothing to set here yet.» with no way to check again.
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
let failures = 0;
const later = [];
const test = (n, f) => later.push(Promise.resolve().then(f).then(() => console.log("ok  ", n), (e) => { console.log("FAILED", n, e.message); failures++; }));
let calls = [];
const card = { onclick: null, contains: () => true };
const ctx = {
  console, setTimeout, clearTimeout, setInterval: () => 0, JSON, Math, String, Set, Map, Promise, Date, Object, Array, Number, Error,
  I: {}, S: { page: "set_updates", settings: {} }, esc: (x) => String(x), ic: () => "", toast() {}, draw() {}, save() {}, errText: (e) => String(e),
  hostKind: () => "android", meshRaw: async (p) => { calls.push(p); return null; },
  Hub: { add() {} }, $: (s) => (s === "#up-card" ? card : null),
  document: { querySelector: () => null, addEventListener() {} },
};
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/update.js"), "utf8") + "\nwindow.UP = UP;", ctx);
const UP = ctx.UP;

test("no node: a card that says so, with «Check now»", () => {
  UP.s = null;
  const h = UP.card();
  assert.ok(h.includes('id="up-card"'), "the card is there");
  assert.ok(h.includes("Cannot check for updates right now"), h);
  assert.ok(h.includes('id="up-check"'), "the check button");
});

test("no node: «Check now» asks the node again", async () => {
  UP.s = null; calls = [];
  UP.bind();
  const btn = { id: "up-check", dataset: {}, disabled: false };
  card.onclick({ target: { closest: () => btn } });
  await new Promise((r) => setTimeout(r, 20));
  assert.ok(calls.includes("/update/check"), JSON.stringify(calls));
  assert.ok(calls.includes("/update"), JSON.stringify(calls));
});

test("with the node: the normal card («Updates», Advanced)", () => {
  UP.s = { app: 188, follow: [], available: null };
  const h = UP.card();
  assert.ok(h.includes("Advanced") && !h.includes("Cannot check"), "normal card");
});

Promise.all(later).then(() => { console.log(failures ? `${failures} FAILED` : "ALL OK"); process.exit(failures ? 1 : 0); });
