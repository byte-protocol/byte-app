"""Puts the BYTE node into the APK, so that opening the app starts the node on the phone itself (no Termux, no PC).

Why: without its own node the phone app only showed "Start the BYTE node" and could reach the network only through
special side channels. With the node inside, the phone is a normal node: every way (Wi-Fi, hotspot, Bluetooth, ...)
carries everything, like on the computers (owner 11.12. 23:26/23:27).

What goes in (Python 3.11 for Android from Chaquopy, which has the cryptography wheels for both phone kinds):
  lib/<abi>/            libpython3.11.so, libssl/libcrypto/libsqlite3 of that Python (and the *_chaquopy copies the
                        cryptography wheel links), libffi.so, libbytepy.so
                        (libbytepy.so = tiny launcher, an executable named like a library so Android unpacks it to
                        the native library folder, the only place an app may start programs from)
  assets/node/py-<abi>.zip   lib-dynload + site-packages (cryptography, cffi) of that phone kind
  assets/node/stdlib.zip     standard library (compiled)
  assets/node/mesh.zip       byte-mesh/mesh (the node code, with build.json)
  assets/node/net.json       network key of BYTE (same as .secret.json join_key on the computers); the network itself is the main
                             network of the node (byte-mesh mesh/network.py) since 0.64
NodeRunner.java unpacks it once per app version and starts `libbytepy.so -u -m mesh.node --config ...`.

Downloads are cached in $ANDROID_TOOLS/byte-python (checked by SHA-256). Usage (build.sh):
  python node_runtime.py --tools $ANDROID_TOOLS --mesh ../../../byte-mesh --out build [--build-json build/node-build.json]
"""
import argparse
import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys
import urllib.request
import zipfile

PY = "3.11.14-0"


def zip_time():
    """Time of every zip entry: SOURCE_DATE_EPOCH (the commit time, build.sh exports it), else 1980 (reproducible, task b278)."""
    import time
    e = os.environ.get("SOURCE_DATE_EPOCH", "").strip()
    t = time.gmtime(int(e)) if e.isdigit() and int(e) >= 315532800 else time.gmtime(315532800)
    return t[:6]


def put(z, name, data):
    """One entry with fixed time and mode (zipfile would take the clock / the file's mtime: not reproducible)."""
    i = zipfile.ZipInfo(name, zip_time())
    i.compress_type = zipfile.ZIP_DEFLATED
    i.external_attr = 0o644 << 16
    z.writestr(i, data)
MAVEN = "https://repo1.maven.org/maven2/com/chaquo/python/target/" + PY + "/"
WHEELS = "https://chaquo.com/pypi-13.1/"
ABIS = {   # abi: (clang target, wheel tag)
    "arm64-v8a": ("aarch64-linux-android24", "android_24_arm64_v8a"),
    "armeabi-v7a": ("armv7a-linux-androideabi24", "android_24_armeabi_v7a"),
}
FILES = {   # file name: SHA-256 (checked on every build, a changed download stops the build)
    f"target-{PY}-arm64-v8a.zip": "",
    f"target-{PY}-armeabi-v7a.zip": "",
    f"target-{PY}-stdlib-pyc.zip": "",
    "cryptography-42.0.8-0-cp311-cp311-android_24_arm64_v8a.whl": "",
    "cryptography-42.0.8-0-cp311-cp311-android_24_armeabi_v7a.whl": "",
    "cffi-1.17.1-1-cp311-cp311-android_24_arm64_v8a.whl": "",
    "cffi-1.17.1-1-cp311-cp311-android_24_armeabi_v7a.whl": "",
    "chaquopy_libffi-3.3-3-py3-none-android_24_arm64_v8a.whl": "",
    "chaquopy_libffi-3.3-2-py3-none-android_16_armeabi_v7a.whl": "",
}
NATIVE = ("libpython3.11.so", "libssl_python.so", "libcrypto_python.so", "libsqlite3_python.so",
          "libssl_chaquopy.so", "libcrypto_chaquopy.so")   # the cryptography wheels link the *_chaquopy names
LAUNCHER = """/* BYTE app: the Python of the node, started as its own process by NodeRunner.java (node_runtime.py). */
int Py_BytesMain(int argc, char **argv);
int main(int argc, char **argv) { return Py_BytesMain(argc, argv); }
"""


def url(name):
    if name.startswith("target-"):
        return MAVEN + name
    pkg = {"cryptography": "cryptography", "cffi": "cffi", "chaquopy_libffi": "chaquopy-libffi"}[name.split("-")[0]]
    return WHEELS + pkg + "/" + name


def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()


def fetch(cache: pathlib.Path) -> dict:
    cache.mkdir(parents=True, exist_ok=True)
    pins = cache / "sha256.json"   # first download pins the hash, later builds must match it
    known = json.loads(pins.read_text()) if pins.exists() else {}
    for name, want in FILES.items():
        p = cache / name
        if not p.exists():
            print("download", name)
            with urllib.request.urlopen(url(name), timeout=120) as r:
                p.write_bytes(r.read())
        h = sha(p)
        want = want or known.get(name)
        if want and h != want:
            sys.exit(f"{name}: SHA-256 {h} does not match {want}")
        known[name] = h
    pins.write_text(json.dumps(known, indent=1))
    return {n: cache / n for n in FILES}


