//! BYTE app for Windows, Linux and macOS.
//!
//! A small service on 127.0.0.1 serves the shared interface (ui/, embedded) and three areas:
//!   /core/*  -> BYTE node on this device (default http://127.0.0.1:8470, env BYTE_NODE)
//!   /mesh/*  -> mesh node (byte-mesh, default http://127.0.0.1:8480; its token never leaves the shell)
//!   /host/*  -> device (chip), chat (chat.rs), self-test (setup.rs); no page fetch over the device's own internet
//!               (the unused /host/fetch went with security audit 6373 G9, task 3812: the browser loads through a BYTE gateway only)
//! The window (tao + wry, system web view: WebView2, WebKitGTK, WKWebView) shows this service.
//! Access to /core, /mesh and /host needs the session cookie that is set when the interface loads.
//!
//!   byte-app             window
//!   byte-app --service   service only (no window), the address is written to service-address.txt
#![cfg_attr(all(windows, not(debug_assertions)), windows_subsystem = "windows")]

mod chat;
mod device;
mod node_run;
mod profiles;
mod paths;
mod route_test;
mod secret;
mod setup;
mod updater;
mod words;

use rust_embed::RustEmbed;
use serde_json::{json, Value};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::Arc;
use std::time::{Duration, Instant};
use tiny_http::{Header, Method, Response, Server};

#[derive(RustEmbed)]
#[folder = "../../ui/"]
struct Ui;

/// Folder of the ACTIVE profile (everything personal lives here: node, keys, chat, secure storage).
fn data_dir() -> PathBuf {
    profiles::active_dir(&profiles::root())
}

/// Name of the node of the active profile: the device name for the first profile, the profile name for the others.
fn node_name() -> String {
    let root = profiles::root();
    let id = profiles::active_id(&root);
    if id == "main" { device_name() } else { profiles::name_of(&root, &id) }
}

fn logger(path: PathBuf) -> Box<dyn Fn(String) + Send + Sync> {
    let file = std::sync::Mutex::new(std::fs::OpenOptions::new().create(true).append(true).open(path).ok());
    Box::new(move |t: String| {
        let line = format!("[{}] {t}\n", clock_short());
        eprint!("{line}");
        if let Some(f) = file.lock().unwrap().as_mut() {
            let _ = f.write_all(line.as_bytes());
        }
    })
}

fn clock_short() -> String {
    let s = std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
    format!("{:02}:{:02}:{:02} UTC", (s / 3600) % 24, (s / 60) % 60, s % 60)
}

/// One device, one name: BYTE_NAME, else the name the node of this device already carries (so chat and node never show the
/// same device twice, e.g. node «Laptop» and chat «laptop»), else an anonymous BYTE name (never the computer name).
fn device_name() -> String {
    if let Ok(n) = std::env::var("BYTE_NAME") {
        return n;
    }
    let cfg = profiles::root().join("node").join("config.json");
    if let Some(n) = std::fs::read_to_string(&cfg).ok().and_then(|t| serde_json::from_str::<serde_json::Value>(&t).ok())
        .and_then(|v| v["name"].as_str().map(|s| s.trim().chars().take(40).collect::<String>())).filter(|s| !is_system_name(s)) {
        return n;
    }
    anon_name()
}

/// Never the computer name (DESKTOP-xxxx, /etc/hostname) to others (owner 12.12. 07:53): «BYTE-» + four random characters,
/// made once and kept in the data folder; the node replaces it by its own key-based name (byte-mesh mesh/anonname.py).
fn anon_name() -> String {
    let f = profiles::root().join("anon-name.txt");
    if let Some(n) = std::fs::read_to_string(&f).ok().map(|t| t.trim().to_string()).filter(|t| t.starts_with("BYTE-")) {
        return n;
    }
    let n = format!("BYTE-{:04X}", rand::random::<u16>());
    let _ = std::fs::write(&f, &n);
    n
}

