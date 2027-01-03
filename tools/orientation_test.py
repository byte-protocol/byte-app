"""Phones stay upright, tablets rotate (task 7301, owner 30.12.2026). Offline source check of MainActivity and the manifest.
Usage: python tools/orientation_test.py [OUT_DIR]   (OUT_DIR is ignored; run_app_tests.py passes it)
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
ACT = (ROOT / "platforms/android/src/org/bytenet/app/MainActivity.java").read_text(encoding="utf-8")
MAN = (ROOT / "platforms/android/AndroidManifest.xml").read_text(encoding="utf-8")


def main() -> int:
    bad = []
    if not re.search(r"smallestScreenWidthDp\s*<\s*PHONE_MAX_DP", ACT):
        bad.append("MainActivity does not test smallestScreenWidthDp < PHONE_MAX_DP")
    if not re.search(r"PHONE_MAX_DP\s*=\s*600\b", ACT):
        bad.append("PHONE_MAX_DP is not 600")
    if "SCREEN_ORIENTATION_PORTRAIT" not in ACT:
        bad.append("no portrait request")
    if "android:screenOrientation" in MAN:
        bad.append("manifest fixes the orientation for tablets too")
    for b in bad:
        print("FAIL", b)
    print("orientation_test", "FAIL" if bad else "OK")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
