"""Real test "contacts through phone numbers": PC (new desktop app in service mode), laptop (Linux service) and phone
(real Android app, screenshots). Test numbers only, no real SMS (dry run). Usage:
  python contacts_devices_test.py IMAGES_DIR APK PC_EXE
PC and laptop run the logic of ui/numbers.js inside the node process (nr_node.js), the phone inside the app itself.
Devices come from the environment (see testenv.py)."""
import json
import os
import pathlib
import subprocess
import sys
import tempfile
import time
import urllib.request

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(pathlib.Path(__file__).parent))
import chat_test as ct  # noqa: E402
import testenv  # noqa: E402

IMAGES, APK, EXE = pathlib.Path(sys.argv[1]), sys.argv[2], sys.argv[3]
PACKAGE = os.environ.get("PACKAGE", "org.bytenet.app")   # own test package, so other agents on the same device are not disturbed
ACTIVITY = f"{PACKAGE}/org.bytenet.app.MainActivity"
PHONE, PHONE_IP = testenv.PHONE, testenv.PHONE_IP
HERE = pathlib.Path(__file__).resolve().parent
A, B, C, D = "+1 415 555 0101", "+1 415 555 0102", "+1 415 555 0103", "+1 415 555 0199"   # test numbers (PC, laptop, phone, nobody)


def adb(*a, t=30):
    return subprocess.run(["adb", "-s", PHONE, *a], capture_output=True, timeout=t)


def foreground():
    # bring our own test app to the front again (other agents use the same phone); without -S, the page is kept
    adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
    adb("shell", "am", "start", "-n", ACTIVITY)
    time.sleep(0.8)


def picture(n):
    foreground()
    IMAGES.mkdir(parents=True, exist_ok=True)
    (IMAGES / n).write_bytes(adb("exec-out", "screencap", "-p").stdout)
    print("Picture:", n)


def call(url, path, data=None):
    base, token = url.split("/?t=")
    rq = urllib.request.Request(base + path, data=json.dumps(data).encode() if data is not None else None,
                                headers={"Cookie": "byte_t=" + token}, method="POST" if data is not None else "GET")
    return json.loads(urllib.request.urlopen(rq, timeout=20).read())


