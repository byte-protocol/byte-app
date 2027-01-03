//! "Run as node": when the app opens it starts the mesh node (byte-mesh) of this device itself, so every open wallet is also a node.
//! A node that already runs on this device (port 8480) is used as it is. Switch in Settings, default on, stored in <data folder>/run-as-node.json.
//! The node is a child process without a window; the watchdog in main.rs restarts it while the switch is on.
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU32, Ordering};
use std::time::Duration;

static OWN_PID: AtomicU32 = AtomicU32::new(0);

fn mesh_port() -> u16 { base().rsplit(':').next().and_then(|p| p.trim_matches('/').parse().ok()).unwrap_or(8480) }

fn base() -> String { std::env::var("BYTE_MESH").unwrap_or_else(|_| "http://127.0.0.1:8480".into()) }

pub fn reachable() -> bool {
    matches!(ureq::get(&format!("{}/", base())).timeout(Duration::from_secs(3)).call(), Ok(_) | Err(ureq::Error::Status(_, _)))
}

pub fn enabled(data: &Path) -> bool {
    std::fs::read_to_string(data.join("run-as-node.json")).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()).and_then(|v| v["on"].as_bool()).unwrap_or(true)
}

pub fn set_enabled(data: &Path, on: bool) {
    let _ = std::fs::write(data.join("run-as-node.json"), json!({ "on": on }).to_string());
}

/// State for the interface: is a node reachable, did this app start it, may this device run it at all.
pub fn info(data: &Path) -> Value {
    json!({ "on": enabled(data), "running": reachable(), "own": OWN_PID.load(Ordering::Relaxed) != 0, "supported": find_mesh_dir(data).is_some() && find_python().is_some() })
}

/// Folder of the byte-mesh repository: BYTE_MESH_DIR, data/node-dir.txt, or a "byte-mesh" folder next to one of the program's parent folders.
fn find_mesh_dir(data: &Path) -> Option<PathBuf> {
    let ok = |p: &PathBuf| p.join("mesh").join("node.py").exists();
    if let Ok(d) = std::env::var("BYTE_MESH_DIR") { let p = PathBuf::from(d); if ok(&p) { return Some(p); } }
    if let Ok(t) = std::fs::read_to_string(data.join("node-dir.txt")) { let p = PathBuf::from(t.trim()); if ok(&p) { return Some(p); } }
    let exe = std::env::current_exe().ok()?;
    let own = exe.parent()?.join("mesh-code");   // installed program (installer / updater): node code beside the program
    if ok(&own) { return Some(own); }
    exe.ancestors().skip(1).map(|a| a.join("byte-mesh")).chain(exe.ancestors().skip(1).filter_map(|a| a.parent().map(|q| q.join("byte-mesh")))).find(|p| ok(p))
}

fn find_python() -> Option<PathBuf> {
    if let Ok(p) = std::env::var("BYTE_PYTHON") { return Some(PathBuf::from(p)); }
    let names: &[&str] = if cfg!(windows) { &["pythonw.exe", "python.exe"] } else { &["python3", "python"] };
    let mut dirs: Vec<PathBuf> = std::env::var_os("PATH").map(|p| std::env::split_paths(&p).collect()).unwrap_or_default();
    if cfg!(windows) {
        if let Some(l) = dirs::data_local_dir() {
            if let Ok(r) = std::fs::read_dir(l.join("Programs").join("Python")) { dirs.extend(r.flatten().map(|e| e.path())); }
        }
    }
    for d in dirs { for n in names { let p = d.join(n); if p.is_file() && !p.to_string_lossy().contains("WindowsApps") { return Some(p); } } }
    None
}

