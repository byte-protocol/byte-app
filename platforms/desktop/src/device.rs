//! Chip check per desktop platform. Single rule: only an attested one-shot key in the built-in chip makes
//! sent money valid offline. No desktop chip (TPM, Secure Enclave) offers that today; sent money arrives as a cheque.

use serde_json::{json, Value};

pub fn platform() -> &'static str {
    if cfg!(target_os = "windows") {
        "Windows"
    } else if cfg!(target_os = "macos") {
        "macOS"
    } else {
        "Linux"
    }
}

#[cfg(windows)]
fn tpm_present() -> bool {
    #[repr(C)]
    struct TpmDeviceInfo {
        struct_version: u32,
        tpm_version: u32,
        tpm_interface_type: u32,
        tpm_imp_revision: u32,
    }
    #[link(name = "tbs")]
    extern "system" {
        fn Tbsi_GetDeviceInfo(size: u32, info: *mut TpmDeviceInfo) -> u32;
    }
    let mut i = TpmDeviceInfo { struct_version: 1, tpm_version: 0, tpm_interface_type: 0, tpm_imp_revision: 0 };
    let r = unsafe { Tbsi_GetDeviceInfo(std::mem::size_of::<TpmDeviceInfo>() as u32, &mut i) };
    r == 0 && i.tpm_version == 2
}

#[cfg(not(windows))]
fn tpm_present() -> bool {
    std::path::Path::new("/dev/tpmrm0").exists()
}

pub fn info() -> Value {
    let (kind, text) = if cfg!(target_os = "macos") {
        ("Secure Enclave", "The Secure Enclave protects keys but has no one-shot key. Sent money arrives as a cheque.")
    } else if tpm_present() {
        ("TPM 2.0", "TPM 2.0 present, without an attested one-shot key. Sent money arrives as a cheque.")
    } else {
        ("none", "No chip found. Sent money arrives as a cheque.")
    };
    json!({"platform": platform(), "chip": {"kind": kind, "one_shot": false, "attested": false, "text": text}, "fingerprint": false})
}
