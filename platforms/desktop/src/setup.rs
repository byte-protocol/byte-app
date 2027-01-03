//! Setup and self-test: BYTE should work the first time without manual steps. No digging in firewall settings.
//!
//! - Windows: one firewall rule for this program only (inbound, private and domain networks), a single UAC prompt
//!   (the program restarts itself elevated with `--setup`). `--remove` deletes it again (uninstall).
//! - Linux: detects ufw and firewalld and opens only 47471/udp and 47472/tcp for private networks (linux/byte-firewall.sh,
//!   the same script is used by the .deb package); with passwordless sudo or pkexec. The script is never written to a
//!   user-writable file before root runs it (SECURITY_REVIEW F7): root runs the packaged copy in /usr/lib/byte-app if it
//!   is root-owned and not writable by others, otherwise the embedded text is passed as an argument (`sh -c`).
//! - Self-test `check`: firewall, ports, neighbors, inbound/outbound, in plain words. "Repair" = `repair`.
//! Without open ports the chat still works: chat.rs knocks one by one and fetches letters outbound.

use crate::chat::Chat;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[cfg(windows)]
const RULE: &str = "BYTE-App";

/// Text of the firewall script, embedded at build time (the program file is the only source).
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
const FIREWALL_SCRIPT: &str = include_str!("../linux/byte-firewall.sh");
/// Root-owned copy installed by the .deb package.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
const PACKAGED_SCRIPT: &str = "/usr/lib/byte-app/byte-firewall.sh";

/// Command lines that run the firewall script as root, in the order they are tried. `packaged` = the root-owned
/// script of the package if it is safe to use. No entry ever refers to a file a normal user can change.
#[cfg_attr(not(target_os = "linux"), allow(dead_code))]
fn firewall_commands(packaged: Option<&str>, act: &str, root: bool) -> Vec<Vec<String>> {
    let mut run: Vec<String> = match packaged {
        Some(p) => vec!["sh".into(), p.into(), act.into()],
        None => vec!["sh".into(), "-c".into(), FIREWALL_SCRIPT.into(), "byte-firewall".into(), act.into()],
    };
    if root {
        return vec![run];
    }
    let mut sudo = vec!["sudo".to_string(), "-n".to_string()];
    sudo.extend(run.iter().cloned());
    run.insert(0, "pkexec".into());
    vec![sudo, run]
}

fn exe() -> String {
    std::env::current_exe().map(|p| p.to_string_lossy().into_owned()).unwrap_or_default()
}

fn command(prog: &str) -> Command {
    let mut c = Command::new(prog);
    c.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    c
}

fn output(c: &mut Command) -> Option<(bool, String)> {
    let a = c.output().ok()?;
    let mut t = String::from_utf8_lossy(&a.stdout).into_owned();
    t.push_str(&String::from_utf8_lossy(&a.stderr));
    Some((a.status.success(), t))
}

fn marker_path(data: &Path) -> PathBuf {
    data.join("setup.json")
}

fn marker_read(data: &Path) -> Value {
    std::fs::read_to_string(marker_path(data)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null)
}

fn marker_write(data: &Path, ok: bool, kind: &str, message: &str) {
    let time = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    let _ = std::fs::write(marker_path(data), json!({"exe": exe(), "ok": ok, "kind": kind, "message": message, "time": time}).to_string());
}

// --- Windows ---------------------------------------------------------------------------------------
#[cfg(windows)]
mod win {
    use super::*;

    pub fn is_admin() -> bool {
        output(&mut command("net").arg("session")).map(|r| r.0).unwrap_or(false)
    }

    pub fn rule_present() -> bool {
        match output(command("netsh").args(["advfirewall", "firewall", "show", "rule", &format!("name={RULE}"), "dir=in", "verbose"])) {
            Some((true, t)) => t.to_lowercase().contains(&exe().to_lowercase()),
            _ => false,
        }
    }

    /// Network profile of the active connection: "Private", "Public", "DomainAuthenticated" (empty if unknown).
    pub fn profile() -> String {
        output(command("powershell").args(["-NoProfile", "-Command", "(Get-NetConnectionProfile | Select-Object -First 1).NetworkCategory"]))
            .map(|r| r.1.trim().to_string()).unwrap_or_default()
    }