/// Is this a system name (computer name, hostname) that must not leave the device?
fn is_system_name(n: &str) -> bool {
    let up = n.trim().to_uppercase();
    let host = std::env::var("COMPUTERNAME").or_else(|_| std::fs::read_to_string("/etc/hostname")).unwrap_or_default().trim().to_uppercase();
    up.is_empty() || (!host.is_empty() && up == host) || ["DESKTOP-", "LAPTOP-", "WIN-"].iter().any(|p| up.starts_with(p))
}

struct Service {
    token: String,
    node: String,
    chat: Arc<chat::Chat>,
    log: Box<dyn Fn(String) + Send + Sync>,
}

fn header(k: &str, v: &str) -> Header {
    Header::from_bytes(k.as_bytes(), v.as_bytes()).unwrap()
}

fn json_reply(v: Value) -> Response<std::io::Cursor<Vec<u8>>> {
    Response::from_data(v.to_string().into_bytes()).with_header(header("Content-Type", "application/json; charset=utf-8"))
}

impl Service {
    fn serve(&self, mut rq: tiny_http::Request) {
        let url = rq.url().to_string();
        let path = url.split('?').next().unwrap_or("/").to_string();
        let query = url.split_once('?').map(|x| x.1.to_string()).unwrap_or_default();
        let mut body = Vec::new();
        let _ = rq.as_reader().take(2_000_000).read_to_end(&mut body);
        let cookie_ok = rq.headers().iter().any(|h| h.field.equiv("Cookie") && h.value.as_str().contains(&format!("byte_t={}", self.token)));

        // One app per device: a second start asks this one whether it is the BYTE app and to show its window (no
        // cookie, it reveals nothing and only brings the window back), then ends instead of opening a second window.
        if path == "/_instance" {
            let _ = rq.respond(Response::from_string(INSTANCE_ID));
            return;
        }
        if path == "/_instance/show" && rq.method() == &Method::Post {
            // a browser page sends an Origin header with a cross-site POST; a second BYTE start sends none (audit 6373)
            if rq.headers().iter().any(|h| h.field.equiv("Origin")) {
                let _ = rq.respond(Response::from_string("forbidden").with_status_code(403));
                return;
            }
            show_window();
            (self.log)("A second start: the open window is shown instead".into());
            let _ = rq.respond(Response::from_string("shown"));
            return;
        }
        if path.starts_with("/core/") || path.starts_with("/host/") || path.starts_with("/mesh/") {
            if !cookie_ok {
                let _ = rq.respond(Response::from_string("forbidden").with_status_code(403));
                return;
            }
            let reply = if let Some(rest) = path.strip_prefix("/mesh") {
                self.mesh_forward(rq.method(), rest, &body)
            } else if let Some(rest) = path.strip_prefix("/core") {
                self.node_forward(rq.method(), &format!("{rest}{}", if query.is_empty() { String::new() } else { format!("?{query}") }), &body)
            } else {
                self.host(&path, &query, &body)
            };
            let _ = rq.respond(reply);
            return;
        }
        // Interface
        let file = if path == "/" { "index.html".to_string() } else { path.trim_start_matches('/').to_string() };
        if file == "shell.js" {
            let js = format!("window.BYTE_SHELL={};", json!({"platform": device::platform(), "name": self.chat.name, "profile": profiles::active_profile(&profiles::root())}));
            let _ = rq.respond(Response::from_string(js).with_header(header("Content-Type", "text/javascript")));
            return;
        }
        if file == "build.js" {   // build id of this program (build.rs, byte-mesh mesh/buildinfo.py)
            let js = format!("window.BYTE_BUILD={};", env!("BYTE_BUILD"));
            let _ = rq.respond(Response::from_string(js).with_header(header("Content-Type", "text/javascript")));
            return;
        }
        match Ui::get(&file) {
            Some(f) => {
                let mut r = Response::from_data(f.data.into_owned()).with_header(header("Content-Type", mime(&file)));
                if query.split('&').any(|p| p == format!("t={}", self.token)) {
                    r = r.with_header(header("Set-Cookie", &format!("byte_t={}; Path=/; HttpOnly; SameSite=Strict", self.token)));
                }
                let _ = rq.respond(r);
            }
            None => {
                let _ = rq.respond(Response::from_string("not found").with_status_code(404));
            }
        }
    }

