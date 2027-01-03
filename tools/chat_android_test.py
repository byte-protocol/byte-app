"""Real chat test phone (Android app) <-> PC (desktop app in service mode).

The PC sees the phone and sends text; the Android app shows it (screenshot); the phone replies through the UI
(adb input), the PC receives. The PC service is stopped at the end.
"""
import json
import os
import pathlib
import subprocess
import sys
import time

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import testenv  # noqa: E402
from chat_test import Pc, wait_for  # noqa: E402

PHONE = testenv.PHONE
PHONE_IP = testenv.PHONE_IP
PICTURES = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(".")


def adb(*a, t=20):
    return subprocess.run(["adb", "-s", PHONE, *a], capture_output=True, timeout=t)


def picture(name):
    (PICTURES / name).write_bytes(adb("exec-out", "screencap", "-p").stdout)
    print("   picture:", name)


def main():
    os.environ["BYTE_CHAT_TARGETS"] = PHONE_IP
    import chat_test
    chat_test.LAPTOP_IP = PHONE_IP
    pc = Pc()
    try:
        phone, s = wait_for(lambda: [n for n in pc.call("/host/chat/nearby") if n["name"] != "PC"], 30)
        print(f"1) PC sees the phone after {s} s:", phone)
        if not phone:
            return
        t0 = time.time()
        r = pc.call("/host/chat/send", {"to": phone[0]["adr"], "m": {"text": "Hello phone, this is the PC. End-to-end encrypted."}})
        print(f"2) PC sends: {r} ({round((time.time() - t0) * 1000)} ms)")
        q, s = wait_for(lambda: r["id"] in pc.call("/host/chat/state")["delivered"], 30)
        print(f"   delivery receipt from the phone after {s} s:", bool(q))
        time.sleep(4)
        picture("phone-chat-list.png")
        return pc, phone[0]
    finally:
        pass


if __name__ == "__main__":
    PICTURES.mkdir(parents=True, exist_ok=True)
    result = main()
    if result:
        pc, phone = result
        print("PC service keeps running for step 2, PID", pc.p.pid)
        pathlib.Path(PICTURES / "pc_service.json").write_text(json.dumps({"pid": pc.p.pid, "base": pc.base, "data": pc.data}))
        # step 2 (reply from the phone) is done by the caller over adb; then read the inbox and finish
        print("Waiting for the reply from the phone (max 90 s) ...")
        e, s = wait_for(lambda: pc.call("/host/chat/inbox"), 90)
        print(f"3) PC inbox after {s} s:", json.dumps(e)[:300])
        print("--- PC log ---\n" + pc.end()[-700:])