    pub fn install() -> Result<(), String> {
        let p = exe();
        // Replace old rules of this program (also those from the Windows dialog, possibly "Block")
        let _ = output(command("netsh").args(["advfirewall", "firewall", "delete", "rule", "name=all", "dir=in", &format!("program={p}")]));
        let (ok, t) = output(command("netsh").args(["advfirewall", "firewall", "add", "rule", &format!("name={RULE}"), "dir=in", "action=allow",
            &format!("program={p}"), "profile=private,domain", "remoteip=localsubnet", "protocol=any", "enable=yes"])).ok_or("netsh not found")?;
        if ok { Ok(()) } else { Err(t.trim().to_string()) }
    }

    pub fn remove() {
        let p = exe();
        let _ = output(command("netsh").args(["advfirewall", "firewall", "delete", "rule", &format!("name={RULE}"), "dir=in"]));
        let _ = output(command("netsh").args(["advfirewall", "firewall", "delete", "rule", "name=all", "dir=in", &format!("program={p}")]));
    }

    /// Starts this program elevated with `arg` (one UAC prompt) and waits.
    pub fn elevated(arg: &str) -> Result<(), String> {
        let script = format!("Start-Process -FilePath '{}' -ArgumentList '{arg}' -Verb RunAs -Wait", exe().replace('\'', "''"));
        match output(command("powershell").args(["-NoProfile", "-WindowStyle", "Hidden", "-Command", &script])) {
            Some((true, _)) => Ok(()),
            Some((false, t)) if t.to_lowercase().contains("cancel") => Err("The Windows prompt was declined.".into()),
            Some((false, t)) => Err(t.trim().chars().take(200).collect()),
            None => Err("PowerShell not found".into()),
        }
    }
}

// --- Linux -----------------------------------------------------------------------------------------
#[cfg(target_os = "linux")]
mod lin {
    use super::*;

    /// (kind, active): "ufw", "firewalld" or "none"; without root only detectable via service status and config file.
    pub fn firewall() -> (&'static str, bool) {
        let ufw_on = std::fs::read_to_string("/etc/ufw/ufw.conf").map(|t| t.lines().any(|l| l.trim() == "ENABLED=yes")).unwrap_or(false);
        if ufw_on {
            return ("ufw", true);
        }
        let fw = output(command("systemctl").args(["is-active", "firewalld"])).map(|r| r.1.trim() == "active").unwrap_or(false);
        if fw {
            return ("firewalld", true);
        }
        ("none", false)
    }

    pub fn package_rule() -> bool {
        Path::new("/var/lib/byte/firewall-ok").exists()
    }

    /// The packaged script counts only if it and its folder belong to root and nobody else may write them.
    fn packaged_safe() -> bool {
        use std::os::unix::fs::MetadataExt;
        let p = Path::new(PACKAGED_SCRIPT);
        [Some(p), p.parent()].into_iter().flatten().all(|x| {
            std::fs::symlink_metadata(x).map(|m| m.uid() == 0 && m.mode() & 0o022 == 0 && !m.file_type().is_symlink()).unwrap_or(false)
        })
    }

    pub fn execute(data: &Path, act: &str) -> Result<String, String> {
        // Older versions wrote the script here before running it as root (F7); remove that copy, it is never run again.
        let _ = std::fs::remove_file(data.join("byte-firewall.sh"));
        let root = output(command("id").arg("-u")).map(|r| r.1.trim() == "0").unwrap_or(false);
        let packaged = packaged_safe().then_some(PACKAGED_SCRIPT);
        let attempts: Vec<Command> = firewall_commands(packaged, act, root).into_iter().map(|a| {
            let mut c = command(&a[0]);
            c.args(&a[1..]);
            c
        }).collect();
        let mut last = String::from("no way to get administrator rights (sudo, pkexec)");
        for mut c in attempts {
            if let Some((ok, t)) = output(&mut c) {
                let line = t.trim().lines().last().unwrap_or("").to_string();
                if ok && (line.contains("result=ok") || (line.contains("result=nothing") && firewall().0 == "none") || act == "off") {
                    return Ok(line);
                }
                if ok {
                    last = format!("Script set nothing up ({line})");
                    continue;
                }
                last = t.trim().lines().last().unwrap_or("").to_string();
            }
        }
        Err(last)
    }
}

// --- Shared ----------------------------------------------------------------------------------------
fn firewall_kind() -> (&'static str, bool) {
    #[cfg(windows)]
    {
        ("windows", true)
    }
    #[cfg(target_os = "linux")]
    {
        lin::firewall()
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        ("none", false)
    }
}