    fn node_forward(&self, m: &Method, path: &str, body: &[u8]) -> Response<std::io::Cursor<Vec<u8>>> {
        let url = format!("{}{}", self.node, path);
        let agent = ureq::AgentBuilder::new().timeout(Duration::from_secs(8)).build();
        let r = if *m == Method::Post {
            agent.post(&url).set("Content-Type", "application/json").send_bytes(body)
        } else {
            agent.get(&url).call()
        };
        match r {
            Ok(a) => {
                let mut v = Vec::new();
                let _ = a.into_reader().take(5_000_000).read_to_end(&mut v);
                Response::from_data(v).with_header(header("Content-Type", "application/json; charset=utf-8"))
            }
            Err(ureq::Error::Status(c, _)) => Response::from_string("{}").with_status_code(c),
            Err(_) => Response::from_string("{\"text\":\"no node\"}").with_status_code(502),
        }
    }

    /// Mesh node (byte-mesh, docs/INTERFACE.md): /mesh/<x> -> <BYTE_MESH>/api/<x> with X-Byte-Token.
    /// The token comes from BYTE_MESH_TOKEN or the wrapped file mesh-token.bin in the data folder (node_run::token; an old
    /// clear mesh-token.txt is taken over once) and stays in the shell.
    fn mesh_forward(&self, m: &Method, rest: &str, body: &[u8]) -> Response<std::io::Cursor<Vec<u8>>> {
        let token = std::env::var("BYTE_MESH_TOKEN").ok().map(|t| t.trim().to_string()).filter(|t| !t.is_empty())
            .or_else(|| node_run::token(&data_dir())).unwrap_or_default();
        if token.is_empty() {
            return Response::from_string("{\"error\":\"not connected\"}").with_status_code(404);
        }
        let base = std::env::var("BYTE_MESH").unwrap_or_else(|_| "http://127.0.0.1:8480".into());
        let url = format!("{base}/api{rest}");
        let agent = ureq::AgentBuilder::new().timeout(Duration::from_secs(90)).build();
        let r = if *m == Method::Post {
            agent.post(&url).set("X-Byte-Token", &token).set("Content-Type", "application/json").send_bytes(body)
        } else {
            agent.get(&url).set("X-Byte-Token", &token).call()
        };
        match r {
            Ok(a) | Err(ureq::Error::Status(_, a)) => {
                let code = a.status();
                let mut v = Vec::new();
                let _ = a.into_reader().take(20_000_000).read_to_end(&mut v);
                Response::from_data(v).with_status_code(code).with_header(header("Content-Type", "application/json; charset=utf-8"))
            }
            Err(_) => Response::from_string("{\"error\":\"mesh not reachable\"}").with_status_code(502),
        }
    }

