// Test of the battery saver's rule and lines (ui/power.js, task 5194), node only, no browser. Usage: node tools/power_test.js
"use strict";
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); process.exitCode = 1; } };

const g = globalThis;
g.window = g; g.document = { documentElement: { dataset: {} }, addEventListener: () => {}, querySelectorAll: () => [] };
Object.defineProperty(g, "navigator", { value: {}, configurable: true });
g.S = { settings: {} };
g.save = () => {};
g.esc = (s) => String(s == null ? "" : s);
g.hostKind = () => "browser";
g.meshRaw = async () => ({});
vm.runInThisContext(fs.readFileSync(path.join(__dirname, "..", "ui", "power.js"), "utf8"), { filename: "power.js" });
const P = g.Power;

test("auto: saves below 20 % off the charger, not on the charger, not above", () => {
  assert.strictEqual(P.decide("auto", { level: 18, charging: false, system: false }), true);
  assert.strictEqual(P.decide("auto", { level: 20, charging: false, system: false }), true);
  assert.strictEqual(P.decide("auto", { level: 21, charging: false, system: false }), false);
  assert.strictEqual(P.decide("auto", { level: 5, charging: true, system: false }), false);
  assert.strictEqual(P.decide("auto", { level: 80, charging: false, system: false }), false);
});
test("auto: the phone's own battery saver counts", () => {
  assert.strictEqual(P.decide("auto", { level: 90, charging: true, system: true }), true);
});
test("auto: no reading (a PC) never saves by itself", () => {
  assert.strictEqual(P.decide("auto", { level: null, charging: null, system: false }), false);
});
test("on and off win over everything", () => {
  assert.strictEqual(P.decide("on", { level: 100, charging: true, system: false }), true);
  assert.strictEqual(P.decide("off", { level: 3, charging: false, system: true }), false);
});
test("the lines say what happens", () => {
  assert.ok(/Saving now/.test(P.reason(true, "auto", { level: 12, charging: false, system: false })));
  assert.ok(/12 %/.test(P.reason(true, "auto", { level: 12, charging: false, system: false })));
  assert.ok(/battery saver is on/.test(P.reason(true, "auto", { level: 70, charging: true, system: true })));
  assert.ok(/below 20 %/.test(P.reason(false, "auto", { level: 70, charging: true, system: false })));
  assert.ok(/^Off\./.test(P.reason(false, "off", { level: 70, charging: true, system: false })));
  assert.ok(/^On\./.test(P.reason(true, "on", { level: 70, charging: true, system: false })));
});
test("the node is told again until a post got through (the node may start after the app)", () => {
  let calls = 0, fail = true;
  // a thenable that settles at once, so the test stays synchronous: rejected while the node is down, fulfilled after
  g.meshRaw = () => { calls++; return { then(ok) { if (!fail) ok({}); return { catch(bad) { if (fail) bad(new Error("node not up")); } }; } }; };
  S.settings.power = "auto"; P.z = { level: 80, charging: true, system: false };
  P.saver = false; P._told = false;
  P.apply(); P.apply();
  assert.strictEqual(calls, 2, "a failed post is tried again at the next refresh");
  fail = false; P.apply();
  assert.strictEqual(P._told, true, "the node answered: told");
  P.apply(); P.apply();
  assert.strictEqual(calls, 3, "told: no more posts while nothing changes");
  S.settings.power = "on"; P.apply();
  assert.strictEqual(calls, 4, "a change is posted again");
  g.meshRaw = async () => ({});
});
test("apply sets :root[data-saver] and the pause of the refresh round", () => {
  S.settings.power = "on"; P.apply();
  assert.strictEqual(document.documentElement.dataset.saver, "1");
  assert.strictEqual(P.interval(3000), 10000);
  S.settings.power = "off"; P.apply();
  assert.strictEqual(document.documentElement.dataset.saver, "");
  assert.strictEqual(P.interval(3000), 3000);
  document.documentElement.dataset.rest = "1";           // resting (nobody touches the phone): the round breathes too
  assert.strictEqual(P.interval(3000), 10000);
  delete document.documentElement.dataset.rest;
});
