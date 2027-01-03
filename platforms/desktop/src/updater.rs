//! Self-update of the installed desktop program (Windows, Linux, macOS), without elevation and without a new program path.
//!
//! The mesh node of this device (byte-mesh, mesh/update.py) loads the signed bundle, checks signature, size and SHA-256, unpacks it
//! into <node data>/update/staged/<N>/ and announces it in <node data>/update/ready.json. This module only swaps files:
//!   - the program file is replaced at the SAME path (Windows: the running file is renamed to byte-app.old.exe first, which is allowed;
//!     Linux/macOS: renamed over), so firewall rules, the desktop shortcut and the autostart entry keep working: no new dialog;
//!   - the node code folder <install>/mesh-code is replaced as a whole (the file .secret.json of the device is carried over);
//!   - then the node is stopped and the app starts again in the same session (same port, same token, the open page reloads itself).
//! It acts only on a program that was put in its place by the installer (tools/install_desktop.py writes installed.json beside the
//! program); a build started from a work folder never replaces itself.
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::time::Duration;

fn exe_name() -> &'static str { if cfg!(windows) { "byte-app.exe" } else { "byte-app" } }

/// Folder of the installed program (the folder with installed.json beside the running program), None for a work build.
pub fn install_root() -> Option<PathBuf> {
    let exe = std::env::current_exe().ok()?;
    let root = exe.parent()?.to_path_buf();
    root.join("installed.json").is_file().then_some(root)
}

fn installed_version(root: &Path) -> u64 {
    std::fs::read_to_string(root.join("installed.json")).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v["version"].as_u64()).unwrap_or(0)
}

/// Shown version of a version code (byte-mesh/mesh/update.py version_name): 5 -> "0.5", 100 -> "0.100", 1000 -> "1.0".
fn vname(code: u64) -> String { format!("{}.{}", code / 1000, code % 1000) }

fn off_file(data: &Path) -> PathBuf { data.join("auto_update_off") }

/// Automatic installing is on unless the user switched it off (Settings > Updates > Update automatically).
pub fn auto_on(data: &Path) -> bool { !off_file(data).exists() }

pub fn set_auto(data: &Path, on: bool) {
    if on { let _ = std::fs::remove_file(off_file(data)); } else { let _ = std::fs::write(off_file(data), "off"); }
}

fn ready_file(data: &Path) -> PathBuf { data.join("node").join("data").join("update").join("ready.json") }

/// State for the interface (Settings > Updates).
pub fn info(data: &Path) -> Value {
    let root = install_root();
    let ready: Value = std::fs::read_to_string(ready_file(data)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null);
    json!({ "installed": root.is_some(), "version": root.as_deref().map(installed_version), "ready": ready["version"], "auto": auto_on(data), "folder": root.map(|r| r.to_string_lossy().to_string()) })
}

fn copy_dir(from: &Path, to: &Path) -> std::io::Result<()> {
    std::fs::create_dir_all(to)?;
    for e in std::fs::read_dir(from)? {
        let e = e?;
        let (src, dst) = (e.path(), to.join(e.file_name()));
        if e.file_type()?.is_dir() { copy_dir(&src, &dst)?; } else { std::fs::copy(&src, &dst)?; }
    }
    Ok(())
}

/// Swaps program and node code; returns the new version. The node must be stopped by the caller before.
fn swap(root: &Path, staged: &Path, version: u64) -> Result<u64, String> {
    let exe = root.join(exe_name());
    let new_exe = staged.join(exe_name());
    if !new_exe.is_file() { return Err(format!("the bundle has no {}", exe_name())); }
    // node code: build the new folder next to the old one, then exchange the names
    let (code, code_new, code_old) = (root.join("mesh-code"), root.join("mesh-code.new"), root.join("mesh-code.old"));
    let _ = std::fs::remove_dir_all(&code_new);
    let _ = std::fs::remove_dir_all(&code_old);
    if staged.join("mesh-code").is_dir() {
        copy_dir(&staged.join("mesh-code"), &code_new).map_err(|e| format!("node code: {e}"))?;
        let secret = code.join(".secret.json");
        if secret.is_file() { std::fs::copy(&secret, code_new.join(".secret.json")).map_err(|e| format!("device secret: {e}"))?; }
        if code.exists() { std::fs::rename(&code, &code_old).map_err(|e| format!("node code (old): {e}"))?; }
        if let Err(e) = std::fs::rename(&code_new, &code) {
            let _ = std::fs::rename(&code_old, &code);   // put the old one back
            return Err(format!("node code (new): {e}"));
        }
    }
    // program: same path
    let old = root.join(if cfg!(windows) { "byte-app.old.exe" } else { "byte-app.old" });
    let _ = std::fs::remove_file(&old);
    let tmp = root.join(if cfg!(windows) { "byte-app.new.exe" } else { "byte-app.new" });
    std::fs::copy(&new_exe, &tmp).map_err(|e| format!("program copy: {e}"))?;
    #[cfg(unix)]
    { use std::os::unix::fs::PermissionsExt; let _ = std::fs::set_permissions(&tmp, std::fs::Permissions::from_mode(0o755)); }
    if cfg!(windows) {
        std::fs::rename(&exe, &old).map_err(|e| format!("program (running file): {e}"))?;
        if let Err(e) = std::fs::rename(&tmp, &exe) { let _ = std::fs::rename(&old, &exe); return Err(format!("program (new): {e}")); }
    } else {
        std::fs::rename(&tmp, &exe).map_err(|e| format!("program: {e}"))?;
    }
    std::fs::write(root.join("installed.json"), json!({ "version": version }).to_string()).map_err(|e| format!("installed.json: {e}"))?;
    Ok(version)
}

/// Checks every 20 s whether the node has staged a newer bundle and installs it. `restart` starts the program again.
pub fn start(data: PathBuf, log: Box<dyn Fn(String) + Send + Sync>, restart: Box<dyn Fn() + Send + Sync>) {
    let Some(root) = install_root() else { return };
    for n in ["byte-app.old.exe", "byte-app.old", "byte-app.new.exe", "byte-app.new"] { let _ = std::fs::remove_file(root.join(n)); }
    let _ = std::fs::remove_dir_all(root.join("mesh-code.old"));
    let _ = std::fs::remove_dir_all(root.join("mesh-code.new"));
    log(format!("Installed program in {}, version {}; updates are installed here without a new dialog", root.display(), vname(installed_version(&root))));
    std::thread::spawn(move || loop {
        std::thread::sleep(Duration::from_secs(20));
        if !auto_on(&data) { continue; }   // switched off: the staged bundle waits
        let Some(r) = std::fs::read_to_string(ready_file(&data)).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()) else { continue };
        let (Some(version), Some(dir)) = (r["version"].as_u64(), r["dir"].as_str()) else { continue };
        if version <= installed_version(&root) { let _ = std::fs::remove_file(ready_file(&data)); continue; }
        log(format!("Update {} is ready, installing", vname(version)));
        crate::node_run::stop_node();
        match swap(&root, Path::new(dir), version) {
            Ok(v) => {
                let _ = std::fs::remove_file(ready_file(&data));
                log(format!("Updated to version {}, the app starts again", vname(v)));
                restart();
                return;
            }
            Err(e) => {
                log(format!("Update {} could not be installed: {e}", vname(version)));
                let _ = std::fs::remove_file(ready_file(&data));   // the node announces it again at its next check
            }
        }
    });
}
