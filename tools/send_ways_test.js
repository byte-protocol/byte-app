// Send like Twint (owner 1.1.2027 15:43, task 0b79): BYTE go to a @name without a contact. Loads ui/nick.js and ui/mychat.js
// in a sandbox (every other global is a quiet stub) and checks the hit rows, the code texts and the Send page.
// Usage: node tools/send_ways_test.js
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const noop = () => "";
const base = {
  console, window: {}, document: { querySelectorAll: () => [], querySelector: () => null, getElementById: () => null, addEventListener: noop, body: { appendChild: noop } },
  localStorage: { getItem: () => null, setItem: noop }, setTimeout: () => 0, clearTimeout: noop, setInterval: () => 0, clearInterval: noop,
  I: {}, TITLES: {}, PAGES: { addcontact: () => "<p>add</p>", send: () => "<p>old send</p>", cprofile: () => "", myprofile: () => "" }, AFTER: {},
  S: { page: "send", state: { balance: 0 }, opt: {} }, E: { name: "BYTE", per: 100 },
  ic: (n) => `<i data-ic="${n}"></i>`, esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"),
  $: () => null, toast: noop, go: noop, draw: noop, meshRaw: async () => ({}), fmtAmount: (x) => String(x), fmtShort: (x) => String(x), fmt: (x) => String(x),
  CT: { s: { contacts: [] }, others: (x) => x, avatar: () => "<i>av</i>", offline: () => "<p>offline</p>", find: () => null, load: async () => {}, act: async () => {} },
  Profiles: { active: () => ({ name: "Me", kind: "device" }) }, SendByte: { open: noop },
};
base.window = base;   // window.NK = NK and friends land on the same object
// every other free name the files use (Hub, FR, WA, qrSvg …) is a quiet stub: a `with` over a Proxy catches what neither the
// sandbox nor the language has
// the stub answers every property and every call with itself (Chat.send.bind(Chat), WA.on(...), Hub.list(...).map(...))
const ANY = new Proxy(function () {}, { get: (t, k) => (k === Symbol.toPrimitive ? () => "" : typeof k === "symbol" || k === "then" ? undefined : ANY), apply: () => ANY, construct: () => ANY });
// Symbol.unscopables must answer undefined, else `with` treats every name as unscopable
base.__stubs = new Proxy({}, { has: (t, k) => typeof k === "string" && !(k in base) && !(k in globalThis), get: (t, k) => (typeof k === "symbol" ? undefined : ANY) });
vm.createContext(base);
const NL = String.fromCharCode(10);
const load = (f) => vm.runInContext("with (__stubs) {" + NL + fs.readFileSync(path.join(__dirname, "..", "ui", f), "utf8") + NL + "}", base, { filename: f });
load("nick.js");
load("mychat.js");
const NK = base.NK, PAGES = base.PAGES;
let bad = 0;
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { bad++; console.log("FAILED", n, e.message); } };
const row = (h) => NK.hitRow(Object.assign({ name: "@lea", label: "lea", wallet: "abcdef0123", device: "dev1", online: ["dev1"], contact: "", mine: false }, h));

