"""Proof on a real Android device: start the app, open settings, switch the design (Current, then Network), screenshots.
Operation through the accessibility structure (uiautomator), i.e. through the labels of the buttons, not through
guessed coordinates. At the end the previously visible app comes back to the front.

python tools/phone_d_proof.py TARGET_DIR [DEVICE]
"""
import pathlib
import re
import subprocess
import sys
import time

import testenv

TARGET = pathlib.Path(sys.argv[1])
DEVICE = sys.argv[2] if len(sys.argv) > 2 else testenv.PHONE


def adb(*a, t=30):
    return subprocess.run(["adb", "-s", DEVICE, *a], capture_output=True, timeout=t)


def picture(name):
    TARGET.mkdir(parents=True, exist_ok=True)
    (TARGET / name).write_bytes(adb("exec-out", "screencap", "-p").stdout)
    print("Picture:", TARGET / name)


def nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/byte_ui.xml")
    x = adb("exec-out", "cat", "/sdcard/byte_ui.xml").stdout.decode("utf-8", "replace")
    return re.findall(r'<node [^>]*?(?:text|content-desc)="([^"]*)"[^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', x) + \
        [(m[4], m[0], m[1], m[2], m[3]) for m in re.findall(r'<node [^>]*?bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"[^>]*?content-desc="([^"]*)"', x)]


def tap(label, tries=4):
    for _ in range(tries):
        for name, x1, y1, x2, y2 in nodes():
            if name.strip() == label:
                x, y = (int(x1) + int(x2)) // 2, (int(y1) + int(y2)) // 2
                adb("shell", "input", "tap", str(x), str(y))
                print(f"tapped: {label} ({x},{y})")
                return True
        time.sleep(1.5)
    print("not found:", label)
    return False


def main():
    before = adb("shell", "dumpsys window | grep -m1 mCurrentFocus").stdout.decode()
    m = re.search(r"u0 ([\w.]+)/([\w.$]+)\}", before)
    print("in front before:", m.group(0) if m else before.strip())
    adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
    adb("shell", "am", "start", "-S", "-n", "org.bytenet.app/.MainActivity")
    time.sleep(8)
    tap("Go")
    time.sleep(2)
    picture("android-start.png")
    tap("Settings")
    time.sleep(2)
    picture("android-settings-network.png")
    tap("Design Current")
    time.sleep(2)
    picture("android-settings-current.png")
    tap("Design Network")
    time.sleep(2)
    picture("android-settings-network-back.png")
    tap("Details")
    time.sleep(2)
    picture("android-details.png")
    if m:
        adb("shell", "am", "start", "-n", f"{m.group(1)}/{m.group(2)}")
        time.sleep(2)
        print("in front again:", adb("shell", "dumpsys window | grep -m1 mCurrentFocus").stdout.decode().strip())


if __name__ == "__main__":
    main()
