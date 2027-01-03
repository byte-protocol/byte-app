"""F15 guard of the release packer: an exe that still names the build machine's home folder is refused.
Offline, packs nothing. Usage: python tools/release_trace_test.py [PATH/byte-app.exe]   (optional: also report a real build)"""
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from release_desktop import home_traces  # noqa: E402

bs = "\\"
win_home = "C:" + bs + "Users" + bs + "Alice"
cases = [
    (b"panic at C:" + bs.encode() + b"Users" + bs.encode() + b"Alice" + bs.encode() + b".cargo" + bs.encode() + b"registry", win_home, True, "Windows home in a panic path"),
    (b"... c:/users/alice/.cargo/registry ...", win_home, True, "forward slashes, other case"),
    (b"/build/.cargo/registry/src/index.crates.io/ring", win_home, False, "remapped build"),
    (b"/home/bob/.cargo/registry", "/home/bob", True, "Linux home"),
    (b"/home/bobby/.cargo", "/home/bob", False, "other user with the same prefix"),
    (b"x C:" + bs.encode() + b"Users" + bs.encode() + b"Alice", win_home, True, "home folder at the very end"),
]
bad = 0
for data, home, want, name in cases:
    got = bool(home_traces(data, home))
    print(("ok  " if got == want else "FAIL"), name)
    bad += got != want
print(f"{len(cases) - bad} of {len(cases)} correct")
if len(sys.argv) > 1:
    import os
    found = home_traces(pathlib.Path(sys.argv[1]).read_bytes(), os.path.expanduser("~"))
    print("real exe:", "would be REFUSED, contains " + ", ".join(found) if found else "clean")
sys.exit(1 if bad else 0)
