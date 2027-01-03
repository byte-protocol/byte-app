//! Secure storage for wallet keys (ui/wallets.js: POST /host/secret {op, id, value}).
//! Windows: the key is wrapped with DPAPI (bound to the Windows user) and only the wrapped blob lies in
//! <data folder>/secrets/<id>.bin. The key is never logged, never returned and never read back to the interface.
//! Other systems: not built yet, the answer is {"ok":false} so the app accepts no key.
use serde_json::{json, Value};
use std::path::Path;

fn valid_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 32 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

#[cfg(windows)]
mod dpapi {
    #[repr(C)]
    pub struct Blob { pub len: u32, pub data: *mut u8 }
    #[link(name = "crypt32")]
    extern "system" {
        fn CryptUnprotectData(i: *const Blob, d: *mut u16, e: *const Blob, r: *const u8, p: *const u8, f: u32, o: *mut Blob) -> i32;
        fn CryptProtectData(i: *const Blob, d: *const u16, e: *const Blob, r: *const u8, p: *const u8, f: u32, o: *mut Blob) -> i32;
    }
    #[link(name = "kernel32")]
    extern "system" { fn LocalFree(p: *mut u8) -> *mut u8; }
    pub fn unwrap(blob: &[u8]) -> Option<Vec<u8>> {
        let inp = Blob { len: blob.len() as u32, data: blob.as_ptr() as *mut u8 };
        let mut out = Blob { len: 0, data: std::ptr::null_mut() };
        let ok = unsafe { CryptUnprotectData(&inp, std::ptr::null_mut(), std::ptr::null(), std::ptr::null(), std::ptr::null(), 1, &mut out) };
        if ok == 0 || out.data.is_null() { return None; }
        let v = unsafe { std::slice::from_raw_parts(out.data, out.len as usize).to_vec() };
        unsafe { std::ptr::write_bytes(out.data, 0, out.len as usize); LocalFree(out.data) };
        Some(v)
    }
    pub fn wrap(plain: &[u8]) -> Option<Vec<u8>> {
        let inp = Blob { len: plain.len() as u32, data: plain.as_ptr() as *mut u8 };
        let mut out = Blob { len: 0, data: std::ptr::null_mut() };
        // flag 0x1 = no prompt; the blob can only be opened by this Windows user
        let ok = unsafe { CryptProtectData(&inp, std::ptr::null(), std::ptr::null(), std::ptr::null(), std::ptr::null(), 1, &mut out) };
        if ok == 0 || out.data.is_null() { return None; }
        let v = unsafe { std::slice::from_raw_parts(out.data, out.len as usize).to_vec() };
        unsafe { LocalFree(out.data) };
        Some(v)
    }
}

/// Wraps text for this Windows user (DPAPI); used for the 12 words of a profile (words.rs).
#[cfg(windows)]
pub fn wrap(plain: &[u8]) -> Option<Vec<u8>> { dpapi::wrap(plain) }

#[cfg(windows)]
pub fn unwrap(blob: &[u8]) -> Option<Vec<u8>> { dpapi::unwrap(blob) }

/// Device-bound wrapping for a small secret of the shell on every system: DPAPI for this Windows user, elsewhere the
/// sealed box with the device secret (words.rs `sealed`, the same as words.bin). Used for the shell's copy of the node
/// token (node_run.rs mesh-token.bin, security audit 6373 G7, task 3812).
pub fn seal(plain: &[u8]) -> Option<Vec<u8>> {
    #[cfg(windows)]
    { dpapi::wrap(plain) }
    #[cfg(not(windows))]
    { crate::words::seal(plain) }
}

pub fn open(blob: &[u8]) -> Option<Vec<u8>> {
    #[cfg(windows)]
    { dpapi::unwrap(blob) }
    #[cfg(not(windows))]
    { crate::words::open(blob) }
}

/// Ed25519 (RFC 8032) signature with a 32-byte seed; only used inside the shell, the seed never leaves it.
fn ed25519_sign(seed: &[u8; 32], msg: &[u8]) -> ([u8; 32], [u8; 64]) {
    use curve25519_dalek::constants::ED25519_BASEPOINT_TABLE;
    use curve25519_dalek::scalar::Scalar;
    use sha2::{Digest, Sha512};
    let h = Sha512::digest(seed);
    let mut a = [0u8; 32];
    a.copy_from_slice(&h[..32]);
    a[0] &= 248; a[31] &= 127; a[31] |= 64;
    let a = Scalar::from_bytes_mod_order(a);
    let public = (&a * ED25519_BASEPOINT_TABLE).compress().to_bytes();
    let wide = |d: sha2::digest::generic_array::GenericArray<u8, <Sha512 as sha2::digest::OutputSizeUser>::OutputSize>| { let mut w = [0u8; 64]; w.copy_from_slice(&d); Scalar::from_bytes_mod_order_wide(&w) };
    let r = wide(Sha512::new().chain_update(&h[32..]).chain_update(msg).finalize());
    let rb = (&r * ED25519_BASEPOINT_TABLE).compress().to_bytes();
    let k = wide(Sha512::new().chain_update(rb).chain_update(public).chain_update(msg).finalize());
    let s = r + k * a;
    let mut sig = [0u8; 64];
    sig[..32].copy_from_slice(&rb); sig[32..].copy_from_slice(s.as_bytes());
    (public, sig)
}

