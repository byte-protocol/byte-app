//! Chat over the BYTE mesh: end-to-end encrypted, anonymous, directly from device to device on the
//! local network, with store-and-forward on the way.
//!
//! - Identity: X25519 key, only on this device. The public key is the address; the interface
//!   never shows it, contacts come from nearby or by QR.
//! - Discovery: UDP broadcast on port 47471 every 3 s (name, key, TCP port, node address if present).
//! - Letter: sealed for the recipient (one-time key + X25519 + HKDF-SHA256 + ChaCha20-Poly1305). Whoever carries
//!   a letter sees only the recipient key and size, never content or sender.
//! - Delivery: directly if the recipient is visible; otherwise the letter stays in the outbox and a copy goes to
//!   every visible device, which carries it and hands it over as soon as the recipient shows up.

use chacha20poly1305::aead::{Aead, KeyInit};
use chacha20poly1305::{ChaCha20Poly1305, Nonce};
use hkdf::Hkdf;
use rand::RngCore;
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use sha2::Sha256;
use std::collections::HashMap;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream, UdpSocket};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, SystemTime, UNIX_EPOCH};
use x25519_dalek::{PublicKey, StaticSecret};

const BEACON_PORT: u16 = 47471;
const MAX_CARRIED: usize = 400;
const MAX_LETTER: usize = 400_000;
const LIFETIME: f64 = 7.0 * 86400.0;
/// One exchange line (request or reply) may hold at most this many bytes; longer lines are dropped (SECURITY_REVIEW F10).
const MAX_LINE: u64 = 32 * 1024 * 1024;
/// At most this many inbound connections are served at the same time; more are closed right away (F10).
const MAX_CONNECTIONS: usize = 32;
static OPEN_CONNECTIONS: AtomicUsize = AtomicUsize::new(0);

/// A letter lives at most LIFETIME from now, whatever its sender wrote (the field is outside the encryption, F10).
fn clamp_expires(expires: f64, now: f64) -> f64 {
    if expires.is_finite() { expires.min(now + LIFETIME) } else { now }
}

/// Reads one line of at most MAX_LINE bytes; a longer or broken line counts as empty.
fn read_line_limited(r: impl Read, max: u64) -> std::io::Result<String> {
    let mut line = String::new();
    let n = BufReader::new(r.take(max)).read_line(&mut line)?;
    if n as u64 >= max && !line.ends_with('\n') {
        return Ok(String::new());
    }
    Ok(line)
}

fn now() -> f64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs_f64()).unwrap_or(0.0)
}

#[derive(Clone, Serialize, Deserialize)]
pub struct Letter {
    pub id: String,
    pub to: String,
    eph: String,
    nonce: String,
    ct: String,
    expires: f64,
}

#[derive(Clone, Serialize)]
pub struct Neighbor {
    pub adr: String,
    pub name: String,
    pub node: String,
    /// Way the beacon came over: "bluetooth" (the BLE bridge of the own node on 127.0.0.1, beacon `via: "bluetooth"`)
    /// or "direct" (Wi-Fi / cable). Shown in the app and returned as `route` of a direct delivery.
    pub route: String,
    #[serde(skip)]
    target: Option<SocketAddr>,
    #[serde(skip)]
    last_seen: f64,
    #[serde(skip)]
    since: f64,
}

pub struct Chat {
    secret: StaticSecret,
    pub me: String,
    pub name: String,
    pub node: Mutex<String>,
    tcp_port: u16,
    neighbors: Mutex<HashMap<String, Neighbor>>,
    outbox: Mutex<Vec<Letter>>,      // own letters, not yet delivered directly
    in_transit: Mutex<Vec<Letter>>,  // foreign letters this device carries for others
    inbox: Mutex<Vec<Value>>,        // decrypted messages for the interface
    seen: Mutex<Vec<String>>,
    delivered: Mutex<Vec<String>>,
    path: PathBuf,
    /// Measurements for the self-test (setup.rs): default ports taken, last inbound letter exchange per sender IP
    pub tcp_default: bool,
    pub udp_default: AtomicBool,
    inbound_ip: Mutex<HashMap<String, f64>>,
    outbound_ok: Mutex<f64>,
    pub log: Box<dyn Fn(String) + Send + Sync>,
}

