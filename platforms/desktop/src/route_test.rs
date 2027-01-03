//! Connection test for single transmission routes (Wi-Fi, sound, ultrasound, voice, Bluetooth, radio, ESP32).
//! The measuring itself lives in byte-routes/tools/route_test.py (it controls the other devices over SSH / the phone
//! channel); this module only starts it in the background, one job at a time per request, and hands out the result.
//! Desktop only: phones show the page but cannot run the test (they have no access to the other devices).

use serde_json::{json, Value};
use std::collections::HashMap;
use std::path::PathBuf;
use std::process::Command;
use std::sync::{Mutex, OnceLock};

fn jobs() -> &'static Mutex<HashMap<String, Value>> {
    static J: OnceLock<Mutex<HashMap<String, Value>>> = OnceLock::new();
    J.get_or_init(|| Mutex::new(HashMap::new()))
}

/// byte-routes/tools/route_test.py: BYTE_ROUTE_TEST, else searched upwards from the program and the working directory.
fn script() -> Option<PathBuf> {
    if let Ok(p) = std::env::var("BYTE_ROUTE_TEST") {
        return Some(PathBuf::from(p));
    }
    let mut starts: Vec<PathBuf> = Vec::new();
    if let Ok(e) = std::env::current_exe() {
        starts.push(e);
    }
    if let Ok(c) = std::env::current_dir() {
        starts.push(c);
    }
    for s in starts {
        for d in s.ancestors() {
            let p = d.join("byte-routes").join("tools").join("route_test.py");
            if p.exists() {
                return Some(p);
            }
        }
    }
    None
}

fn python(script: &std::path::Path) -> PathBuf {
    if let Ok(p) = std::env::var("BYTE_PYTHON") {
        return PathBuf::from(p);
    }
    // a virtual environment next to the project has numpy, sounddevice and pyserial for the sound and ESP32 tests
    for d in script.ancestors() {
        for rel in [".venv/Scripts/python.exe", ".venv/bin/python"] {
            let p = d.join(rel);
            if p.exists() {
                return p;
            }
        }
    }
    PathBuf::from(if cfg!(windows) { "python" } else { "python3" })
}

fn run_script(args: &[&str]) -> Value {
    let Some(s) = script() else {
        return json!({"ok": false, "bps": null, "ms": 0, "text": "Test tool not found (byte-routes/tools/route_test.py)"});
    };
    let mut c = Command::new(python(&s));
    c.arg(&s).args(args);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        c.creation_flags(0x0800_0000); // no console window
    }
    match c.output() {
        Ok(o) => {
            let out = String::from_utf8_lossy(&o.stdout);
            out.lines()
                .rev()
                .find_map(|l| serde_json::from_str::<Value>(l.trim()).ok())
                .unwrap_or_else(|| json!({"ok": false, "bps": null, "ms": 0, "text": "The test gave no result"}))
        }
        Err(e) => json!({"ok": false, "bps": null, "ms": 0, "text": format!("Cannot start the test: {e}")}),
    }
}

/// What sits on the ESP32 port (one quick status request without a reset); cached for 15 seconds because the settings page polls.
pub fn esp32_info() -> Value {
    static C: Mutex<Option<(std::time::Instant, Value)>> = Mutex::new(None);
    if let Some((t, v)) = C.lock().unwrap().as_ref() {
        if t.elapsed() < std::time::Duration::from_secs(15) {
            return v.clone();
        }
    }
    let v = if script().is_none() { json!({"found": false}) } else { run_script(&["--esp32-info"]) };
    *C.lock().unwrap() = Some((std::time::Instant::now(), v.clone()));
    v
}

/// Routes and devices for the page.
pub fn list() -> Value {
    if script().is_none() {
        return json!({"routes": [], "devices": [], "error": "Test tool not found"});
    }
    run_script(&["--list"])
}

fn allowed(s: &str) -> bool {
    !s.is_empty() && s.len() < 20 && s.chars().all(|c| c.is_ascii_alphanumeric())
}

/// Starts a test in the background; the page polls `state` with the returned id.
pub fn start(route: &str, from: &str, to: &str) -> Value {
    if !(allowed(route) && allowed(from) && allowed(to)) {
        return json!({"ok": false, "text": "Invalid selection"});
    }
    if !crate::paths::allowed(route) && route != "wifi" && route != "lan" {
        return json!({"ok": false, "text": "This route is switched off for BYTE (Settings, Ways to connect)"});
    }
    let id = format!("{route}-{from}-{to}-{}", std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_millis()).unwrap_or(0));
    jobs().lock().unwrap().insert(id.clone(), json!({"running": true}));
    let (r, f, t, i) = (route.to_string(), from.to_string(), to.to_string(), id.clone());
    std::thread::spawn(move || {
        let mut res = run_script(&[&r, &f, &t]);
        res["running"] = json!(false);
        jobs().lock().unwrap().insert(i, res);
    });
    json!({"id": id})
}

pub fn state(id: &str) -> Value {
    jobs().lock().unwrap().get(id).cloned().unwrap_or_else(|| json!({"running": false, "ok": false, "text": "Unknown test"}))
}
