// Test of the Sound switch (owner 15.12.2026 13:52: Sound off, the phones whistled on): sound and ultrasound are one way,
// off wins, the switches set both, the automatic never turns Sound on, the sound search stays silent. Usage: node tools/sound_switch_test.js
"use strict";
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
const { CNX } = require("../ui/connect.js");
let failures = 0;
const later = [];
const test = (n, f) => { try { const r = f(); if (r && r.then) later.push(r.then(() => console.log("ok  ", n), (e) => { console.log("FAILED", n, e.message); failures++; })); else console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); failures++; } };
const way = (id, allowed, present = true) => ({ id, present, device_on: present, allowed });

test("soundOn: on only while every sound route of the device is on, off wins", () => {
  assert.strictEqual(CNX.soundOn([way("sound", false), way("ultrasound", true)]), false, "the Phone C/Phone B state of 15.12.: Sound off, ultrasound on = silent");
  assert.strictEqual(CNX.soundOn([way("sound", true), way("ultrasound", false)]), false);
  assert.strictEqual(CNX.soundOn([way("sound", true), way("ultrasound", true)]), true);
  assert.strictEqual(CNX.soundOn([way("sound", true), way("ultrasound", true, false)]), true, "a route the device lacks does not count");
  assert.strictEqual(CNX.soundOn([way("wifi", true)]), false, "no sound route: off");
  assert.strictEqual(CNX.soundOn(null), false);
});

test("The Sound tile shows off while one of its routes is off", () => {
  const t = CNX.tiles([way("wifi", true), way("sound", false), way("ultrasound", true)], null, { searching: true }).find((x) => x.id === "sound");
  assert.strictEqual(t.allowed, false); assert.strictEqual(t.state, "off");
});

// The page scripts in a small stand-in window, with a recording shell behind Ways.call
function page(paths) {
  const sets = [], z = { paths: paths.map((p) => ({ ...p })) };
  const ctx = {
    console, setTimeout: (f) => { f(); return 0; }, setInterval: () => 0, JSON, Math, String, Set, Map, Promise, Date, Object, Array, Float32Array,
    PAGES: {}, AFTER: {}, TITLES: {}, I: {}, S: { page: "home", settings: {} }, ic: () => "", esc: (x) => String(x), toast() {}, draw() {}, go() {},
    Hub: { add() {} }, HM: { on: () => true, today: () => 0 }, Core: { hostKind: () => "shell" }, document: { querySelectorAll: () => [], activeElement: null },
    localStorage: { getItem: () => "1", setItem() {} }, meshRaw: async () => null, played: 0,
    AudioContext: function () { return { createBuffer: () => ({ copyToChannel() {} }), createBufferSource: () => ({ connect() {}, start() { ctx.played++; } }), destination: {} }; },
  };
  ctx.window = ctx; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  for (const f of ["paths.js", "nearby.js", "sound-tables.js", "sound-modem.js", "connect.js", "sound-search.js"]) vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui", f), "utf8"), ctx);
  const Ways = vm.runInContext("Ways", ctx);
  Ways.z = z;
  Ways.call = async (what, body) => {
    if (what !== "set") return z;
    sets.push([body.id, body.on]);
    const p = z.paths.find((x) => x.id === body.id); if (p) p.allowed = body.on;
    return JSON.parse(JSON.stringify(z));
  };
  return { ctx, Ways, NB: vm.runInContext("NB", ctx), sets, z };
}

test("Switching Sound off in Settings switches ultrasound off too, the node gets no «sound» any more", async () => {
  const { Ways, NB, sets } = page([way("wifi", true), way("sound", true), way("ultrasound", true)]);
  await Ways.toggle("sound", false);
  assert.deepStrictEqual(sets, [["sound", false], ["ultrasound", false]]);
  assert.deepStrictEqual([...NB.allowedWays()], ["wifi"]);
});

test("Mixed state from before the fix (Sound off, ultrasound on): allowedWays has no sound, the sound search stays silent", async () => {
  const { ctx, NB } = page([way("wifi", true), way("sound", false), way("ultrasound", true)]);
  assert.deepStrictEqual([...NB.allowedWays()], ["wifi"]);
  const SS = ctx.window.SoundSearch;
  assert.strictEqual(SS.allowed(), false);
  await SS.tick();
  assert.strictEqual(SS.st.on, false);
  SS.play(new Uint8Array(4), "u19", 0.3);   // a delayed answer after switching off
  assert.strictEqual(ctx.played, 0, "nothing leaves the speaker");
});

test("Switching Sound on sets both routes, the sound search may run", async () => {
  const { ctx, Ways, NB, sets } = page([way("wifi", true), way("sound", false), way("ultrasound", true)]);
  await Ways.toggle("sound", true);
  assert.deepStrictEqual(sets, [["sound", true]], "ultrasound was on already");
  assert.deepStrictEqual([...NB.allowedWays()], ["sound", "wifi"]);
  assert.strictEqual(ctx.window.SoundSearch.allowed(), true);
});

test("The big Connect button (all ways automatically) never turns Sound on", async () => {
  const { ctx, sets } = page([way("wifi", true), way("bluetooth", false), way("sound", false), way("ultrasound", false)]);
  ctx.CN.connect = async () => {};
  ctx.CN.tiles = () => CNX.tiles(vm.runInContext("Ways", ctx).z.paths, null, {});
  await ctx.CN.setAuto(true);
  assert.ok(sets.some(([id, on]) => id === "bluetooth" && on), "the other direct ways are switched on");
  assert.ok(!sets.some(([id]) => id === "sound" || id === "ultrasound"), "Sound stays off");
});

test("Settings > Connection: the Use switch of Sound shows off while ultrasound alone is on", () => {
  const { ctx } = page([way("wifi", true), way("sound", false), way("ultrasound", true)]);
  const u = ctx.CN.useOf({ id: "sound", ids: ["sound", "ultrasound"] });
  assert.strictEqual(u.on, false);
});

Promise.all(later).then(() => {
  console.log(failures ? `${failures} failed` : "all ok");
  process.exit(failures ? 1 : 0);
});
