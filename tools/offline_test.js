// BYTE files, the way «USB stick» (ui/offline.js, byte-mesh mesh/offline.py, task 2b3b W10): the file's bytes and its text form,
// the plain lines after saving and opening, Send BYTE's «Save to a file», the Android share fallback. Usage: node tools/offline_test.js
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
let failures = 0;
const later = [];
const test = (n, f) => later.push(Promise.resolve().then(f).then(() => console.log("ok  ", n), (e) => { console.log("FAILED", n, e.message); failures++; }));

function load(meshRaw, opt) {
  opt = opt || {};
  const toasts = [], calls = [], clicks = [], shared = [], els = {};
  const el = (id) => els[id] || (els[id] = { id, value: "", dataset: {}, style: {}, appendChild() {}, remove() { delete els[id]; }, click() { clicks.push(this); }, set innerHTML(v) { this._html = v; }, get innerHTML() { return this._html || ""; } });
  const ctx = {
    console, setTimeout, clearTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, Number, Error, RegExp, Uint8Array, Buffer, TextDecoder,
    S: { chats: {}, page: "conversation", opt: {} },
    I: {}, ic: () => "", esc: (x) => String(x), toast: (t) => toasts.push(t), draw() {}, save() {}, now: () => 1, fmt: (x) => `${x} u`,
    refresh: async () => calls.push(["refresh"]),
    hostKind: () => (opt.android ? "android" : "shell"),
    BYTEHost: opt.android ? { share: (t) => shared.push(t) } : undefined,
    Core: { confirmFingerprint: async () => (opt.noFinger ? false : true) },
    meshRaw: async (p, d) => { calls.push([p, d]); return meshRaw(p, d); },
    URL: { createObjectURL: () => "blob:x", revokeObjectURL() {} },
    Blob: function (parts, o) { this.parts = parts; this.type = o && o.type; },
    document: { createElement: () => el("a"), body: { appendChild() {} }, getElementById: (id) => els[id] || null, querySelectorAll: () => [], addEventListener() {} },
  };
  ctx.$ = (s) => els[s.slice(1)] || null;
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/offline.js"), "utf8"), ctx);
  return { ctx, BF: ctx.ByteFile, toasts, calls, clicks, shared, els };
}
const FILE = Buffer.concat([Buffer.from("BYTE1"), Buffer.from([1, 1]), Buffer.alloc(8, 7), Buffer.alloc(80, 3)]);
const B64 = FILE.toString("base64");

test("a real file (BYTE1…) and its text form give the same base64; anything else is no BYTE file", () => {
  const { BF } = load(async () => null);
  assert.strictEqual(BF.dataOf(new Uint8Array(FILE)), B64);
  assert.strictEqual(BF.dataOf(new Uint8Array(Buffer.from("byte-file:" + B64))), B64);
  assert.strictEqual(BF.dataOfText(`  byte-file:\n${B64.slice(0, 20)}\n${B64.slice(20)} `), B64);
  assert.strictEqual(BF.dataOfText(B64), B64);
  assert.strictEqual(BF.dataOf(new Uint8Array(Buffer.from("hello world, not a file"))), null);
  assert.strictEqual(BF.dataOfText("byte-file:aGVsbG8="), null);
  assert.deepStrictEqual(Array.from(BF.unb64(B64)), Array.from(FILE));
});

test("the lines say in plain words what happened", () => {
  const { BF } = load(async () => null);
  assert.strictEqual(BF.lineOf({ line: "Message from @lynx added to your chat" }), "Message from @lynx added to your chat");
  assert.strictEqual(BF.lineOf({ error: "This BYTE file was changed or damaged: it cannot be opened" }), "This BYTE file was changed or damaged: it cannot be opened");
  assert.strictEqual(BF.lineOf(null), "The BYTE node of this device does not answer");
  assert.ok(/opened here before/.test(BF.lineOf({ duplicate: true })));
  assert.ok(/another device/.test(BF.lineOf({ carried: true })));
  assert.ok(/USB stick or memory card/.test(BF.savedLine({ kind: "payment", to: "B", name: "x.byte" })));
});

