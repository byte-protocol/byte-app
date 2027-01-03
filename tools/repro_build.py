"""Reproducible build of one BYTE version from frozen commits (task b278): what every rebuilder runs.

python tools/repro_build.py --app-commit C --mesh-commit C --work DIR --out DIR [--what apk,win,x86] [--cpus N]
       [--app-repo PATH] [--mesh-repo PATH] [--android-tools PATH]

- work: a fresh folder; detached worktrees of byte-app and byte-mesh go in there (nothing of your checkout is used), and
  the cargo target folder / Docker cache too, so two runs in two work folders are two independent builds.
- out: byte-app-unsigned.apk (the APK before the app signature), byte-app.apk (signed with YOUR key, build.sh env
  BYTE_KEYSTORE), byte-app.exe + byte-windows-<v>.zip (win), byte-app-x86_64 + byte-linux-<v>.zip (x86, Docker image
  byte-build-x86), build.json, and SHA256SUMS over everything. Compare two outs with tools/repro_compare.py.
- Every step takes SOURCE_DATE_EPOCH = the newest commit time of the two repositories (tools/build_id.py --epoch): zip
  entries, the build id's date. The Windows program is built with --remap-path-prefix so no folder of this machine is in
  it, and with the linker flag /Brepro (else the PDB id in the program is a random GUID: 16 different bytes per build).

What must be equal on both machines for equal bytes: the same commits, the same toolchain (JDK 17.0.20.1, build-tools
35.0.0, android-34, the Python-for-Android files node_runtime.py pins by SHA-256, the same rustc for the Windows exe, the
Docker image byte-build-x86 for Linux). A different JDK or rustc gives a different file: say so in your rebuild note.
"""
import argparse
import hashlib
import json
import os
import pathlib
import shutil
import subprocess
import sys

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))


def run(cmd, log, **kw):
    line = "$ " + " ".join(map(str, cmd))
    print(line[:300], flush=True)
    with open(log, "a", encoding="utf-8") as f:
        f.write(line + "\n")
        f.flush()
        subprocess.run(cmd, check=True, stdout=f, stderr=subprocess.STDOUT, **kw)


def default_tools():
    """ANDROID_TOOLS: the folder _werkzeuge/android next to the main checkout (also when this file runs from a worktree)."""
    cands = [HERE.parent.parent]
    try:
        common = subprocess.run(["git", "-C", str(HERE.parent), "rev-parse", "--path-format=absolute", "--git-common-dir"],
                                capture_output=True, text=True, timeout=10).stdout.strip()
        if common:
            cands.append(pathlib.Path(common).parent.parent)
    except (OSError, subprocess.SubprocessError):
        pass
    for c in cands:
        if (c / "_werkzeuge" / "android" / "sdk").is_dir():
            return str(c / "_werkzeuge" / "android")
    return str(cands[0] / "_werkzeuge" / "android")


