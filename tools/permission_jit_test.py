"""Permissions just in time (owner 30.12.2026): the Wi-Fi scan permission is never asked on first start, never a
warning or a Repair reason on the start page, never asked from the automatic auto-connect, and always named the way the
phone's own settings name it (Android 13+: «Nearby devices», older: «Location»).

Static checks on the sources (the Java behaviour itself is compiled by tools/hotspot_test.py).
Run: python tools/permission_jit_test.py
"""
import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
SRC = ROOT / "platforms" / "android" / "src" / "org" / "bytenet" / "app"
fails = 0


def check(name, ok):
    global fails
    print(("ok    " if ok else "FAIL  ") + name)
    fails += 0 if ok else 1


con = (SRC / "Connection.java").read_text(encoding="utf-8")
hm = (SRC / "HotspotManager.java").read_text(encoding="utf-8")
ma = (SRC / "MainActivity.java").read_text(encoding="utf-8")
cj = (ROOT / "ui" / "connect.js").read_text(encoding="utf-8")

groups = con[con.index("private static Object[][] groups()"):con.index("static String[] bluetoothPermissions()")]
check("first-start groups ask no location", "ACCESS_FINE_LOCATION" not in groups)
check("first-start groups ask no nearby devices", "NEARBY_WIFI_DEVICES" not in groups)
check("scan title: Nearby devices from Android 13, Location before",
      re.search(r'scanTitle\(\)\s*\{\s*return Build\.VERSION\.SDK_INT >= 33 \? "Nearby devices" : "Location";', con) is not None)
check("scan permission matches the title (33 = NEARBY_WIFI_DEVICES, else FINE_LOCATION)",
      'Build.VERSION.SDK_INT >= 33 ? "android.permission.NEARBY_WIFI_DEVICES" : Manifest.permission.ACCESS_FINE_LOCATION' in hm)
selftest = con[con.index("String connection()"):]
check("self-test: no «Permissions missing» line", "Permissions missing" not in selftest)
check("self-test: permissions never a Repair reason", '.put("repair", blocked > 0)' in selftest)
check("self-test: permissions never «restricted»/«problem»", "rf.length() > 0 ?" not in selftest and "rf.length() > 0 ||" not in selftest)
search = hm[hm.index("String search(boolean ask)"):]
search = search[:search.index("return json();")]
check("hotspot search(false) asks nothing", "if (!ask) {" in search.split("else if")[0])
check("hotspot asks through askScan, never the old group ask()", ".vb.ask()" not in hm)
check("JS bridge has hotspotScan = search(false)", "hotspotScan() { return hm == null ? \"{}\" : hm.search(false); }" in ma)
check("auto-connect passes quiet to the hotspot search", "await Hotspot.search(quiet);" in cj)
check("quiet search uses hotspotScan", '"hotspotScan"' in cj and "async search(quiet)" in cj)
check("no hint names «Allow location» on Android 13+", '"Allow location to find BYTE hotspots."' not in hm)
setpath = con[con.index("String setPath("):] if "String setPath(" in con else con
setpath = setpath[:setpath.index("void openPathSettings")]
check("switching the Wi-Fi way (also automatic at start) asks no scan permission",
      '!id.equals("wifi") && !id.equals("hotspot")' in setpath)
cn = (ROOT / "ui" / "connection.js").read_text(encoding="utf-8")
check("first-start dialog: asked once for good (localStorage), not per session", 'localStorage.setItem("byte.permissionsAsked", "1")' in cn and "this.answered()" in cn)
check("first-start dialog never reopens itself when coming back", "this.show(this.read()); });" not in cn)
check("first-start dialog is opaque (no see-through glass)", ".glass.permissions-box{" in cn and "var(--ground)" in cn)
print(f"--- {'all checks passed' if not fails else str(fails) + ' check(s) failed'}")
sys.exit(1 if fails else 0)
