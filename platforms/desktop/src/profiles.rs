//! Profiles, like browser profiles: every profile has its own folder with its own node (own keys: purse and account),
//! chat, secure storage, settings, published files, names and relay earnings. Nothing is shared between profiles.
//! The list lives in <root>/profiles.json; the first profile ("main") keeps the old folder (<root>), the others sit in
//! <root>/profiles/<id>. Only public data (name, icon, public address) is listed; keys never leave their folder.
use serde_json::{json, Value};
use std::path::{Path, PathBuf};

const FILE: &str = "profiles.json";
const MAIN: &str = "main";
/// One change of profiles.json at a time (requests come in on several threads).
static LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

pub fn root() -> PathBuf {
    let d = std::env::var("BYTE_DATA").map(PathBuf::from).unwrap_or_else(|_| {
        dirs::data_dir().unwrap_or_else(std::env::temp_dir).join(if cfg!(windows) || cfg!(target_os = "macos") { "BYTE" } else { "byte" })
    });
    let _ = std::fs::create_dir_all(&d);
    d
}

fn load(root: &Path) -> Value {
    let v: Value = std::fs::read_to_string(root.join(FILE)).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or(Value::Null);
    let mut list: Vec<Value> = v["list"].as_array().cloned().unwrap_or_default();
    if !list.iter().any(|p| p["id"] == MAIN) {
        list.insert(0, json!({"id": MAIN, "name": "Me", "icon": "person"}));
    }
    let known = |id: &str| list.iter().any(|p| p["id"] == id);
    let active = v["active"].as_str().filter(|a| known(a)).unwrap_or(MAIN).to_string();
    let earnings = v["earnings"].as_str().filter(|a| known(a)).unwrap_or(&active).to_string();
    json!({"active": active, "earnings": earnings, "list": list})
}

fn save(root: &Path, v: &Value) -> bool {
    let tmp = root.join("profiles.json.tmp");
    std::fs::write(&tmp, serde_json::to_string_pretty(v).unwrap_or_default()).is_ok() && std::fs::rename(&tmp, root.join(FILE)).is_ok()
}

pub fn dir(root: &Path, id: &str) -> PathBuf {
    if id == MAIN { root.to_path_buf() } else { root.join("profiles").join(id) }
}

pub fn active_id(root: &Path) -> String {
    load(root)["active"].as_str().unwrap_or(MAIN).to_string()
}

pub fn active_dir(root: &Path) -> PathBuf {
    let d = dir(root, &active_id(root));
    let _ = std::fs::create_dir_all(&d);
    d
}

pub fn earnings_id(root: &Path) -> String {
    load(root)["earnings"].as_str().unwrap_or(MAIN).to_string()
}

pub fn active_profile(root: &Path) -> Value {
    let v = load(root);
    let id = v["active"].as_str().unwrap_or(MAIN);
    v["list"].as_array().and_then(|l| l.iter().find(|p| p["id"] == id)).cloned().unwrap_or(Value::Null)
}

pub fn name_of(root: &Path, id: &str) -> String {
    load(root)["list"].as_array().and_then(|l| l.iter().find(|p| p["id"] == id)).and_then(|p| p["name"].as_str()).unwrap_or("").to_string()
}

/// Public addresses of a profile: (purse = node id, account), read from its keys; the secret parts are not kept.
/// Since 0.23 the node rewrites keys.json encrypted (byte-mesh mesh/keystore.py, version 2): the seeds sit in a blob this
/// program cannot open, the public ids `node_id` / `account_id` are in the clear and are used as they are.
fn addresses(d: &Path) -> (String, String) {
    let Ok(t) = std::fs::read_to_string(d.join("node").join("data").join("keys.json")) else { return (String::new(), String::new()) };
    let v: Value = serde_json::from_str(&t).unwrap_or(Value::Null);
    if v["v"] == 2 {
        let id = |k: &str| v[k].as_str().filter(|s| s.len() == 64).unwrap_or("").to_string();
        return (id("node_id"), id("account_id"));
    }
    let public = |k: &str| {
        let seed = hex::decode(v[k].as_str().unwrap_or("")).ok().and_then(|s| <[u8; 32]>::try_from(s.as_slice()).ok());
        seed.map(|mut s| { let p = crate::secret::ed25519_public(&s); s.iter_mut().for_each(|b| *b = 0); hex::encode(p) }).unwrap_or_default()
    };
    (public("node"), public("account"))
}

