"""BYTE hotspot test without radio hardware: shared naming with the node and the rule HotspotManager.decide.

Needs the JDK and android.jar from ANDROID_TOOLS (like platforms/android/build.sh) and a real org.json jar
(BYTE_JSON_JAR; the android.jar one only has stubs). ChatService.java is looked up in the app folder next to this tool.
"""
import os
import pathlib
import subprocess
import sys
import tempfile

HERE = pathlib.Path(__file__).resolve().parent
REL = pathlib.Path("platforms") / "android" / "src" / "org" / "bytenet" / "app"
# ChatService.java: in this checkout, or in the main checkout while platforms/android is not committed there yet
APP = next((p / REL for p in (HERE.parent, pathlib.Path(r"C:\Users\user\projekte\byte-app")) if (p / REL / "ChatService.java").exists()), HERE.parent / REL)
W = pathlib.Path(os.environ.get("ANDROID_TOOLS", r"C:\Users\user\projekte\_werkzeuge\android"))
JDK = next(W.glob("jdk-17*")) / "bin"
JAR = W / "sdk" / "platforms" / "android-34" / "android.jar"
JSON = pathlib.Path(os.environ.get("BYTE_JSON_JAR", r"C:\Users\user\projekte\assistant\state\tmp\x25519test\lib\json.jar"))


def main():
    own = HERE.parent / REL
    # HotspotManager refers to MainActivity (and so to the rest of the app): compile the whole app, run only the pure parts
    src = [APP / "ChatService.java"] + sorted(p for p in own.glob("*.java") if p.name != "ChatService.java") + [HERE / "hotspot" / "HotspotTest.java"]
    missing = [str(s) for s in src + [JAR, JSON] if not s.exists()]
    if missing:
        sys.exit("missing: " + ", ".join(missing))
    sep = os.pathsep
    with tempfile.TemporaryDirectory() as out:
        c = subprocess.run([str(JDK / "javac"), "-cp", f"{JSON}{sep}{JAR}", "-encoding", "UTF-8", "-nowarn", "-d", out, *map(str, src)])
        if c.returncode:
            sys.exit(c.returncode)
        sys.exit(subprocess.run([str(JDK / "java"), "-cp", f"{out}{sep}{JSON}{sep}{JAR}", "org.bytenet.app.HotspotTest"]).returncode)


if __name__ == "__main__":
    main()