impl Chat {
    pub fn start(data: PathBuf, name: String, log: Box<dyn Fn(String) + Send + Sync>) -> Arc<Chat> {
        let key_path = data.join("chat.key");
        let secret = match std::fs::read_to_string(&key_path).ok().and_then(|t| hex::decode(t.trim()).ok()) {
            Some(b) if b.len() == 32 => StaticSecret::from(<[u8; 32]>::try_from(b.as_slice()).unwrap()),
            _ => {
                let mut b = [0u8; 32];
                rand::thread_rng().fill_bytes(&mut b);
                let _ = std::fs::write(&key_path, hex::encode(b));
                StaticSecret::from(b)
            }
        };
        let me = hex::encode(PublicKey::from(&secret).as_bytes());
        let listener = TcpListener::bind("0.0.0.0:47472").or_else(|_| TcpListener::bind("0.0.0.0:0")).expect("TCP");
        let tcp_port = listener.local_addr().unwrap().port();
        let tcp_default = tcp_port == 47472;
        let path = data.join("chat-letters.json");
        let (outbox, in_transit) = std::fs::read_to_string(&path)
            .ok()
            .and_then(|t| serde_json::from_str::<(Vec<Letter>, Vec<Letter>)>(&t).ok())
            .unwrap_or_default();
        let c = Arc::new(Chat {
            secret, me, name, node: Mutex::new(String::new()), tcp_port,
            neighbors: Mutex::new(HashMap::new()), outbox: Mutex::new(outbox), in_transit: Mutex::new(in_transit),
            inbox: Mutex::new(Vec::new()), seen: Mutex::new(Vec::new()), delivered: Mutex::new(Vec::new()), path,
            tcp_default, udp_default: AtomicBool::new(false), inbound_ip: Mutex::new(HashMap::new()), outbound_ok: Mutex::new(0.0), log,
        });
        (c.log)(format!("Chat ready, TCP {}, key {}...", tcp_port, &c.me[..8]));
        let c2 = c.clone();
        std::thread::spawn(move || {
            for s in listener.incoming().flatten() {
                if OPEN_CONNECTIONS.fetch_add(1, Ordering::SeqCst) >= MAX_CONNECTIONS {
                    OPEN_CONNECTIONS.fetch_sub(1, Ordering::SeqCst);
                    continue;   // dropping the stream closes it
                }
                let c3 = c2.clone();
                std::thread::spawn(move || {
                    c3.accept(s);
                    OPEN_CONNECTIONS.fetch_sub(1, Ordering::SeqCst);
                });
            }
        });
        let c2 = c.clone();
        std::thread::spawn(move || c2.beacon_and_listen());
        let c2 = c.clone();
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_secs(3));
            c2.deliver();
        });
        c
    }

    fn save(&self) {
        let a = self.outbox.lock().unwrap().clone();
        let u = self.in_transit.lock().unwrap().clone();
        let _ = std::fs::write(&self.path, serde_json::to_string(&(a, u)).unwrap_or_default());
    }

    // --- Encryption ----------------------------------------------------------------------------------
    fn seal(&self, to: &str, plaintext: &[u8]) -> Option<Letter> {
        let target: [u8; 32] = hex::decode(to).ok()?.try_into().ok()?;
        let mut eb = [0u8; 32];
        rand::thread_rng().fill_bytes(&mut eb);
        let eph = StaticSecret::from(eb);
        let shared = eph.diffie_hellman(&PublicKey::from(target));
        let key = derive(shared.as_bytes(), PublicKey::from(&eph).as_bytes(), &target);
        let mut n = [0u8; 12];
        rand::thread_rng().fill_bytes(&mut n);
        let ct = ChaCha20Poly1305::new(&key.into()).encrypt(Nonce::from_slice(&n), plaintext).ok()?;
        let mut idb = [0u8; 12];
        rand::thread_rng().fill_bytes(&mut idb);
        Some(Letter {
            id: hex::encode(idb), to: to.to_string(), eph: hex::encode(PublicKey::from(&eph).as_bytes()),
            nonce: hex::encode(n), ct: hex::encode(ct), expires: now() + LIFETIME,
        })
    }

    fn open(&self, b: &Letter) -> Option<Value> {
        let eph: [u8; 32] = hex::decode(&b.eph).ok()?.try_into().ok()?;
        let shared = self.secret.diffie_hellman(&PublicKey::from(eph));
        let me: [u8; 32] = hex::decode(&self.me).ok()?.try_into().ok()?;
        let key = derive(shared.as_bytes(), &eph, &me);
        let n = hex::decode(&b.nonce).ok()?;
        let plain = ChaCha20Poly1305::new(&key.into()).decrypt(Nonce::from_slice(&n), hex::decode(&b.ct).ok()?.as_slice()).ok()?;
        serde_json::from_slice(&plain).ok()
    }

    /// Sender check: HMAC-SHA256 with the static X25519 secret of both sides (DH(my secret, peer key)); only the two of them can make it.
    /// It proves the sender holds the key of `from` (shared-key authenticator, not a public signature).
    fn auth(&self, peer: &str, text: &str) -> Option<String> {
        let p: [u8; 32] = hex::decode(peer).ok()?.try_into().ok()?;
        let shared = self.secret.diffie_hellman(&PublicKey::from(p));
        let (prk, _) = Hkdf::<Sha256>::extract(Some(shared.as_bytes()), format!("byte-auth-v1|{text}").as_bytes());
        Some(hex::encode(prk))
    }

    /// Letters that wait for `to` in the outbox (own messages and receipts) as one text block for e-mail: BYTE-LETTER-1:<hex>
    pub fn export(&self, to: &str) -> Value {
        let l: Vec<Letter> = self.outbox.lock().unwrap().iter().filter(|b| b.to == to).cloned().collect();
        if l.is_empty() { return json!({"count": 0}); }
        json!({"count": l.len(), "text": format!("BYTE-LETTER-1:{}", hex::encode(serde_json::to_vec(&l).unwrap_or_default()))})
    }

    /// Reads a text block (pasted or from a file) like letters from the network: opens own letters, checks the sender, carries foreign ones.
    pub fn import(&self, text: &str) -> Value {
        let t: String = text.split("BYTE-LETTER-1:").nth(1).unwrap_or("").chars().take_while(|c| c.is_ascii_hexdigit()).collect();
        let Some(letters) = hex::decode(&t).ok().and_then(|b| serde_json::from_slice::<Vec<Letter>>(&b).ok()) else { return json!({"ok": false, "text": "This is not a BYTE letter"}) };
        let (before, total) = (self.inbox.lock().unwrap().len(), letters.len());
        let mine = letters.iter().filter(|b| b.to == self.me).count();
        self.incoming(letters);
        let read = self.inbox.lock().unwrap().len() - before;
        (self.log)(format!("E-mail import: {total} letters, {mine} for me, {read} new messages"));
        json!({"ok": true, "letters": total, "for_me": mine, "new": read})
    }

    // --- Interface -----------------------------------------------------------------------------------
    pub fn send(&self, to: &str, m: Value) -> Value {
        let time = now();
        let mut plain = json!({"from": self.me, "name": self.name, "node": *self.node.lock().unwrap(), "m": m, "time": time});
        if let Some(a) = self.auth(to, &format!("{}|{}|{}", self.me, plain["time"], plain["m"])) { plain["auth"] = json!(a); }
        let Some(b) = self.seal(to, plain.to_string().as_bytes()) else { return json!({"delivered": false, "text": "Unknown recipient"}) };
        if b.ct.len() > MAX_LETTER * 2 {
            return json!({"delivered": false, "text": "too large"});
        }
        let id = b.id.clone();
        let target = self.neighbors.lock().unwrap().get(to).filter(|n| reachable(n)).and_then(|n| n.target.map(|z| (z, n.route.clone())));
        if let Some((z, route)) = target {
            if self.exchange(z, &[b.clone()]).map(|a| a.contains(&id)).unwrap_or(false) {
                (self.log)(format!("Letter {} delivered directly ({route})", &id[..6]));
                return json!({"delivered": true, "id": id, "route": route});
            }
        }
        // Recipient not here: keep it in the outbox and give it to all visible devices to carry
        self.outbox.lock().unwrap().push(b.clone());
        let targets: Vec<SocketAddr> = self.neighbors.lock().unwrap().values().filter(|n| reachable(n)).filter_map(|n| n.target).collect();
        let mut carriers = 0;
        for z in targets {
            if self.exchange(z, &[b.clone()]).is_ok() {
                carriers += 1;
            }
        }
        self.save();
        (self.log)(format!("Letter {} in transit, {} carriers", &id[..6], carriers));
        json!({"delivered": false, "in_transit": true, "carrier": carriers, "id": id})
    }

    pub fn inbox(&self) -> Value {
        Value::Array(std::mem::take(&mut *self.inbox.lock().unwrap()))
    }

    pub fn nearby(&self) -> Value {
        // A way switched off for BYTE: nobody is reachable over it, at once (not 12 s later). Phones over the Bluetooth
        // bridge stay while Bluetooth is allowed, also with Wi-Fi and cable off.
        let limit = now() - 12.0;
        let l: Vec<Neighbor> = self.neighbors.lock().unwrap().values()
            .filter(|n| n.last_seen > limit && reachable(n)).cloned().collect();
        json!(l)
    }

    pub fn state(&self) -> Value {
        json!({"me": self.me, "name": self.name, "tcp": self.tcp_port,
            "outbox": self.outbox.lock().unwrap().len(), "in_transit": self.in_transit.lock().unwrap().len(),
            "delivered": *self.delivered.lock().unwrap()})
    }

    // --- Network -------------------------------------------------------------------------------------
    /// Process incoming letters (over any connection): open own ones, carry foreign ones. Returns the
    /// accepted letter ids.
    fn incoming(&self, letters: Vec<Letter>) -> Vec<String> {
        let mut accepted = Vec::new();
        for mut b in letters {
            if b.ct.len() > MAX_LETTER * 2 || b.expires < now() {
                continue;
            }
            b.expires = clamp_expires(b.expires, now());
            accepted.push(b.id.clone());
            {
                let mut g = self.seen.lock().unwrap();
                if g.contains(&b.id) {
                    continue;
                }
                g.push(b.id.clone());
                let l = g.len();
                if l > 5000 { g.drain(..l - 5000); }
            }
            if b.to == self.me {
                if let Some(v) = self.open(&b) {
                    let sender = v["from"].as_str().unwrap_or("");
                    // sender check: Some(true) ok, Some(false) forged or wrong key, None = older app without a check
                    let verified = v["auth"].as_str().map(|a| self.auth(sender, &if v["receipt"].is_string() { format!("{}|receipt|{}", sender, v["receipt"].as_str().unwrap_or("")) } else { format!("{}|{}|{}", sender, v["time"], v["m"]) }).as_deref() == Some(a));
                    if verified == Some(false) { (self.log)(format!("Letter {} dropped: sender check failed", &b.id[..6])); continue; }
                    if let Some(q) = v["receipt"].as_str() {
                        // The recipient reports "arrived" for one of my letters
                        self.delivered.lock().unwrap().push(q.to_string());
                        self.outbox.lock().unwrap().retain(|x| x.id != q);
                        continue;
                    }
                    (self.log)(format!("Letter {} received and opened", &b.id[..6]));
                    self.inbox.lock().unwrap().push(json!({"id": b.id, "from": v["from"], "name": v["name"], "node": v["node"], "m": v["m"], "time": v["time"], "verified": verified}));
                    if let Some(from) = v["from"].as_str() {
                        // The receipt travels like any letter: with the next exchange, in both directions
                        if let Some(q) = self.seal(from, { let mut r = json!({"from": self.me, "receipt": b.id}); if let Some(a) = self.auth(from, &format!("{}|receipt|{}", self.me, b.id)) { r["auth"] = json!(a); } r }.to_string().as_bytes()) {
                            self.outbox.lock().unwrap().push(q);
                        }
                    }
                }
            } else {
                let mut u = self.in_transit.lock().unwrap();
                u.push(b);
                let l = u.len();
                if l > MAX_CARRIED { u.drain(..l - MAX_CARRIED); }
            }
        }
        self.save();
        accepted
    }

    /// Letters this device has for `to` (own and carried).
    fn letters_for(&self, to: &str) -> Vec<Letter> {
        let mut l: Vec<Letter> = self.outbox.lock().unwrap().iter().filter(|b| b.to == to).cloned().collect();
        l.extend(self.in_transit.lock().unwrap().iter().filter(|b| b.to == to).cloned());
        l
    }

    /// `to` has received these letters: remove them from the outbox and the carry bag.
    fn ticked_off(&self, to: &str, ids: &[String]) {
        {
            let mut a = self.outbox.lock().unwrap();
            let mut del = self.delivered.lock().unwrap();
            a.retain(|b| {
                let gone = b.to == to && ids.contains(&b.id);
                if gone {
                    del.push(b.id.clone());
                }
                !gone
            });
            self.in_transit.lock().unwrap().retain(|b| !(b.to == to && ids.contains(&b.id)));
        }
        self.save();
    }

    /// One connection = exchange in both directions: request {me, letters, acked}, reply {accepted, letters}.
    fn accept(&self, s: TcpStream) {
        let _ = s.set_read_timeout(Some(Duration::from_secs(10)));
        if let Ok(a) = s.peer_addr() {
            self.inbound_ip.lock().unwrap().insert(a.ip().to_string(), now());
        }
        let Ok(rs) = s.try_clone() else { return };
        let Ok(line) = read_line_limited(rs, MAX_LINE) else { return };
        let v: Value = serde_json::from_str(&line).unwrap_or(Value::Null);
        let letters: Vec<Letter> = serde_json::from_value(v["letters"].clone()).unwrap_or_default();
        let accepted = self.incoming(letters);
        let mut back = Vec::new();
        if let Some(who) = v["me"].as_str() {
            let q: Vec<String> = serde_json::from_value(v["acked"].clone()).unwrap_or_default();
            if !q.is_empty() {
                self.ticked_off(who, &q);
            }
            back = self.letters_for(who);
        }
        let mut w = s;
        let _ = writeln!(w, "{}", json!({"ok": true, "accepted": accepted, "letters": back}));
    }

    /// Exchange with a neighbor: sends `letters`, takes his letters for me (and to carry) and acknowledges them.
    fn exchange(&self, z: SocketAddr, letters: &[Letter]) -> Result<Vec<String>, String> {
        let (accepted, back) = hand_over(z, &self.me, letters, &[])?;
        *self.outbound_ok.lock().unwrap() = now();
        if !back.is_empty() {
            let ids = self.incoming(back);
            let _ = hand_over(z, &self.me, &[], &ids);
        }
        Ok(accepted)
    }

    fn beacon_and_listen(self: Arc<Self>) {
        let sock = match UdpSocket::bind(("0.0.0.0", BEACON_PORT)) {
            Ok(s) => {
                self.udp_default.store(true, Ordering::Relaxed);
                s
            }
            Err(e) => {
                (self.log)(format!("Beacon port taken ({e}), send only"));
                UdpSocket::bind(("0.0.0.0", 0)).expect("UDP")
            }
        };
        let _ = sock.set_broadcast(true);
        let _ = sock.set_read_timeout(Some(Duration::from_millis(500)));
        let mut last = 0.0;
        let mut last_sweep = 0.0;
        let mut answered: HashMap<String, f64> = HashMap::new();
        let mut buf = [0u8; 2048];
        loop {
            // Wi-Fi and LAN both switched off for BYTE: no beacons out; only the Bluetooth bridge on 127.0.0.1 is still
            // heard while Bluetooth is allowed. Everything off: no listening at all.
            let net = crate::paths::network_allowed();
            let bt = crate::paths::allowed("bluetooth");
            if !net && !bt {
                std::thread::sleep(Duration::from_millis(500));
                continue;
            }
            let beacon = |reply: bool| json!({"byte_chat": 1, "pub": self.me, "name": self.name, "port": self.tcp_port, "node": *self.node.lock().unwrap(), "reply": reply});
            if net && now() - last > 3.0 {
                last = now();
                let r = beacon(false);
                for target in beacon_targets() {
                    let _ = sock.send_to(r.to_string().as_bytes(), (target, BEACON_PORT));
                }
                for target in local_network().1 {
                    let _ = sock.send_to(r.to_string().as_bytes(), (target, BEACON_PORT));
                }
            }
            // Even if everything inbound is blocked (firewall, hotspot without broadcast): knock one by one. The reply of the
            // neighbor comes through as the counterpart of our own outgoing packet (same port, state filter).
            if net && now() - last_sweep > 15.0 {
                last_sweep = now();
                let r = beacon(false).to_string();
                let (hosts, broadcast) = local_network();
                for ip in hosts.into_iter().chain(broadcast) {
                    let _ = sock.send_to(r.as_bytes(), (ip, BEACON_PORT));
                }
            }
            if let Ok((n, from)) = sock.recv_from(&mut buf) {
                let Ok(v) = serde_json::from_slice::<Value>(&buf[..n]) else { continue };
                let (Some(p), Some(port)) = (v["pub"].as_str(), v["port"].as_u64()) else { continue };
                let over_bt = bt_bridge(from.ip(), &v);
                if p == self.me || p.len() != 64 || if over_bt { !bt } else { !net || !peer_allowed(from.ip()) } {
                    continue;
                }
                if !over_bt && !v["reply"].as_bool().unwrap_or(false) {
                    let ip = from.ip().to_string();
                    if now() - answered.get(&ip).copied().unwrap_or(0.0) > 4.0 {
                        answered.insert(ip, now());
                        let _ = sock.send_to(beacon(true).to_string().as_bytes(), (from.ip(), BEACON_PORT));
                    }
                }
                let is_new = !self.neighbors.lock().unwrap().contains_key(p);
                let since = self.neighbors.lock().unwrap().get(p).map(|n| n.since).unwrap_or_else(now);
                self.neighbors.lock().unwrap().insert(p.to_string(), Neighbor {
                    adr: p.to_string(), name: v["name"].as_str().unwrap_or("Device").chars().take(40).collect(),
                    node: v["node"].as_str().unwrap_or("").chars().take(64).collect(),
                    route: if over_bt { "bluetooth".into() } else { "direct".into() },
                    target: Some(SocketAddr::new(from.ip(), port as u16)), last_seen: now(), since,
                });
                if is_new {
                    (self.log)(format!("Device nearby: {} ({})", v["name"].as_str().unwrap_or("?"), from.ip()));
                    let c = self.clone();
                    std::thread::spawn(move || c.deliver());
                }
            }
        }
    }

    /// Self-test measurements: (neighbors nearby, of them with an inbound exchange in the last 30 s, those that have
    /// also been visible for over 15 s and still never knock = inbound probably blocked, last outbound success).
    pub fn measurements(&self) -> Value {
        let t = now();
        let inb = self.inbound_ip.lock().unwrap();
        let nb = self.neighbors.lock().unwrap();
        let active: Vec<&Neighbor> = nb.values().filter(|n| n.last_seen > t - 12.0).collect();
        let mut inbound_ok = 0;
        let mut probably_blocked = 0;
        for n in &active {
            let ip = n.target.map(|z| z.ip().to_string()).unwrap_or_default();
            if inb.get(&ip).map(|z| *z > t - 30.0).unwrap_or(false) {
                inbound_ok += 1;
            } else if t - n.since > 15.0 {
                probably_blocked += 1;
            }
        }
        let outbound = *self.outbound_ok.lock().unwrap();
        json!({"neighbors": active.len(), "inbound_ok": inbound_ok, "probably_blocked": probably_blocked,
            "outbound_ok": outbound > t - 30.0, "tcp": self.tcp_port, "tcp_default": self.tcp_default,
            "udp_default": self.udp_default.load(Ordering::Relaxed)})
    }

    /// Exchange with every visible device (every 3 s and as soon as a new one shows up): give it its letters, hand
    /// over my own letters to carry and pick up its letters for me. Since each side picks up, it is enough if
    /// one of the two sides can accept connections.
    fn deliver(&self) {
        let nb: Vec<(String, SocketAddr)> = self.neighbors.lock().unwrap().values()
            .filter(|n| n.last_seen > now() - 12.0 && reachable(n)).filter_map(|n| n.target.map(|z| (n.adr.clone(), z)))
            .collect();
        let t = now();
        self.outbox.lock().unwrap().retain(|b| b.expires > t);
        self.in_transit.lock().unwrap().retain(|b| b.expires > t);
        for (adr, z) in nb {
            let mut l = self.letters_for(&adr);
            l.extend(self.outbox.lock().unwrap().iter().filter(|b| b.to != adr).cloned());
            if let Ok(ok) = self.exchange(z, &l) {
                let for_him: Vec<String> = l.iter().filter(|b| b.to == adr && ok.contains(&b.id)).map(|b| b.id.clone()).collect();
                if !for_him.is_empty() {
                    (self.log)(format!("{} letter(s) handed over to the recipient", for_him.len()));
                    self.ticked_off(&adr, &for_him);
                }
            }
        }
    }
}

