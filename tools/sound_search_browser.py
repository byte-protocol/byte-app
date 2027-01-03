"""End-to-end test of the running sound search (ui/sound-search.js) in a real browser engine, without a real microphone or speaker:
Chromium headless and muted gets a fake microphone that plays a file in which a desktop node (byte-routes acoustics.py) calls in
band u17. Expected: the app hears the call, reports the device to the node as way "sound", answers once in u17 and agrees on u17.
Run: python tools/sound_search_browser.py [out.json]   (needs playwright with Chromium, numpy, scipy)
"""
import json
import sys
import tempfile
import time
from pathlib import Path

import numpy as np
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
UI = HERE.parent / "ui"
for p in (HERE.parents[1] / "byte-routes", Path(r"C:\Users\user\projekte\byte-routes")):
    if (p / "routes").exists():
        sys.path.insert(0, str(p))
        break
from routes.phone import acoustics  # noqa: E402
from playwright.sync_api import sync_playwright  # noqa: E402

PEER = "a1b2c3d4e5f60718"
BEACON = bytes([66, 89, 84, 0]) + bytes.fromhex(PEER) + bytes([10, 0, 0, 7])

PAGE = """<!doctype html><meta charset="utf-8"><body><script>
const S = { settings: {} }; function save() {}
const REPORTS = [], PLAYED = [];
async function meshRaw(path, data) { if (path === "/nearby/report") REPORTS.push(data); return path === "/status" ? { id: "ffee00112233", links: [] } : {}; }
const NB = { allowedWays: () => ["sound", "wifi"] };
</script>%s<script>
const orig = SoundSearch.play.bind(SoundSearch);
SoundSearch.play = (bytes, band, level) => { PLAYED.push({ answer: !!(bytes[3] & 1), band, level: +level.toFixed(2) }); orig(bytes, band, level); };
</script></body>"""


def main() -> int:
    tmp = Path(tempfile.mkdtemp(prefix="byte-soundsearch-"))
    call = acoustics.encode(BEACON, "u17", "robust", 0.5)
    gap = np.zeros(int(1.5 * acoustics.RATE_A))
    wav = tmp / "peer_calls_u17.wav"
    wavfile.write(str(wav), acoustics.RATE_A, (np.concatenate([gap, call, gap, call, gap]) * 32767).astype(np.int16))
    scripts = "".join(f'<script src="{(UI / n).as_uri()}"></script>' for n in ("sound-tables.js", "sound-modem.js", "sound-search.js"))
    page_file = tmp / "harness.html"
    page_file.write_text(PAGE % scripts, encoding="utf-8")
    with sync_playwright() as pw:
        b = pw.chromium.launch(headless=True, args=["--mute-audio", "--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
                                                   f"--use-file-for-fake-audio-capture={wav}", "--allow-file-access-from-files",
                                                   "--autoplay-policy=no-user-gesture-required"])
        pg = b.new_page()
        pg.goto(page_file.as_uri())
        t0, st = time.time(), {}
        while time.time() - t0 < 40:
            time.sleep(2)
            st = pg.evaluate("({status: SoundSearch.status(), reports: REPORTS.slice(-1), played: PLAYED})")
            if any(h["key"] == PEER for h in st["status"]["heard"]) and any(p["answer"] for p in st["played"]):
                break
        b.close()
    s = st.get("status", {})
    heard = [h for h in s.get("heard", []) if h["key"] == PEER]
    found = [f for r in st.get("reports", []) for f in r.get("found", []) if f["id"] == PEER]
    checks = {
        "heard the desktop call in u17": bool(heard) and heard[0]["band"] == "u17",
        "reported to the node as way sound": bool(found) and found[0].get("host") == "10.0.0.7",
        "answered once in u17": any(p["answer"] and p["band"] == "u17" for p in st.get("played", [])),
        "agreed band u17": s.get("agreed", {}).get(PEER) == "u17",
    }
    out = {"seconds": round(time.time() - t0, 1), "checks": checks, "status": s, "played": st.get("played"), "report": st.get("reports")}
    print(json.dumps(out, indent=1))
    if len(sys.argv) > 1:
        Path(sys.argv[1]).write_text(json.dumps(out, indent=1), encoding="utf-8")
    return 0 if all(checks.values()) else 1


if __name__ == "__main__":
    sys.exit(main())