test("Save a message: the node packs it, the desktop downloads the .byte file", async () => {
  const { BF, calls, clicks, toasts } = load(async (p) => (p === "/offline/pack" ? { data: B64, bytes: FILE.length, name: "byte-message-to-B-abc.byte", kind: "message", to: "B" } : null));
  const r = await BF.saveMessage("ab".repeat(32), "  hello  ");
  assert.ok(r);
  assert.strictEqual(JSON.stringify(calls[0]), JSON.stringify(["/offline/pack", { kind: "message", to: "ab".repeat(32), text: "hello" }]));
  assert.strictEqual(clicks.length, 1);
  assert.strictEqual(clicks[0].download, "byte-message-to-B-abc.byte");
  assert.ok(/saved as byte-message-to-B-abc\.byte/.test(toasts[0]), toasts[0]);
  assert.strictEqual(await BF.saveMessage("x", "   "), null);
  assert.strictEqual(toasts[1], "Write a message first");
});

test("Android: no downloads in the WebView, the file goes out as text through the share menu", async () => {
  const { BF, shared, clicks, toasts } = load(async () => ({ data: B64, name: "f.byte", kind: "message", to: "B" }), { android: true });
  await BF.saveMessage("x", "hi");
  assert.deepStrictEqual(shared, ["byte-file:" + B64]);
  assert.strictEqual(clicks.length, 0);
  assert.ok(/choose where to keep the file/.test(toasts[0]), toasts[0]);
});

test("Send BYTE › Save to a file: confirmed like a send, amount as digits, a gift like the sheet's sends, a receipt in the chat", async () => {
  const { ctx, BF, calls } = load(async () => ({ data: B64, id: "e1", name: "p.byte", kind: "payment", to: "B" }));
  let closed = 0;
  await BF.savePayment({ name: "B", node: "cd".repeat(32) }, "250000000", () => closed++);
  assert.strictEqual(JSON.stringify(calls[0]), JSON.stringify(["/offline/pack", { kind: "payment", to: "cd".repeat(32), amount: "250000000", gift: true }]));
  assert.strictEqual(closed, 1);
  const m = ctx.S.chats["cd".repeat(32)].messages[0];
  assert.strictEqual(m.state, "offline");
  assert.strictEqual(m.amount, "250000000");
  const n = load(async () => ({ data: B64 }), { noFinger: true });
  await n.BF.savePayment({ name: "B", node: "cd".repeat(32) }, "5");
  assert.strictEqual(n.calls.length, 0, "not confirmed: nothing packed");
  assert.strictEqual(n.toasts[0], "Not confirmed");
});

test("Open a BYTE file: the node's answer is the toast; an error too; not a file never reaches the node", async () => {
  const answers = [{ kind: "payment", line: "Payment of 2.50 BYTE received from @a · it becomes final when you are online", result: { state: "offline" } },
    { error: "This BYTE file was changed or damaged: it cannot be opened" }];
  const { BF, calls, toasts } = load(async () => answers.shift());
  await BF.openFiles([{ name: "p.byte", arrayBuffer: async () => FILE }, { name: "bad.byte", arrayBuffer: async () => FILE }, { name: "notes.txt", arrayBuffer: async () => Buffer.from("shopping list") }]);
  assert.strictEqual(calls.filter((c) => c[0] === "/offline/unpack").length, 2);
  assert.strictEqual(JSON.stringify(calls[0]), JSON.stringify(["/offline/unpack", { data: B64 }]));
  assert.strictEqual(toasts[0], "Payment of 2.50 BYTE received from @a · it becomes final when you are online");
  assert.strictEqual(toasts[1], "This BYTE file was changed or damaged: it cannot be opened");
  assert.strictEqual(toasts[2], "notes.txt: this is not a BYTE file");
});

test("the Settings card offers «Open a BYTE file» and «Paste instead»", () => {
  const { BF } = load(async () => null);
  const h = BF.card();
  assert.ok(h.includes("Open a BYTE file") && h.includes('type="file"') && h.includes("Paste instead") && h.includes("USB stick"), h);
  BF.results = [{ kind: "message", line: "Message from B added to your chat" }, { kind: "payment", line: "Payment of 1.00 BYTE received from B · it becomes final when you are online", result: { state: "offline" } }];
  const h2 = BF.card();
  assert.ok(h2.includes("Message from B added to your chat") && h2.includes("becomes final when you are online"), h2);
  assert.strictEqual(BF.iconOf(BF.results[1]), "clock", "an offline payment is never shown with the shield");
  assert.strictEqual(BF.iconOf({ kind: "payment", result: { state: "secure" } }), "shield");
});

Promise.all(later).then(() => { if (failures) { console.log(`${failures} FAILED`); process.exit(1); } console.log("all ok"); });