    fn host(&self, path: &str, _query: &str, body: &[u8]) -> Response<std::io::Cursor<Vec<u8>>> {
        let v: Value = serde_json::from_slice(body).unwrap_or(Value::Null);
        match path {
            "/host/device" => json_reply(device::info()),
            "/host/badge" => {   // the unread count of the page -> window title «(2) BYTE» (taskbar), owner 14.12. 18:15
                let n = serde_json::from_slice::<Value>(body).ok().and_then(|v| v["n"].as_u64()).unwrap_or(0) as u32;
                set_badge(n);
                Response::from_string("{\"ok\":true}").with_header(header("Content-Type", "application/json"))
            }
            "/host/node" => {
                let d = data_dir();
                if let Some(on) = v["on"].as_bool() {
                    node_run::set_enabled(&d, on);
                    if on { (self.log)(node_run::ensure_running(&d, &device_name())); }
                }
                json_reply(node_run::info(&d))
            }
            "/host/internet" => json_reply(internet_probe()),
            "/host/update" => json_reply(updater::info(&data_dir())),
            "/host/update/auto" => {
                if let Some(on) = v["on"].as_bool() { updater::set_auto(&data_dir(), on); }
                json_reply(updater::info(&data_dir()))
            }
            "/host/chat/send" => json_reply(self.chat.send(v["to"].as_str().unwrap_or(""), v["m"].clone())),
            "/host/chat/export" => json_reply(self.chat.export(v["to"].as_str().unwrap_or(""))),
            "/host/chat/import" => json_reply(self.chat.import(v["text"].as_str().unwrap_or(""))),
            "/host/chat/inbox" => json_reply(self.chat.inbox()),
            "/host/chat/nearby" => json_reply(self.chat.nearby()),
            "/host/chat/state" => json_reply(self.chat.state()),
            "/host/profiles" => json_reply(profiles::list(&profiles::root())),
            "/host/profile/add" => json_reply(profiles::add(&profiles::root(), v["name"].as_str().unwrap_or(""), v["icon"].as_str().unwrap_or(""), v["words"].as_str())),
            // 12 words: fresh ones for a new profile (kept nowhere until the profile is made), a check for "Restore", and the
            // words of the open profile for Backup. Never logged; only this page reaches /host (session cookie).
            "/host/profile/words/new" => json_reply(json!({"words": words::generate()})),
            "/host/profile/words/check" => json_reply(profiles::preview(&profiles::root(), v["words"].as_str().unwrap_or(""))),
            "/host/profile/words" => {
                let root = profiles::root();
                json_reply(json!({"words": profiles::words_of(&root, &profiles::active_id(&root))}))
            }
            "/host/profile/update" => json_reply(profiles::update(&profiles::root(), v["id"].as_str().unwrap_or(""), v["name"].as_str(), v["icon"].as_str())),
            "/host/profile/earnings" => json_reply(profiles::set_earnings(&profiles::root(), v["id"].as_str().unwrap_or(""))),
            "/host/profile/switch" => {
                let id = v["id"].as_str().unwrap_or("").to_string();
                let ok = id == profiles::active_id(&profiles::root()) || profiles::set_active(&profiles::root(), &id);
                if ok && id != "" { (self.log)(format!("Profile {id} is opened, the app starts again")); relaunch(self.token.clone(), false); }
                json_reply(json!({"ok": ok}))
            }
            "/host/secret" => json_reply(secret::call(&data_dir(), &v)),
            "/host/connection" => json_reply(setup::check(&self.chat, &data_dir())),
            "/host/repair" => json_reply(setup::repair(&data_dir(), &*self.log)),
            "/host/paths" => json_reply(paths::list()),
            "/host/paths/set" => json_reply(paths::set(v["id"].as_str().unwrap_or(""), v["on"].as_bool().unwrap_or(false), v["limit_mb"].as_u64(), &data_dir(), &*self.log)),
            "/host/paths/settings" => json_reply(paths::open_settings(v["id"].as_str().unwrap_or(""))),
            "/host/routetest/list" => json_reply(route_test::list()),
            "/host/routetest/start" => json_reply(route_test::start(v["route"].as_str().unwrap_or(""), v["from"].as_str().unwrap_or(""), v["to"].as_str().unwrap_or(""))),
            "/host/routetest/state" => json_reply(route_test::state(v["id"].as_str().unwrap_or(""))),
            _ => Response::from_string("{}").with_status_code(404),
        }
    }
}

/// Measured reachability of the normal internet (own Wi-Fi, cable or mobile): TCP connect to well-known anycast hosts, port 443.
fn internet_probe() -> Value {
    use std::net::{SocketAddr, TcpStream};
    let t0 = Instant::now();
    for a in ["1.1.1.1:443", "8.8.8.8:443", "9.9.9.9:443"] {
        let addr: SocketAddr = a.parse().unwrap();
        if TcpStream::connect_timeout(&addr, Duration::from_millis(1500)).is_ok() {
            return json!({"direct": true, "ms": t0.elapsed().as_millis() as u64, "via": a});
        }
    }
    json!({"direct": false, "ms": t0.elapsed().as_millis() as u64})
}

fn mime(d: &str) -> &'static str {
    match d.rsplit('.').next().unwrap_or("") {
        "html" => "text/html; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "css" => "text/css; charset=utf-8",
        "svg" => "image/svg+xml",
        "png" => "image/png",
        "ttf" => "font/ttf",
        _ => "application/octet-stream",
    }
}

