"""Runs the UI/app tests of tools/ one after the other, each with the arguments it needs, and prints green / red / skipped.

    python tools/run_app_tests.py                 every test that needs nothing but the PC (mesh nodes + headless browser)
    python tools/run_app_tests.py --list          what would run, what is skipped and why
    python tools/run_app_tests.py --only finder_test,names_test
    python tools/run_app_tests.py --exe PATH      also the tests of the real byte-app.exe (profiles_test, profile_add_test)
    python tools/run_app_tests.py --online        also surf_test (real web search and pages through a gateway: needs internet)

Settings: --mesh DIR (byte-mesh checkout, default BYTE_MESH_DIR or the sibling byte-mesh), --byte DIR (the «byte» repository
with examples/programs/dist, default BYTE_DIR or the sibling byte; in a git worktree «sibling» = next to the main checkout),
--out DIR (screenshots and logs, default a temp folder),
--timeout SECONDS per test (default 420), --python PATH (default: this interpreter; the tests need playwright with Chromium).

The tests run one after the other: they use fixed ports and real nodes. Browser tests run muted and headless with the pointer
lock stubbed (each file does it itself); nothing is played, no microphone is opened. A test that finds an open fault of the
app prints «KNOWN-BUG ...»: it does not turn the run red, and the summary lists it apart. Exit code 0 = nothing red.
Documented in docs/TESTING.md.
"""
import argparse
import json
import os
import pathlib
import re
import subprocess
import sys
import tempfile
import time
import wave

HERE = pathlib.Path(__file__).resolve().parent
ROOT = HERE.parent


def sibling(name):
    """The checkout `name` next to this repository; in a git worktree (e.g. _zweige/x) next to the main checkout (task 4de8:
    programs_test was red in a worktree, `_zweige/byte` does not exist)."""
    if (ROOT.parent / name).exists():
        return ROOT.parent / name
    try:
        common = subprocess.run(["git", "-C", str(ROOT), "rev-parse", "--path-format=absolute", "--git-common-dir"],
                                capture_output=True, text=True, timeout=10).stdout.strip()
        if common and (pathlib.Path(common).parent.parent / name).exists():
            return pathlib.Path(common).parent.parent / name
    except (OSError, subprocess.SubprocessError):
        pass
    return ROOT.parent / name

# Tests that run with the plain argument OUT_DIR need no entry. Special arguments or needs:
#   args: list of strings, {out} {song} {mesh} are replaced; needs: "exe" / "online" / "device"
SPECIAL = {
    "release_trace_test": {"args": []},      # offline; a path would also inspect a real exe
    "profiles_test": {"args": ["{exe}", "{out}"], "needs": "exe"},
    "profile_add_test": {"args": ["{exe}", "{out}"], "needs": "exe"},
    "surf_test": {"args": ["{out}"], "needs": "online"},
    "browse_full_test": {"args": ["{out}"], "needs": "online"},   # the whole page in the sealed frame, real pages (gp7-browse)
    "call_ui_test": {"args": ["{out}", "{mesh}"]},
    "phone_call_ui_test": {"args": ["{out}", "{mesh}"], "needs": "stale",
                           "why": "stale: it drives the «Phone call» card of the old Earn tab (.cn-card, relay-wage steps), which the Home/Advanced layout replaced; not rewritten yet (task 96c3)"},
    "perf_test": {"args": []},
    "web_test": {"args": []},
    "lite_test": {"args": []},
    "all_pages_test": {"args": []},
    "areas_test": {"args": ["http://127.0.0.1:48498/"], "needs": "device",
                   "why": "needs a running app at that address"},
    "service_test": {"args": [], "needs": "device",
                     "why": "starts byte-app.exe on its default ports (the real app's 8480/8481) with a default node: run it by hand on a spare machine"},
    "contacts_devices_test": {"args": [], "needs": "device", "why": "drives a real Android phone (adb) and the exe"},
    "chat_android_test": {"args": [], "needs": "device", "why": "drives a real Android phone (adb)"},
    "connection_test": {"args": [], "needs": "device",
                        "why": "needs the Linux laptop over SSH (BYTE_TEST_LAPTOP) and a built byte-app.exe; not run here"},
    "ble_test": {"args": [], "needs": "toolchain", "why": "compiles ChatService.java: set ANDROID_TOOLS and BYTE_JSON_JAR (JDK + android.jar)"},
    "hotspot_test": {"args": [], "needs": "toolchain", "why": "compiles ChatService.java: set ANDROID_TOOLS and BYTE_JSON_JAR (JDK + android.jar)"},
    "chat_test": {"args": [], "needs": "device", "why": "chat between this PC and the Linux laptop over SSH"},
}
RETIRED = {"search_test": "its page (Browse tab with #su-results, package netz) is gone; finder_test covers the search",
           "price_test": "its pages (Publish on BYTE with a price to view, Published list) left the bundle with task 909d; hosting_test covers Publish",
           "shares_test": "its pages (Publish on BYTE, Published list) left the bundle with task 909d; finder_test opens a publication (sharedetail)"}