/// Is the firewall set up for BYTE? `None` = not needed or cannot be determined.
pub fn configured(data: &Path) -> Option<bool> {
    #[cfg(windows)]
    {
        let _ = data;
        Some(win::rule_present())
    }
    #[cfg(target_os = "linux")]
    {
        let (kind, active) = lin::firewall();
        if kind == "none" || !active {
            return None;
        }
        let m = marker_read(data);
        Some(lin::package_rule() || (m["ok"].as_bool() == Some(true) && m["kind"].as_str() == Some(kind)))
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        let _ = data;
        None
    }
}

/// Runs the setup (with one administrator prompt if needed) and remembers the result.
pub fn repair(data: &Path, log: &dyn Fn(String)) -> Value {
    let r: Result<String, String>;
    #[cfg(windows)]
    {
        r = if win::is_admin() { win::install().map(|_| "ok".to_string()) } else { win::elevated("--setup").map(|_| "ok".to_string()) };
    }
    #[cfg(target_os = "linux")]
    {
        r = lin::execute(data, "on");
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        r = Ok("nothing needed".to_string());
    }
    *FW_CACHE.lock().unwrap() = None;
    let (kind, _) = firewall_kind();
    let ok = match &r {
        Ok(_) => {
            // Windows and Linux: the rule only counts as set once it can be found again
            #[cfg(target_os = "linux")]
            {
                let _ = marker_write(data, true, kind, "");
            }
            configured(data).unwrap_or(true)
        }
        Err(_) => false,
    };
    let message = match &r {
        Ok(_) if ok => "Firewall set up".to_string(),
        Ok(_) => "Setup ran, but the rule is not visible".to_string(),
        Err(e) => format!("Setup failed: {e}"),
    };
    log(message.clone());
    marker_write(data, ok, kind, &message);
    json!({"ok": ok, "text": message})
}

/// At start nothing is elevated: the app opens without administrator rights. The prompt only comes with "Repair"
/// (the firewall card says why), and only the one `--setup` step runs elevated.
pub fn on_start(data: PathBuf, log: Box<dyn Fn(String) + Send + Sync>) {
    std::thread::spawn(move || {
        if configured(&data) == Some(false) {
            log("Firewall permission missing, waiting for \"Repair\" (needs administrator rights once)".to_string());
        }
    });
}

/// `--setup` / `--remove` (started elevated, without a window). Returns true if the call was handled.
pub fn command_line(args: &[String], data: &Path) -> bool {
    let Some(a) = args.iter().find(|a| *a == "--setup" || *a == "--remove") else { return false };
    #[cfg(windows)]
    {
        if a == "--remove" {
            win::remove();
            std::process::exit(0);
        }
        match win::install() {
            Ok(()) => std::process::exit(0),
            Err(e) => {
                marker_write(data, false, "windows", &e);
                std::process::exit(1)
            }
        }
    }
    #[cfg(target_os = "linux")]
    {
        match lin::execute(data, if a == "--remove" { "off" } else { "on" }) {
            Ok(t) => {
                println!("{t}");
                std::process::exit(0)
            }
            Err(e) => {
                eprintln!("{e}");
                std::process::exit(1)
            }
        }
    }
    #[cfg(not(any(windows, target_os = "linux")))]
    {
        let _ = (a, data);
        true
    }
}

static PROFILE: Mutex<Option<(Instant, String)>> = Mutex::new(None);

#[cfg(windows)]
fn network_profile() -> String {
    let mut g = PROFILE.lock().unwrap();
    if let Some((t, p)) = g.as_ref() {
        if t.elapsed() < Duration::from_secs(60) {
            return p.clone();
        }
    }
    let p = win::profile();
    *g = Some((Instant::now(), p.clone()));
    p
}
#[cfg(not(windows))]
fn network_profile() -> String {
    let _ = &PROFILE;
    String::new()
}

static FW_CACHE: Mutex<Option<(Instant, Option<bool>)>> = Mutex::new(None);

fn configured_cached(data: &Path) -> Option<bool> {
    let mut g = FW_CACHE.lock().unwrap();
    if let Some((t, v)) = g.as_ref() {
        if t.elapsed() < Duration::from_secs(15) {
            return *v;
        }
    }
    let v = configured(data);
    *g = Some((Instant::now(), v));
    v
}

