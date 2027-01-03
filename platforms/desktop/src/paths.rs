//! Ways to connect: which transmission routes this device has, whether the system has them switched on, and which ones
//! BYTE may use (own switch per route, saved in paths.json). After installation Wi-Fi, mobile data and the internet are on
//! (the internet is a full way, owner 21.12.2026 18:35; the monthly limit guards a data plan); Bluetooth, sound, radio and
//! USB stay off until the user switches them on. A route that needs rights asks for them only when switched on.

use crate::setup;
use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

struct Store {
    dir: PathBuf,
    allowed: HashMap<String, bool>,
    limit_mb: u64,
}

fn store() -> &'static Mutex<Store> {
    static S: OnceLock<Mutex<Store>> = OnceLock::new();
    S.get_or_init(|| Mutex::new(Store { dir: PathBuf::new(), allowed: HashMap::new(), limit_mb: 0 }))
}

pub fn init(data: &Path) {
    let v: Value = std::fs::read_to_string(data.join("paths.json")).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null);
    let mut s = store().lock().unwrap();
    s.dir = data.to_path_buf();
    s.allowed = v["allowed"].as_object().map(|o| o.iter().filter_map(|(k, v)| v.as_bool().map(|b| (k.clone(), b))).collect()).unwrap_or_default();
    s.limit_mb = v["limit_mb"].as_u64().unwrap_or(0);
}

fn save(s: &Store) {
    let _ = std::fs::write(s.dir.join("paths.json"), json!({"allowed": s.allowed, "limit_mb": s.limit_mb}).to_string());
}

/// May BYTE use this route? Default: Wi-Fi, mobile data and the internet yes, the rest no (LAN also yes when the device
/// has no Wi-Fi). A saved choice of the owner always wins.
pub fn allowed(id: &str) -> bool {
    if let Some(b) = store().lock().unwrap().allowed.get(id) {
        return *b;
    }
    match id {
        "wifi" | "mobile" | "internet" => true,
        "lan" => !snapshot().contains_key("wifi"),
        _ => false,
    }
}

/// The mesh talks over the local network: Wi-Fi or LAN, either one is enough.
pub fn network_allowed() -> bool {
    allowed("wifi") || allowed("lan")
}

/// (present, on at the system)
type Seen = (bool, bool);

fn run_ps(script: &str) -> String {
    let mut c = Command::new("powershell");
    c.args(["-NoProfile", "-NonInteractive", "-Command", script]).stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::null());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000);
    }
    c.output().map(|o| String::from_utf8_lossy(&o.stdout).into_owned()).unwrap_or_default()
}

