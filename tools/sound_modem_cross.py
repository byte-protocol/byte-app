"""Cross check: the app sound modem (ui/sound-modem.js) and the desktop sound modem (byte-routes routes/phone acoustics.py)
understand each other, in every quick-choice band, both directions. Only files, never plays or records.
Run: python tools/sound_modem_cross.py [path to byte-routes]   (needs numpy, scipy and node)
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np
from scipy.io import wavfile

HERE = Path(__file__).resolve().parent
sys.path.insert(0, sys.argv[1] if len(sys.argv) > 1 else str(HERE.parents[1] / "byte-routes"))
if not (Path(sys.path[0]) / "routes").exists():
    sys.path[0] = r"C:\Users\user\projekte\byte-routes"
from routes.phone import acoustics  # noqa: E402

BEACON = bytes([66, 89, 84, 0]) + bytes.fromhex("5967e1cd3d179e99") + bytes([192, 168, 137, 1])


def node(*args) -> str:
    return subprocess.run(["node", str(HERE / "sound_modem_test.js"), *args], capture_output=True, text=True, check=True).stdout


def main() -> int:
    bad = 0
    tmp = Path(tempfile.mkdtemp(prefix="byte-sound-"))
    for band in ("u19", "u17", "u13", "high"):
        # desktop -> app
        x = acoustics.encode(BEACON, band, "robust", 0.5)
        f = tmp / f"desktop_{band}.wav"
        wavfile.write(str(f), acoustics.RATE_A, (np.concatenate([np.zeros(24000), x, np.zeros(24000)]) * 32767).astype(np.int16))
        got = json.loads(node("decode", str(f)))
        ok1 = any(r["band"] == band and r["data"] == BEACON.hex() for r in got)
        # app -> desktop
        g = tmp / f"app_{band}.wav"
        node("encode", band, BEACON.hex(), str(g))
        rate, d = wavfile.read(str(g))
        try:
            ok2 = acoustics.decode(d.astype(float) / 32768, band, "robust") == BEACON
        except Exception as e:  # noqa: BLE001
            ok2 = False
            print("  desktop decoder:", e)
        bad += (not ok1) + (not ok2)
        print(f"{band:5} desktop->app {'ok' if ok1 else 'FAIL'}   app->desktop {'ok' if ok2 else 'FAIL'}")
    print("all ok" if not bad else f"{bad} failed")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