test("a stranger's hit has Add and Send (no contact needed to send)", () => {
  const r = row({});
  assert.ok(/data-nk-add="@lea"/.test(r), r); assert.ok(/data-nk-send="@lea"/.test(r) && /data-nk-node="dev1"/.test(r), r);
  assert.ok(/Online/.test(r), r);
});
test("a contact's hit: Send, no Add", () => { const r = row({ contact: "accepted" }); assert.ok(!/data-nk-add/.test(r) && /data-nk-send/.test(r) && /Already a contact/.test(r), r); });
test("the own device says «Your own device», not «Already a contact»", () => {
  const r = row({ contact: "own" }); assert.ok(/Your own device/.test(r) && !/Already a contact/.test(r) && /data-nk-send/.test(r) && !/data-nk-add/.test(r), r);
});
test("a blocked person: neither Add nor Send", () => { const r = row({ contact: "blocked" }); assert.ok(/Blocked/.test(r) && !/data-nk-send/.test(r) && !/data-nk-add/.test(r), r); });
test("myself: no buttons", () => { const r = row({ mine: true }); assert.ok(/That is you/.test(r) && !/data-nk-send/.test(r) && !/data-nk-add/.test(r), r); });
test("a name without a known device: Add, but nothing to send to yet", () => { const r = row({ device: null, online: [] }); assert.ok(/data-nk-add/.test(r) && !/data-nk-send/.test(r) && /Not in reach/.test(r), r); });
test("the code carries only the name", () => {
  assert.strictEqual(NK.payCode("@Fox681737"), "byte://pay/@fox681737");
  assert.strictEqual(NK.fromCode("byte://pay/@fox681737"), "@fox681737");
  assert.strictEqual(NK.fromCode(" byte://pay/Fox681737 "), "@fox681737");
  assert.strictEqual(NK.fromCode("@hanspeter"), "@hanspeter");
  assert.strictEqual(NK.fromCode("byte-contact:1:abc:127.0.0.1:secret"), null);
  assert.strictEqual(NK.fromCode("https://example.com"), null);
  assert.strictEqual(NK.fromCode(""), null);
});
test("Send page: @name field, Find, Scan, a sentence, the contacts below, no «Who?»", () => {
  base.CT.s = { contacts: [{ id: "c1", name: "Anna", online: true }, { id: "c2", name: "Ultrabook Air", own: true }] };
  const h = PAGES.send();
  assert.ok(/id="nk-q"/.test(h) && /data-nk-search/.test(h) && /data-nk-scan/.test(h), h);
  assert.ok(/No contact needed to send/.test(h), h);
  assert.ok(/<h2>Contacts<\/h2>/.test(h) && /data-sb-contact="c1"/.test(h) && /data-sb-contact="c2"/.test(h) && /own device/.test(h), h);
  assert.ok(!/Who\?/.test(h) && !/only to contacts/.test(h) && !/Send to a contact/.test(h), h);
});
test("Send page without contacts: the name is the way, not a dead end", () => {
  base.CT.s = { contacts: [] };
  const h = PAGES.send();
  assert.ok(/No contacts yet/.test(h) && /Type a @name above or scan a code/.test(h) && /id="nk-q"/.test(h), h);
});
test("Send page shows the hits of the name search", () => {
  NK.hits = [{ name: "@lea", label: "lea", wallet: "abcdef0123", device: "dev1", online: ["dev1"], contact: "", mine: false }];
  const h = PAGES.send();
  assert.ok(/nk-hit/.test(h) && /data-nk-send="@lea"/.test(h), h);
  NK.hits = null;
});
test("Send page while the node is away: the contacts' offline card", () => { base.CT.s = { offline: true }; assert.strictEqual(PAGES.send(), "<p>offline</p>"); base.CT.s = { contacts: [] }; });
// the five-tab order (variant A, 1.1.2027 18:35): ui/draft-flows.js draws Send as three ways over main's @name search
load("draft-flows.js");
test("five tabs · Send: Scan QR · @name · Contact, the @name way open first with main's field and hits", () => {
  base.CT.s = { contacts: [{ id: "c1", name: "Anna", online: true }, { id: "c2", name: "Ultrabook Air", own: true }] };
  NK.hits = [{ name: "@lea", label: "lea", wallet: "abcdef0123", device: "dev1", online: ["dev1"], contact: "", mine: false }];
  const h = PAGES.send();
  assert.ok(/data-df-way="scan"/.test(h) && /data-df-way="name"/.test(h) && /data-df-way="contact"/.test(h), h);
  assert.ok(/id="nk-q"/.test(h) && /data-nk-search/.test(h) && /No contact needed/.test(h), h);
  assert.ok(/data-nk-send="@lea"/.test(h), "main's hit row with Send");
  assert.ok(/To my other device/.test(h) && /data-sb-contact="c2"/.test(h) && !/data-sb-contact="c1"/.test(h), "own device apart, contacts behind their tile");
  assert.ok(!/add as a contact first/i.test(h), h);
  NK.hits = null;
});
test("five tabs · Send › Scan QR uses main's camera button (NK.wireSearch wires data-nk-scan)", () => {
  base.window.DF.mode = "scan";
  const h = PAGES.send();
  assert.ok(/data-nk-scan/.test(h) && /payment request/.test(h), h);
  base.window.DF.mode = "contact";
  const c = PAGES.send();
  assert.ok(/data-sb-contact="c1"/.test(c) && /data-go="addcontact"/.test(c), c);
  base.window.DF.mode = "name";
});
test("five tabs · Receive: the QR carries main's byte://pay/@name code", () => {
  assert.strictEqual(base.window.DF.qrText("fox681737"), "byte://pay/@fox681737");
  assert.strictEqual(NK.fromCode(base.window.DF.qrText("fox681737")), "@fox681737");
});
console.log(bad ? `${bad} failed` : "send ways ok"); process.exit(bad ? 1 : 0);
