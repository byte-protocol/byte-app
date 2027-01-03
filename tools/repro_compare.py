"""Compares two builds of the same version (task b278): two out folders of tools/repro_build.py, or two SHA256SUMS files.

python tools/repro_compare.py A B

Prints one line per file: same / DIFFERENT / only in one; exit 0 only if every file both sides have is the same. The
signed APK (byte-app.apk) differs by design when the two builders sign with different keys; what must match is
byte-app-unsigned.apk, the desktop programs and the zip bundles (docs/UPDATE.md). For a rebuild note, name the hashes
of the unsigned APK as android-unsigned and the zips per platform (byte-mesh tools/rebuild_note.py).
"""
import pathlib
import sys


def sums(p):
    p = pathlib.Path(p)
    f = p / "SHA256SUMS" if p.is_dir() else p
    out = {}
    for line in f.read_text(encoding="utf-8").splitlines():
        if line.strip():
            h, name = line.split(None, 1)
            out[name.strip()] = h
    return out


def main():
    a, b = sums(sys.argv[1]), sums(sys.argv[2])
    bad = 0
    for name in sorted(set(a) | set(b)):
        if name not in a or name not in b:
            print(f"only in {'A' if name in a else 'B'}   {name}")
            continue
        same = a[name] == b[name]
        if not same and name != "byte-app.apk":
            bad += 1
        print(f"{'same     ' if same else 'DIFFERENT'}  {name}  {a[name][:16]}  {b[name][:16]}{'' if same or name != 'byte-app.apk' else '  (signed with a key: differs by design)'}")
    print("ALL SAME" if not bad else f"{bad} DIFFERENT")
    sys.exit(1 if bad else 0)


if __name__ == "__main__":
    main()
