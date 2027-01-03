// Test of the Phone call way logic (round button states, contact picks, facts, 48 <-> 8 kHz) and its place among the
// Connect page tiles. Usage: node tools/phone_call_test.js
const assert = require("assert");
const { PCX } = require("../ui/phone-call.js");
const { CNX } = require("../ui/connect.js");
global.PCX = PCX;
let failures = 0;
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); failures++; } };

const z = (way, call) => ({ way: { id: "call", title: "Phone call", present: true, allowed: true, line: "Ready", ...way }, call: { state: "idle", ...call }, numbers: {} });

test("No node answer: no button (older node)", () => { assert.strictEqual(PCX.tile(null), null); assert.strictEqual(PCX.tile({}), null); });
test("No phone line on the device: grey, not tappable, says why", () => {
  const t = PCX.tile(z({ present: false, allowed: false, line: "No phone line on this device" }));
  assert.strictEqual(t.state, "na"); assert.strictEqual(t.line, "No phone line on this device"); assert.strictEqual(t.allowed, false);
});
test("Phone line there, way off: off with a hint", () => { const t = PCX.tile(z({ allowed: false })); assert.strictEqual(t.state, "off"); assert.match(t.line, /^Off/); });
test("On and idle: yellow, says what to do", () => { const t = PCX.tile(z({})); assert.strictEqual(t.state, "wait"); assert.match(t.line, /tap to call/); });
test("Dialing / in the call: yellow with the node's line", () => {
  for (const s of ["dialing", "ringing", "active"]) { const t = PCX.tile(z({}, { state: s, line: `${s} …` })); assert.strictEqual(t.state, "wait"); assert.strictEqual(t.line, `${s} …`); }
});
test("Linked: green = a live BYTE link over the call", () => { const t = PCX.tile(z({}, { state: "linked", line: "Connected with Ben over the phone call · 310 bit/s" })); assert.strictEqual(t.state, "on"); assert.match(t.line, /310 bit\/s/); });
test("Failed: warn with the reason", () => { const t = PCX.tile(z({}, { state: "failed", line: "Call to Ben failed: Call not answered" })); assert.strictEqual(t.state, "warn"); assert.match(t.line, /not answered/); });
test("Among the Connect tiles: after Sound, only with a node answer, never from the platform paths alone", () => {
  const paths = [{ id: "wifi", present: true, device_on: true, allowed: true }, { id: "sound", present: true, device_on: true, allowed: true }, { id: "call", present: true, device_on: true, allowed: true }];
  assert.deepStrictEqual(CNX.tiles(paths, null, {}).map((t) => t.id), ["wifi", "sound"]);
  const t = CNX.tiles(paths, null, { phone: z({}, { state: "linked", line: "Connected" }) });
  assert.deepStrictEqual(t.map((x) => x.id), ["wifi", "sound", "call"]);
  assert.strictEqual(t[2].state, "on"); assert.strictEqual(t[2].group, "direct"); assert.strictEqual(t[2].icon, "call");
  assert.strictEqual(CNX.WAY_TITLE.call, "Phone call"); assert.strictEqual(CNX.WAY_OF.call, "call");
});
test("Contact picks: numbers only from the node's book, contacts with a number first, sorted by name", () => {
  const p = PCX.picks([{ id: "b", name: "Zoe", online: true }, { id: "a", name: "Anna" }, { id: "c", name: "Max" }, null], { c: "+41790000003" });
  assert.deepStrictEqual(p.map((x) => [x.id, x.number]), [["c", "+41790000003"], ["a", ""], ["b", ""]]);
  assert.strictEqual(p[2].online, true);
});
test("running() and facts()", () => {
  assert.strictEqual(PCX.running(z({}, { state: "active" })), true); assert.strictEqual(PCX.running(z({}, { state: "ended" })), false); assert.strictEqual(PCX.running(null), false);
  assert.strictEqual(PCX.facts({ state: "linked", bps: 280, bytes_in: 1000, bytes_out: 1200 }), "280 bit/s · 2.1 kB so far");
  assert.strictEqual(PCX.facts({ state: "active", bytes_in: 10 }), "10 B so far");
  assert.strictEqual(PCX.facts({ state: "idle" }), "");
});
test("48 kHz -> 8 kHz -> 48 kHz keeps the signal (hold of 6, average of 6)", () => {
  const x = new Float32Array(4800); for (let i = 0; i < x.length; i++) x[i] = Math.sin(2 * Math.PI * 1000 * i / 48000) * 0.5;
  const d = PCX.down(x); assert.strictEqual(d.length, 800); assert.ok(Math.max(...d) > 12000 && Math.max(...d) < 17000);
  const u = PCX.up(d); assert.strictEqual(u.length, 4800); assert.ok(Math.abs(u[300] - x[300]) < 0.15);
});

console.log(failures ? `${failures} FAILED` : "all passed");
process.exit(failures ? 1 : 0);