/// Node settings for a new profile (written once; afterwards the user changes them in Settings > Earn).
/// Relaying earns 1:1 by default (markup 0 = wage 100 %, byte-mesh docs/PRICING.md); the owner sets the wage in percent
/// (owner 12.12. 10:57, in the node since 0.76: 0 free, 100 = 1:1, also below 1:1) or relays completely free. The node
/// turns an old `markup` into `wage` (pricing.migrate) and derives its announced rate `price` from `wage` and `relay_free`. Another profile on the same device finds the same neighbours, so the connections and the price choice
/// of the first profile are taken over (an old first profile with only `price` keeps it: the node reads it as percent).
fn new_config(name: &str, data_dir: &Path, key: &str, token: &str, app_port: u16, first: Option<&Value>) -> Value {
    let mut c = json!({ "name": name, "data_dir": data_dir, "join_key": key, "token": token, "app_port": app_port,
                    "markup": 0, "relay_free": false, "settings": { "profile": "cheapest" }, "max_unpaid": 50_000_000 });
    if let Some(first) = first {
        for k in ["connect", "listen", "settings", "wage", "markup", "relay_free", "max_unpaid"] { if !first[k].is_null() { c[k] = first[k].clone(); } }
        if first["wage"].is_null() && first["markup"].is_null() && !first["price"].is_null() {
            c["markup"] = first["price"].clone();
        }
    }
    c
}

const PUBLIC_JOIN_KEY: &str = "05474513a2548da0a7f4891f121e0d7e391bd735d21334e5d3b5371655669bbe";   // byte-mesh mesh/network.py PUBLIC_JOIN_KEY

