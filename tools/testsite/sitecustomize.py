"""Put this folder on PYTHONPATH of a test (testenv.quiet_env) and every node the app's exe starts from it keeps off the real
hotspot of this PC: before mesh.node is imported, hotspot.json {"enabled": false, "share": false} is written into the data
folder named by the node's --config (the default of a node is «hotspot enabled»; a test node must never touch it)."""
import json
import os
import sys

try:
    a = getattr(sys, "orig_argv", None) or sys.argv
    if "mesh.node" in a and "--config" in a:
        cfg = json.load(open(a[a.index("--config") + 1], encoding="utf-8"))
        d = cfg.get("data_dir")
        if d:
            os.makedirs(d, exist_ok=True)
            p = os.path.join(d, "hotspot.json")
            if not os.path.exists(p):
                json.dump({"enabled": False, "share": False}, open(p, "w"))
except Exception:   # noqa: BLE001  # a test helper never stops the node from starting
    pass
