// BYTE app · sound search decoder in a worker: the modem (sound-modem.js) decodes the last seconds of microphone audio here,
// off the interface thread. Before 12.12.2026 smDecode ran on the main thread every 3 s and blocked it for up to 6 s on a
// phone (Phone C 9A: 77 % of the thread, every tap waited). Message in: {id, x: Float32Array, bands, ultra: bool};
// message out: {id, frames: [...smDecode], ultra?: bool}.
"use strict";
importScripts("sound-tables.js", "sound-modem.js");
onmessage = (e) => {
  const { id, x, bands, ultra } = e.data;
  const out = { id, frames: [] };
  try {
    out.frames = smDecode(x, bands, undefined, true);
    if (ultra) out.ultra = smHearsUltrasound(x.subarray(x.length - 4096));
  } catch (err) { out.error = String(err && err.message || err); }
  postMessage(out);
};
