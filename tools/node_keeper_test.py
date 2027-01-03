"""The node comes back after the phone killed it (release watch run 24, 1.1.2027). Offline source check of the Android core.
Found live: phone E (Motorola, Android 16) ended BYTE at 04:00:13 with «Foreground kill», the START_STICKY service never came
back and the node was away for more than two hours; no checkpoint passed without its chip place. The core must plan a
periodic keeper job that survives reboots, ask for the battery exemption once, and the app flavor must carry none of it.
Usage: python tools/node_keeper_test.py [OUT_DIR]   (OUT_DIR is ignored; run_app_tests.py passes it)
"""
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else pathlib.Path(__file__).resolve().parents[1]   # argv[2]: another checkout (counter-check)
AND = ROOT / "platforms/android"
SRC = AND / "src/org/bytenet/app"


def read(p):
    return p.read_text(encoding="utf-8")


def app_flavor_manifest(man: str) -> str:
    """The manifest the app flavor gets: the sed line of build.sh applied by sed itself (Git for Windows has sed)."""
    line = next((l for l in read(AND / "build.sh").splitlines() if "sed -i" in l and "NodeService" in l), "")
    m = re.search(r"sed -i '([^']*)'", line)
    if not m:
        raise SystemExit("FAIL no app flavor sed line in build.sh")
    sed = shutil.which("sed")
    if not sed:
        print("SKIP app flavor: no sed on this machine")
        return ""
    with tempfile.TemporaryDirectory() as d:
        p = pathlib.Path(d) / "AndroidManifest.xml"
        p.write_text(man, encoding="utf-8")
        subprocess.run([sed, "-i", m.group(1), str(p)], check=True)
        return p.read_text(encoding="utf-8")


def main() -> int:
    bad = []
    man = read(AND / "AndroidManifest.xml")
    keeper = SRC / "NodeKeeper.java"
    k = read(keeper) if keeper.exists() else ""
    if not k:
        bad.append("no NodeKeeper.java")
    if not re.search(r'<service android:name="\.NodeKeeper"[^>]*android:permission="android\.permission\.BIND_JOB_SERVICE"', man):
        bad.append("manifest: no NodeKeeper job service with BIND_JOB_SERVICE")
    for perm in ("REQUEST_IGNORE_BATTERY_OPTIMIZATIONS", "RECEIVE_BOOT_COMPLETED"):
        if f'android.permission.{perm}"' not in man:
            bad.append(f"manifest: permission {perm} missing")
    if k:
        for need, why in ((r"setPeriodic\(PERIOD_MS\)", "the job is not periodic"),
                          (r"PERIOD_MS\s*=\s*15\s*\*\s*60\s*\*\s*1000L", "the period is not 15 minutes"),
                          (r"setPersisted\(true\)", "the job does not survive a reboot"),
                          (r"getPendingJob\(JOB_ID\)", "schedule plans the job again on every call"),
                          (r"isIgnoringBatteryOptimizations", "no test of the battery exemption"),
                          (r"ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS", "no dialog for the exemption"),
                          (r'getBoolean\("battery_asked", false\)', "the exemption is asked more than once"),
                          (r"NodeService\.ensure\(this\)", "the job does not start the foreground service"),
                          (r"NodeRunner\.start\(this\)", "the job does not start the node")):
            if not re.search(need, k):
                bad.append("NodeKeeper: " + why)
    act = read(SRC / "MainActivity.java")
    core = act.split("if (core) {", 1)[1].split("} else {", 1)[0] if "if (core) {" in act else ""
    if "NodeKeeper.schedule(this)" not in core:
        bad.append("MainActivity: the core does not plan the keeper job")
    if "NodeKeeper.askExemptOnce(this)" not in core:
        bad.append("MainActivity: the core does not ask for the battery exemption")
    if "NodeKeeper.schedule(c)" not in read(SRC / "UpdateRestart.java"):
        bad.append("UpdateRestart: an updated phone gets no keeper job")
    if "NodeKeeper.schedule(this)" not in read(SRC / "NodeService.java"):
        bad.append("NodeService: the service does not plan the keeper job")
    if '"battery_exempt"' not in read(SRC / "Diag.java"):
        bad.append("Diag: node.json does not name the battery exemption")
    app = app_flavor_manifest(man)
    if app:
        for left in ('".NodeKeeper"', "REQUEST_IGNORE_BATTERY_OPTIMIZATIONS", "RECEIVE_BOOT_COMPLETED", '".NodeService"'):
            if left in app:
                bad.append(f"app flavor manifest still carries {left}")
        if '".MainActivity"' not in app:
            bad.append("app flavor manifest lost its activity (sed too wide)")
    for b in bad:
        print("FAIL", b)
    print("node_keeper_test", "FAIL" if bad else "OK")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
