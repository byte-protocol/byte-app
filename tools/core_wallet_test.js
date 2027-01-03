// Test of the Core Wallet flavor and the Apps card logic (ui/flavor.js; byte docs/CORE-SPLIT-PLAN.md C3/C4).
// Usage: node tools/core_wallet_test.js
const assert = require("assert");
let failures = 0;
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); failures++; } };

// fresh module per flavor: the flavor is decided when the file loads (window / location)
function load(core, android) {
  delete require.cache[require.resolve("../ui/flavor.js")];
  global.window = { BYTE_FLAVOR: core ? "core" : "app", BYTEHost: android ? { call() {} } : undefined };
  global.location = { search: "" };
  const m = require("../ui/flavor.js");
  delete global.window; delete global.location;
  return m;
}
const NAV_ORDER = ["home", "contacts", "mesh", "start", "settings"];

test("app flavor: every tab, every group, the usual welcome", () => {
  const { FLAVOR, FLV } = load(false, false);
  assert.strictEqual(FLAVOR.core, false); assert.strictEqual(FLAVOR.name, "BYTE");
  assert.deepStrictEqual(FLV.nav(NAV_ORDER), NAV_ORDER);
  assert.deepStrictEqual(FLV.groups(["connection", "devices", "apps"]), ["connection", "devices", "apps"]);
  assert.ok(FLV.allowsPage("contacts") && FLV.allowsPage("mesh") && FLV.allowsPage("names"));
  assert.match(FLV.welcome().h2, /without internet/);
});
test("core flavor: Home, Wallet, Settings only; no chat, browser, names, hosting; the groups of the core", () => {
  const { FLAVOR, FLV } = load(true, true);
  assert.strictEqual(FLAVOR.core, true); assert.strictEqual(FLAVOR.name, "BYTE Core");
  assert.deepStrictEqual(FLV.nav(NAV_ORDER), ["home", "start", "settings"]);
  for (const p of ["contacts", "mesh", "names", "nick", "hosting", "live", "programs", "chat", "conversation"]) assert.strictEqual(FLV.allowsPage(p), false, p);
  for (const p of ["home", "start", "send", "receive", "history", "stake", "explorer", "settings", "set_apps", "set_updates", "backup", "restore", "relay", "device"]) assert.strictEqual(FLV.allowsPage(p), true, p);
  assert.deepStrictEqual(FLV.groups(["connection", "devices", "apps"]), ["connection", "devices", "apps"]);
  assert.deepStrictEqual(FLV.groups(["account", "privacy", "appearance"]), ["privacy", "appearance"]);
  assert.match(FLV.welcome().h2, /BYTE Core/); assert.match(FLV.meLine(), /Backup/);
});
test("?core in the address chooses the Core Wallet too (desktop BYTE_CORE=1)", () => {
  delete require.cache[require.resolve("../ui/flavor.js")];
  global.window = {}; global.location = { search: "?t=abc&core" };
  const { FLAVOR } = require("../ui/flavor.js");
  delete global.window; delete global.location;
  assert.strictEqual(FLAVOR.core, true);
});
test("rights in words: what an app asks, the way the owner reads it", () => {
  const { FLV } = load(true, false);
  assert.deepStrictEqual(FLV.rightsWords({}), ["only read balance and state"]);
  const w = FLV.rightsWords({ read: true, pay: { on: true, per_call: 100, per_day: 1000 }, send: true, kinds: ["poll"], settings: true, services: true });
  assert.deepStrictEqual(w, ["send BYTE up to 100 units at once, 1000 units a day", "send messages to other devices", "take messages: poll", "change settings", "chat, browser, files and the other services", "read balance and state"]);
  assert.deepStrictEqual(FLV.rightsWords({ pay: { on: true, per_call: 0, per_day: 0 } }), ["send ANY amount from your balance (no limit set)", "read balance and state"]);
  assert.strictEqual(FLV.rightsLine({ pay: { on: true } }), "send ANY amount from your balance (no limit set) · read balance and state");
  assert.match(FLV.rightsLine({ pay: { on: true }, send: true, settings: true }), /· \+2$/);
});
test("the reference app's link to the core: what Home says in each state", () => {
  const { FLV } = load(false, true);
  assert.strictEqual(FLV.coreLinkCard({ state: "owner" }), null);
  assert.strictEqual(FLV.coreLinkCard({ state: "linked" }), null);
  assert.match(FLV.coreLinkCard({ state: "no_core" }).title, /missing/);
  const p = FLV.coreLinkCard({ state: "pending" });
  assert.match(p.small, /Settings › Apps/); assert.strictEqual(p.action, "Open BYTE");   // 0.98: one app, no «BYTE Core» on the phone
  assert.match(FLV.coreLinkCard({ state: "revoked" }).small, /ask again/i);
  assert.strictEqual(FLV.coreLinkCard({ state: "declined" }).action, "Ask again");
  assert.strictEqual(FLV.coreLinkCard({ state: "revoked" }).action, "Ask again");
  assert.match(FLV.coreLinkCard({ state: "starting" }).title, /Connecting/);
});
test("withdrawing an app: the question says what happens and the way back (0.98)", () => {
  const { FLV } = load(false, true);
  const w = FLV.withdrawWords("Sample");
  assert.match(w, /^Sample loses its key/); assert.match(w, /Nothing of your BYTE is touched/); assert.match(w, /ask again/);
});

if (failures) { console.log(failures + " failed"); process.exit(1); } else console.log("ALL OK");
