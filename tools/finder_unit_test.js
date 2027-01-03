// The search's empty state when the node answers with an error (in-depth review area 4, 1.1.2027). Usage: node tools/finder_unit_test.js
// Before: every error from the node read «Search is not available · The BYTE node on this device is not running yet»
// (Android: «No BYTE device in reach») while the node ran and a relay could not pay the way to the internet.
const assert = require("assert"), vm = require("vm"), fs = require("fs"), path = require("path");
let failures = 0;
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { console.log("FAILED", n, e.message); failures++; } };

function load(host) {
  const ctx = {
    console, setTimeout, clearTimeout, JSON, Math, String, Set, Map, Promise, Date, Object, Array, Number, Error, RegExp, Uint8Array, URL,
    I: {}, PAGES: {}, AFTER: {}, TITLES: {}, NAV: [], S: { page: "finder", settings: {}, mesh: { name: "PC", links: [{ name: "A" }] } },
    ic: (n) => `[${n}]`, esc: (x) => String(x), toast() {}, draw() {}, go() {}, save() {}, header: () => "", goBack() {}, browseOpen() {},
    meshRaw: async () => null, loadPage() {}, sanitize: (x) => x, Mesh: {}, MeshNode: {}, SH: { size: (n) => n + " B" }, SHW: {},
    Core: { hostKind: () => host, nodeState: () => ({ state: "running" }), diag() {} },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    document: { querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, createElement: () => ({ style: {} }) },
    fmtAmount: (x) => x + " BYTE", gatewayOf: () => null,
  };
  ctx.$ = () => null; ctx.window = ctx; ctx.addEventListener = () => {};
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, "../ui/finder.js"), "utf8"), ctx);
  return ctx.FD;
}

const RELAY = "Relay BYTE-PearlF9 cannot pay this page forward (it holds 146.49 BYTE, 98602.56 BYTE needed)";
for (const host of ["desktop", "android"]) {
  test(`${host}: a relay that cannot pay reads as «Internet search is not possible right now», never «node not running»`, () => {
    const FD = load(host);
    FD.q = "node.js"; FD.res = null; FD.error = RELAY;
    const h = FD.empty();
    assert.ok(/Internet search is not possible right now/.test(h), h);
    assert.ok(/Nobody nearby can pay the way to the internet/.test(h), h);
    assert.ok(!/not running|No BYTE device in reach/.test(h), h);
    assert.ok(/fd-retry/.test(h), "Try again stays");
  });
}
test("no answer from the node («node») keeps the old text about the node", () => {
  const FD = load("desktop");
  FD.q = "x"; FD.res = null; FD.error = "node";
  assert.ok(/Search is not available/.test(FD.empty()));
});
test("an unknown error shows its cleaned text under «The search did not work»", () => {
  const FD = load("desktop");
  FD.q = "x"; FD.res = null; FD.error = "<urlopen error [Errno 11001] getaddrinfo failed>";
  const h = FD.empty();
  assert.ok(/The search did not work/.test(h), h);
  assert.ok(/getaddrinfo failed/.test(h) && !/Errno/.test(h), h);
});
test("too few relays", () => {
  const FD = load("desktop");
  FD.q = "x"; FD.res = null; FD.error = "only 1 relays reachable";
  assert.ok(/Too few devices in reach/.test(FD.empty()));
});
console.log(failures ? `${failures} FAILED` : "ALL OK");
process.exit(failures ? 1 : 0);
