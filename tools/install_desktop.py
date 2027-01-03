r"""Puts BYTE on this computer at ONE fixed place without administrator rights, so the firewall, the shortcut and the
self-update always meet the same program path.

  Windows  %LOCALAPPDATA%\BYTE\          byte-app.exe, mesh-code\ (node code), installed.json, shortcut "BYTE" on the desktop + start menu
  Linux    ~/.local/opt/byte/             byte-app, mesh-code/, installed.json, ~/.local/share/applications/byte.desktop

python tools/install_desktop.py --exe PATH/byte-app[.exe] --mesh PATH/byte-mesh [--root DIR] [--no-shortcut] [--run]

Running it again replaces the program at the same path (a running program is renamed to byte-app.old, removed at the next start).
The device secret (.secret.json of the mesh folder) is copied once and never part of an update bundle.
Later versions arrive through the signed update (platforms/desktop/src/updater.rs): same path, no dialog.
"""
import argparse
import json
import os
import pathlib
import re
import shutil
import subprocess
import sys

WIN = sys.platform.startswith("win")


def default_root():
    if WIN:
        return pathlib.Path(os.environ["LOCALAPPDATA"]) / "BYTE"
    return pathlib.Path.home() / ".local" / "opt" / "byte"


def app_version_name(mesh):
    """The one BYTE version ("0.5"): APP_VERSION_NAME in byte-mesh/mesh/update.py."""
    m = re.search(r'^APP_VERSION_NAME\s*=\s*"(\d+)\.(\d+)"', (mesh / "mesh" / "update.py").read_text(encoding="utf-8"), re.M)
    return f"{int(m.group(1))}.{int(m.group(2))}"


def app_version(mesh):
    """Version code for comparisons (installed.json, updater): "0.5" -> 5, "0.100" -> 100, "1.0" -> 1000 (mesh/update.py version_code)."""
    major, minor = app_version_name(mesh).split(".")
    return int(major) * 1000 + int(minor)


def copy_node_code(mesh, dest, secret=True):
    if dest.exists():
        try:
            shutil.rmtree(dest)
        except PermissionError:
            # the folder itself is held open (a process with it as working folder, 14.12.: two installs left an empty
            # mesh-code): empty it instead; the device secret stays where it is
            for c in dest.iterdir():
                if c.name != ".secret.json":
                    shutil.rmtree(c) if c.is_dir() else c.unlink()
    dest.mkdir(parents=True, exist_ok=True)
    shutil.copytree(mesh / "mesh", dest / "mesh", ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
    shutil.copytree(mesh / "ui", dest / "ui")   # the node serves its own page (ui/app.html) and stops without it
    bj = dest / "mesh" / "build.json"   # build id of the node (byte-mesh mesh/buildinfo.py); made here when the build did not
    if not bj.exists():
        try:
            sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
            from build_id import info
            bj.write_text(json.dumps(info(mesh), ensure_ascii=False), encoding="utf-8")
        except Exception as e:   # noqa: BLE001  (no git here: the node then shows its own fallback)
            print("build id not written:", e)
    if secret and (mesh / ".secret.json").exists():
        shutil.copy2(mesh / ".secret.json", dest / ".secret.json")


def put_program(src, dst):
    if dst.exists():
        old = dst.with_name("byte-app.old.exe" if WIN else "byte-app.old")
        if old.exists():
            old.unlink()
        dst.rename(old)   # allowed for a running program; the new start removes it
    shutil.copy2(src, dst)
    if not WIN:
        dst.chmod(0o755)


def shortcuts(exe):
    if WIN:
        ps = ("$s=New-Object -ComObject WScript.Shell;"
              "foreach($d in [Environment]::GetFolderPath('Desktop'),(Join-Path $env:APPDATA 'Microsoft\\Windows\\Start Menu\\Programs')){"
              "$l=$s.CreateShortcut((Join-Path $d 'BYTE.lnk'));$l.TargetPath='%s';$l.WorkingDirectory='%s';$l.IconLocation='%s,0';"
              "$l.Description='BYTE';$l.Save()}" % (exe, exe.parent, exe))
        subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", ps], check=True, creationflags=0x08000000)
    else:
        d = pathlib.Path.home() / ".local" / "share" / "applications"
        d.mkdir(parents=True, exist_ok=True)
        (d / "byte.desktop").write_text("[Desktop Entry]\nType=Application\nName=BYTE\nExec=%s\nTerminal=false\nCategories=Network;\n" % exe, encoding="utf-8")


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--exe", required=True)
    a.add_argument("--mesh", required=True)
    a.add_argument("--root")
    a.add_argument("--no-shortcut", action="store_true")
    a.add_argument("--run", action="store_true")
    r = a.parse_args()
    root = pathlib.Path(r.root) if r.root else default_root()
    mesh = pathlib.Path(r.mesh)
    root.mkdir(parents=True, exist_ok=True)
    exe = root / ("byte-app.exe" if WIN else "byte-app")
    put_program(pathlib.Path(r.exe), exe)
    old = root / "mesh-code"
    secret = old / ".secret.json"
    keep = secret.read_bytes() if secret.exists() else None
    try:
        copy_node_code(mesh, root / "mesh-code", secret=keep is None)
    finally:   # also when the old folder is still in use (a running node): the device secret is never lost
        if keep is not None:
            secret.parent.mkdir(parents=True, exist_ok=True)
            secret.write_bytes(keep)
    (root / "installed.json").write_text(json.dumps({"version": app_version(mesh)}), encoding="utf-8")
    if not r.no_shortcut:
        shortcuts(exe)
    print("installed:", exe, "version", app_version_name(mesh))
    if r.run:
        subprocess.Popen([str(exe)], cwd=str(root), close_fds=True, **({"creationflags": 0x00000208} if WIN else {"start_new_session": True}))


if __name__ == "__main__":
    main()
