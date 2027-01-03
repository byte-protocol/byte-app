"""One language in the app repository (release checklist R37): comments, strings and docs are English.

Offline, needs nothing. Scans every tracked text file for German words and umlauts (the pattern of the export scan's
category `deutsch`) and ends with exit 1 on the first new one. Exceptions name their file and reason.
Usage: python tools/english_only_test.py [OUT_DIR]   (OUT_DIR is ignored; run_app_tests.py passes it)
"""
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]
GERMAN = re.compile(r"[äöüÄÖÜß]|\b(und|nicht|wird|keine|oder|für|Runde|Geraet)\b")
BINARY = re.compile(r"\.(apk|zip|jar|so|dll|exe|png|jpe?g|gif|webp|ico|icns|ttf|otf|woff2?|tar|gz|pdf|bin|onnx|der|pem)$", re.I)
ALLOWED: list[tuple[str, str | None, str]] = [
    # (path pattern, line pattern or None for the whole file, reason)
    (r"^tools/english_only_test\.py$", None, "this guard carries the pattern itself"),
]


def main() -> int:
    out = subprocess.run(["git", "-C", str(ROOT), "ls-files", "-z"], capture_output=True, check=True).stdout
    files = [p for p in out.decode("utf-8").split("\0") if p]
    found = []
    for path in files:
        if BINARY.search(path):
            continue
        try:
            text = (ROOT / path).read_text(encoding="utf-8")
        except (UnicodeDecodeError, FileNotFoundError, OSError):
            continue
        for n, line in enumerate(text.split("\n"), 1):
            if GERMAN.search(line) and not any(
                    re.search(pp, path) and (lp is None or re.search(lp, line)) for pp, lp, _ in ALLOWED):
                found.append(f"{path}:{n}: {line.strip()[:120]}")
    for pp, _lp, reason in ALLOWED:
        if not any(re.search(pp, p) for p in files):
            found.append(f"stale exception {pp!r} ({reason})")
    for f in found[:40]:
        print("FAIL", f)
    print(f"{len(files)} tracked files, {len(found)} German places outside the allowed ones")
    return 1 if found else 0


if __name__ == "__main__":
    sys.exit(main())
