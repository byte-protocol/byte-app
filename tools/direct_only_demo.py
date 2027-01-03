"""Real demo of "direct only" on three devices through the app interface of the mesh nodes:
the PC shares internet for free (direct only, the default) -> phone via laptop to the PC is rejected at the PC; laptop direct
works; with "Others may pass on my internet" the phone -> laptop -> PC route works too. Afterwards the PC is as before.
Output as JSON lines (proof). Devices: see the mesh repository (devices.py) and testenv.py."""
import json
import os
import sys
import time

import testenv

sys.path.insert(0, str(testenv.MESH_DIR))
os.chdir(testenv.MESH_DIR)
import devices as g  # noqa: E402

ids = {n: g.api(n, "/api/info", timeout=10) for n in g.PORTS}
idn = {n: (i.get("id") or i.get("node")) for n, i in ids.items()}
st = {n: g.api(n, "/api/status", timeout=10) for n in g.PORTS}
full = {n: next((x["node"] for x in st["Phone D"]["targets"]["recipients"] if x["name"] == n), None) for n in ("Ultrabook", "PC")}
full["PC"] = full["PC"] or idn["PC"]
pc_old = dict(st["PC"]["exit"])
print("IDs:", {n: (v or "")[:12] for n, v in full.items()}, "PC exit before:", pc_old)


def browser(who, hops, form="reader_mode"):
    t0 = time.time()
    try:
        r = g.api(who, "/api/browser", {"target": {"type": "web"}, "address": "https://example.com/", "form": form, "hops": hops}, timeout=90)
        return {"ok": True, "route": r["stat"]["route"], "bytes": r["stat"]["bytes"], "cost": r["stat"]["cost"], "ms": round((time.time() - t0) * 1000),
                "title_in_html": "Example Domain" in r["html"]}
    except Exception as e:  # noqa: BLE001
        text = getattr(e, "read", lambda: b"")().decode("utf-8", "replace") or str(e)
        return {"ok": False, "error": text[:200], "ms": round((time.time() - t0) * 1000)}


try:
    print("1 PC shares for free:", json.dumps(g.api("PC", "/api/settings", {"exit": {"active": True, "price": 0, "direct_only": None}})["exit"]))
    time.sleep(3)
    print("2 phone -> laptop -> PC (second hop):", json.dumps(browser("Phone D", [full["Ultrabook"], full["PC"]])))
    print("3 laptop -> PC (direct):", json.dumps(browser("Ultrabook", [full["PC"]])))
    print("4 phone -> PC (direct over Wi-Fi):", json.dumps(browser("Phone D", [full["PC"]])))
    print("5 PC allows passing on:", json.dumps(g.api("PC", "/api/settings", {"exit": {"direct_only": False}})["exit"]))
    time.sleep(3)
    print("6 phone -> laptop -> PC:", json.dumps(browser("Phone D", [full["Ultrabook"], full["PC"]])))
    ev = [e for e in g.api("PC", "/api/status")["events"] if e["type"] == "rejected"]
    print("PC event rejected:", json.dumps(ev[-1:]))
finally:
    print("back:", json.dumps(g.api("PC", "/api/settings", {"exit": {"active": True, "price": pc_old.get("price", 2), "direct_only": None}})["exit"]))