fn derive(shared: &[u8], eph: &[u8], to: &[u8]) -> [u8; 32] {
    let mut salt = Vec::with_capacity(64);
    salt.extend_from_slice(eph);
    salt.extend_from_slice(to);
    let hk = Hkdf::<Sha256>::new(Some(&salt), shared);
    let mut k = [0u8; 32];
    hk.expand(b"byte-chat-v1", &mut k).expect("hkdf");
    k
}

fn hand_over(z: SocketAddr, me: &str, letters: &[Letter], acked: &[String]) -> Result<(Vec<String>, Vec<Letter>), String> {
    let mut s = TcpStream::connect_timeout(&z, Duration::from_secs(3)).map_err(|e| e.to_string())?;
    let _ = s.set_read_timeout(Some(Duration::from_secs(10)));
    writeln!(s, "{}", json!({"me": me, "letters": letters, "acked": acked})).map_err(|e| e.to_string())?;
    let line = read_line_limited(s, MAX_LINE).map_err(|e| e.to_string())?;
    let v: Value = serde_json::from_str(&line).map_err(|e| e.to_string())?;
    let ok = v["accepted"].as_array().map(|a| a.iter().filter_map(|x| x.as_str().map(String::from)).collect()).unwrap_or_default();
    let back: Vec<Letter> = serde_json::from_value(v["letters"].clone()).unwrap_or_default();
    Ok((ok, back))
}

