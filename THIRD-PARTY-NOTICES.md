# Third-party notices (byte-app)

What the BYTE app ships or links, with the licence as stated by the component. BYTE's own licence is MIT (`LICENSE`, 24.12.2026)
(byte `LICENSE`). Compiled on 24.12.2026 (task 803e) from `platforms/desktop/Cargo.lock`, `ui/fonts/*-OFL.txt` and the
Android build script; crate licences marked «to verify» were taken from the crates' published metadata, not re-read here.

| Component | Licence | Where |
|---|---|---|
| Fonts Inter, DM Sans, IBM Plex Sans, Manrope, Sora, Space Grotesk | SIL Open Font License 1.1 (`ui/fonts/*-OFL.txt`) | user interface |
| wry, tao (window + web view) | Apache-2.0 / MIT | desktop shell |
| tiny_http 0.12.2 (crates.io; 0.12.0 was vendored with a thread-pool patch until 0.155, 0.12.2 carries that fix itself) | MIT / Apache-2.0 | local service |
| ureq, rustls, webpki, rustls-pemfile | Apache-2.0 / MIT / ISC (to verify per crate) | desktop downloads |
| ring | ISC and the OpenSSL/SSLeay notices it requires (to verify, attribution text to add before a public release) | TLS in the desktop shell |
| webpki-roots | MPL-2.0 | TLS roots of the desktop shell |
| rust-embed, dirs, if-addrs, serde, serde_json, hex, sha2, rand and the other RustCrypto / serde crates | Apache-2.0 / MIT / BSD-3-Clause (dalek) (to verify per crate) | desktop shell |
| gtk-rs / webkit2gtk bindings (Linux) | MIT; the system library WebKitGTK (LGPL) is linked dynamically, not shipped | Linux desktop |
| windows-* crates, objc2-* crates | MIT / Apache-2.0 | Windows / macOS shells |
| Android SDK `android.jar` (API 34, compile only) | Apache-2.0 | Android build |
| Python node runtime inside the APK | see byte-mesh `THIRD-PARTY-NOTICES.md` | Android |

No GPL or AGPL component is shipped. Before a public release: run `cargo license` (or `cargo deny`) over
`platforms/desktop` and copy the required attribution texts (ring, webpki-roots) into the bundle.

Known issues: every crate of `platforms/desktop/Cargo.lock` is checked against OSV (RustSec and GitHub advisories) by byte-mesh `tools/third_party_check.py`; the committed result is byte-mesh `docs/THIRD-PARTY-CHECK.md` (release checklist R19).