def py_tests():
    return sorted(p.stem for p in HERE.glob("*_test.py")) + sorted(p.stem + ".js" for p in HERE.glob("*_test.js"))


def song(path):
    """A 6 s mono WAV for the tests that publish a song (the player needs more than a second to count playing)."""
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(8000)
        w.writeframes(b"\x00\x10" * 8000 * 6)
    return path


def plan(a):
    rows = []
    for name in py_tests():
        js = name.endswith(".js")
        stem = name[:-3] if js else name
        sp = SPECIAL.get(stem, {})
        needs, why = sp.get("needs"), sp.get("why")
        skip = None
        if only(a, stem) is False:
            continue
        if needs in ("device", "stale") and not (needs == "stale" and a.stale):
            skip = why
        elif needs == "toolchain" and not (os.environ.get("ANDROID_TOOLS") and os.environ.get("BYTE_JSON_JAR")):
            skip = why
        elif needs == "exe" and not a.exe:
            skip = why or "needs the real byte-app.exe: --exe PATH (a Windows build of this version)"
        elif needs == "online" and not a.online:
            skip = "uses the real internet (web search, pages through a gateway): --online"
        rows.append((stem, js, sp.get("args", ["{out}"]), skip))
    return rows


def only(a, stem):
    if a.only and stem not in a.only:
        return False
    return True