fn random_token() -> String {
    use rand::RngCore;
    let mut b = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut b);
    hex::encode(b)
}

/// Watchdog: if the mesh node of this device goes away, the app restarts it and keeps trying.
/// The start command is in <data folder>/node-start.json: {"command": "...", "args": [...], "cwd": "..."}; without the file it only waits.
/// A node that LIVES but does not answer for HUNG_TICKS checks (60 s) is ended first (task 7f64: a stuck node holds the
/// data directory lock of mesh/single.py, so a new one would stop with exit 3 and the device stays without a node).
const HUNG_TICKS: u32 = 6;
fn node_watchdog(data: PathBuf, log: Box<dyn Fn(String) + Send + Sync>) {
    std::thread::spawn(move || {
        let base = std::env::var("BYTE_MESH").unwrap_or_else(|_| "http://127.0.0.1:8480".into());
        let mut down = 0u32;
        let mut unreachable = 0u32;   // checks in a row without an answer; only an answer resets it (a start attempt does not)
        loop {
            std::thread::sleep(Duration::from_secs(10));
            let reachable = match ureq::get(&format!("{base}/")).timeout(Duration::from_secs(3)).call() {
                Ok(_) | Err(ureq::Error::Status(_, _)) => true,
                Err(_) => false,
            };
            if reachable { down = 0; unreachable = 0; continue; }
            down += 1;
            unreachable += 1;
            if down < 2 || !node_run::enabled(&data) { continue; }
            if unreachable >= HUNG_TICKS {
                if let Some(pid) = node_run::listener_pid_of_node() {
                    log(format!("Mesh node hung: alive (PID {pid}) but no answer for {} s, stopping it before the restart", unreachable * 10));
                    node_run::stop_node();
                }
                unreachable = 0;
            }
            let Ok(t) = std::fs::read_to_string(data.join("node-start.json")) else { continue };
            let Ok(v) = serde_json::from_str::<Value>(&t) else { continue };
            let mut c = std::process::Command::new(v["command"].as_str().unwrap_or(""));
            c.args(v["args"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect::<Vec<_>>()).unwrap_or_default());
            if let Some(w) = v["cwd"].as_str() { c.current_dir(w); }
            #[cfg(windows)]
            { use std::os::windows::process::CommandExt; c.creation_flags(0x0800_0000 | 0x0000_0008); }
            match c.spawn() {
                Ok(k) => log(format!("Mesh node was gone, restarted (PID {})", k.id())),
                Err(e) => log(format!("Could not restart the mesh node: {e}")),
            }
            down = 0;
            std::thread::sleep(Duration::from_secs(20));
        }
    });
}

/// Starts a program that inherits no handle of this process: the open sockets of the old process must not live on in the new one
/// (they would hold the port and swallow connections).
#[cfg(windows)]
fn spawn_clean(exe: &std::path::Path, args: &[String]) -> bool {
    use std::os::windows::ffi::OsStrExt;
    #[repr(C)]
    struct Si { cb: u32, r: *mut u16, d: *mut u16, t: *mut u16, x: u32, y: u32, xs: u32, ys: u32, xc: u32, yc: u32, fill: u32, flags: u32, show: u16, res2: u16, res: *mut u8, si: isize, so: isize, se: isize }
    #[repr(C)]
    struct Pi { h: isize, ht: isize, pid: u32, tid: u32 }
    #[link(name = "kernel32")]
    extern "system" {
        fn CreateProcessW(app: *const u16, cmd: *mut u16, pa: *const u8, ta: *const u8, inherit: i32, flags: u32, env: *const u8, cwd: *const u16, si: *const Si, pi: *mut Pi) -> i32;
        fn CloseHandle(h: isize) -> i32;
    }
    let quote = |s: &str| format!("\"{}\"", s.replace('"', ""));
    let line = std::iter::once(quote(&exe.to_string_lossy())).chain(args.iter().map(|a| quote(a))).collect::<Vec<_>>().join(" ");
    let mut cmd: Vec<u16> = std::ffi::OsStr::new(&line).encode_wide().chain(std::iter::once(0)).collect();
    let si = Si { cb: std::mem::size_of::<Si>() as u32, r: std::ptr::null_mut(), d: std::ptr::null_mut(), t: std::ptr::null_mut(), x: 0, y: 0, xs: 0, ys: 0, xc: 0, yc: 0, fill: 0, flags: 0, show: 0, res2: 0, res: std::ptr::null_mut(), si: 0, so: 0, se: 0 };
    let mut pi = Pi { h: 0, ht: 0, pid: 0, tid: 0 };
    // 0x8 detached, 0x200 own process group; bInheritHandles = FALSE
    let ok = unsafe { CreateProcessW(std::ptr::null(), cmd.as_mut_ptr(), std::ptr::null(), std::ptr::null(), 0, 0x0000_0208, std::ptr::null(), std::ptr::null(), &si, &mut pi) };
    if ok != 0 { unsafe { CloseHandle(pi.h); CloseHandle(pi.ht); } }
    ok != 0
}