#[cfg(windows)]
fn detect() -> HashMap<String, Seen> {
    // One read-only call, no administrator rights: adapters, Bluetooth radio, audio endpoints, serial ports (ESP32 = VID 303A/10C4/1A86/0403),
    // default route + connectivity (internet), the Wi-Fi Direct virtual adapter (Mobile Hotspot is possible on this PC)
    let out = run_ps(
        r#"
$a = @(Get-NetAdapter -Physical -ErrorAction SilentlyContinue | % { "A|$($_.PhysicalMediaType)|$($_.InterfaceDescription)|$($_.Status)" })
$b = @(Get-PnpDevice -Class Bluetooth -ErrorAction SilentlyContinue | ? { $_.InstanceId -notmatch '^BTH' -and $_.InstanceId -notmatch '^BTHENUM' } | % { "B|$($_.Status)" })
$s = @(Get-PnpDevice -Class AudioEndpoint -Status OK -ErrorAction SilentlyContinue | % { "S|$($_.InstanceId)" })
$p = @(Get-PnpDevice -Class Ports -Status OK -ErrorAction SilentlyContinue | ? { $_.InstanceId -notmatch '^BTHENUM' } | % { "P|$($_.InstanceId)" })
$i = @(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | Select-Object -First 1 | % { "I|route" })
$c = @(Get-NetConnectionProfile -ErrorAction SilentlyContinue | % { "C|$($_.IPv4Connectivity)|$($_.IPv6Connectivity)" })
$h = @(Get-NetAdapter -IncludeHidden -ErrorAction SilentlyContinue | ? { $_.InterfaceDescription -match 'Wi-Fi Direct Virtual' } | Select-Object -First 1 | % { "H|$($_.Status)" })
($a + $b + $s + $p + $i + $c + $h) -join [Environment]::NewLine"#,
    );
    let mut m: HashMap<String, Seen> = HashMap::new();
    let mut put = |k: &str, on: bool| {
        let e = m.entry(k.to_string()).or_insert((true, false));
        e.1 |= on;
    };
    // Sound needs both ends: a speaker (render endpoint {0.0.0...}) and a microphone (capture endpoint {0.0.1...})
    let (mut speaker, mut mic) = (false, false);
    for l in out.lines() {
        let f: Vec<&str> = l.trim().split('|').collect();
        match f.as_slice() {
            ["A", media, desc, status] => {
                let up = *status == "Up";
                let d = desc.to_lowercase();
                if d.contains("bluetooth") || d.contains("virtual") {
                    continue;
                }
                if media.contains("802.11") || d.contains("wi-fi") || d.contains("wireless-") || d.contains("wlan") {
                    put("wifi", up)
                } else if media.contains("WWAN") || media.contains("Wireless WAN") || d.contains("mobile broadband") || d.contains("lte") {
                    put("mobile", up)
                } else {
                    put("lan", up)
                }
            }
            ["B", st] => put("bluetooth", *st == "OK"),
            ["S", id] => {
                let id = id.to_uppercase();
                if id.contains("{0.0.1.") {
                    mic = true
                } else {
                    speaker = true
                }
            }
            ["I", _] => put("internet", false),
            ["C", v4, v6] => {
                if *v4 == "Internet" || *v6 == "Internet" {
                    put("internet", true)
                }
            }
            ["H", st] => put("hotspot", *st == "Up"),
            ["P", id] => {
                let up = id.to_uppercase();
                if ["VID_303A", "VID_10C4", "VID_1A86", "VID_0403"].iter().any(|v| up.contains(v)) { put("esp32", true) } else { put("radio", true) }
            }
            _ => {}
        }
    }
    if speaker && mic {
        put("sound", true);
        put("ultrasound", true)
    }
    m
}

#[cfg(target_os = "linux")]
fn detect() -> HashMap<String, Seen> {
    let sh = |c: &str| Command::new("sh").args(["-c", c]).stdin(Stdio::null()).stderr(Stdio::null()).output().map(|o| String::from_utf8_lossy(&o.stdout).into_owned()).unwrap_or_default();
    let mut m: HashMap<String, Seen> = HashMap::new();
    let up = |n: &str| std::fs::read_to_string(format!("/sys/class/net/{n}/operstate")).map(|t| t.trim() == "up").unwrap_or(false);
    for e in std::fs::read_dir("/sys/class/net").into_iter().flatten().flatten() {
        let n = e.file_name().to_string_lossy().into_owned();
        if n == "lo" || n.starts_with("docker") || n.starts_with("veth") || n.starts_with("virbr") {
            continue;
        }
        let k = if e.path().join("wireless").exists() { "wifi" } else if n.starts_with("ww") { "mobile" } else { "lan" };
        let x = m.entry(k.to_string()).or_insert((true, false));
        x.1 |= up(&n);
    }
    let rf = sh("rfkill list bluetooth");
    if !rf.is_empty() {
        m.insert("bluetooth".into(), (true, !rf.contains("Soft blocked: yes") && !rf.contains("Hard blocked: yes")));
    }
    let cards = std::fs::read_to_string("/proc/asound/cards").unwrap_or_default();
    if !cards.trim().is_empty() && !cards.contains("no soundcards") {
        m.insert("sound".into(), (true, true));
        m.insert("ultrasound".into(), (true, true));
    }
    // Internet: a default route (destination and mask 0) in the kernel table
    let route = std::fs::read_to_string("/proc/net/route").unwrap_or_default();
    if route.lines().skip(1).any(|l| {
        let f: Vec<&str> = l.split_whitespace().collect();
        f.len() > 7 && f[1] == "00000000" && f[7] == "00000000"
    }) {
        m.insert("internet".into(), (true, true));
    }
    // Hotspot: NetworkManager can open one when there is Wi-Fi; on = a hotspot connection is active
    if m.contains_key("wifi") && !sh("command -v nmcli").trim().is_empty() {
        let act = sh("nmcli -t -f NAME connection show --active");
        m.insert("hotspot".into(), (true, act.lines().any(|n| n.contains("Hotspot") || n.contains("BYTE-Mesh"))));
    }
    if !sh("ls /dev/ttyUSB* /dev/ttyACM* 2>/dev/null").trim().is_empty() {
        m.insert("esp32".into(), (true, true));
        m.insert("radio".into(), (true, true));
    }
    m
}

