"""The node's foreground service is never an hour old (release watch run 25, 1.1.2027). Offline source check of the core.
Found live on phone C (Android 16): the vendor battery app (com.motorola.batterycare, «SmartBackground») ends every
foreground service that has run longer than one hour with the screen off («config_fore_internal_other» = 3 600 000 ms,
logcat «OtherImpl Timeout package name : org.bytenet.app … Kill and add restrictions» at 04:00:13, 08:00:39, 10:00:16)
and refuses the keeper job right after it; the node was away up to 48 minutes. The service must hand over to a twin
before an hour, the twin must stop the old one only once it is in the foreground itself, only with the battery
exemption, and the app flavor must carry none of it.
Usage: python tools/node_service_renew_test.py [OUT_DIR] [CHECKOUT]   (OUT_DIR is ignored; CHECKOUT: counter-check)
"""
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(sys.argv[2]) if len(sys.argv) > 2 else pathlib.Path(__file__).resolve().parents[1]
AND = ROOT / "platforms/android"
SRC = AND / "src/org/bytenet/app"
VENDOR_LIMIT_MS = 3_600_000   # the vendor rule measured on phone C (BatteryCare.apk, config_fore_internal_other default)


def read(p):
    return p.read_text(encoding="utf-8") if p.exists() else ""


def app_flavor_manifest(man: str) -> str:
    """The manifest the app flavor gets: the sed line of build.sh applied by sed itself (Git for Windows has sed)."""
    line = next((l for l in read(AND / "build.sh").splitlines() if "sed -i" in l and "NodeService" in l), "")
    m = re.search(r"sed -i '([^']*)'", line)
    sed = shutil.which("sed")
    if not m or not sed:
        return ""
    with tempfile.TemporaryDirectory() as d:
        p = pathlib.Path(d) / "AndroidManifest.xml"
        p.write_text(man, encoding="utf-8")
        subprocess.run([sed, "-i", m.group(1), str(p)], check=True)
        return p.read_text(encoding="utf-8")


def renew_ms(src: str):
    m = re.search(r"RENEW_MS\s*=\s*(\d+)\s*\*\s*60\s*\*\s*1000L", src)
    return int(m.group(1)) * 60_000 if m else None


def main() -> int:
    bad = []
    svc = read(SRC / "NodeService.java")
    twin = read(SRC / "NodeServiceRelay.java")
    man = read(AND / "AndroidManifest.xml")
    ms = renew_ms(svc)
    if ms is None:
        bad.append("NodeService: no RENEW_MS (the service is never renewed)")
    elif not 0 < ms <= VENDOR_LIMIT_MS - 15 * 60_000:
        bad.append(f"NodeService: RENEW_MS {ms} ms leaves less than 15 min before the vendor hour (checked at the full hour)")
    if not twin or not re.search(r"class NodeServiceRelay extends NodeService", twin):
        bad.append("no twin service NodeServiceRelay extends NodeService")
    elif not re.search(r"int noteId\(\)\s*\{\s*return RELAY_NOTE_ID;", twin) or "7301" in twin:
        bad.append("NodeServiceRelay: no own notification id (the handover would remove the live notification)")
    ensure = svc.split("static void ensure(", 1)[1].split("\n    }\n", 1)[0] if "static void ensure(" in svc else ""
    if not re.search(r"if \(started\) \{ renewIfOld\(c\); return; \}", ensure):
        bad.append("NodeService.ensure: the watchdog's call does not renew an old service")
    renew = svc.split("static void renewIfOld(", 1)[1].split("\n    }\n", 1)[0] if "static void renewIfOld(" in svc else ""
    for need, why in ((r"SystemClock\.elapsedRealtime\(\)", "the age is not measured on the clock that runs in deep sleep"),
                      (r"now - liveSince < RENEW_MS", "no age test against RENEW_MS"),
                      (r"NodeKeeper\.exempt\(c\)", "renews without the battery exemption (a background start would fail)"),
                      (r"NodeServiceRelay\.class", "does not start the twin"),
                      (r"startForegroundService", "does not start the twin as a foreground service")):
        if not re.search(need, renew):
            bad.append("NodeService.renewIfOld: " + why)
    if re.search(r"stopSelf|stopService", renew):
        bad.append("NodeService.renewIfOld: stops the old service before the twin is in the foreground")
    create = svc.split("public void onCreate()", 1)[1].split("public int onStartCommand", 1)[0] if "public void onCreate()" in svc else ""
    fg = create.find("startForeground(noteId()")
    stop = create.find("stopService(new Intent(this, old.getClass()))")
    if fg < 0:
        bad.append("NodeService.onCreate: the foreground notification does not use noteId()")
    if stop < 0 or (fg >= 0 and stop < fg):
        bad.append("NodeService.onCreate: the twin does not stop the old service after it went into the foreground")
    destroy = svc.split("public void onDestroy()", 1)[1].split("\n    }\n", 1)[0] if "public void onDestroy()" in svc else ""
    if not re.search(r"if \(live == this\)", destroy):
        bad.append("NodeService.onDestroy: the old service of a handover marks the node's service as gone")
    if not re.search(r'<service android:name="\.NodeServiceRelay" android:exported="false" android:foregroundServiceType="dataSync"', man):
        bad.append("manifest: no twin service of type dataSync")
    diag = read(SRC / "Diag.java")
    for key in ('"service_age_s"', '"service_renewals"'):
        if key not in diag:
            bad.append(f"Diag: node.json does not name {key}")
    app = app_flavor_manifest(man)
    if app and '".NodeServiceRelay"' in app:
        bad.append("app flavor manifest still carries the twin service")
    for b in bad:
        print("FAIL", b)
    print("node_service_renew_test", "FAIL" if bad else "OK")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
