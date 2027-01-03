"""Build id of this BYTE build: "Version 0.6 · build <byte-app commit>/<byte-mesh commit> · <date>" (byte-mesh mesh/buildinfo.py).

python tools/build_id.py [--mesh PATH] [--js OUT.js] [--json OUT.json] [--app-commit C --mesh-commit C] [--epoch]

Reproducible (task b278): the date in the build id is the day of the newest commit of the two repositories
(SOURCE_DATE_EPOCH, env or computed: --epoch prints it), never the day the build ran, so two builds of the same commits
give the same bytes. A build from a working tree with changes falls back to today (its id carries "+" anyway).

--js   writes window.BYTE_BUILD for the interface (Android build.sh puts it at assets/ui/build.js; the desktop shell
       serves /build.js from its own env BYTE_BUILD, platforms/desktop/build.rs)
--json writes the node's mesh/build.json (install_desktop.py, release_desktop.py do it themselves)
Without arguments it prints the JSON (used by build.rs and the Docker builds, where the repos have no git).
A "+" after a commit = built from a working tree with changes.
"""
import argparse
import json
import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[1]


def commit_time(repo):
    """Commit time (unix seconds) of HEAD of a checkout, 0 without git."""
    import subprocess
    try:
        t = subprocess.run(["git", "-C", str(repo), "log", "-1", "--format=%ct"], capture_output=True, text=True, timeout=10).stdout.strip()
        return int(t) if t else 0
    except (OSError, ValueError, subprocess.SubprocessError):
        return 0


def epoch(mesh=None):
    """SOURCE_DATE_EPOCH of a build: the env if set, else the newest commit time of byte-app and byte-mesh (0 = unknown)."""
    e = os.environ.get("SOURCE_DATE_EPOCH", "").strip()
    if e.isdigit():
        return int(e)
    mesh = pathlib.Path(mesh or os.environ.get("BYTE_MESH") or ROOT.parent / "byte-mesh").resolve()
    return max(commit_time(ROOT), commit_time(mesh))


def info(mesh=None, app_commit=None, mesh_commit=None):
    import time
    mesh = pathlib.Path(mesh or os.environ.get("BYTE_MESH") or ROOT.parent / "byte-mesh").resolve()
    sys.path.insert(0, str(mesh))
    from mesh import buildinfo   # noqa: E402
    a, m = app_commit or buildinfo.git_short(ROOT), mesh_commit or buildinfo.git_short(mesh)
    e = epoch(mesh)
    date = time.strftime("%Y-%m-%d", time.gmtime(e)) if e and not (a.endswith("+") or m.endswith("+")) else None
    return buildinfo.make(a, m, date=date)


def js(i):
    return "window.BYTE_BUILD=" + json.dumps(i, ensure_ascii=False) + ";\n"


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--mesh")
    a.add_argument("--js")
    a.add_argument("--json")
    a.add_argument("--app-commit")
    a.add_argument("--mesh-commit")
    a.add_argument("--epoch", action="store_true", help="print only SOURCE_DATE_EPOCH (newest commit time of both repos)")
    r = a.parse_args()
    if r.epoch:
        print(epoch(r.mesh))
        return
    i = info(r.mesh, r.app_commit, r.mesh_commit)
    if r.js:
        pathlib.Path(r.js).write_text(js(i), encoding="utf-8")
    if r.json:
        pathlib.Path(r.json).write_text(json.dumps(i, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(i, ensure_ascii=False))


if __name__ == "__main__":
    main()
