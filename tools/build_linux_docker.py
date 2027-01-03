"""Builds the Linux byte-app on the PC inside Docker (Ubuntu 22.04). Never build on the Laptop (it crashed under cargo, 11.12.2026).
Usage: python tools/build_linux_docker.py [OUT_DIR]   (default: reports/byte-linux next to this repo)
Then copy the finished file to the Laptop (scp); no cargo there.
"""
import subprocess, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
OUT = Path(sys.argv[1] if len(sys.argv) > 1 else ROOT / "target-linux-out").resolve()
OUT.mkdir(parents=True, exist_ok=True)
# the mesh crate sits next to the desktop crate in the checkout; mount the whole repo read-only, build in a named volume;
# byte-mesh (next to byte-app) at /byte-mesh: build.rs reads the one BYTE version from its mesh/update.py
CMD = (
    "apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y -qq curl build-essential pkg-config "
    "libwebkit2gtk-4.1-dev libgtk-3-dev libssl-dev libayatana-appindicator3-dev >/dev/null && "
    "curl -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal >/dev/null && . $HOME/.cargo/env && "
    "cd /src/platforms/desktop && CARGO_TARGET_DIR=/cache/target cargo build --release -j 4 && "
    "cp /cache/target/release/byte-app /out/byte-app"
)
# build id from the PC checkouts (no git inside the container): build.rs takes env BYTE_BUILD (tools/build_id.py)
sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_id import info  # noqa: E402
import json  # noqa: E402
BUILD = json.dumps(info(ROOT.parent / "byte-mesh"), ensure_ascii=False)
print("build:", BUILD)
sys.exit(subprocess.call([
    "docker", "run", "--rm", "--cpus", "4", "-e", f"BYTE_BUILD={BUILD}",
    "-v", f"{ROOT}:/src:ro", "-v", f"{ROOT.parent / 'byte-mesh'}:/byte-mesh:ro", "-v", "byte-cargo-cache:/cache", "-v", f"{OUT}:/out",
    "ubuntu:22.04", "bash", "-c", CMD,
]))
