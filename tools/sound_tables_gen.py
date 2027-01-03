"""Regenerate ui/sound-tables.js: keeps the sync tones, writes the interleaving permutation for every payload length in LENGTHS.
The permutation is byte-routes routes/phone/fec.py permutation(n) = numpy default_rng(0xB17E + n).permutation(n), n = coded bits
of one frame (2 * (8 * (4 + len + 4) + 6)), so the desktop modem reads and writes the same frames.
16 bytes = the sound search beacon, 64 bytes = the frames of «Send by sound» (ui/soundlink.js). Run: python tools/sound_tables_gen.py
"""
import json
import re
from pathlib import Path

import numpy as np

LENGTHS = (16, 64)
F = Path(__file__).resolve().parents[1] / "ui" / "sound-tables.js"

src = F.read_text(encoding="utf-8")
m = re.search(r"const SOUND_TABLES = (\{.*?\});\n", src, re.S)
t = json.loads(re.sub(r"(\b(?:pre|post|perm)\b):", r'"\1":', m.group(1)))
perm = {}
for n in LENGTHS:
    bits = 2 * (8 * (4 + n + 4) + 6)
    perm[str(n)] = np.random.default_rng(0xB17E + bits).permutation(bits).tolist()
    if str(n) in t["perm"]:
        assert t["perm"][str(n)] == perm[str(n)], f"table {n} differs from numpy"
body = "{ pre: %s, post: %s, perm: %s }" % (json.dumps(t["pre"]), json.dumps(t["post"]), json.dumps(perm, separators=(",", ":")))
F.write_text(src[:m.start(1)] + body + src[m.end(1):], encoding="utf-8")
print("written", F, "lengths", LENGTHS)
