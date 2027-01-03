// Test of the earnings shown on Home and the Relay page (ui/home.js EARN): net of the money a relay passes on (0.97, task e4bf).
// A relay in the middle receives the next hops' money with its own (the node's counter `earned` is gross); the node counts
// what it pays on as `forwarded`; the app shows earned - forwarded. Usage: node tools/earn_test.js
const assert = require("assert");
const fs = require("fs"), vm = require("vm"), path = require("path");
let failures = 0;
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); failures++; } };
// the globals home.js expects in the browser
const store = {};
global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
global.I = {}; global.TITLES = {}; global.S = { mesh: null, settings: {} }; global.window = global;
global.nodeCount = () => 0; global.netStatus = () => ({ line: "" }); global.save = () => {}; global.draw = () => {};
global.earnedTodayMesh = (nz) => (nz.events || []).filter((e) => e.type === "earned").reduce((a, e) => a + (e.amount || 0), 0);
global.MeshNode = { settings: async () => null };
global.document = { addEventListener: () => {}, querySelector: () => null, querySelectorAll: () => [] }; global.go = () => {};
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "ui", "home.js"), "utf8"));

const nz = (earned, forwarded, extra) => Object.assign({ network_id: "net-e4bf", counters: Object.assign({ earned }, forwarded === undefined ? {} : { forwarded }) }, extra || {});
test("net: earned minus forwarded, never below 0, an older node without `forwarded` shows earned", () => {
  assert.strictEqual(EARN.net(nz(15000, 10000)), 5000);
  assert.strictEqual(EARN.net(nz(15000)), 15000);
  assert.strictEqual(EARN.net(nz(100, 300)), 0);
  assert.strictEqual(EARN.net(null), 0);
});
test("in total = the net counter", () => {
  assert.strictEqual(EARN.total(nz(15000, 10000)), 5000);
});
test("today and 7 days grow by the NET counter, not by the gross receipts", () => {
  for (const k of Object.keys(store)) delete store[k];
  EARN.note(nz(15000, 10000));           // first look today: the day starts here
  EARN.note(nz(45000, 30000));           // a middle relay: +30000 gross, of which 20000 passed on
  assert.strictEqual(EARN.of(EARN.key()), 10000);
  assert.strictEqual(EARN.today(nz(45000, 30000, { events: [{ type: "earned", amount: 30000 }] })), 10000, "the gross events must not raise today on a node that reports forwarded");
  assert.strictEqual(EARN.week(), 10000);
});
test("an older node (no forwarded): the gross events still fill in today", () => {
  for (const k of Object.keys(store)) delete store[k];
  EARN.note(nz(500));
  assert.strictEqual(EARN.today(nz(500, undefined, { events: [{ type: "earned", amount: 700, t: Date.now() / 1000 }] })), 700);
});
test("one source (task 4c8f): a node with the `earn` block hands today / 7 days / in total over, all sources, exact digit strings", () => {
  const e = { relay: { total: "2536222211", today: "891000", week: "2544000000" }, reward: { total: "182000000000000000000000", today: "157000000000000000000000", week: "182000000000000000000000" },
    gateway: { total: "0", today: "0", week: "0" }, stake: { total: "0", today: "0", week: "0" }, hosting: { total: "0", today: "0", week: "0" },
    total: { total: "182000000000002536222211", today: "157000000000000000891000", week: "182000000000002544000000" } };
  const node = nz(2745459770, 209237559, { earn: e });
  assert.strictEqual(EARN.today(node), "157000000000000000891000", "today = earn.total.today (the hero equals the sum of «Earned from»)");
  assert.strictEqual(EARN.week(node), "182000000000002544000000");
  assert.strictEqual(EARN.total(node), "182000000000002536222211");
  assert.strictEqual(EARN.today(nz(2745459770, 209237559, { earn: { relay: e.relay } })), 0, "a block without `total` falls back to the day list");
});
test("0.107: the relay role alone (everything but the stake) for the Relay page and the Home card, the stake stays in the Wallet", () => {
  const e = { relay: { total: "2536222211", today: "891000", week: "2544000000" }, reward: { total: "182000000000000000000000", today: "157000000000000000000000", week: "182000000000000000000000" },
    gateway: { total: "134000", today: "134000", week: "134000" }, stake: { total: "61225670592117995998192", today: "61225670592117995998192", week: "61225670592117995998192" }, hosting: { total: "0", today: "0", week: "0" },
    total: {} };
  for (const k of ["total", "today", "week"]) e.total[k] = ["relay", "reward", "gateway", "stake", "hosting"].reduce((a, s) => a + BigInt(e[s][k]), 0n).toString();   // like byte-mesh earnings.state
  const node = nz(2745459770, 209237559, { earn: e });
  assert.strictEqual(EARN.roleToday(node), "157000000000000001025000", "today = total.today - stake.today = relay + reward + gateway");
  assert.strictEqual(EARN.roleWeek(node), "182000000000002544134000");
  assert.strictEqual(EARN.roleTotal(node), "182000000000002536356211");
  assert.strictEqual(EARN.today(node), e.total.today, "EARN.today stays the whole (History: where the balance comes from)");
  assert.strictEqual(EARN.roleToday(nz(500)), EARN.today(nz(500)), "an older node without `earn`: the same number as before");
  assert.strictEqual(EARN.minus("10", "20"), "0", "never below 0");
});
console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
