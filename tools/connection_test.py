"""Self-test and fallback-route test PC (Windows) <-> laptop (Linux), without BYTE_CHAT_TARGETS (pure discovery on the network).

Scene 1: normal (firewall rules of the package present)  -> both see each other, sending works, self-test "good"
Scene 2: laptop inbound blocked (rules removed)          -> sending still works (the laptop fetches outbound), self-test "restricted"
At the end the rules are set again (byte-firewall.sh on). Everything ends by itself (timeout).
Devices come from the environment (see testenv.py).
Usage: python tools/connection_test.py [PC program]
"""
import http.cookiejar
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import time
import urllib.request

import testenv

HERE = testenv.ROOT
SSH = testenv.SSH
O = ["-o", "BatchMode=yes", "-o", "ConnectTimeout=8"]
LAPTOP = testenv.LAPTOP_SSH
LAPTOP_EXE = "~/byte-build/target/release/byte-app"
PC_EXE = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else HERE / "target" / "release" / "byte-app.exe"


def ssh(cmd, t=40):
    return subprocess.run([SSH, *O, LAPTOP, cmd], capture_output=True, text=True, timeout=t).stdout.strip()


def laptop_start():
    ssh("[ -f ~/byte-app/data/test.pid ] && kill $(cat ~/byte-app/data/test.pid); rm -f ~/byte-app/data/test.pid; true")   # by its own PID, never by a command pattern
    ssh("rm -f ~/byte-app/data/service-address.txt; "
        f"BYTE_DATA=$HOME/byte-app/data BYTE_NAME=Ultrabook nohup timeout 150 {LAPTOP_EXE} --service > ~/byte-app/data/stdout.log 2>&1 < /dev/null & echo $! > ~/byte-app/data/test.pid")
    for _ in range(30):
        u = ssh("cat ~/byte-app/data/service-address.txt 2>/dev/null")
        if u:
            return u
        time.sleep(0.5)
    raise RuntimeError("Ultrabook service does not start")


def laptop_call(url, path, data=None):
    base, token = url.split("/?t=")
    d = f"-d '{json.dumps(data)}'" if data is not None else ""
    return json.loads(ssh(f"curl -s -b byte_t={token} {d} {base}{path}") or "null")


class Pc:
    def __init__(self):
        self.data = tempfile.mkdtemp(prefix="byteapp-conn-")
        env = dict(os.environ, BYTE_DATA=self.data, BYTE_NAME="PC")
        self.p = subprocess.Popen([str(PC_EXE), "--service"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=0x08000000)
        f = pathlib.Path(self.data) / "service-address.txt"
        for _ in range(60):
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


def wait_for(f, s=40):
    t0 = time.time()
    while time.time() - t0 < s:
        try:
            r = f()
        except Exception:
            r = None
        if r:
            return r, round(time.time() - t0, 1)
        time.sleep(1)
    return None, s


def scene(name):
    print(f"\n=== {name} ===")
    laptop_url = laptop_start()
    pc = Pc()
    try:
        laptop, s = wait_for(lambda: [n for n in pc.call("/host/chat/nearby") if n["name"] == "Ultrabook"])
        print(f"PC sees the laptop after {s} s:", bool(laptop))
        pcn, s = wait_for(lambda: [n for n in laptop_call(laptop_url, "/host/chat/nearby") if n["name"] == "PC"])
        print(f"Ultrabook sees the PC after {s} s:", bool(pcn))
        if not laptop:
            return False
        r = pc.call("/host/chat/send", {"to": laptop[0]["adr"], "m": {"text": f"PC to laptop ({name})"}})
        inbox, s = wait_for(lambda: laptop_call(laptop_url, "/host/chat/inbox"), 45)
        print(f"PC -> laptop: delivered at once={r.get('delivered')}, arrived at the laptop after {s} s:", bool(inbox))
        q, s2 = wait_for(lambda: r["id"] in pc.call("/host/chat/state")["delivered"], 45)
        print(f"Receipt at the PC after {s2} s:", bool(q))
        if pcn:
            a = laptop_call(laptop_url, "/host/chat/send", {"to": pcn[0]["adr"], "m": {"text": f"laptop to PC ({name})"}})
            e, s3 = wait_for(lambda: pc.call("/host/chat/inbox"), 45)
            print(f"Ultrabook -> PC: delivered={a.get('delivered')}, at the PC after {s3} s:", bool(e))
        time.sleep(35)  # measurement window of the self-test (30 s)
        for who, f in (("PC", lambda: pc.call("/host/connection")), ("Ultrabook", lambda: laptop_call(laptop_url, "/host/connection"))):
            v = f()
            print(f"Self-test {who}: {v['status']} | " + " | ".join(("ok: " if p["ok"] else "MISSING: ") + p["text"] for p in v["points"]))
        return bool(inbox)
    finally:
        pc.end()
        ssh("[ -f ~/byte-app/data/test.pid ] && kill $(cat ~/byte-app/data/test.pid); rm -f ~/byte-app/data/test.pid; true")   # by its own PID, never by a command pattern


if __name__ == "__main__":
    ok1 = scene("1 normal")
    ssh("sudo -n sh ~/byte-app/data/byte-firewall.sh off >/dev/null; sudo -n ufw status | grep -c 4747")
    ok2 = scene("2 laptop inbound blocked")
    print("\nSetting the rules again:", ssh("sudo -n sh ~/byte-app/data/byte-firewall.sh on"))
    print("RESULT: normal =", ok1, "| inbound blocked =", ok2)