def sha(p):
    h = hashlib.sha256()
    with open(p, "rb") as f:
        for c in iter(lambda: f.read(1 << 20), b""):
            h.update(c)
    return h.hexdigest()


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--app-commit", required=True)
    a.add_argument("--mesh-commit", required=True)
    a.add_argument("--work", required=True)
    a.add_argument("--out", required=True)
    a.add_argument("--what", default="apk,win,x86")
    a.add_argument("--cpus", type=int, default=4)
    a.add_argument("--app-repo", default=str(HERE.parent))
    a.add_argument("--mesh-repo", default=str(HERE.parent.parent / "byte-mesh"))
    a.add_argument("--android-tools", default=os.environ.get("ANDROID_TOOLS") or default_tools())
    r = a.parse_args()
    what = set(r.what.split(","))
    work, out = pathlib.Path(r.work).resolve(), pathlib.Path(r.out).resolve()
    work.mkdir(parents=True, exist_ok=True)
    out.mkdir(parents=True, exist_ok=True)
    log = out / "build.log"
    app, mesh = work / "byte-app", work / "byte-mesh"
    for repo, c, d in ((r.app_repo, r.app_commit, app), (r.mesh_repo, r.mesh_commit, mesh)):
        if not d.exists():
            run(["git", "-C", repo, "worktree", "add", "--detach", str(d), c], log)
    sys.path.insert(0, str(app / "tools"))
    import build_id   # noqa: E402  of the frozen checkout
    build_id.ROOT = app
    epoch = build_id.epoch(mesh)
    env = dict(os.environ, SOURCE_DATE_EPOCH=str(epoch), BYTE_MESH=str(mesh))
    # build.sh needs the Git shell tools (dirname, find, sed) and python on PATH, also when started detached
    extra = [str(pathlib.Path(sys.executable).parent)] + (["C:/Program Files/Git/usr/bin"] if os.name == "nt" else [])
    env["PATH"] = os.pathsep.join(extra + [env.get("PATH", "")])
    info = build_id.info(mesh)
    bj = json.dumps(info, ensure_ascii=False)
    env["BYTE_BUILD"] = bj
    (out / "build.json").write_text(bj, encoding="utf-8")
    print("build id:", bj, "epoch", epoch, flush=True)
    version = info["version"]

    if "apk" in what:
        e = dict(env, ANDROID_TOOLS=r.android_tools)
        sh = r"C:\Program Files\Git\usr\bin\sh.exe" if os.name == "nt" else "sh"
        run([sh, "build.sh"], log, cwd=app / "platforms" / "android", env=e)
        for n in ("byte-app-unsigned.apk", "byte-app.apk"):
            shutil.copy2(app / "platforms" / "android" / "build" / n, out / n)

    mesh_code = out / "mesh-code"
    if "win" in what or "x86" in what:
        if mesh_code.exists():
            shutil.rmtree(mesh_code)
        mesh_code.mkdir()
        import io
        import tarfile
        data = subprocess.run(["git", "-C", str(mesh), "archive", "HEAD", "mesh", "ui"], check=True, capture_output=True).stdout
        tarfile.open(fileobj=io.BytesIO(data)).extractall(mesh_code)
        (mesh_code / "mesh" / "build.json").write_text(bj, encoding="utf-8")

    py = sys.executable
    if "win" in what:
        home = str(pathlib.Path.home())
        # /Brepro: the MSVC linker writes a content hash instead of a random GUID into the debug directory (RSDS); without
        # it two builds differ in exactly those 16 bytes (found 16.12., task b278)
        e = dict(env, CARGO_TARGET_DIR=str(work / "target-win"),
                 RUSTFLAGS=f"--remap-path-prefix={home}=/build --remap-path-prefix={work}=/build/work -C link-arg=/Brepro")
        cargo = pathlib.Path.home() / ".cargo" / "bin" / ("cargo.exe" if os.name == "nt" else "cargo")
        run([str(cargo), "build", "--release", "-j", str(r.cpus)], log, cwd=app / "platforms" / "desktop", env=e)
        shutil.copy2(work / "target-win" / "release" / "byte-app.exe", out / "byte-app.exe")
        run([py, "-I", str(app / "tools" / "release_desktop.py"), "--exe", str(out / "byte-app.exe"), "--mesh", str(mesh_code),
             "--platform", "windows", "--out", str(out)], log, env=env)

    if "x86" in what:
        cache = work / "cache-x86"
        cache.mkdir(exist_ok=True)
        cmd = (". $HOME/.cargo/env && cd /src/platforms/desktop && CARGO_TARGET_DIR=/cache/target cargo build --release -j "
               f"{r.cpus} && cp /cache/target/release/byte-app /out/byte-app-x86_64")
        run(["docker", "run", "--rm", "--cpus", str(r.cpus), "-e", f"BYTE_BUILD={bj}", "-e", f"SOURCE_DATE_EPOCH={epoch}",
             "-e", "RUSTFLAGS=--remap-path-prefix=/src=/build --remap-path-prefix=/cache=/build",
             "-v", f"{app}:/src:ro", "-v", f"{mesh}:/byte-mesh:ro", "-v", f"{cache}:/cache", "-v", f"{out}:/out",
             "byte-build-x86", "bash", "-c", cmd], log)
        run([py, "-I", str(app / "tools" / "release_desktop.py"), "--exe", str(out / "byte-app-x86_64"), "--mesh", str(mesh_code),
             "--platform", "linux", "--out", str(out)], log, env=env)

    lines = []
    for f in sorted(out.iterdir()):
        if f.is_file() and f.suffix in (".apk", ".exe", ".zip", ".json") or f.name.startswith("byte-app-"):
            if f.is_file():
                lines.append(f"{sha(f)}  {f.name}")
    (out / "SHA256SUMS").write_text("\n".join(lines) + "\n", encoding="utf-8")
    print("\n".join(lines))
    print("version", version, "out", out)


if __name__ == "__main__":
    main()
