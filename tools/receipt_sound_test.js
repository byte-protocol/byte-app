// Test of the receipt sound (Goertzel, green/red): node tools/receipt_sound_test.js   (plays nothing)
global.S = { settings: {} };
const { RS_OPTIONS, rsTestOk, rsTestTone } = require("../ui/receipt-sound.js");
let failures = 0; const check = (n, c) => { console.log((c ? "OK   " : "FAIL ") + n); if (!c) failures++; };
check("4 options, ultrasound is the default", RS_OPTIONS.length === 4 && RS_OPTIONS[0].standard);
let seed = 1; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5; };
for (const hz of [12000, 16000, 18300, 19700]) {
  const tone = rsTestTone(hz, 0.2).slice(0, 8192);
  const withNoise = tone.map((v) => v + 0.05 * rnd());
  check(`tone ${hz} Hz with noise: green`, rsTestOk(withNoise, hz).ok);
  check(`noise only ${hz} Hz: red`, !rsTestOk(Float32Array.from({ length: 8192 }, () => 0.05 * rnd()), hz).ok);
  check(`silence ${hz} Hz: red`, !rsTestOk(new Float32Array(8192), hz).ok);
}
check("wrong pitch (tone 16000, test 19000): red", !rsTestOk(rsTestTone(16000, 0.2).slice(0, 8192), 19000).ok);
process.exit(failures ? 1 : 0);