/// Writes <data>/node/config.json once (network key and interface token come from the byte-mesh folder of this device) and returns its path.
fn ensure_config(data: &Path, mesh_dir: &Path, name: &str) -> Option<PathBuf> {
    let cfg = data.join("node").join("config.json");
    let root = crate::profiles::root();
    // no .secret.json (a build from source, every public install): the public link key of mesh/network.py and a token of our own (task 0df5)
    let secret: Value = std::fs::read_to_string(mesh_dir.join(".secret.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null);
    let token = secret["token"].as_str().map(str::to_string).unwrap_or_else(|| {
        let mut b = [0u8; 16];
        rand::RngCore::fill_bytes(&mut rand::thread_rng(), &mut b);
        b.iter().map(|x| format!("{:02x}", x)).collect()
    });
    let key = secret["join_key"].as_str().unwrap_or(PUBLIC_JOIN_KEY).to_string();
    if !cfg.exists() {
        std::fs::create_dir_all(data.join("node")).ok()?;
        let first = std::fs::read_to_string(root.join("node").join("config.json")).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok());
        let c = new_config(name, &data.join("node").join("data"), &key, &token, mesh_port(), first.as_ref());
        std::fs::write(&cfg, serde_json::to_string_pretty(&c).ok()?).ok()?;
    }
    store_token(data, &token);   // the shell's own copy (mesh-token.bin, wrapped); the token never reaches the page
    Some(cfg)
}

/// The shell's copy of the node token. Security audit 6373 G7 (task 3812): until 0.130 it lay in clear in
/// <profile>/mesh-token.txt; now it is wrapped for this device like the 12 words (secret::seal: DPAPI on Windows, the
/// sealed box with the device secret elsewhere) in <profile>/mesh-token.bin. The node itself still needs it in clear in
/// node/config.json (the node reads its config; nothing to do about that here), so a reader of the data folder is not
/// locked out, but the shell adds no second clear copy. `token` moves an old clear file once: read, store wrapped, read
/// back, only then delete the clear one (never lose the only copy; a device without a device secret keeps the clear file).
pub fn token_file(data: &Path) -> PathBuf { data.join("mesh-token.bin") }

fn clear_token_file(data: &Path) -> PathBuf { data.join("mesh-token.txt") }

pub fn store_token(data: &Path, token: &str) -> bool {
    let Some(blob) = crate::secret::seal(token.trim().as_bytes()) else { return false };
    crate::words::write_private(&token_file(data), &blob)
}

fn read_token(data: &Path) -> Option<String> {
    let blob = std::fs::read(token_file(data)).ok()?;
    let plain = crate::secret::open(&blob)?;
    let t = String::from_utf8(plain).ok()?.trim().to_string();
    if t.is_empty() { None } else { Some(t) }
}

pub fn token(data: &Path) -> Option<String> {
    if let Some(t) = read_token(data) {
        let clear = clear_token_file(data);
        if clear.exists() { let _ = std::fs::remove_file(&clear); }   // a stale clear copy next to the wrapped one
        return Some(t);
    }
    let clear = clear_token_file(data);
    let t = std::fs::read_to_string(&clear).ok().map(|t| t.trim().to_string()).filter(|t| !t.is_empty())?;
    if store_token(data, &t) && read_token(data).as_deref() == Some(t.as_str()) {
        let _ = std::fs::remove_file(&clear);
    }
    Some(t)
}

/// Relay earnings belong to the profile chosen in Settings ("Earnings go to"): while another profile is open the
/// node of this device does not relay, so nobody earns into the wrong purse.
fn apply_earnings(cfg: &Path, active: &str, earnings: &str) {
    let Some(mut c) = std::fs::read_to_string(cfg).ok().and_then(|t| serde_json::from_str::<Value>(&t).ok()) else { return };
    if active != earnings { c["pause_relay"] = json!(true); c["paused_by_profile"] = json!(true); }
    else if c["paused_by_profile"] == true { c["pause_relay"] = json!(false); c.as_object_mut().map(|o| o.remove("paused_by_profile")); }
    let _ = std::fs::write(cfg, serde_json::to_string_pretty(&c).unwrap_or_default());
}

fn owner_file() -> PathBuf { crate::profiles::root().join("node-owner.txt") }

/// Which profile the running node of this device belongs to (a node from before profiles belongs to the first one).
fn owner() -> String { std::fs::read_to_string(owner_file()).map(|t| t.trim().to_string()).ok().filter(|t| !t.is_empty()).unwrap_or_else(|| "main".into()) }

/// Process that listens on the node port of this device (only the node of this app), to hand the device to another profile.
fn listener_pid(port: u16) -> Option<u32> {
    let mut c;
    if cfg!(windows) {
        c = std::process::Command::new("netstat"); c.args(["-ano", "-p", "tcp"]);
    } else {
        c = std::process::Command::new("lsof"); c.args(["-t", "-sTCP:LISTEN", &format!("-iTCP:{port}")]);
    }
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    let out = String::from_utf8_lossy(&c.output().ok()?.stdout).into_owned();
    if !cfg!(windows) { return out.lines().next()?.trim().parse().ok(); }
    // the state word of netstat depends on the language of Windows: a listener is the line whose foreign address is 0.0.0.0:0
    let local = format!("127.0.0.1:{port}");
    out.lines().map(|l| l.split_whitespace().collect::<Vec<_>>()).filter(|c| c.len() >= 5 && c[1] == local && c[2] == "0.0.0.0:0").filter_map(|c| c[c.len() - 1].parse().ok()).next()
}

/// The PID of the node process listening on the mesh port (None when nothing listens): the watchdog asks before it
/// ends a node that lives but does not answer (task 7f64).
pub fn listener_pid_of_node() -> Option<u32> { listener_pid(mesh_port()) }

pub fn stop_node() {
    let Some(pid) = listener_pid(mesh_port()) else { return };
    let mut c;
    if cfg!(windows) { c = std::process::Command::new("taskkill"); c.args(["/PID", &pid.to_string(), "/F"]); }
    else { c = std::process::Command::new("kill"); c.arg(pid.to_string()); }
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000); }
    let _ = c.output();
    for _ in 0..30 { if !reachable() { return; } std::thread::sleep(Duration::from_millis(250)); }
}