#[cfg(not(windows))]
fn spawn_clean(exe: &std::path::Path, args: &[String]) -> bool {
    std::process::Command::new(exe).args(args).spawn().is_ok()
}

/// The program file under its installed name: after a self-update the running image is called byte-app.old.exe (Windows) or
/// "byte-app (deleted)" (Linux), but the new program stands at the original path.
fn real_exe(p: PathBuf) -> PathBuf {
    let s = p.to_string_lossy().to_string();
    if let Some(t) = s.strip_suffix(" (deleted)") { return PathBuf::from(t); }
    match p.file_name().and_then(|n| n.to_str()) {
        Some("byte-app.old.exe") => p.with_file_name("byte-app.exe"),
        Some("byte-app.old") => p.with_file_name("byte-app"),
        _ => p,
    }
}

/// Opens the app again in the profile that was just chosen: the new process takes over the port (it waits for it), the
/// old one ends. The node of the old profile is replaced by the new one in node_run::ensure_running.
/// quiet (an update in the background): the new window starts minimized and without focus, it never jumps in front of
/// what the owner is doing (owner 12.12.2026 10:43); a profile the owner picked himself comes back visible.
fn relaunch(token: String, quiet: bool) {
    std::thread::spawn(move || {
        if quiet { std::env::set_var("BYTE_MINIMIZED", "1"); } else { std::env::remove_var("BYTE_MINIMIZED"); }
        std::thread::sleep(Duration::from_millis(400));
        if let Ok(exe) = std::env::current_exe().map(real_exe) {
            let mut args: Vec<String> = std::env::args().skip(1).filter(|a| a != "--relaunch").collect();
            args.push("--relaunch".into());
            std::env::set_var("BYTE_TOKEN", token);   // same session: the open page stays valid and only loads itself anew
            if !spawn_clean(&exe, &args) { return; }
        }
        std::process::exit(0);
    });
}

/// Answer of /_instance: lets a second start recognise the running BYTE app on the fixed port.
const INSTANCE_ID: &str = "BYTE-app";

/// Messages to the window: show it (a second start), or the unread count for the title «(2) BYTE» (taskbar badge, 0.26)
#[derive(Debug, Clone)]
enum UiEvent { Show, Badge(u32) }
static WINDOW_PROXY: std::sync::OnceLock<std::sync::Mutex<tao::event_loop::EventLoopProxy<UiEvent>>> = std::sync::OnceLock::new();

/// Brings the window back (restored, visible, in front); asked by a second start of the app.
fn show_window() {
    if let Some(p) = WINDOW_PROXY.get() {
        let _ = p.lock().unwrap().send_event(UiEvent::Show);
    }
}

/// Unread messages in the window title (the taskbar shows it): «(2) BYTE», «BYTE» when nothing is unread
fn set_badge(n: u32) {
    if let Some(p) = WINDOW_PROXY.get() {
        let _ = p.lock().unwrap().send_event(UiEvent::Badge(n));
    }
}