pub fn list(root: &Path) -> Value {
    let v = load(root);
    let (active, earnings) = (v["active"].as_str().unwrap_or(MAIN).to_string(), v["earnings"].as_str().unwrap_or(MAIN).to_string());
    let items: Vec<Value> = v["list"].as_array().cloned().unwrap_or_default().into_iter().map(|p| {
        let id = p["id"].as_str().unwrap_or("").to_string();
        let (purse, account) = addresses(&dir(root, &id));
        let words = crate::words::exists(&dir(root, &id));
        json!({"id": id, "name": p["name"], "icon": p["icon"], "active": id == active, "earnings": id == earnings, "purse": purse, "account": account, "words": words})
    }).collect();
    json!({"active": active, "earnings": earnings, "list": items})
}

fn clean_name(n: &str) -> String {
    n.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(24).collect()
}

fn clean_icon(i: &str) -> String {
    let s: String = i.chars().filter(|c| c.is_ascii_alphanumeric() || *c == '_').take(16).collect();
    if s.is_empty() { "person".into() } else { s }
}

/// Anonymous default name when the owner gives none (owner 12.12.: names stay anonymous): «BYTE-» + a word + two characters
/// of the account address, like the device names of the node (byte-mesh mesh/anonname.py).
const ANON: [&str; 64] = ["Fern", "Moss", "Reed", "Oak", "Pine", "Ash", "Elm", "Ivy", "Sage", "Rye", "Kelp", "Lark", "Wren", "Finch", "Otter",
    "Lynx", "Hare", "Fox", "Owl", "Crow", "Pike", "Carp", "Bee", "Moth", "Dune", "Reef", "Cove", "Peak", "Vale", "Brook",
    "Glen", "Mesa", "Delta", "Fjord", "Cliff", "Stone", "Flint", "Quartz", "Amber", "Coral", "Pearl", "Jade", "Opal",
    "Ruby", "Onyx", "Mint", "Basil", "Thyme", "Clove", "Plum", "Fig", "Kiwi", "Lime", "Pear", "Cedar", "Birch", "Maple",
    "Willow", "Aspen", "Alder", "Holly", "Heath", "Bloom", "Comet"];

pub fn anon_name(account: &str) -> String {
    let h = if account.len() >= 6 && account.is_ascii() { account.to_lowercase() } else { "000000".into() };
    let n = usize::from_str_radix(&h[..4], 16).unwrap_or(0);
    format!("BYTE-{}{}", ANON[n % ANON.len()], h[4..6].to_uppercase())
}

/// Public account address of 12 words (shown before a restore, so the owner sees which account comes back).
pub fn account_of(words: &[String]) -> String {
    let mut s = crate::words::account_seed(words);
    let p = crate::secret::ed25519_public(&s);
    s.iter_mut().for_each(|b| *b = 0);
    hex::encode(p)
}

/// Checks typed words for "Restore": valid, which account, already a profile here?
pub fn preview(root: &Path, text: &str) -> Value {
    let w = crate::words::split(text);
    if let Err(e) = crate::words::check(&w) { return json!({"ok": false, "text": e}); }
    let account = account_of(&w);
    let same = list(root)["list"].as_array().cloned().unwrap_or_default().into_iter().find(|p| p["account"] == account.as_str());
    json!({"ok": true, "account": account, "exists": same.map(|p| p["name"].clone()).unwrap_or(Value::Null)})
}