/// Starts the node if the switch is on and none is running yet. Returns a log line.
pub fn ensure_running(data: &Path, name: &str) -> String {
    if !enabled(data) { return "Run as node is off".into(); }
    let root = crate::profiles::root();
    let me = crate::profiles::active_id(&root);
    if reachable() && owner() != me { stop_node(); }   // one device = one node: the node of the other profile makes room
    if reachable() {
        if token(data).is_none() { if let Some(d) = find_mesh_dir(data) { ensure_config(data, &d, name); } }   // the shell still needs the token
        return "A node is already running here, using it".into();
    }
    let (Some(dir), Some(py)) = (find_mesh_dir(data), find_python()) else { return "Run as node: no byte-mesh folder or Python found on this device".into() };
    let Some(cfg) = ensure_config(data, &dir, name) else { return "Run as node: could not write the node settings".into() };
    apply_earnings(&cfg, &me, &crate::profiles::earnings_id(&root));
    let _ = std::fs::write(owner_file(), &me);
    let args = vec!["-u".to_string(), "-m".into(), "mesh.node".into(), "--config".into(), cfg.to_string_lossy().into()];
    let _ = std::fs::write(data.join("node-start.json"), json!({ "command": py, "args": args, "cwd": dir }).to_string());   // the watchdog restarts it with this
    let mut c = std::process::Command::new(&py);
    c.args(&args).current_dir(&dir).stdin(std::process::Stdio::null());
    if let Ok(f) = std::fs::OpenOptions::new().create(true).append(true).open(data.join("node").join("node.log")) {
        if let Ok(g) = f.try_clone() { c.stdout(g); }
        c.stderr(f);
    }
    #[cfg(windows)]
    { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000 | 0x0000_0008); }
    match c.spawn() {
        Ok(k) => { OWN_PID.store(k.id(), Ordering::Relaxed); format!("Run as node: started the node (PID {})", k.id()) }
        Err(e) => format!("Run as node: could not start the node: {e}"),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn token_rests_wrapped_and_a_clear_file_moves_in() {
        // audit 6373 G7 (task 3812): the shell's copy is never clear on disk; an old mesh-token.txt is taken over once
        let d = std::env::temp_dir().join(format!("byte-token-test-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(&d).unwrap();
        assert!(token(&d).is_none());
        std::fs::write(d.join("mesh-token.txt"), "abc123def456\n").unwrap();
        assert_eq!(token(&d).as_deref(), Some("abc123def456"));
        if token_file(&d).exists() {   // a device with a device secret (Windows always): wrapped copy, clear file gone
            assert!(!d.join("mesh-token.txt").exists());
            let blob = std::fs::read(token_file(&d)).unwrap();
            assert!(!blob.windows(12).any(|w| w == b"abc123def456"), "token must not lie in clear");
            assert_eq!(token(&d).as_deref(), Some("abc123def456"));
            assert!(store_token(&d, "newtoken"));
            assert_eq!(token(&d).as_deref(), Some("newtoken"));
        }
        let _ = std::fs::remove_dir_all(&d);
    }

    #[test]
    fn new_node_relays_one_to_one_by_default() {
        let c = new_config("pc", Path::new("d"), "k", "t", 8480, None);
        assert_eq!(c["markup"], 0);
        assert_eq!(c["relay_free"], false);
        assert!(c["price"].is_null());   // the node derives the rate (100 = 1:1)
        assert_eq!(c["app_port"], 8480);
        assert_eq!(c["settings"]["profile"], "cheapest");
    }

    #[test]
    fn second_profile_keeps_the_price_the_user_set() {
        let first = json!({ "markup": 7, "relay_free": true, "price": 0, "connect": ["10.0.0.2:8481"] });
        let c = new_config("pc-2", Path::new("d"), "k", "t", 8480, Some(&first));
        assert_eq!((c["markup"].clone(), c["relay_free"].clone()), (json!(7), json!(true)));
        assert!(c["price"].is_null());
        assert_eq!(c["connect"][0], "10.0.0.2:8481");
        let old = new_config("pc-3", Path::new("d"), "k", "t", 8480, Some(&json!({ "price": 10 })));
        assert_eq!(old["markup"], 10);   // an old profile saved percent in `price`
        let plain = new_config("pc-4", Path::new("d"), "k", "t", 8480, Some(&json!({ "connect": [] })));
        assert_eq!(plain["markup"], 0);
        // since 0.76 the node keeps `wage` (percent, 100 = 1:1) and drops `markup`: a wage of 50 % comes along, and the
        // derived `price` of such a profile is never read as an old percent (it would have doubled the wage)
        let wage = new_config("pc-5", Path::new("d"), "k", "t", 8480, Some(&json!({ "wage": 50, "price": 50 })));
        assert_eq!((wage["wage"].clone(), wage["markup"].clone()), (json!(50), json!(0)));
    }
}
