//! 12 words for the account of a profile (owner 12.12.2026: every profile = own wallet, own address, own 12 words).
//! BIP39 with the English list: 128 random bits + 4 check bits = 12 words, so a typo is noticed.
//! Words -> account key: BIP39 seed (PBKDF2-HMAC-SHA512, 2048 rounds, salt "mnemonic", no passphrase) -> SLIP-0010 ed25519
//! master key. The same 12 words give the same account on every device (restore); the purse key stays new per device.
//! The words are kept only in the folder of the profile, in `words.bin`, never as plain text. Windows: wrapped with DPAPI
//! for this Windows user. Elsewhere: ChaCha20-Poly1305 under a key derived (HKDF-SHA256) from the same device secret the
//! node uses for keys.json (byte-mesh mesh/keystore.py scheme "machine": /etc/machine-id, or a random 32-byte secret in
//! ~/.config/byte/device.key, 0600, outside the data folder). Honest about the protection: this keeps the words closed when
//! the profile folder is copied off the device (backup, sync, a stolen disk image without /etc/machine-id or device.key);
//! it does NOT protect against root or the same user on the same machine, who can read the device secret as well. Until
//! 0.98 the words were plain text in `words.txt` next to keys.json on Linux/macOS (task eedf); `load` moves such a file into
//! `words.bin` and deletes it. The words are never logged and only go to the app's own page (session cookie,
//! /host/profile/words).
use hmac::{Hmac, Mac};
use sha2::{Digest, Sha256, Sha512};
use std::path::{Path, PathBuf};

const LIST: &str = include_str!("bip39-english.txt");

pub fn list() -> Vec<&'static str> {
    LIST.lines().map(str::trim).filter(|w| !w.is_empty()).collect()
}

/// 16 bytes -> 12 words (11 bits each, the last 4 bits are the first bits of SHA-256 of the entropy).
pub fn from_entropy(e: &[u8; 16]) -> Vec<String> {
    let l = list();
    let mut bits: Vec<bool> = e.iter().flat_map(|b| (0..8).rev().map(move |i| (b >> i) & 1 == 1)).collect();
    let c = Sha256::digest(e)[0];
    bits.extend((0..4).rev().map(|i| (c >> (4 + i)) & 1 == 1));
    bits.chunks(11).map(|ch| l[ch.iter().fold(0usize, |a, &b| a * 2 + b as usize)].to_string()).collect()
}

pub fn generate() -> Vec<String> {
    use rand::RngCore;
    let mut e = [0u8; 16];
    rand::thread_rng().fill_bytes(&mut e);
    let w = from_entropy(&e);
    e.iter_mut().for_each(|b| *b = 0);
    w
}

/// Typed or pasted text -> words (any case, any separators, numbers like "1." are dropped).
pub fn split(text: &str) -> Vec<String> {
    text.to_lowercase().split(|c: char| !c.is_ascii_lowercase()).filter(|w| !w.is_empty()).map(String::from).collect()
}

/// Are these 12 valid words with a matching check? The answer says in plain words what is wrong, never which word it was
/// compared against.
pub fn check(words: &[String]) -> Result<(), String> {
    if words.len() != 12 { return Err(format!("{} of 12 words", words.len())); }
    let l = list();
    let mut bits: Vec<bool> = Vec::with_capacity(132);
    for (i, w) in words.iter().enumerate() {
        let Some(n) = l.iter().position(|x| x == w) else { return Err(format!("Word {} is not on the list", i + 1)) };
        bits.extend((0..11).rev().map(|k| (n >> k) & 1 == 1));
    }
    let mut e = [0u8; 16];
    for (i, b) in bits[..128].iter().enumerate() { if *b { e[i / 8] |= 1 << (7 - i % 8); } }
    let c = Sha256::digest(e)[0] >> 4;
    let got = bits[128..].iter().fold(0u8, |a, &b| a * 2 + b as u8);
    e.iter_mut().for_each(|b| *b = 0);
    if c == got { Ok(()) } else { Err("These words do not fit together. Check the order and each word.".into()) }
}

/// BIP39 seed (64 bytes) of the words, without passphrase.
fn seed(words: &[String]) -> [u8; 64] {
    let phrase = words.join(" ");
    // PBKDF2 with HMAC-SHA512: one block is already 64 bytes
    let mut u = {
        let mut m = Hmac::<Sha512>::new_from_slice(phrase.as_bytes()).expect("any key length");
        m.update(b"mnemonic");
        m.update(&1u32.to_be_bytes());
        m.finalize().into_bytes()
    };
    let mut out = [0u8; 64];
    out.copy_from_slice(&u);
    for _ in 1..2048 {
        let mut m = Hmac::<Sha512>::new_from_slice(phrase.as_bytes()).expect("any key length");
        m.update(&u);
        u = m.finalize().into_bytes();
        out.iter_mut().zip(u.iter()).for_each(|(o, x)| *o ^= x);
    }
    out
}

