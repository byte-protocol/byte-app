"""Shared settings of the device tests. Everything device-specific comes from environment variables
(no addresses, user names or paths are stored in the repository)."""
import json
import os
import pathlib

ROOT = pathlib.Path(__file__).resolve().parent.parent
# adb serial / address of the Android test phone, its Wi-Fi address, the Linux test laptop (ssh) and the PC
PHONE = os.environ.get("BYTE_TEST_PHONE", "192.0.2.10:5555")
PHONE_IP = os.environ.get("BYTE_TEST_PHONE_IP", "192.0.2.10")
LAPTOP_SSH = os.environ.get("BYTE_TEST_LAPTOP", "user@192.0.2.20")
LAPTOP_IP = os.environ.get("BYTE_TEST_LAPTOP_IP", "192.0.2.20")
PC_IP = os.environ.get("BYTE_TEST_PC_IP", "192.0.2.30")
SSH = os.environ.get("BYTE_TEST_SSH", "ssh")
# the mesh node repository (mesh node: devices.py, .secret.json)
MESH_DIR = pathlib.Path(os.environ.get("BYTE_MESH_DIR", str(ROOT.parent / "byte-mesh")))


def mesh_token():
    return json.load(open(MESH_DIR / ".secret.json"))["token"]


def lab_name_price(node):
    """A lab network has no reward rounds, so the price of a bought name (relay days x the day wage of a relay place,
    mesh/nameprice.py) would be astronomical: give the node a test wage (a place earns 1 BYTE a day, flat) and a round clock.
    Same as tests/test_identity.py in byte-mesh."""
    node.names.wage_fn, node.names.round_fn = (lambda r0, r1: (100 * (r1 - r0) // 144, 1)), (lambda t: 10_000)


def quiet_close(browser):
    """Closes a Playwright browser without «Task exception was never retrieved»: the pages poll the node through
    expose_function callbacks; a reply that arrives after the page is gone raised TargetClosedError. Park every page on
    about:blank first (stops the polling), give the last replies a moment, then close."""
    import time
    for ctx in browser.contexts:
        for pg in ctx.pages:
            try:
                pg.goto("about:blank")
            except Exception:   # noqa: BLE001
                pass
    time.sleep(1.0)
    browser.close()


def free_ports(n):
    """n distinct TCP ports on 127.0.0.1 that can be bound right now (the fixed ports of old tests fell into the ranges
    Windows reserves, WSAEACCES 10013, or collided with parallel runs)."""
    import socket
    socks = [socket.socket() for _ in range(n)]
    try:
        for s in socks:
            s.bind(("127.0.0.1", 0))
        return [s.getsockname()[1] for s in socks]
    finally:
        for s in socks:
            s.close()


def quiet_env(env):
    """env of a test that starts the app's exe: the nodes it spawns keep off this PC's real hotspot (tools/testsite)."""
    d = str(ROOT / "tools" / "testsite")
    env = dict(env)
    env["PYTHONPATH"] = d + (os.pathsep + env["PYTHONPATH"] if env.get("PYTHONPATH") else "")
    return env