def run_one(a, stem, js, args, out, song_path):
    o = out / stem
    o.mkdir(parents=True, exist_ok=True)
    fill = {"out": str(o), "song": str(song_path), "mesh": str(a.mesh), "exe": a.exe or ""}
    argv = [x.format(**fill) for x in args]
    env = dict(os.environ, BYTE_MESH_DIR=str(a.mesh), BYTE_DIR=str(a.byte), PYTHONIOENCODING="utf-8")
    if stem in ("profiles_test", "profile_add_test", "service_test"):
        env["BYTE_MESH_DIR"] = str(a.exe_mesh)      # the exe starts its node from this folder, which has the .secret.json
    cmd = ["node", str(HERE / (stem + ".js"))] + argv if js else [a.python, "-X", "utf8", str(HERE / (stem + ".py"))] + argv
    t = time.time()
    try:
        p = subprocess.run(cmd, cwd=str(ROOT), env=env, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           timeout=a.timeout)
        txt, rc = p.stdout + "\n" + p.stderr, p.returncode
    except subprocess.TimeoutExpired as e:
        txt, rc = (e.stdout or b"").decode("utf-8", "replace") if isinstance(e.stdout, bytes) else (e.stdout or ""), -9
        txt += "\nTIMEOUT"
    (o / "output.txt").write_text(txt, encoding="utf-8")
    lines = txt.splitlines()
    red = [l for l in lines if re.match(r"(FAIL\b(?!S)|FAILED\b(?!:? ?0\b))", l)]
    known = [l for l in lines if l.startswith("KNOWN-BUG")]
    noise = any(("Task exception was never retrieved" in l) or ("Future exception was never retrieved" in l) for l in lines)
    retired = bool(lines) and lines[0].startswith("SKIP retired")
    return {"test": stem, "retired": retired, "rc": rc, "secs": round(time.time() - t), "red_lines": red[:6], "known_bugs": known, "noise": noise,
            "tail": txt[-600:] if rc else ""}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--only", type=lambda s: [x.strip().removesuffix(".py").removesuffix(".js") for x in s.split(",") if x.strip()])
    ap.add_argument("--list", action="store_true")
    ap.add_argument("--exe")
    ap.add_argument("--online", action="store_true")
    ap.add_argument("--stale", action="store_true", help="also run the tests known to be stale (red until they are rewritten)")
    ap.add_argument("--mesh")
    ap.add_argument("--byte")
    ap.add_argument("--out")
    ap.add_argument("--timeout", type=int, default=420)
    ap.add_argument("--python", default=sys.executable)
    a = ap.parse_args()
    a.mesh = pathlib.Path(a.mesh or os.environ.get("BYTE_MESH_DIR") or sibling("byte-mesh"))
    a.byte = pathlib.Path(a.byte or os.environ.get("BYTE_DIR") or sibling("byte"))
    # the exe tests need a mesh folder with the node's .secret.json (not in git): the given one, else the sibling checkout
    a.exe_mesh = a.mesh if (a.mesh / ".secret.json").exists() else pathlib.Path(os.environ.get("BYTE_MESH_SECRET_DIR") or sibling("byte-mesh"))
    rows = plan(a)
    if a.list:
        for stem, js, args, skip in rows:
            print(("SKIP " if skip else "RUN  ") + stem + (".js" if js else ".py") + (f"  ({skip})" if skip else ""))
        for k, v in RETIRED.items():
            print(f"GONE {k}  ({v})")
        return 0
    if not (a.mesh / "mesh" / "node.py").exists():
        print("no byte-mesh checkout at", a.mesh, "(--mesh DIR or BYTE_MESH_DIR)")
        return 2
    out = pathlib.Path(a.out) if a.out else pathlib.Path(tempfile.mkdtemp(prefix="byte-app-tests-"))
    out.mkdir(parents=True, exist_ok=True)
    sp = song(out / "song.wav")
    results = []
    for stem, js, args, skip in rows:
        if skip:
            print(f"SKIP  {stem}  ({skip})", flush=True)
            results.append({"test": stem, "skipped": skip})
            continue
        r = run_one(a, stem, js, args, out, sp)
        results.append(r)
        state = "RETIRED" if r["retired"] and r["rc"] == 0 else "GREEN" if r["rc"] == 0 else "RED  "
        extra = (" [known bug: %d]" % len(r["known_bugs"]) if r["known_bugs"] else "") + (" [playwright noise]" if r["noise"] else "")
        print(f"{state} {stem}  {r['secs']} s{extra}", flush=True)
        if r["rc"]:
            for l in r["red_lines"][:3] or r["tail"].strip().splitlines()[-3:]:
                print("      " + l[:200], flush=True)
    (out / "result.json").write_text(json.dumps(results, indent=1), encoding="utf-8")
    ran = [r for r in results if "skipped" not in r and not r.get("retired")]
    red = [r for r in ran if r["rc"]]
    retired = [r["test"] for r in results if r.get("retired")]
    known = [(r["test"], k) for r in ran for k in r["known_bugs"]]
    print(f"\n{len(ran) - len(red)} green, {len(red)} red, {len(results) - len(ran) - len(retired)} skipped, {len(retired)} retired"
          f"{' (' + ', '.join(retired) + ' only print SKIP retired)' if retired else ''}   (logs: {out})")
    for t, k in known:
        print(f"known open fault in {t}: {k[:220]}")
    for r in red:
        print("RED:", r["test"])
    return 1 if red else 0


if __name__ == "__main__":
    sys.exit(main())