/// SLIP-0010 ed25519 master key of a BIP39 seed: the first 32 bytes of HMAC-SHA512("ed25519 seed", seed).
fn slip10_master(seed: &[u8]) -> [u8; 32] {
    let mut m = Hmac::<Sha512>::new_from_slice(b"ed25519 seed").expect("any key length");
    m.update(seed);
    let i = m.finalize().into_bytes();
    let mut k = [0u8; 32];
    k.copy_from_slice(&i[..32]);
    k
}

/// The account key (ed25519 seed, 32 bytes) of the 12 words.
pub fn account_seed(words: &[String]) -> [u8; 32] {
    let mut s = seed(words);
    let k = slip10_master(&s);
    s.iter_mut().for_each(|b| *b = 0);
    k
}

fn file(profile_dir: &Path) -> PathBuf {
    profile_dir.join("node").join("data").join("words.bin")
}

/// The plain-text file of 0.97 and before on Linux/macOS (moved into words.bin by `load`).
#[cfg(not(windows))]
fn legacy_file(profile_dir: &Path) -> PathBuf {
    profile_dir.join("node").join("data").join("words.txt")
}

/// Writes a file only this user may read (0600 on Unix; on Windows the folder's rights apply, the content is DPAPI).
pub(crate) fn write_private(path: &Path, bytes: &[u8]) -> bool {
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

/// Linux/macOS: the words sealed with the device secret (ChaCha20-Poly1305, key = HKDF-SHA256 of the device secret with a
/// fresh salt; magic "BYTEw1" + salt 16 + nonce 12 + ciphertext). Same secret as the node's keys.json (keystore.py "machine").
#[cfg(not(windows))]
mod sealed {
    use chacha20poly1305::aead::{Aead, KeyInit, Payload};
    use chacha20poly1305::{ChaCha20Poly1305, Nonce};
    use hkdf::Hkdf;
    use sha2::Sha256;
    use std::path::PathBuf;

    const MAGIC: &[u8; 6] = b"BYTEw1";
    const INFO: &[u8] = b"BYTE-words-v1";
    const SALT: usize = 16;
    const NONCE: usize = 12;

    /// The device secret exactly as byte-mesh mesh/keystore.py `_device_secret` builds it: "machine-id|" + /etc/machine-id
    /// (trimmed, at least 16 bytes), otherwise "device-key|" + the 32 random bytes of ~/.config/byte/device.key (made here
    /// with 0600 when missing, written through a .tmp file like the node does).
    fn device_secret() -> Option<Vec<u8>> {
        if let Ok(s) = std::fs::read("/etc/machine-id") {
            let s = trim_ascii(&s);
            if s.len() >= 16 {
                let mut v = b"machine-id|".to_vec();
                v.extend_from_slice(s);
                return Some(v);
            }
        }
        let home = std::env::var_os("HOME").map(PathBuf::from).filter(|h| !h.as_os_str().is_empty()).or_else(dirs::home_dir)?;
        let p = home.join(".config").join("byte").join("device.key");
        if !p.exists() {
            std::fs::create_dir_all(p.parent()?).ok()?;
            use rand::RngCore;
            let mut r = [0u8; 32];
            rand::thread_rng().fill_bytes(&mut r);
            let tmp = p.with_file_name("device.key.tmp");
            let ok = super::write_private(&tmp, &r) && std::fs::rename(&tmp, &p).is_ok();
            r.iter_mut().for_each(|b| *b = 0);
            if !ok { let _ = std::fs::remove_file(&tmp); return None; }
        }
        let k = std::fs::read(&p).ok()?;
        if k.is_empty() { return None; }
        let mut v = b"device-key|".to_vec();
        v.extend_from_slice(&k);
        Some(v)
    }

    fn trim_ascii(s: &[u8]) -> &[u8] {
        let a = s.iter().position(|b| !b.is_ascii_whitespace()).unwrap_or(s.len());
        let z = s.iter().rposition(|b| !b.is_ascii_whitespace()).map(|i| i + 1).unwrap_or(a);
        &s[a..z.max(a)]
    }

    fn key(secret: &[u8], salt: &[u8]) -> [u8; 32] {
        let mut k = [0u8; 32];
        Hkdf::<Sha256>::new(Some(salt), secret).expand(INFO, &mut k).expect("32 bytes fit");
        k
    }

    pub fn wrap(plain: &[u8]) -> Option<Vec<u8>> {
        use rand::RngCore;
        let mut secret = device_secret()?;
        let mut salt = [0u8; SALT];
        let mut nonce = [0u8; NONCE];
        rand::thread_rng().fill_bytes(&mut salt);
        rand::thread_rng().fill_bytes(&mut nonce);
        let mut k = key(&secret, &salt);
        secret.iter_mut().for_each(|b| *b = 0);
        let ct = ChaCha20Poly1305::new(&k.into()).encrypt(Nonce::from_slice(&nonce), Payload { msg: plain, aad: INFO }).ok();
        k.iter_mut().for_each(|b| *b = 0);
        let ct = ct?;
        let mut out = Vec::with_capacity(MAGIC.len() + SALT + NONCE + ct.len());
        out.extend_from_slice(MAGIC);
        out.extend_from_slice(&salt);
        out.extend_from_slice(&nonce);
        out.extend_from_slice(&ct);
        Some(out)
    }

    pub fn unwrap(blob: &[u8]) -> Option<Vec<u8>> {
        if blob.len() < MAGIC.len() + SALT + NONCE + 16 || &blob[..MAGIC.len()] != MAGIC { return None; }
        let (salt, rest) = blob[MAGIC.len()..].split_at(SALT);
        let (nonce, ct) = rest.split_at(NONCE);
        let mut secret = device_secret()?;
        let mut k = key(&secret, salt);
        secret.iter_mut().for_each(|b| *b = 0);
        let plain = ChaCha20Poly1305::new(&k.into()).decrypt(Nonce::from_slice(nonce), Payload { msg: ct, aad: INFO }).ok();
        k.iter_mut().for_each(|b| *b = 0);
        plain
    }
}

/// The sealed box for another small secret of the shell (secret::seal / open on Linux and macOS): the node token, task 3812.
#[cfg(not(windows))]
pub fn seal(plain: &[u8]) -> Option<Vec<u8>> { sealed::wrap(plain) }
#[cfg(not(windows))]
pub fn open(blob: &[u8]) -> Option<Vec<u8>> { sealed::unwrap(blob) }

pub fn store(profile_dir: &Path, words: &[String]) -> bool {
    let f = file(profile_dir);
    let _ = std::fs::create_dir_all(f.parent().unwrap());
    let mut text = words.join(" ").into_bytes();
    #[cfg(windows)]
    let blob = crate::secret::wrap(&text);
    #[cfg(not(windows))]
    let blob = sealed::wrap(&text);
    text.iter_mut().for_each(|b| *b = 0);
    let Some(blob) = blob else { return false };
    write_private(&f, &blob)
}

pub fn load(profile_dir: &Path) -> Option<Vec<String>> {
    match std::fs::read(file(profile_dir)) {
        Ok(raw) => {
            #[cfg(windows)]
            let raw = crate::secret::unwrap(&raw)?;
            #[cfg(not(windows))]
            let raw = sealed::unwrap(&raw)?;
            let w = split(&String::from_utf8(raw).ok()?);
            check(&w).ok().map(|_| w)
        }
        #[cfg(not(windows))]
        Err(_) => migrate_legacy(profile_dir),
        #[cfg(windows)]
        Err(_) => None,
    }
}

/// A plain words.txt from before 0.98: read it, keep the words sealed in words.bin, then overwrite and delete the plain file.
/// Only when the sealed copy could be written and read back is the plain one removed (never lose the only copy).
#[cfg(not(windows))]
fn migrate_legacy(profile_dir: &Path) -> Option<Vec<String>> {
    let old = legacy_file(profile_dir);
    let raw = std::fs::read(&old).ok()?;
    let n = raw.len();
    let w = split(&String::from_utf8(raw).ok()?);
    check(&w).ok()?;
    if store(profile_dir, &w) {
        let back = std::fs::read(file(profile_dir)).ok().and_then(|b| sealed::unwrap(&b)).map(|p| split(&String::from_utf8_lossy(&p)));
        if back.as_ref() == Some(&w) {
            let _ = write_private(&old, &vec![0u8; n]);   // best effort: the plain words do not stay in the free blocks of the file
            let _ = std::fs::remove_file(&old);
        }
    }
    Some(w)
}

pub fn exists(profile_dir: &Path) -> bool {
    #[cfg(not(windows))]
    if legacy_file(profile_dir).exists() { return true; }
    file(profile_dir).exists()
}

#[cfg(test)]
mod tests {
    use super::*;
    fn w(s: &str) -> Vec<String> { split(s) }

    #[test]
    fn bip39_vectors() {
        assert_eq!(list().len(), 2048);
        assert_eq!(from_entropy(&[0u8; 16]).join(" "), "abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about");
        assert_eq!(from_entropy(&[0x7f; 16]).join(" "), "legal winner thank year wave sausage worth useful legal winner thank yellow");
        assert_eq!(from_entropy(&[0xff; 16]).join(" "), "zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo zoo wrong");
        // BIP39 seed of the all-zero words without passphrase (public test vector)
        assert_eq!(hex::encode(seed(&w("abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon abandon about"))),
            "5eb00bbddcf069084889a8ab9155568165f5c453ccb85e70811aaed6f6da5fc19a5ac40b389cd370d086206dec8aa6c43daea6690f20ad3d8d48b2d2ce9e38e4");
        // SLIP-0010 ed25519 test vector 1, master private key
        assert_eq!(hex::encode(slip10_master(&hex::decode("000102030405060708090a0b0c0d0e0f").unwrap())),
            "2b4be7f19ee27bbf30c667b642d5f4aa69fd169872f8fc3059c08ebae2eb19e7");
    }

    #[test]
    fn check_finds_mistakes() {
        assert!(check(&w("1. Legal 2. winner thank year wave sausage worth useful legal winner thank yellow")).is_ok());
        assert!(check(&w("legal winner thank year wave sausage worth useful legal winner thank zoo")).is_err(), "check bits");
        assert!(check(&w("legal winner thank year wave sausage worth useful legal winner thank")).is_err(), "11 words");
        assert!(check(&w("legal winner thank year wave sausage worth useful legal winner thank yellowx")).is_err(), "not on the list");
        let g = generate();
        assert_eq!(g.len(), 12);
        assert!(check(&g).is_ok());
        assert_ne!(g, generate(), "fresh words every time");
        assert_eq!(account_seed(&g), account_seed(&g), "same words, same account");
    }

    #[test]
    fn stored_words_come_back_and_are_never_plain() {
        let d = std::env::temp_dir().join("byte-words-test");
        let _ = std::fs::remove_dir_all(&d);
        let g = w("legal winner thank year wave sausage worth useful legal winner thank yellow");
        assert!(!exists(&d));
        assert!(store(&d, &g));
        assert!(exists(&d));
        assert_eq!(load(&d), Some(g.clone()));
        let raw = std::fs::read(file(&d)).unwrap();
        assert!(!raw.windows(6).any(|x| x == b"winner"), "wrapped, not plain (DPAPI on Windows, device secret elsewhere)");
        #[cfg(not(windows))]
        {
            use std::os::unix::fs::PermissionsExt;
            assert_eq!(std::fs::metadata(file(&d)).unwrap().permissions().mode() & 0o777, 0o600, "only the user may read");
            assert!(raw.starts_with(b"BYTEw1"));
            let mut bad = raw.clone();
            *bad.last_mut().unwrap() ^= 1;
            assert!(sealed::unwrap(&bad).is_none(), "a changed byte is noticed");
            assert_ne!(store(&d, &g), false);
            assert_ne!(std::fs::read(file(&d)).unwrap(), raw, "fresh salt and nonce every time");
        }
        let _ = std::fs::remove_dir_all(&d);
    }

    #[cfg(not(windows))]
    #[test]
    fn plain_words_txt_moves_into_words_bin() {
        let d = std::env::temp_dir().join("byte-words-migrate-test");
        let _ = std::fs::remove_dir_all(&d);
        std::fs::create_dir_all(d.join("node").join("data")).unwrap();
        let g = w("legal winner thank year wave sausage worth useful legal winner thank yellow");
        std::fs::write(legacy_file(&d), g.join(" ")).unwrap();
        assert!(exists(&d), "a legacy file counts as words");
        assert_eq!(load(&d), Some(g.clone()));
        assert!(!legacy_file(&d).exists(), "the plain file is gone");
        assert!(file(&d).exists());
        assert!(!std::fs::read(file(&d)).unwrap().windows(6).any(|x| x == b"winner"));
        assert_eq!(load(&d), Some(g), "and the sealed copy reads back");
        let _ = std::fs::remove_dir_all(&d);
    }
}
