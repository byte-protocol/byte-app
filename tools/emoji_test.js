// Test of the emoji helpers (ui/emoji.js, task ad74): the groups, the recently used list, code points, emoji-only
// messages and the insertion at the cursor. Usage: node tools/emoji_test.js
const assert = require("assert");
const { EM } = require("../ui/emoji.js");
let failures = 0;
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); failures++; } };

test("groups: nine, each with an icon, a label and emojis, no double inside a group, no ZWJ sequence and no flag", () => {
  assert.strictEqual(EM.GROUPS.length, 9);
  for (const g of EM.GROUPS) {
    const l = EM.list(g.id);
    assert.ok(g.icon && g.label && l.length >= 40, g.id);
    assert.strictEqual(new Set(l).size, l.length, `${g.id} has a double`);
    for (const e of l) {
      assert.ok(!e.includes("‍"), `${g.id}: ${e} is a ZWJ sequence (falls apart on an old font)`);
      assert.ok(!/[\u{1F1E6}-\u{1F1FF}]/u.test(e), `${g.id}: ${e} is a flag (letters on Windows)`);
      assert.ok(Array.from(e).length <= 3, `${g.id}: ${e} is longer than an emoji with its variation selector`);
    }
  }
  assert.ok(EM.GROUPS.reduce((n, g) => n + EM.list(g.id).length, 0) >= 1000);
});
test("nothing beyond Emoji 12.0 (Android 10's font): no Emoji 13/14/15 code points", () => {
  // Emoji 13.0 and later blocks: U+1FA70..U+1FAFF was mostly filled from 13.0 (12.0 had only 1FA70-1FA73, 1FA78-1FA7A, 1FA80-1FA82, 1FA90-1FA95)
  const twelve = new Set([0x1FA70, 0x1FA71, 0x1FA72, 0x1FA73, 0x1FA78, 0x1FA79, 0x1FA7A, 0x1FA80, 0x1FA81, 0x1FA82, 0x1FA90, 0x1FA91, 0x1FA92, 0x1FA93, 0x1FA94, 0x1FA95]);
  const thirteen = new Set([0x1F972, 0x1F978, 0x1F90C, 0x1F977, 0x1F9AC, 0x1F9A3, 0x1F9A4, 0x1F9AB, 0x1F9AD, 0x1F6FC, 0x1F6FB, 0x1F6D6, 0x1F6D7, 0x26A7, 0x1F7F0]);
  for (const g of EM.GROUPS) for (const e of EM.list(g.id)) for (const ch of Array.from(e)) {
    const cp = ch.codePointAt(0);
    if (cp >= 0x1FA70 && cp <= 0x1FAFF) assert.ok(twelve.has(cp), `${e} U+${cp.toString(16)} is newer than Emoji 12.0`);
    assert.ok(!thirteen.has(cp), `${e} U+${cp.toString(16)} is Emoji 13.0+`);
  }
});
test("chars counts code points, as the node does (an emoji is one, not two)", () => {
  assert.strictEqual(EM.chars("a😀"), 2);
  assert.strictEqual(EM.chars(""), 0);
  assert.strictEqual(EM.chars("❤️"), 2);   // heart + variation selector, as Python's len() counts it
  assert.strictEqual(EM.tooLong("😀".repeat(2000)), false);
  assert.strictEqual(EM.tooLong("😀".repeat(2001)), true);
  assert.strictEqual(EM.tooLong("a".repeat(2001)), true);
});
test("onlyEmoji: up to three emojis alone (spaces allowed), never with words, never more than three", () => {
  assert.strictEqual(EM.onlyEmoji("👍"), true);
  assert.strictEqual(EM.onlyEmoji("👍🔥"), true);
  assert.strictEqual(EM.onlyEmoji(" ❤️ 🧡 💛 "), true);
  assert.strictEqual(EM.onlyEmoji("1️⃣"), true);
  assert.strictEqual(EM.onlyEmoji("👍👍👍👍"), false);
  assert.strictEqual(EM.onlyEmoji("ok 👍"), false);
  assert.strictEqual(EM.onlyEmoji("hello"), false);
  assert.strictEqual(EM.onlyEmoji(""), false);
  assert.strictEqual(EM.onlyEmoji("   "), false);
  assert.strictEqual(EM.onlyEmoji("1"), false);
});
test("insertAt: at the cursor, replacing a selection, at the end without a cursor, never outside the text", () => {
  assert.deepStrictEqual(EM.insertAt("ab", "😀", 1, 1), { value: "a😀b", caret: 3 });
  assert.deepStrictEqual(EM.insertAt("hello", "👋", 0, 5), { value: "👋", caret: 2 });
  assert.deepStrictEqual(EM.insertAt("hi", "👋", null, null), { value: "hi👋", caret: 4 });
  assert.deepStrictEqual(EM.insertAt("hi", "👋", 9, 9), { value: "hi👋", caret: 4 });
  assert.deepStrictEqual(EM.insertAt("", "👋"), { value: "👋", caret: 2 });
});
test("recent: the last one first, no double, at most MAX_RECENT, a broken store is an empty list", () => {
  const store = {};
  global.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = v; } };
  assert.deepStrictEqual(EM.recent(), []);
  EM.remember("😀"); EM.remember("👍"); EM.remember("😀");
  assert.deepStrictEqual(EM.recent(), ["😀", "👍"]);
  for (let i = 0; i < 50; i++) EM.remember(String.fromCodePoint(0x1F400 + i));
  assert.strictEqual(EM.recent().length, EM.MAX_RECENT);
  assert.strictEqual(EM.recent()[0], String.fromCodePoint(0x1F400 + 49));
  store[EM.KEY] = "{broken";
  assert.deepStrictEqual(EM.recent(), []);
  store[EM.KEY] = JSON.stringify([1, "😀", null]);
  assert.deepStrictEqual(EM.recent(), ["😀"]);
  delete global.localStorage;
});
test("supports: without a document everything counts as drawable", () => {
  assert.strictEqual(EM.supports("😀"), true);
});

console.log(failures ? `${failures} FAILED` : "all ok");
process.exit(failures ? 1 : 0);