/// Is the BYTE app already running on this port? Then a second start shows that window (unless it starts quietly,
/// BYTE_MINIMIZED: an update or a script) and ends: before, it took a random port and opened a second window whose
/// interface settings (stored per address) were empty.
fn other_instance(port: u16) -> bool {
    let base = format!("http://127.0.0.1:{port}");
    let ours = ureq::get(&format!("{base}/_instance")).timeout(Duration::from_millis(1500)).call().ok()
        .and_then(|r| r.into_string().ok()).is_some_and(|t| t.trim() == INSTANCE_ID);
    if ours && std::env::var("BYTE_MINIMIZED").is_err() {
        let _ = ureq::post(&format!("{base}/_instance/show")).timeout(Duration::from_millis(1500)).send_string("");
    }
    ours
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    let service_only = args.iter().any(|a| a == "--service");
    let relaunched = args.iter().any(|a| a == "--relaunch");
    let port: u16 = args.iter().position(|a| a == "--port").and_then(|i| args.get(i + 1)).and_then(|p| p.parse().ok()).unwrap_or(0);
    let data = data_dir();
    if setup::command_line(&args, &data) {
        return;
    }
    // a fresh install: the first profile gets 12 words before its own node starts (not when a node of its own runs here
    // already, e.g. BYTE_MESH on a separate node: its keys are the account, words made here would not match them)
    if node_run::enabled(&data) && !node_run::reachable() { profiles::ensure_keys(&profiles::root()); }
    let log = logger(data.join("byte-app.log"));
    // Fixed port so the interface settings (stored per address) survive a restart; if it is taken: any free one
    let bind = |p: u16| Server::http(("127.0.0.1", p));
    let server = if relaunched {   // after a profile switch: the old process lets go of the port in a moment
        let p = if port == 0 { 48470 } else { port };
        (0..40).find_map(|_| bind(p).ok().or_else(|| { std::thread::sleep(Duration::from_millis(250)); None })).expect("service")
    } else if port == 0 {
        match bind(48470) {
            Ok(s) => s,
            Err(_) if other_instance(48470) => {
                log("BYTE app runs already, its window is shown instead of a second one".into());
                return;
            }
            Err(_) => bind(0).expect("service"),
        }
    } else { bind(port).expect("service") };
    let addr = server.server_addr().to_ip().expect("address");
    let token = std::env::var("BYTE_TOKEN").ok().filter(|t| relaunched && t.len() == 32).unwrap_or_else(random_token);
    let node = std::env::var("BYTE_NODE").unwrap_or_else(|_| "http://127.0.0.1:8470".into());
    let chat = chat::Chat::start(data.clone(), node_name(), logger(data.join("byte-app.log")));   // the same name as the node of the active profile (12.12.: «Genesis» and «DESKTOP-…» were one PC)
    // Node address for the chat (so the chat can also send balance)
    {
        let c = chat.clone();
        let k = node.clone();
        std::thread::spawn(move || loop {
            if let Ok(a) = ureq::get(&format!("{k}/info")).timeout(Duration::from_secs(3)).call() {
                if let Ok(v) = serde_json::from_reader::<_, Value>(a.into_reader()) {
                    *c.node.lock().unwrap() = v["adr"].as_str().unwrap_or("").to_string();
                }
            }
            std::thread::sleep(Duration::from_secs(30));
        });
    }
    {   // "Run as node": the app is also a node (default on); a running node is used
        let (d, l, nm) = (data.clone(), logger(data.join("byte-app.log")), node_name());
        std::thread::spawn(move || l(node_run::ensure_running(&d, &nm)));
    }
    node_watchdog(data.clone(), logger(data.join("byte-app.log")));
    paths::init(&data);
    {   // installed program: updates are swapped in at the same path (updater.rs), the app starts again in the same session
        let t = token.clone();
        updater::start(data.clone(), logger(data.join("byte-app.log")), Box::new(move || relaunch(t.clone(), true)));
    }
    setup::on_start(data.clone(), logger(data.join("byte-app.log")));
    // BYTE_LITE=1: flat interface for devices that paint in software (no blur, glass, shadows or motion, ui/style.css)
    let lite = if std::env::var("BYTE_LITE").is_ok_and(|v| v == "1") { "&lite" } else { "" };
    // BYTE_CORE=1: the Core Wallet only (Home, Wallet, Settings with Apps; ui/flavor.js), the node stays the same process
    let core = if std::env::var("BYTE_CORE").is_ok_and(|v| v == "1") { "&core" } else { "" };
    let url = format!("http://{addr}/?t={token}{lite}{core}");
    log(format!("BYTE app {} ({}) on {} ({}), node {}", env!("BYTE_VERSION"), env!("BYTE_BUILD"), device::platform(), addr, node));
    if service_only {
        let _ = std::fs::write(profiles::root().join("service-address.txt"), &url);
    }
    let service = Arc::new(Service { token, node, chat, log });
    let s2 = service.clone();
    std::thread::spawn(move || {
        for rq in server.incoming_requests() {
            let s3 = s2.clone();
            std::thread::spawn(move || s3.serve(rq));
        }
    });
    (service.log)(format!("Interface: http://{addr}/"));
    if service_only {
        loop {
            std::thread::sleep(Duration::from_secs(3600));
        }
    }
    window(&url);
}

