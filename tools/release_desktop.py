"""Builds the desktop bundle of a release: a zip with the program and the node code (never the device secret).
The release owner then signs it with byte-mesh/tools/release_manifest.py --file PLATFORM=ZIP=URL.

python tools/release_desktop.py --exe PATH/byte-app[.exe] --mesh PATH/byte-mesh --platform windows|linux|linux-armv7 --out DIR

The program must not carry the build machine's home folder (user name) in its panic paths (SECURITY_REVIEW F15). Build it with
  RUSTFLAGS="--remap-path-prefix=<home>=/build" cargo build --release
(Windows: <home> = %USERPROFILE%); otherwise this tool refuses to pack it.
The node's build id travels as mesh-code/mesh/build.json: write it first with
  python tools/build_id.py --json ../byte-mesh/mesh/build.json
Reproducible (task b278): every entry carries the time SOURCE_DATE_EPOCH (env, else the build.json date, else 1980) and
mode 644/755, names sorted, so the same program and node code give the same zip on every machine.
"""
import argparse
import os
import pathlib
import re
import sys
import zipfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from install_desktop import app_version, app_version_name  # noqa: E402


def home_traces(data: bytes, home: str) -> list:
    """Places where the exe still names the build machine's home folder or user name (both slash styles, any case)."""
    bs = "\\"
    home = home.rstrip(bs + "/")
    user = re.split(r"[\\/]", home)[-1] if home else ""
    needles = {home, home.replace(bs, "/"), home.replace("/", bs)} if home else set()
    if user:
        needles |= {bs + "Users" + bs + user, f"/Users/{user}", f"/home/{user}"}
    low = data.lower()
    found = set()
    for n in needles:
        # the name must end there (separator, quote, zero byte or end): /home/bob does not match /home/bobby
        if re.search(re.escape(n.lower().encode()) + rb"(?![a-z0-9_.-])", low):
            found.add(n)
    return sorted(found)


def zip_time(mesh):
    import json
    import time
    e = os.environ.get("SOURCE_DATE_EPOCH", "").strip()
    if not e.isdigit():
        try:
            d = json.loads((pathlib.Path(mesh) / "mesh" / "build.json").read_text(encoding="utf-8")).get("date", "")
            e = str(int(time.mktime(time.strptime(d, "%Y-%m-%d")) - time.timezone))
        except (OSError, ValueError):
            e = "0"
    t = time.gmtime(int(e)) if int(e) >= 315532800 else time.gmtime(315532800)
    return t[:6]


def put(z, name, data, t, exe=False):
    i = zipfile.ZipInfo(name, t)
    i.compress_type = zipfile.ZIP_DEFLATED
    i.external_attr = (0o755 if exe else 0o644) << 16
    z.writestr(i, data)


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--exe", required=True)
    a.add_argument("--mesh", required=True)
    a.add_argument("--platform", required=True, choices=["windows", "linux", "linux-armv7"])
    a.add_argument("--out", required=True)
    r = a.parse_args()
    found = home_traces(pathlib.Path(r.exe).read_bytes(), os.path.expanduser("~"))
    if found:
        sys.exit(f"refused: {r.exe} contains the build machine's home folder ({', '.join(found)}); rebuild with "
                 f"RUSTFLAGS=\"--remap-path-prefix={os.path.expanduser('~')}=/build\" cargo build --release")
    mesh, out = pathlib.Path(r.mesh), pathlib.Path(r.out)
    out.mkdir(parents=True, exist_ok=True)
    v = app_version(mesh)
    path = out / f"byte-{r.platform}-{app_version_name(mesh)}.zip"
    t = zip_time(mesh)
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        put(z, "byte-app.exe" if r.platform == "windows" else "byte-app", pathlib.Path(r.exe).read_bytes(), t, exe=True)
        for sub in ("mesh", "ui"):   # node code and its own page (ui/app.html; the node stops without it)
            for f in sorted((mesh / sub).rglob("*")):
                if f.is_file() and "__pycache__" not in f.parts and f.suffix != ".pyc":
                    put(z, "mesh-code/" + f.relative_to(mesh).as_posix(), f.read_bytes(), t)
    print(path, v, path.stat().st_size)


if __name__ == "__main__":
    main()