/// Self-test in plain words. `status`: "good", "restricted" (runs over fallback routes), "problem", "searching" (no device yet).
pub fn check(chat: &Chat, data: &Path) -> Value {
    let (kind, active) = firewall_kind();
    let fw = configured_cached(data);
    let m = chat.measurements();
    let nb = m["neighbors"].as_u64().unwrap_or(0);
    let in_ok = m["inbound_ok"].as_u64().unwrap_or(0);
    let blocked = m["probably_blocked"].as_u64().unwrap_or(0);
    let out_ok = m["outbound_ok"].as_bool().unwrap_or(false);
    let mut points: Vec<Value> = Vec::new();
    let mut missing: Vec<String> = Vec::new();
    let mut point = |ok: bool, text: String| points.push(json!({"ok": ok, "text": text}));

    match fw {
        Some(true) => point(true, format!("Firewall ({kind}): BYTE is allowed.")),
        Some(false) => {
            point(false, format!("Firewall ({kind}): BYTE is not allowed yet."));
            missing.push("Firewall permission for BYTE: Repair asks once for administrator rights, only for this step".into());
        }
        None => point(true, if active { "Firewall: cannot be determined.".into() } else { "Firewall: nothing to do.".into() }),
    }
    if m["tcp_default"].as_bool() == Some(true) && m["udp_default"].as_bool() == Some(true) {
        point(true, "Ports 47471 and 47472 are free and used by BYTE.".into());
    } else {
        point(false, "Another program is using a BYTE port. BYTE works around it and actively looks for devices.".into());
        missing.push("Free the default port (close the other program)".into());
    }
    let profile = network_profile();
    if profile == "Public" && in_ok == 0 {
        point(false, "Windows treats this network as \"public\". Inbound is blocked there; BYTE then connects outbound. In Windows settings, Network, switch it to \"private\".".into());
        missing.push("Set the network to \"private\"".into());
    }
    let status;
    if nb == 0 {
        point(true, "No other device found yet. BYTE must also run on the other device, on the same Wi-Fi.".into());
        status = if fw == Some(false) { "problem" } else { "searching" };
    } else if in_ok > 0 {
        point(true, format!("{nb} device(s) nearby, reachable inbound and outbound."));
        status = "good";
    } else if blocked > 0 && out_ok {
        point(false, "Other devices cannot reach this device directly. It still works: BYTE fetches the messages itself.".into());
        status = "restricted";
    } else if blocked > 0 {
        point(false, "Devices nearby, but no connection in either direction. A firewall is probably blocking, or the Wi-Fi isolates devices from each other.".into());
        missing.push("Connection to the devices nearby".into());
        status = "problem";
    } else {
        point(true, format!("{nb} device(s) found, checking the connection."));
        status = if fw == Some(false) { "problem" } else { "searching" };
    }
    let can_repair = fw == Some(false) || blocked > 0 || (profile == "Public" && in_ok == 0);
    json!({"platform": crate::device::platform(), "status": status, "points": points, "missing": missing,
        "firewall": kind, "configured": fw, "measurement": m, "repair": can_repair})
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn firewall_script_is_never_run_from_a_user_file() {
        // F7: no command line may name a file in the data folder (user-writable); embedded text or the root-owned copy only
        for root in [false, true] {
            for packaged in [None, Some(PACKAGED_SCRIPT)] {
                let cmds = firewall_commands(packaged, "on", root);
                assert_eq!(cmds.len(), if root { 1 } else { 2 });
                for c in &cmds {
                    assert!(c.iter().all(|a| !a.contains(".local/share") && !a.ends_with("byte-firewall.sh") || a == PACKAGED_SCRIPT), "{c:?}");
                    assert_eq!(c.last().map(String::as_str), Some("on"));
                    match packaged {
                        None => assert!(c.windows(2).any(|w| w[0] == "-c" && w[1] == FIREWALL_SCRIPT)),
                        Some(p) => assert!(c.iter().any(|a| a == p)),
                    }
                }
                if !root {
                    assert_eq!(&cmds[0][..2], ["sudo", "-n"]);
                    assert_eq!(cmds[1][0], "pkexec");
                }
            }
        }
        // the script itself must accept being started via sh -c with $0 = name and $1 = action
        assert!(FIREWALL_SCRIPT.contains("ACT=\"${1:-on}\""));
    }
}