fn window(url: &str) {
    use tao::dpi::LogicalSize;
    use tao::event::{Event, WindowEvent};
    use tao::event_loop::ControlFlow;
    use tao::window::WindowBuilder;
    use wry::WebViewBuilder;

    let event_loop = tao::event_loop::EventLoopBuilder::<UiEvent>::with_user_event().build();
    let _ = WINDOW_PROXY.set(std::sync::Mutex::new(event_loop.create_proxy()));
    let minimized = std::env::var("BYTE_MINIMIZED").is_ok();
    let window = WindowBuilder::new()
        .with_title("BYTE")
        .with_window_icon(tao::window::Icon::from_rgba(include_bytes!("../res/icon64.rgba").to_vec(), 64, 64).ok())
        .with_inner_size(LogicalSize::new(1120.0, 800.0))
        .with_min_inner_size(LogicalSize::new(360.0, 600.0))
        .with_focused(!minimized)
        .with_visible(true)
        .build(&event_loop)
        .expect("window");
    if minimized {
        window.set_minimized(true);
    }
    // The page is our own local service: the receipt-sound test needs the microphone and autoplay without a prompt.
    // Security audit 6373 (26.12.2026): the window never leaves our own local service; a page that reached the document
    // (a link of a fetched page, a redirect) cannot replace the BYTE interface with a foreign one
    let own_origin = url.split('?').next().unwrap_or("").to_string();   // «http://127.0.0.1:<port>/»
    let builder = WebViewBuilder::new().with_url(url).with_background_color((16, 22, 51, 255))
        .with_navigation_handler(move |u: String| u.starts_with(&own_origin) || u == "about:blank")
        .with_permission_handler(|kind| match kind {
        wry::PermissionKind::Microphone | wry::PermissionKind::Autoplay => wry::PermissionResponse::Allow,
        wry::PermissionKind::Camera | wry::PermissionKind::Geolocation => wry::PermissionResponse::Allow,   // BYTE Live: camera and location as live channels (ui/live.js)
        _ => wry::PermissionResponse::Default,
    });
    #[cfg(any(target_os = "windows", target_os = "macos"))]
    let _webview = builder.build(&window).expect("web view");
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    let _webview = {
        use tao::platform::unix::WindowExtUnix;
        use wry::WebViewBuilderExtUnix;
        builder.build_gtk(window.default_vbox().unwrap()).expect("web view")
    };
    event_loop.run(move |event, _, control_flow| {
        *control_flow = ControlFlow::Wait;
        match event {
            Event::WindowEvent { event: WindowEvent::CloseRequested, .. } => *control_flow = ControlFlow::Exit,
            Event::UserEvent(UiEvent::Badge(n)) => {   // unread messages in the title = the badge in the taskbar
                window.set_title(&if n > 0 { format!("({n}) BYTE") } else { "BYTE".to_string() });
            }
            Event::UserEvent(UiEvent::Show) => {   // a second start of the app: show this window instead of opening another one
                window.set_minimized(false);
                window.set_visible(true);
                window.set_focus();
            }
            _ => {}
        }
    });
}