/// Broadcast to 255.255.255.255 and, if BYTE_CHAT_TARGETS is set (comma list), additionally aimed at those addresses
/// (for networks that block broadcasts, e.g. phone hotspots or WireGuard).
/// Wi-Fi or cable: by the name of the own interface ("Wi-Fi 3", "WLAN", wlan0, wlp2s0 = Wi-Fi, everything else = cable).
fn iface_is_wifi(name: &str) -> bool {
    let n = name.to_lowercase();
    n.starts_with("wl") || n.starts_with("wi-fi") || n.starts_with("wifi") || n.contains("wireless")
        || std::path::Path::new(&format!("/sys/class/net/{name}/wireless")).exists()
}

/// May BYTE use the own interface with this name (owner's switches Wi-Fi / cable, Ways to connect)?
fn iface_allowed(name: &str) -> bool {
    crate::paths::allowed(if iface_is_wifi(name) { "wifi" } else { "lan" })
}

/// A beacon of the own node's Bluetooth LE bridge (mesh/ble_chat.py): from this machine, marked `via: "bluetooth"`.
fn bt_bridge(from: std::net::IpAddr, v: &Value) -> bool {
    from.is_loopback() && v["via"].as_str() == Some("bluetooth")
}

/// May letters go to this neighbour now? Over the Bluetooth bridge while Bluetooth is allowed (also with Wi-Fi and
/// cable off), otherwise over an allowed Wi-Fi / cable network.
fn reachable(n: &Neighbor) -> bool {
    if n.route == "bluetooth" {
        return crate::paths::allowed("bluetooth");
    }
    crate::paths::network_allowed() && n.target.map(|z| peer_allowed(z.ip())).unwrap_or(true)
}

