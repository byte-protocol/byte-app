"""The chat knocks on LAN neighbours only, never over mobile data or a VPN (release watch run 28, 1.1.2027).
Found on real phones with Android's own counters (dumpsys netstats, uid of org.bytenet.app): the phone B on mobile data sent
41.7 MB each 2 hours and received 0.4 MB, 171 bytes a packet, 33.7 packets a second; the phone F sent 81 MB over mobile
data in a day and a half and received 0.7 MB. A capture of the PC showed the packets: the chat beacon {"byte_chat":1,...}
to port 47471, one to each of 253 addresses of every own /24 every 15 s. Two ccmni links = 506 knocks each 15 s = the
measured 33.7 packets a second, about 500 MB of mobile data a day for nothing.

Checks: LanSweep.sweepable compiled and run with the JDK alone (no Android jar needed), ChatService.localNetwork uses it and
sends its 3 s broadcast only with a LAN; the desktop chat (chat.rs) skips tunnel and mobile cards the same way.
Usage: python tools/chat_sweep_test.py [OUT_DIR]   (OUT_DIR is ignored; run_app_tests.py passes it)
"""
import os
import pathlib
import re
import shutil
import subprocess
import sys
import tempfile

ROOT = pathlib.Path(__file__).resolve().parents[1]
SRC = ROOT / "platforms" / "android" / "src" / "org" / "bytenet" / "app"
RS = ROOT / "platforms" / "desktop" / "src" / "chat.rs"

# name, prefix length, point-to-point -> may the chat knock on the /24?
CASES = [
    ("wlan0", 24, False, True), ("p2p0", 24, False, True), ("ap0", 24, False, True), ("swlan0", 24, False, True),
    ("eth0", 24, False, True), ("rndis0", 24, False, True),   # Wi-Fi, hotspot, Wi-Fi Direct group, cable, USB tethering
    ("ccmni0", 8, False, False), ("ccmni1", 8, False, False),  # the phone B's two mobile data links (MediaTek)
    ("rmnet_data0", 8, False, False), ("rmnet_data2", 24, False, False),   # the Moto's (Qualcomm)
    ("v4-rmnet_data0", 29, False, False), ("clat4", 29, False, False),
    ("tun0", 32, False, False), ("tun0", 24, False, False),   # the phone B's WireGuard app, as /32 and as a /24
    ("wg0", 24, False, False), ("ppp0", 24, False, False), ("TUN0", 24, False, False),
    ("wlan1", 32, False, False), ("wlan2", 24, True, False),   # a /32 or a point-to-point link has no neighbours
]

JAVA_TEST = """package org.bytenet.app;
public class SweepCheck {
    public static void main(String[] a) {
        int bad = 0;
        for (int i = 0; i < a.length; i += 4) {
            boolean got = LanSweep.sweepable(a[i], Integer.parseInt(a[i + 1]), Boolean.parseBoolean(a[i + 2]));
            boolean want = Boolean.parseBoolean(a[i + 3]);
            System.out.println((got == want ? "ok   " : "FAIL ") + a[i] + " /" + a[i + 1] + (Boolean.parseBoolean(a[i + 2]) ? " p2p" : "") + " -> " + got);
            if (got != want) bad++;
        }
        System.exit(bad == 0 ? 0 : 1);
    }
}
"""


def jdk_bin():
    w = pathlib.Path(os.environ.get("ANDROID_TOOLS", r"C:\Users\user\projekte\_werkzeuge\android"))
    for j in sorted(w.glob("jdk-17*")):
        if (j / "bin").exists():
            return j / "bin"
    javac = shutil.which("javac")
    return pathlib.Path(javac).parent if javac else None


def java_cases() -> int:
    b = jdk_bin()
    if not b:
        print("SKIP java: no JDK (ANDROID_TOOLS/jdk-17* or javac on PATH)")
        return 0
    with tempfile.TemporaryDirectory() as d:
        t = pathlib.Path(d) / "SweepCheck.java"
        t.write_text(JAVA_TEST, encoding="utf-8")
        exe = ".exe" if os.name == "nt" else ""
        c = subprocess.run([str(b / ("javac" + exe)), "-encoding", "UTF-8", "-nowarn", "-d", d, str(SRC / "LanSweep.java"), str(t)])
        if c.returncode:
            print("FAIL javac LanSweep.java")
            return 1
        args = [x for n, p, pp, want in CASES for x in (n, str(p), str(pp).lower(), str(want).lower())]
        return subprocess.run([str(b / ("java" + exe)), "-cp", d, "org.bytenet.app.SweepCheck", *args]).returncode


def source_checks() -> int:
    bad = 0
    chat = (SRC / "ChatService.java").read_text(encoding="utf-8")
    body = chat[chat.index("static List<String> localNetwork()"):]
    body = body[:body.index("\n    }\n")]
    if "LanSweep.sweepable(ni.getName(), ia.getNetworkPrefixLength(), ni.isPointToPoint())" not in body:
        print("FAIL ChatService.localNetwork does not ask LanSweep.sweepable")
        bad += 1
    if not re.search(r'if \(!localNetwork\(\)\.isEmpty\(\)\) try \{ sendUdp\(d, new DatagramPacket\(r, r\.length, InetAddress\.getByName\("255\.255\.255\.255"\)', chat):
        print("FAIL ChatService sends the 3 s broadcast without a LAN (it leaves over mobile data)")
        bad += 1
    rs = RS.read_text(encoding="utf-8")
    fn = rs[rs.index("fn local_network()"):]
    fn = fn[:fn.index("\n}\n")]
    if "sweepable(" not in fn:
        print("FAIL chat.rs local_network does not skip tunnel and mobile cards")
        bad += 1
    if "fn sweepable_names_and_masks" not in rs:
        print("FAIL chat.rs has no unit test for sweepable")
        bad += 1
    print("ok   sources" if not bad else f"{bad} source check(s) red")
    return bad


def main() -> int:
    bad = source_checks() + java_cases()
    print("chat_sweep_test:", "green" if not bad else "RED")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