/// Writes keys.json of a profile folder: a new purse key and sealing key for this device, the account key from the 12 words
/// (random without words, the old way). The words are kept next to it (words.rs).
fn write_keys(d: &Path, words: Option<&[String]>) -> bool {
    use rand::RngCore;
    let data = d.join("node").join("data");
    if std::fs::create_dir_all(&data).is_err() { return false; }
    let mut seeds = [[0u8; 32]; 3];
    seeds.iter_mut().for_each(|s| rand::thread_rng().fill_bytes(s));
    if let Some(w) = words { seeds[2] = crate::words::account_seed(w); }
    let keys = json!({"node": hex::encode(seeds[0]), "x": hex::encode(seeds[1]), "account": hex::encode(seeds[2])});
    seeds.iter_mut().for_each(|s| s.iter_mut().for_each(|b| *b = 0));
    // the words first: an account key whose words could not be kept would be an account without a backup
    words.map(|w| crate::words::store(d, w)).unwrap_or(true) && write_private(&data.join("keys.json"), keys.to_string().as_bytes())
}

/// keys.json is plain until the node encrypts it at its first start (keystore.py): from the first byte only this user may
/// read it (0600 on Unix; Windows keeps the folder's rights, the file is under the user's profile).
fn write_private(path: &Path, bytes: &[u8]) -> bool {
    use std::io::Write;
    let mut o = std::fs::OpenOptions::new();
    o.create(true).write(true).truncate(true);
    #[cfg(unix)]
    {
        use std::os::unix::fs::OpenOptionsExt;
        o.mode(0o600);
    }
    o.open(path).and_then(|mut h| h.write_all(bytes)).is_ok()
}

/// A fresh install: the open profile gets its keys with 12 words before its node starts (the node would otherwise make a
/// random account key without words). A profile that already has keys is never touched.
pub fn ensure_keys(root: &Path) {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let d = dir(root, &active_id(root));
    if !d.join("node").join("data").join("keys.json").exists() { let _ = write_keys(&d, Some(&crate::words::generate())); }
}

/// The 12 words of a profile (only for the app's own Backup page). None: the profile was made before there were words.
pub fn words_of(root: &Path, id: &str) -> Option<Vec<String>> {
    crate::words::load(&dir(root, id))
}

/// New profile: own folder and own keys (node key = purse, account key = account from the 12 words, sealing key), made
/// here and kept only there. `words`: the 12 words the owner wrote down (new) or typed in (restore). Without a name the
/// profile gets an anonymous one.
pub fn add(root: &Path, name: &str, icon: &str, words: Option<&str>) -> Value {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());   // a double tap must not make two profiles or lose one
    let w = match words.map(crate::words::split) {
        Some(w) => match crate::words::check(&w) { Ok(()) => Some(w), Err(e) => return json!({"ok": false, "text": e}) },
        None => None,
    };
    let account = w.as_deref().map(account_of);
    let mut v = load(root);
    let mut items = v["list"].as_array().cloned().unwrap_or_default();
    if items.len() >= 12 { return json!({"ok": false, "text": "That is enough profiles"}); }
    if let Some(a) = &account {
        if let Some(p) = list(root)["list"].as_array().and_then(|l| l.iter().find(|p| p["account"] == a.as_str()).cloned()) {
            return json!({"ok": false, "text": format!("This account is already here: {}", p["name"].as_str().unwrap_or(""))});
        }
    }
    let taken = |n: &str| items.iter().any(|p| p["name"].as_str().map(|x| x.to_lowercase()) == Some(n.to_lowercase()));
    let mut name = clean_name(name);
    if name.is_empty() {
        let base = anon_name(&account.clone().unwrap_or_else(|| hex::encode(rand::random::<[u8; 4]>())));
        name = base.clone();
        let mut n = 2;
        while taken(&name) { name = format!("{base} {n}"); n += 1; }
    }
    if taken(&name) { return json!({"ok": false, "text": "A profile with this name exists"}); }
    let id = format!("p{}", hex::encode(rand::random::<[u8; 4]>()));
    if !write_keys(&dir(root, &id), w.as_deref()) {
        let _ = std::fs::remove_dir_all(dir(root, &id));
        return json!({"ok": false, "text": "Could not create the profile"});
    }
    items.push(json!({"id": id, "name": name, "icon": clean_icon(icon)}));
    v["list"] = Value::Array(items);
    save(root, &v);
    json!({"ok": true, "id": id, "name": name, "account": addresses(&dir(root, &id)).1})
}