/// Is a neighbour at this address reachable over a way the owner allowed (its /24 network is on an allowed interface)?
fn peer_allowed(ip: std::net::IpAddr) -> bool {
    let std::net::IpAddr::V4(p) = ip else { return true };
    if p.is_loopback() {
        return true;
    }
    let po = p.octets();
    for i in if_addrs::get_if_addrs().unwrap_or_default() {
        let if_addrs::IfAddr::V4(v4) = &i.addr else { continue };
        let o = v4.ip.octets();
        if o[0] == po[0] && o[1] == po[1] && o[2] == po[2] {
            return iface_allowed(&i.name);
        }
    }
    crate::paths::network_allowed()
}

fn beacon_targets() -> Vec<String> {
    // "255.255.255.255" leaves through any card: only when Wi-Fi and cable are both allowed
    let mut z = if crate::paths::allowed("wifi") && crate::paths::allowed("lan") { vec!["255.255.255.255".to_string()] } else { vec![] };
    if let Ok(e) = std::env::var("BYTE_CHAT_TARGETS") {
        z.extend(e.split(',').map(|s| s.trim().to_string()).filter(|s| !s.is_empty()));
    }
    z
}

/// May the chat knock on the other addresses of this card's /24? Not over a tunnel / VPN (WireGuard, tun, ppp: the hub drops it,
/// the bytes ride the real uplink) nor mobile data (wwan, a «Mobile broadband» card: paid bytes, the carrier answers nothing),
/// nor a /31-/32 address (no neighbours). The Android chat has the same rule (LanSweep.java): there it sent about 500 MB of
/// mobile data a day into nowhere (release watch run 28, 1.1.2027).
fn sweepable(name: &str, netmask: std::net::Ipv4Addr) -> bool {
    const NOT_LAN: [&str; 17] = ["rmnet", "ccmni", "wwan", "clat", "pdp", "tun", "tap", "wg", "utun", "ppp", "ipsec", "vpn", "zt",
        "tailscale", "nordlynx", "proton", "wintun"];
    let n = name.to_lowercase();
    u32::from(netmask).count_ones() < 31
        && !NOT_LAN.iter().any(|p| n.starts_with(p))
        && !["wireguard", "tunnel", "vpn", "mullvad", "mobil", "cellular"].iter().any(|w| n.contains(w))
}