#[cfg(not(any(windows, target_os = "linux")))]
fn detect() -> HashMap<String, Seen> {
    let _ = run_ps;
    HashMap::new()
}

/// Ways found on this device. The detection takes seconds (Windows: one PowerShell run, measured up to 5.3 s on 11.12.) and the
/// app asks every 3 s: after the first detection the last result is answered at once and a stale one (over 10 s) is refreshed
/// by one thread in the background, never twice at the same time.
fn snapshot() -> HashMap<String, Seen> {
    static C: Mutex<Option<(Instant, HashMap<String, Seen>)>> = Mutex::new(None);
    static BUSY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
    use std::sync::atomic::Ordering;
    {
        let g = C.lock().unwrap();
        if let Some((t, m)) = g.as_ref() {
            if t.elapsed() >= Duration::from_secs(10) && !BUSY.swap(true, Ordering::SeqCst) {
                std::thread::spawn(|| {
                    let m = detect_steady();
                    *C.lock().unwrap() = Some((Instant::now(), m));
                    BUSY.store(false, Ordering::SeqCst);
                });
            }
            return m.clone();
        }
    }
    let m = detect_steady();
    *C.lock().unwrap() = Some((Instant::now(), m.clone()));
    m
}

fn detect_steady() -> HashMap<String, Seen> {
    let mut m = detect();
    // A single failed detection (PowerShell busy, a USB device re-enumerating) must not make a way vanish:
    // a way disappears only after it has been missing for 60 s (no flicker between present and "not on this device")
    static SEEN: Mutex<Option<HashMap<String, (Instant, Seen)>>> = Mutex::new(None);
    {
        let mut g = SEEN.lock().unwrap();
        let last = g.get_or_insert_with(HashMap::new);
        for (k, v) in &m {
            last.insert(k.clone(), (Instant::now(), *v));
        }
        for (k, (t, v)) in last.iter() {
            if !m.contains_key(k) && t.elapsed() < Duration::from_secs(60) {
                m.insert(k.clone(), *v);
            }
        }
    }
    m
}

fn open_system_settings(id: &str) -> bool {
    #[cfg(windows)]
    {
        let uri = match id {
            "bluetooth" => "ms-settings:bluetooth",
            "wifi" => "ms-settings:network-wifi",
            "lan" => "ms-settings:network-ethernet",
            "mobile" => "ms-settings:network-cellular",
            "internet" => "ms-settings:network-status",
            "hotspot" => "ms-settings:network-mobilehotspot",
            "sound" | "ultrasound" => "ms-settings:sound",
            _ => "ms-settings:devices",
        };
        let mut c = Command::new("cmd");
        c.args(["/C", "start", "", uri]).stdin(Stdio::null()).stdout(Stdio::null()).stderr(Stdio::null());
        {
            use std::os::windows::process::CommandExt;
            c.creation_flags(0x0800_0000);
        }
        c.spawn().is_ok()
    }
    #[cfg(not(windows))]
    {
        let _ = id;
        false
    }
}