/// Public key of a 32-byte seed (the node id of a profile); the seed stays with the caller.
pub fn ed25519_public(seed: &[u8; 32]) -> [u8; 32] { ed25519_sign(seed, &[]).0 }

pub fn call(dir: &Path, v: &Value) -> Value {
    let op = v["op"].as_str().unwrap_or("");
    let id = v["id"].as_str().unwrap_or("");
    if !cfg!(windows) { return json!({"ok": false}); }
    if op == "ping" { return json!({"ok": true}); }
    if !valid_id(id) { return json!({"ok": false}); }
    let file = dir.join("secrets").join(format!("{id}.bin"));
    match op {
        "has" => json!({"ok": file.exists()}),
        "delete" => json!({"ok": std::fs::remove_file(&file).is_ok() || !file.exists()}),
        // sign: the message (hex) is signed with the stored key; only the signature and the public key are returned
        "sign" => {
            #[cfg(windows)]
            {
                let Ok(blob) = std::fs::read(&file) else { return json!({"ok": false}) };
                let Some(mut plain) = dpapi::unwrap(&blob) else { return json!({"ok": false}) };
                let seed_vec = hex::decode(&plain).unwrap_or_default();
                plain.iter_mut().for_each(|b| *b = 0);
                let Ok(mut seed) = <[u8; 32]>::try_from(seed_vec.as_slice()) else { return json!({"ok": false}) };
                let Ok(msg) = hex::decode(v["message"].as_str().unwrap_or("")) else { return json!({"ok": false}) };
                if msg.is_empty() || msg.len() > 4096 { return json!({"ok": false}); }
                let (public, sig) = ed25519_sign(&seed, &msg);
                seed.iter_mut().for_each(|b| *b = 0);
                return json!({"ok": true, "public": hex::encode(public), "sig": hex::encode(sig)});
            }
            #[allow(unreachable_code)]
            json!({"ok": false})
        }
        "put" => {
            let val = v["value"].as_str().unwrap_or("");
            if val.len() != 64 || !val.bytes().all(|b| b.is_ascii_hexdigit()) { return json!({"ok": false}); }
            #[cfg(windows)]
            {
                let Some(blob) = dpapi::wrap(val.as_bytes()) else { return json!({"ok": false}) };
                let _ = std::fs::create_dir_all(file.parent().unwrap());
                return json!({"ok": std::fs::write(&file, blob).is_ok()});
            }
            #[allow(unreachable_code)]
            json!({"ok": false})
        }
        _ => json!({"ok": false}),
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;
    #[test]
    fn put_has_delete_wraps_the_key() {
        let d = std::env::temp_dir().join("byte-secret-test");
        let _ = std::fs::remove_dir_all(&d);
        let key = "9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60"; // public RFC 8032 test key
        assert_eq!(call(&d, &json!({"op":"ping"}))["ok"], true);
        assert_eq!(call(&d, &json!({"op":"put","id":"t1","value":key}))["ok"], true);
        assert_eq!(call(&d, &json!({"op":"has","id":"t1"}))["ok"], true);
        let blob = std::fs::read(d.join("secrets").join("t1.bin")).unwrap();
        assert!(!blob.windows(16).any(|w| w == &key.as_bytes()[..16]), "key must not lie in clear text");
        assert_eq!(call(&d, &json!({"op":"put","id":"../x","value":key}))["ok"], false);
        // RFC 8032 test vector 1 ("" is not allowed here, so vector 2: message 0x72)
        let key2 = "4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb";
        assert_eq!(call(&d, &json!({"op":"put","id":"t2","value":key2}))["ok"], true);
        let r = call(&d, &json!({"op":"sign","id":"t2","message":"72"}));
        assert_eq!(r["public"], "3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c");
        assert_eq!(r["sig"], "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00");
        assert_eq!(call(&d, &json!({"op":"sign","id":"nokey","message":"72"}))["ok"], false);
        assert_eq!(call(&d, &json!({"op":"delete","id":"t2"}))["ok"], true);
        assert_eq!(call(&d, &json!({"op":"delete","id":"t1"}))["ok"], true);
        assert_eq!(call(&d, &json!({"op":"has","id":"t1"}))["ok"], false);
        let _ = std::fs::remove_dir_all(&d);
    }
}
