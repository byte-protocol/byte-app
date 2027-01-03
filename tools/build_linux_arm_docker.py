"""Builds the Linux byte-app for ARM phones with Alpine (armv7, musl; e.g. the Phone B with Ambio OS) on the PC inside Docker.
The container runs as linux/arm/v7 under QEMU and uses Alpine's own rust, so the program links against the same musl,
GTK and WebKitGTK the phone installs with apk. Never build on the Laptop or on the phone.
Usage: python tools/build_linux_arm_docker.py [OUT_DIR] [--alpine 3.24]   (default: target-linux-armv7-out)
Result: OUT_DIR/byte-app (copy it to the phone and install it with tools/install_desktop.py, see docs/SETUP.md).
"""
import argparse
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ap = argparse.ArgumentParser()
ap.add_argument("out", nargs="?", default=str(ROOT / "target-linux-armv7-out"))
ap.add_argument("--alpine", default="3.24")
ap.add_argument("--jobs", type=int, default=16)
a = ap.parse_args()
OUT = Path(a.out).resolve()
OUT.mkdir(parents=True, exist_ok=True)
# LTO off: under QEMU it costs more time than the few hundred KB are worth; byte-mesh (next to byte-app) is mounted at
# /byte-mesh: build.rs reads the one BYTE version from its mesh/update.py
CMD = (
    "apk add -q rust cargo build-base pkgconf webkit2gtk-4.1-dev gtk+3.0-dev openssl-dev >/dev/null && "
    "cd /src/platforms/desktop && CARGO_HOME=/cache/cargo CARGO_TARGET_DIR=/cache/target "
    f"CARGO_PROFILE_RELEASE_LTO=false cargo build --release -j {a.jobs} && "
    "cp /cache/target/release/byte-app /out/byte-app && file /out/byte-app 2>/dev/null; ls -l /out/byte-app"
)
sys.exit(subprocess.call([
    "docker", "run", "--rm", "--platform", "linux/arm/v7", "--cpus", str(a.jobs),
    "-v", f"{ROOT}:/src:ro", "-v", f"{ROOT.parent / 'byte-mesh'}:/byte-mesh:ro", "-v", "byte-cargo-cache-armv7:/cache", "-v", f"{OUT}:/out",
    f"alpine:{a.alpine}", "sh", "-c", CMD,
]))