const ROUTES: [(&str, &str, &str, &str); 10] = [
    ("wifi", "Wi-Fi", "wifi", "Devices on the same Wi-Fi find each other. On by default."),
    ("lan", "LAN / Ethernet", "network", "Cable network, separate from Wi-Fi."),
    ("bluetooth", "Bluetooth", "bluetooth", "Short range, no network needed."),
    ("sound", "Sound", "mic", "Audible data transfer between nearby devices."),
    ("ultrasound", "Ultrasound", "mic", "Inaudible sound for very short distances."),
    ("radio", "Radio module", "signal", "Long range radio module on a serial port."),
    ("esp32", "ESP32 / USB", "usb", "ESP32 board over USB."),
    ("mobile", "Mobile data", "signal", "4G/5G. On from the start: over mobile data this device reaches BYTE devices on the internet (they meet at a BYTE node that is reachable from the internet). The monthly limit guards your plan."),
    ("internet", "Internet", "internet", "Find BYTE nodes over the internet connection of this device."),
    ("hotspot", "Hotspot", "hotspot", "Devices without a shared Wi-Fi find each other over a BYTE hotspot."),
];

/// One line about the board on the USB port: port, what firmware answers, how many receipts it holds.
fn esp32_detail() -> String {
    let i = crate::route_test::esp32_info();
    let port = i["port"].as_str().unwrap_or("USB");
    if i["answers"].as_bool() == Some(true) {
        let role = i["role"].as_str().unwrap_or("");
        let n = i["receipts"].as_u64().unwrap_or(0);
        format!("{port}, BYTE {role} firmware answers, {n} receipt{} held", if n == 1 { "" } else { "s" })
    } else if i["found"].as_bool() == Some(true) {
        format!("{port}, {}", i["text"].as_str().unwrap_or("no answer"))
    } else {
        String::new()
    }
}

pub fn list() -> Value {
    let seen = snapshot();
    let limit = store().lock().unwrap().limit_mb;
    let wifi_present = seen.contains_key("wifi");
    let items: Vec<Value> = ROUTES
        .iter()
        .filter_map(|(id, title, icon, text)| {
            let s = seen.get(*id).copied();
            // Routes without hardware are not listed (Wi-Fi always, so the list is never empty)
            if s.is_none() && *id != "wifi" && !(*id == "lan" && !wifi_present) {
                return None;
            }
            let (present, on) = s.unwrap_or((false, false));
            let detail = if *id == "esp32" && present { esp32_detail() } else { String::new() };
            Some(json!({"id": id, "title": title, "icon": icon, "text": text, "detail": detail, "present": present, "device_on": on, "allowed": allowed(id),
                "needs": if *id == "wifi" || *id == "lan" { "Firewall (Windows asks once)" } else { "" },
                "cost": *id == "mobile", "limit_mb": if *id == "mobile" { limit } else { 0 }}))
        })
        .collect();
    json!({"paths": items})
}

/// Switch a route for BYTE. Rights are only asked for here: Wi-Fi/LAN on Windows = the one firewall rule (one UAC prompt).
pub fn set(id: &str, on: bool, limit_mb: Option<u64>, data: &Path, log: &dyn Fn(String)) -> Value {
    if !ROUTES.iter().any(|r| r.0 == id) {
        return json!({"ok": false, "text": "Unknown route"});
    }
    let mut text = String::new();
    if on && (id == "wifi" || id == "lan") && setup::configured(data) == Some(false) {
        let r = setup::repair(data, log);
        if r["ok"].as_bool() != Some(true) {
            text = r["text"].as_str().unwrap_or("").to_string();
        }
    }
    {
        let mut s = store().lock().unwrap();
        s.allowed.insert(id.to_string(), on);
        if let Some(l) = limit_mb {
            s.limit_mb = l;
        }
        save(&s);
    }
    log(format!("Route {id}: {}", if on { "allowed" } else { "off" }));
    json!({"ok": true, "text": text, "state": list()})
}

pub fn open_settings(id: &str) -> Value {
    json!({"ok": open_system_settings(id)})
}