pub fn update(root: &Path, id: &str, name: Option<&str>, icon: Option<&str>) -> Value {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut v = load(root);
    let mut list = v["list"].as_array().cloned().unwrap_or_default();
    let others: Vec<String> = list.iter().filter(|p| p["id"] != id).filter_map(|p| p["name"].as_str().map(|n| n.to_lowercase())).collect();
    let Some(p) = list.iter_mut().find(|p| p["id"] == id) else { return json!({"ok": false}) };
    if let Some(n) = name {
        let n = clean_name(n);
        if n.is_empty() { return json!({"ok": false, "text": "Give the profile a name"}); }
        if others.contains(&n.to_lowercase()) { return json!({"ok": false, "text": "A profile with this name exists"}); }
        p["name"] = json!(n);
    }
    if let Some(i) = icon { p["icon"] = json!(clean_icon(i)); }
    v["list"] = Value::Array(list);
    json!({"ok": save(root, &v)})
}

pub fn set_earnings(root: &Path, id: &str) -> Value {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut v = load(root);
    if !v["list"].as_array().map(|l| l.iter().any(|p| p["id"] == id)).unwrap_or(false) { return json!({"ok": false}); }
    v["earnings"] = json!(id);
    json!({"ok": save(root, &v)})
}

pub fn set_active(root: &Path, id: &str) -> bool {
    let _g = LOCK.lock().unwrap_or_else(|e| e.into_inner());
    let mut v = load(root);
    if !v["list"].as_array().map(|l| l.iter().any(|p| p["id"] == id)).unwrap_or(false) { return false; }
    v["active"] = json!(id);
    save(root, &v)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn profiles_are_separate_folders_with_own_keys() {
        let r = std::env::temp_dir().join("byte-profiles-test");
        let _ = std::fs::remove_dir_all(&r);
        std::fs::create_dir_all(&r).unwrap();
        assert_eq!(active_id(&r), "main");
        assert_eq!(active_dir(&r), r);
        let a = add(&r, "Genesis", "star", None);
        let b = add(&r, "BYTE Search", "search", None);
        assert_eq!(a["ok"], true);
        assert_eq!(add(&r, "genesis", "star", None)["ok"], false, "names are unique");
        assert!(add(&r, "  ", "star", None)["name"].as_str().unwrap().starts_with("BYTE-"), "no name: an anonymous one");
        let (ia, ib) = (a["id"].as_str().unwrap().to_string(), b["id"].as_str().unwrap().to_string());
        assert_ne!(dir(&r, &ia), dir(&r, &ib));
        let l = list(&r);
        let find = |id: &str| l["list"].as_array().unwrap().iter().find(|p| p["id"] == id).unwrap().clone();
        let (pa, pb) = (find(&ia), find(&ib));
        assert_eq!(pa["purse"].as_str().unwrap().len(), 64);
        assert_ne!(pa["purse"], pb["purse"], "own keys each");
        assert_ne!(pa["purse"], pa["account"], "purse and account are different keys");
        assert!(find("main")["purse"].as_str().unwrap().is_empty(), "main has no keys until its node ran");
        assert!(!l.to_string().contains(&std::fs::read_to_string(dir(&r, &ia).join("node/data/keys.json")).unwrap()[10..30]), "no key in the list");
        // the node rewrites keys.json encrypted (version 2): the list still shows the public ids
        let v2 = serde_json::json!({"v": 2, "at_rest": "dpapi", "node_id": pa["purse"], "account_id": pa["account"], "x_pub": "", "kdf": {}, "nonce": "", "blob": ""});
        std::fs::write(dir(&r, &ia).join("node/data/keys.json"), v2.to_string()).unwrap();
        let l2 = list(&r);
        let p2 = l2["list"].as_array().unwrap().iter().find(|p| p["id"] == ia.as_str()).unwrap().clone();
        assert_eq!(p2["purse"], pa["purse"], "public ids of an encrypted keys.json");
        assert_eq!(p2["account"], pa["account"]);
        assert!(set_active(&r, &ia));
        assert_eq!(active_dir(&r), dir(&r, &ia));
        assert!(!set_active(&r, "nope"));
        assert_eq!(set_earnings(&r, &ib)["ok"], true);
        assert_eq!(earnings_id(&r), ib);
        assert_eq!(update(&r, &ia, Some("Gen"), Some("key"))["ok"], true);
        assert_eq!(name_of(&r, &ia), "Gen");
        let _ = std::fs::remove_dir_all(&r);
    }

    #[test]
    fn a_new_profile_gets_its_own_wallet_from_12_words() {
        let r = std::env::temp_dir().join("byte-profiles-words-test");
        let _ = std::fs::remove_dir_all(&r);
        std::fs::create_dir_all(&r).unwrap();
        ensure_keys(&r);
        let main_words = words_of(&r, "main").expect("a fresh install gets 12 words for the first profile");
        let before = std::fs::read(r.join("node/data/keys.json")).unwrap();
        ensure_keys(&r);
        assert_eq!(std::fs::read(r.join("node/data/keys.json")).unwrap(), before, "existing keys are never touched");
        let w1 = crate::words::generate();
        let a = add(&r, "", "star", Some(&w1.join(" ")));
        assert_eq!(a["ok"], true, "{a}");
        let id = a["id"].as_str().unwrap().to_string();
        assert!(a["name"].as_str().unwrap().starts_with("BYTE-"), "anonymous default name");
        assert_eq!(a["account"].as_str().unwrap(), account_of(&w1), "the account address follows the words");
        assert_eq!(words_of(&r, &id), Some(w1.clone()), "the words of the profile come back for Backup");
        assert_ne!(account_of(&main_words), account_of(&w1));
        assert_eq!(add(&r, "Again", "star", Some(&w1.join(" ")))["ok"], false, "the same account is not added twice");
        assert_eq!(add(&r, "Typo", "star", Some("legal winner thank year wave sausage worth useful legal winner thank zoo"))["ok"], false);
        let p = preview(&r, &w1.join(" "));
        assert_eq!(p["account"], a["account"]);
        assert_eq!(p["exists"], a["name"]);
        let l = list(&r).to_string();
        assert!(!l.contains(&w1[..3].join(" ")) && !l.contains(&hex::encode(crate::words::account_seed(&w1))), "no words and no key in the list");
        // restore on another device: same words, same account, but a new purse
        let r2 = std::env::temp_dir().join("byte-profiles-words-test2");
        let _ = std::fs::remove_dir_all(&r2);
        std::fs::create_dir_all(&r2).unwrap();
        let b = add(&r2, "Back", "key", Some(&w1.join(" ")));
        assert_eq!(b["account"], a["account"], "restore gives the same account");
        let purse = |root: &Path, id: &str| list(root)["list"].as_array().unwrap().iter().find(|p| p["id"] == id).unwrap()["purse"].clone();
        assert_ne!(purse(&r2, b["id"].as_str().unwrap()), purse(&r, &id), "the purse is new on every device");
        let _ = std::fs::remove_dir_all(&r);
        let _ = std::fs::remove_dir_all(&r2);
    }
}