def ndk_clang(tools: pathlib.Path) -> pathlib.Path:
    for ndk in sorted((tools / "sdk" / "ndk").glob("*"), reverse=True):
        for c in ndk.glob("toolchains/llvm/prebuilt/*/bin/clang*"):
            if c.stem == "clang":
                return c
    sys.exit("no NDK clang under " + str(tools / "sdk" / "ndk"))


PUBLIC_JOIN_KEY = "05474513a2548da0a7f4891f121e0d7e391bd735d21334e5d3b5371655669bbe"   # byte-mesh mesh/network.py


def join_key(mesh: pathlib.Path) -> str:
    """Network key from .secret.json (not in git): the byte-mesh folder, else the main checkout of a frozen build worktree."""
    cands = [mesh / ".secret.json"]
    try:
        common = subprocess.run(["git", "-C", str(mesh), "rev-parse", "--path-format=absolute", "--git-common-dir"],
                                capture_output=True, text=True, timeout=20).stdout.strip()
        if common:
            cands.append(pathlib.Path(common).parent / ".secret.json")
    except (OSError, subprocess.SubprocessError):
        pass
    for c in cands:
        if c.exists():
            return json.loads(c.read_text())["join_key"]
    return PUBLIC_JOIN_KEY   # no private key file: the public link key of mesh/network.py, the same for every build (task 0df5)


def build(tools, mesh, out, build_json=None):
    files = fetch(tools / "byte-python")
    clang = ndk_clang(tools)
    node = out / "assets" / "node"
    node.mkdir(parents=True, exist_ok=True)
    c_src = out / "bytepy.c"
    c_src.write_text(LAUNCHER)
    for abi, (target, tag) in ABIS.items():
        lib = out / "lib" / abi
        lib.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(files[f"target-{PY}-{abi}.zip"]) as z, zipfile.ZipFile(node / f"py-{abi}.zip", "w", zipfile.ZIP_DEFLATED) as o:
            for n in z.namelist():
                if n.startswith(f"jniLibs/{abi}/") and n.rsplit("/", 1)[-1] in NATIVE:
                    (lib / n.rsplit("/", 1)[-1]).write_bytes(z.read(n))
                elif n.startswith(f"lib-dynload/{abi}/") and n.endswith(".so"):
                    put(o, "lib-dynload/" + n.rsplit("/", 1)[-1], z.read(n))
            for w in (f"cryptography-42.0.8-0-cp311-cp311-{tag}.whl", f"cffi-1.17.1-1-cp311-cp311-{tag}.whl"):
                with zipfile.ZipFile(files[w]) as wz:
                    for n in wz.namelist():
                        if not n.endswith("/"):
                            put(o, "site-packages/" + n, wz.read(n))
        ffi = next(n for n in FILES if n.startswith("chaquopy_libffi") and n.endswith(tag.split("_", 2)[2] + ".whl"))
        with zipfile.ZipFile(files[ffi]) as wz:
            (lib / "libffi.so").write_bytes(wz.read("chaquopy/lib/libffi.so"))
        subprocess.run([str(clang), f"--target={target}", "-O2", "-fPIE", "-pie", str(c_src), "-L" + str(lib),
                        "-lpython3.11", "-o", str(lib / "libbytepy.so")], check=True)
    shutil.copy2(files[f"target-{PY}-stdlib-pyc.zip"], node / "stdlib.zip")
    with zipfile.ZipFile(node / "mesh.zip", "w", zipfile.ZIP_DEFLATED) as o:
        for p in sorted((mesh / "mesh").rglob("*")):
            if p.is_file() and "__pycache__" not in p.parts and not (build_json and p.name == "build.json") and p.suffix in (".py", ".json", ".txt", ".html", ".js", ".css", ".svg", ".png", ".pem"):
                put(o, p.relative_to(mesh).as_posix(), p.read_bytes())
        if build_json:
            put(o, "mesh/build.json", pathlib.Path(build_json).read_bytes())   # build id the node reports in /api/status
    (node / "net.json").write_text(json.dumps({"join_key": join_key(mesh)}))   # network key only; the app makes its own token
    print("node runtime:", ", ".join(f"{abi} {sum(f.stat().st_size for f in (out / 'lib' / abi).iterdir()) // 1024} kB" for abi in ABIS),
          f"assets {sum(f.stat().st_size for f in node.iterdir()) // 1024} kB")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--tools", required=True)
    ap.add_argument("--mesh", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--build-json")
    a = ap.parse_args()
    build(pathlib.Path(a.tools), pathlib.Path(a.mesh), pathlib.Path(a.out), a.build_json)