def main():
    adb("install", "-r", APK, t=120)
    adb("shell", "input", "keyevent", "KEYCODE_WAKEUP")
    adb("shell", "am", "force-stop", PACKAGE)
    adb("shell", "am", "start", "-n", ACTIVITY)
    time.sleep(6)
    data = tempfile.mkdtemp(prefix="byteapp-contacts-")
    env = dict(os.environ, BYTE_DATA=data, BYTE_NAME="PC", BYTE_CHAT_TARGETS=f"{PHONE_IP}")
    pc = subprocess.Popen([EXE, "--service"], env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=0x08000000)
    f = pathlib.Path(data) / "service-address.txt"
    for _ in range(60):
        if f.exists():
            break
        time.sleep(0.2)
    pc_url = f.read_text().strip()
    # laptop (Linux, Node 22): the same logic check as on the PC, on the real device. The chat service there does not take part in this version:
    # a foreign BYTE program holds the announce port 47471 and the Linux program cannot be rebuilt on the laptop.
    ct.ssh("mkdir -p ~/byte-app/nr/ui ~/byte-app/nr/tools")
    for p in ("numbers.js", "phone.js"):
        subprocess.run(["scp", str(HERE.parent / "ui" / p), f"{ct.LAPTOP}:byte-app/nr/ui/{p}"], check=True, capture_output=True)
    subprocess.run(["scp", str(HERE / "numbers_test.js"), f"{ct.LAPTOP}:byte-app/nr/tools/numbers_test.js"], check=True, capture_output=True)
    print("PC:", pc_url.split("/?")[0])
    result = {}
    try:
        subprocess.run(["adb", "-s", PHONE, "forward", "--remove-all"], capture_output=True)
        pid = adb("shell", f"pidof {PACKAGE}").stdout.decode().strip()
        adb("forward", "tcp:9444", f"localabstract:webview_devtools_remote_{pid}")
        with sync_playwright() as p:
            b = p.chromium.connect_over_cdp("http://127.0.0.1:9444")
            pg = next(x for c in b.contexts for x in c.pages if "app.byte.invalid" in x.url)
            pg.wait_for_timeout(2500)
            pg.evaluate("NrApp.d.z.on=false; NrApp.d.z.mine=null; NrApp.d.z.book=[]; NrApp.d.z.requests=[]; NrApp.d.z.smsConfirmed=false")   # only the own state
            pg.evaluate("S.settings.setUp=true; S.settings.home='US'; save(); S.back=[]; go('chat',{noHistory:true})")
            pg.wait_for_timeout(1200)
            picture("k1-chat-with-phone-book-card.png")
            foreground()
            pg.click('[data-go="phonecontacts"]')
            pg.wait_for_timeout(1000)
            picture("k2-take-part-explanation.png")
            pc_p = subprocess.Popen(["node", str(HERE / "nr_node.js"), pc_url, "PC", A, f"Laptop={B};Phone={C}", "100"], stdout=subprocess.PIPE, text=True)
            pg.fill("#nr-mine", C)
            pg.wait_for_timeout(500)
            picture("k3-own-number.png")
            pg.evaluate("NrApp.fetchBook=async()=>0")   # no phone book dialog on the phone, the real contacts stay unread
            foreground()
            pg.click("#nr-on")
            pg.wait_for_timeout(1500)
            pg.evaluate("NrApp.dryRun=true")
            # test list instead of the phone book (the real contacts are never read)
            pg.evaluate(f"NrApp.d.loadBook([{{name:'PC-Test',number:'{A}'}},{{name:'Laptop-Test',number:'{B}'}},{{name:'Unknown-Test',number:'{D}'}}]).then(()=>{{draw();NrApp.d.reconcile()}})")
            for _ in range(5):
                foreground()
                pg.wait_for_timeout(5000)
            picture("k4-contact-list-has-byte.png")
            result["phone_book"] = pg.evaluate("NrApp.d.z.book.map(b=>[b.name,b.status])")
            result["phone_chats"] = pg.evaluate("Object.values(S.chats).map(k=>k.name)")
            foreground()
            pg.click('[data-invite="2"]')
            pg.wait_for_timeout(800)
            picture("k5-confirm-invitation.png")
            foreground()
            pg.click("#nr-sms-yes")
            pg.wait_for_timeout(500)
            foreground()
            pg.click('[data-invite="2"]')
            pg.wait_for_timeout(1200)
            picture("k6-invitation-dry-run.png")
            result["invitation_status"] = pg.evaluate("NrApp.d.z.book[2].status")
            # open the chat on the phone, reply (like a user), picture of the conversation
            foreground()
            pg.click('[data-chat]')
            pg.wait_for_timeout(1500)
            pg.fill("#c-text", "Hello PC, this is the phone. Reply over BYTE.")
            pg.click("#c-go")
            pg.wait_for_timeout(8000)
            picture("k7-conversation-pc-phone.png")
            result["phone_conversation"] = pg.evaluate("Object.values(S.chats).filter(k=>k.number).flatMap(k=>k.messages.map(m=>[m.me?'Phone':k.name, m.text, !!m.delivered]))")
        result["pc_node"] = json.loads(pc_p.communicate(timeout=120)[0] or "null")
        result["laptop_logic_test"] = ct.ssh("cd ~/byte-app/nr/tools && node numbers_test.js 2>&1", t=120)
    finally:
        pc.terminate()
    print(json.dumps(result, indent=1))
    (IMAGES / "contacts_result.json").write_text(json.dumps(result, indent=1), encoding="utf-8")


main()
