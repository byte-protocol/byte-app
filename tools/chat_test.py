"""Real chat test PC (Windows) <-> laptop (Linux) with the desktop app in service mode.

1. Start both services (the laptop over SSH, with timeout, ends by itself).
2. PC sees the laptop nearby and sends text -> the laptop receives and decrypts; delivery receipt comes back.
3. Stop the laptop service, PC sends -> "in transit"; start the laptop again -> the letter arrives by itself.
4. Low-quality picture (JPEG) as a message.
All services are stopped at the end. Devices come from the environment (see testenv.py).
"""
import base64
import http.cookiejar
import json
import os
import pathlib
import subprocess
import tempfile
import time
import urllib.request

import testenv

HERE = testenv.ROOT
SSH = testenv.SSH
O = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=8"]
LAPTOP = testenv.LAPTOP_SSH
LAPTOP_IP, PC_IP = testenv.LAPTOP_IP, testenv.PC_IP


def ssh(cmd, t=30):
    return subprocess.run([SSH, *O, LAPTOP, cmd], capture_output=True, text=True, timeout=t).stdout.strip()


def laptop_start():
    laptop_stop()
    ssh("rm -f ~/byte-app/data/service-address.txt; mkdir -p ~/byte-app/data; "
        f"BYTE_DATA=$HOME/byte-app/data BYTE_NAME=Ultrabook BYTE_CHAT_TARGETS={PC_IP} nohup timeout 400 ~/byte-app/byte-app --service "
        "> ~/byte-app/data/stdout.log 2>&1 < /dev/null & echo $! > ~/byte-app/data/pid")
    for _ in range(30):
        u = ssh("cat ~/byte-app/data/service-address.txt 2>/dev/null")
        if u:
            return u
        time.sleep(0.5)
    raise RuntimeError("Ultrabook service does not start: " + ssh("tail -5 ~/byte-app/data/stdout.log"))


def laptop_stop():
    ssh("test -f ~/byte-app/data/pid && kill $(cat ~/byte-app/data/pid) 2>/dev/null; rm -f ~/byte-app/data/pid; true")


def laptop_call(url, path):
    base, token = url.split("/?t=")
    return json.loads(ssh(f"curl -s -b byte_t={token} {base}{path}") or "null")


class Pc:
    def __init__(self):
        self.data = tempfile.mkdtemp(prefix="byteapp-chat-")
        env = dict(os.environ, BYTE_DATA=self.data, BYTE_NAME="PC", BYTE_CHAT_TARGETS=LAPTOP_IP)
        self.p = subprocess.Popen([str(HERE / "target" / "release" / "byte-app.exe"), "--service"], env=env,
                                  stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=0x08000000)
        f = pathlib.Path(self.data) / "service-address.txt"
        for _ in range(50):
            if f.exists():
                break
            time.sleep(0.1)
        url = f.read_text().strip()
        self.base = url.split("/?")[0]
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.op.open(url).read()

    def call(self, path, data=None):
        rq = urllib.request.Request(self.base + path, data=json.dumps(data).encode() if data is not None else None, method="POST" if data is not None else "GET")
        return json.loads(self.op.open(rq, timeout=20).read())

    def end(self):
        self.p.terminate()
        self.p.wait(10)
        return (pathlib.Path(self.data) / "byte-app.log").read_text(encoding="utf-8")


def wait_for(f, s=20):
    t0 = time.time()
    while time.time() - t0 < s:
        r = f()
        if r:
            return r, round(time.time() - t0, 1)
        time.sleep(0.5)
    return None, s


def main():
    laptop_url = laptop_start()
    print("Ultrabook service:", laptop_url.split("/?")[0])
    pc = Pc()
    try:
        laptop, s = wait_for(lambda: [n for n in pc.call("/host/chat/nearby") if n["name"] == "Ultrabook"])
        print(f"1) PC sees the laptop after {s} s:", bool(laptop))
        laptop_adr = laptop[0]["adr"]
        t0 = time.time()
        r = pc.call("/host/chat/send", {"to": laptop_adr, "m": {"text": "Hello laptop, this is the PC (test 1)"}})
        ms = round((time.time() - t0) * 1000)
        print(f"2) sent: {r} in {ms} ms")
        inbox, s = wait_for(lambda: laptop_call(laptop_url, "/host/chat/inbox"))
        print(f"   laptop inbox after {s} s:", json.dumps(inbox)[:300])
        q, s = wait_for(lambda: r["id"] in pc.call("/host/chat/state")["delivered"])
        print(f"   delivery receipt at the PC after {s} s:", bool(q))
        # store and forward: recipient gone
        laptop_stop()
        time.sleep(1)
        r2 = pc.call("/host/chat/send", {"to": laptop_adr, "m": {"text": "This message waits in transit (test 2)"}})
        print("3) laptop off, sent:", r2, "| PC state:", {k: v for k, v in pc.call("/host/chat/state").items() if k in ("outbox", "in_transit")})
        laptop_url = laptop_start()
        inbox2, s = wait_for(lambda: laptop_call(laptop_url, "/host/chat/inbox"), 40)
        print(f"   laptop back on, the letter arrived by itself after {s} s:", json.dumps(inbox2)[:200])
        # small picture
        from PIL import Image
        import io
        im = Image.open(HERE / "ui" / "images" / "app-icon-round.png").convert("RGB")
        im.thumbnail((480, 480))
        b = io.BytesIO()
        im.save(b, "JPEG", quality=50)
        picture = "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()
        r3 = pc.call("/host/chat/send", {"to": laptop_adr, "m": {"image": picture}})
        inbox3, s = wait_for(lambda: laptop_call(laptop_url, "/host/chat/inbox"))
        print(f"4) picture of {len(b.getvalue())} bytes sent: delivered={r3.get('delivered')}, at the laptop after {s} s:",
              bool(inbox3 and inbox3[0]["m"].get("image", "").startswith("data:image/jpeg")))
        # reply laptop -> PC
        base, token = laptop_url.split("/?t=")
        pc_adr = [n for n in laptop_call(laptop_url, "/host/chat/nearby") if n["name"] == "PC"][0]["adr"]
        reply = ssh(f"curl -s -b byte_t={token} -d '{json.dumps({'to': pc_adr, 'm': {'text': 'Reply from the laptop'}})}' {base}/host/chat/send")
        print("5) laptop replies:", reply)
        e, s = wait_for(lambda: pc.call("/host/chat/inbox"))
        print(f"   PC inbox after {s} s:", json.dumps(e)[:200])
    finally:
        laptop_stop()
        log = pc.end()
        print("--- PC log ---\n" + log[-900:])
        print("--- laptop log ---\n" + ssh("tail -12 ~/byte-app/data/byte-app.log"))
        print("laptop processes afterwards:", ssh("ps -eo args | grep -c \"^$HOME/byte-app/byte-app\""))


if __name__ == "__main__":
    main()