/// All other addresses of the /24 networks of all own LAN interfaces (`sweepable`) for knocking one by one, and their broadcast addresses.
/// Needed because "255.255.255.255" only goes out through one card on machines with several network cards (hotspot, VPN, virtual networks).
fn local_network() -> (Vec<std::net::Ipv4Addr>, Vec<std::net::Ipv4Addr>) {
    let mut hosts = Vec::new();
    let mut broadcast = Vec::new();
    for i in if_addrs::get_if_addrs().unwrap_or_default().into_iter().take(16) {
        let if_addrs::IfAddr::V4(v4) = i.addr else { continue };
        let o = v4.ip.octets();
        if v4.ip.is_loopback() || (o[0] == 169 && o[1] == 254) || broadcast.len() >= 8 || !iface_allowed(&i.name) || !sweepable(&i.name, v4.netmask) {
            continue;
        }
        if let Some(b) = v4.broadcast {
            broadcast.push(b);
        }
        hosts.extend((1..255u8).filter(|h| *h != o[3]).map(|h| std::net::Ipv4Addr::new(o[0], o[1], o[2], h)));
    }
    (hosts, broadcast)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn letter_lifetime_is_clamped() {
        let t = 1_000_000.0;
        assert_eq!(clamp_expires(t + 100.0, t), t + 100.0);
        assert_eq!(clamp_expires(t + 317.0 * 365.0 * 86400.0, t), t + LIFETIME); // the 317-year letter from the review
        assert_eq!(clamp_expires(f64::INFINITY, t), t);
        assert_eq!(clamp_expires(f64::NAN, t), t);
    }

    #[test]
    fn overlong_lines_are_dropped() {
        assert_eq!(read_line_limited(&b"{\"a\":1}\nrest"[..], 100).unwrap(), "{\"a\":1}\n");
        assert_eq!(read_line_limited(&b"short without newline"[..], 100).unwrap(), "short without newline");
        let long = vec![b'x'; 5000];
        assert_eq!(read_line_limited(&long[..], 1000).unwrap(), "");
    }

    #[test]
    fn sweepable_names_and_masks() {
        let m24 = std::net::Ipv4Addr::new(255, 255, 255, 0);
        let m32 = std::net::Ipv4Addr::new(255, 255, 255, 255);
        for lan in ["Wi-Fi 3", "Ethernet", "wlan0", "eth0", "enp3s0", "usb0", "vEthernet (Default Switch)", "p2p0"] {
            assert!(sweepable(lan, m24), "{lan}");
        }
        for not_lan in ["wg0", "tun0", "ppp0", "wwan0", "utun3", "Mullvad", "WireGuard Tunnel", "Mobile broadband", "Mobilfunk", "tailscale0"] {
            assert!(!sweepable(not_lan, m24), "{not_lan}");
        }
        assert!(!sweepable("Ethernet 3", m32)); // a /32 (a tunnel address) has no neighbours
    }

    #[test]
    fn bluetooth_bridge_beacons_are_recognised() {
        let lo: std::net::IpAddr = "127.0.0.1".parse().unwrap();
        let lan: std::net::IpAddr = "192.168.1.20".parse().unwrap();
        assert!(bt_bridge(lo, &json!({"via": "bluetooth"})));
        assert!(!bt_bridge(lo, &json!({})));                    // a local beacon without via: Wi-Fi/cable rules
        assert!(!bt_bridge(lan, &json!({"via": "bluetooth"}))); // only the own node's bridge on this machine
    }
}
