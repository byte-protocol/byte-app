// Test of the telephony cost protection: node tools/phone_test.js
const { phoneAllowed } = require("../ui/phone.js");
const home = { mode: "home", countries: [] };
const eu = { mode: "countries", countries: ["DE", "AT", "FR", "IT"] };
const cases = [
  ["415 555 0123", home, true, "Home landline"],
  ["+1 415 555 0123", home, true, "Home mobile written internationally"],
  ["001 415 555 0123", home, true, "Home with 00"],
  ["+49 30 1234567", home, false, "Germany without permission"],
  ["+49 30 1234567", eu, true, "Germany ticked"],
  ["+57 1 2345678", eu, false, "Colombia not ticked"],
  ["900 123 4567", home, false, "Premium 900"],
  ["976 123 4567", eu, false, "Premium 976"],
  ["+41 906 123 456", home, false, "Premium CH written internationally"],
  ["+49 900 1234567", eu, false, "Premium DE despite permission"],
  ["+49 137 1234567", eu, false, "Televoting DE"],
  ["911", home, false, "Emergency short number"],
  ["+882 1234567", eu, false, "Satellite/unknown"],
  ["+43 1 2345678", eu, true, "Austria ticked"],
];
let failures = 0;
for (const [nr, s, expected, text] of cases) {
  const r = phoneAllowed(nr, s, "US");
  const ok = r.ok === expected;
  if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${text.padEnd(38)} ${nr.padEnd(18)} -> ${r.ok ? "allowed" : "blocked (" + r.reason + ")"}`);
}
// No factory home country (owner 15.12. 21:19): without the user's pick nothing is allowed; any country works as home
for (const [nr, home, expected, text] of [["+1 415 555 0123", null, false, "No home country chosen"], ["0 415 555 0123", undefined, false, "No home, national"],
  ["+41 79 123 45 67", "CH", true, "Home Switzerland"], ["0791234567", "CH", true, "Home Switzerland, national"], ["+1 415 555 0123", "CH", false, "Home Switzerland, USA"],
  ["+91 98765 43210", "IN", true, "Home India"], ["+49 30 1234567", "IN", false, "Home India, Germany"]]) {
  const r = phoneAllowed(nr, { mode: "home", countries: [] }, home);
  const ok = r.ok === expected; if (!ok) failures++;
  console.log(`${ok ? "ok  " : "FAIL"} ${text.padEnd(38)} ${nr.padEnd(18)} -> ${r.ok ? "allowed" : "blocked (" + r.reason + ")"}`);
}
console.log(failures ? `${failures} failures` : `all ${cases.length} cases correct`);
process.exit(failures ? 1 : 0);
