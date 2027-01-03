// The send sheet's words when fewer relays reach the recipient than set (owner 1.1.2027 15:00, task c716: «only 2 relays»
// while the PC counted 8 devices). Loads ui/privacy.js in a sandbox. Usage: node tools/privacy_text_test.js
const assert = require("assert"), fs = require("fs"), path = require("path"), vm = require("vm");
const box = { window: {}, console };
vm.createContext(box);
vm.runInContext(fs.readFileSync(path.join(__dirname, "..", "ui", "privacy.js"), "utf8") + "\nwindow.PV = PV;", box);
const PV = box.window.PV;
let bad = 0;
const test = (n, f) => { try { f(); console.log("ok  ", n); } catch (e) { bad++; console.log("FAILED", n, e.message); } };
// the PC's node 1.1.2027 14:59 to the Ultrabook: too_few, 6 relays match, 2 in a row possible, set 3
const pc = { fallback: "too_few", set: 3, eligible: 6, possible: { relays: 2, level: { color: "yellow", relays: 2 } }, short: "Only 2 of 3 relays reachable right now." };
test("title names the numbers, not «reachable»", () => assert.strictEqual(PV.fewText(pc, "Ultrabook Air").title, "2 of 3 relays possible right now"));
test("why says what a relay is and why not more", () => {
  const w = PV.fewText(pc, "Ultrabook Air").why;
  assert.ok(/devices your payment hides behind/.test(w), w);
  assert.ok(/6 devices are able to relay, but only 2 of them are linked one after the other up to Ultrabook Air/.test(w), w);
  assert.ok(/you set 3 relays/.test(w) && /only for this payment/.test(w), w);
});
test("no relay possible: direct only", () => {
  const t = PV.fewText({ fallback: "too_few", set: 3, eligible: 1, options: [{ relays: 0, level: { color: "red" } }] }, "Lea");
  assert.strictEqual(t.title, "No relay possible right now, only direct");
});
test("nothing reaches", () => assert.strictEqual(PV.fewText({ fallback: "too_few", set: 3 }, "Lea").title, "No way to Lea right now"));
test("without a name and without eligible", () => {
  const w = PV.fewText({ fallback: "too_few", set: 2, possible: { relays: 1 } }).why;
  assert.ok(/only 1 relaying device is linked one after the other up to the recipient/.test(w), w);
});
console.log(bad ? `${bad} failed` : "privacy text ok"); process.exit(bad ? 1 : 0);
