// Test of the contact discovery with test numbers (no real numbers, no real SMS). Usage: node tools/numbers_test.js
const assert = require("assert");
const { NrCore, NrService } = require("../ui/numbers.js");
const test = async (n, f) => { try { await f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); process.exitCode = 1; } };

// Three devices in the same network; letters go directly from service to service
function mesh(def) {
  const devices = {};
  for (const [adr, d] of Object.entries(def)) {
    const g = { adr, contacts: {}, hits: [], sent: [] };
    g.service = new NrService({
      home: "US", name: d.name,
      nearby: async () => Object.keys(def).filter((a) => a !== adr).map((a) => ({ adr: a })),
      send: async (to, m) => { g.sent.push([to, m]); await devices[to].service.incoming({ from: adr, m: JSON.parse(JSON.stringify(m)) }); return { delivered: true }; },
      createContact: (a, name) => { g.contacts[a] = name; },
      hit: (b) => g.hits.push(b.name),
    });
    devices[adr] = g;
  }
  return devices;
}

(async () => {
  await test("Numbers are normalized", () => {
    assert.strictEqual(NrCore.e164("415 555 0101", "US"), "+14155550101");
    assert.strictEqual(NrCore.e164("001 415 555 0101", "US"), "+14155550101");
    assert.strictEqual(NrCore.e164("+49 170 5550102", "US"), "+491705550102");
    assert.strictEqual(NrCore.e164("112", "US"), null);
  });
  await test("Mark is stable, different and not plain text", async () => {
    const a = await NrCore.mark("+14155550101"), b = await NrCore.mark("+14155550101"), c = await NrCore.mark("+14155550102");
    assert.strictEqual(a, b); assert.notStrictEqual(a, c); assert.ok(!a.includes("4155550101")); assert.strictEqual(a.length, 64);
  });
  await test("Mutual numbers: PC finds Phone D and connects automatically", async () => {
    const g = mesh({ pc: { name: "PC" }, phone_d: { name: "Phone D" }, mac: { name: "Ultrabook" } });
    await g.pc.service.optIn("415 555 0101"); await g.phone_d.service.optIn("415 555 0102");
    await g.pc.service.loadBook([{ name: "Phone D-Test", number: "415 555 0102" }, { name: "Nobody", number: "415 555 0999" }]);
    await g.phone_d.service.loadBook([{ name: "PC-Test", number: "415 555 0101" }]);
    await g.pc.service.reconcile();
    const b = g.pc.service.z.book; assert.strictEqual(b[0].status, "byte"); assert.strictEqual(b[0].adr, "phone_d"); assert.strictEqual(b[1].status, "open");
    assert.strictEqual(g.pc.contacts.phone_d, "Phone D"); assert.strictEqual(g.phone_d.contacts.pc, "PC");
    assert.deepStrictEqual(g.mac.hits, []); assert.deepStrictEqual(g.mac.contacts, {});
  });
  await test("One-sided: the other side has to accept", async () => {
    const g = mesh({ pc: { name: "PC" }, phone_d: { name: "Phone D" } });
    await g.pc.service.optIn("415 555 0101"); await g.phone_d.service.optIn("415 555 0102");
    await g.pc.service.loadBook([{ name: "Phone D-Test", number: "415 555 0102" }]);
    await g.pc.service.reconcile();
    assert.deepStrictEqual(g.pc.contacts, {}); assert.strictEqual(g.phone_d.service.z.requests.length, 1);
    await g.phone_d.service.accept("pc"); assert.strictEqual(g.phone_d.contacts.pc, "PC"); assert.strictEqual(g.pc.contacts.phone_d, "Phone D");
  });
  await test("Without opt-in the device never answers and never asks", async () => {
    const g = mesh({ pc: { name: "PC" }, phone_d: { name: "Phone D" } });
    await g.phone_d.service.optIn("415 555 0102");
    await g.pc.service.loadBook([{ name: "N", number: "415 555 0102" }]);
    assert.strictEqual(await g.pc.service.reconcile(), 0); assert.strictEqual(g.pc.sent.length, 0);
    await g.pc.service.optIn("415 555 0101"); g.phone_d.service.optOut();
    await g.pc.service.reconcile(); assert.strictEqual(g.pc.service.z.book[0].status, "open"); assert.strictEqual(g.phone_d.sent.length, 0);
  });
  await test("No number and no mark on the wire", async () => {
    const g = mesh({ pc: { name: "PC" }, phone_d: { name: "Phone D" } });
    await g.pc.service.optIn("415 555 0101"); await g.phone_d.service.optIn("415 555 0102");
    await g.pc.service.loadBook([{ name: "N", number: "415 555 0102" }]); await g.pc.service.reconcile();
    const all = JSON.stringify([...g.pc.sent, ...g.phone_d.sent]);
    for (const n of ["4155550101", "4155550102", g.pc.service.z.mine, g.phone_d.service.z.mine, g.pc.service.z.book[0].mark]) assert.ok(!all.includes(n), "Leak: " + n);
    assert.ok(g.pc.sent[0][1].buckets.every((e) => e.length === 3));
  });
  await test("Rate limit: at most 8 questions per minute", async () => {
    const g = mesh({ pc: { name: "PC" }, phone_d: { name: "Phone D" } });
    await g.phone_d.service.optIn("415 555 0102");
    const e = NrCore.bucket(g.phone_d.service.z.mine); let answers = 0;
    for (let i = 0; i < 12; i++) { const before = g.phone_d.sent.length; await g.phone_d.service.incoming({ from: "pc", m: { type: "nr-question", nonce: "n" + i, buckets: [e] } }); if (g.phone_d.sent.length > before) answers++; }
    assert.strictEqual(answers, 8);
  });
  await test("Too many buckets or wrong types are ignored", async () => {
    const g = mesh({ pc: { name: "PC" }, phone_d: { name: "Phone D" } }); await g.phone_d.service.optIn("415 555 0102");
    await g.phone_d.service.incoming({ from: "pc", m: { type: "nr-question", nonce: "x", buckets: Array(100).fill("000") } });
    await g.phone_d.service.incoming({ from: "pc", m: { type: "nr-question", nonce: 5, buckets: ["000"] } });
    assert.strictEqual(g.phone_d.sent.length, 0);
    assert.strictEqual(await g.phone_d.service.incoming({ from: "pc", m: { text: "hello" } }), false);
  });
  await test("Invitation: only after confirmation, cost protection applies, dry run sends nothing", async () => {
    const g = mesh({ pc: { name: "PC" } }); const d = g.pc.service;
    await d.loadBook([{ name: "Test", number: "415 555 0103" }, { name: "Special", number: "900 123 4567" }, { name: "Abroad", number: "+49 30 1234567" }]);
    let sent = []; const sms = async (n, t, dryRun) => { if (!dryRun) sent.push([n, t]); return { ok: true }; };
    const settings = { mode: "home", countries: [] };
    assert.strictEqual((await d.invite(d.z.book[0], sms, settings)).needs, "confirmation"); assert.strictEqual(sent.length, 0);
    d.allowSms();
    assert.strictEqual((await d.invite(d.z.book[1], sms, settings)).ok, false);
    assert.strictEqual((await d.invite(d.z.book[2], sms, settings)).ok, false);
    assert.strictEqual((await d.invite(d.z.book[0], sms, settings, true)).ok, true); assert.strictEqual(sent.length, 0);
    assert.strictEqual((await d.invite(d.z.book[0], sms, settings)).ok, true);
    assert.strictEqual(sent.length, 1); assert.ok(sent[0][1].startsWith("Someone tried to reach you through BYTE")); assert.strictEqual(d.z.book[0].status, "invited");
  });
})();
