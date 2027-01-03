// The BYTE version for the program (env BYTE_VERSION) and, on Windows, the program icon (CI "Network") and the version
// in the file properties of the .exe. The version comes from the one source, APP_VERSION_NAME in byte-mesh/mesh/update.py
// (BYTE_MESH=<path>, else byte-mesh next to byte-app; the Docker builds mount it at /byte-mesh).
fn main() {
    let dir = std::path::PathBuf::from(std::env::var("CARGO_MANIFEST_DIR").unwrap());
    let mesh = std::env::var("BYTE_MESH").map(std::path::PathBuf::from).unwrap_or_else(|_| dir.join("../../../byte-mesh"));
    let update = mesh.join("mesh/update.py");
    println!("cargo:rerun-if-changed={}", update.display());
    println!("cargo:rerun-if-env-changed=BYTE_MESH");
    let name = std::fs::read_to_string(&update).ok().and_then(|t| {
        t.lines().find_map(|l| l.strip_prefix("APP_VERSION_NAME").and_then(|r| r.split('"').nth(1)).map(str::to_string))
    });
    let name = name.unwrap_or_else(|| panic!("APP_VERSION_NAME not found in {} (set BYTE_MESH)", update.display()));
    println!("cargo:rustc-env=BYTE_VERSION={name}");
    // Build id "Version 0.6 · build <byte-app>/<byte-mesh> · <date>" (byte-mesh mesh/buildinfo.py): env BYTE_BUILD (JSON from
    // tools/build_id.py, the Docker builds pass it in), else git of both checkouts; served to the interface as /build.js
    println!("cargo:rerun-if-env-changed=BYTE_BUILD");
    println!("cargo:rerun-if-env-changed=SOURCE_DATE_EPOCH");
    let app_repo = dir.join("../..");
    for r in [&app_repo, &mesh] {
        println!("cargo:rerun-if-changed={}", r.join(".git/HEAD").display());
        println!("cargo:rerun-if-changed={}", r.join(".git/index").display());
    }
    let build = std::env::var("BYTE_BUILD").ok().filter(|s| s.trim_start().starts_with('{')).unwrap_or_else(|| {
        let (a, m, d) = (git_short(&app_repo), git_short(&mesh), today());
        format!("{{\"version\":\"{name}\",\"app\":\"{a}\",\"mesh\":\"{m}\",\"date\":\"{d}\",\"text\":\"Version {name} · build {a}/{m} · {d}\"}}")
    });
    println!("cargo:rustc-env=BYTE_BUILD={}", build.replace('\n', " "));
    #[cfg(windows)]
    {
        let (major, minor) = name.split_once('.').expect("APP_VERSION_NAME like 0.5");
        let rc = std::fs::read_to_string(dir.join("res/byte.rc")).unwrap()
            .replace("\"byte.ico\"", &format!("{:?}", dir.join("res/byte.ico").to_string_lossy()))
            .replace("0,1,0,0", &format!("{major},{minor},0,0"))
            .replace("\"0.1.0\"", &format!("\"{name}\""));
        let out = std::path::PathBuf::from(std::env::var("OUT_DIR").unwrap()).join("byte.rc");
        std::fs::write(&out, rc).unwrap();
        let _ = embed_resource::compile(&out, embed_resource::NONE);
    }
    println!("cargo:rerun-if-changed=res/byte.rc");
    println!("cargo:rerun-if-changed=res/byte.ico");
}

fn git_short(repo: &std::path::Path) -> String {
    let run = |args: &[&str]| std::process::Command::new("git").arg("-C").arg(repo).args(args).output().ok()
        .filter(|o| o.status.success()).map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string());
    match run(&["rev-parse", "--short=7", "HEAD"]) {
        Some(c) if !c.is_empty() => {
            let dirty = run(&["status", "--porcelain", "--untracked-files=no"]).map(|s| !s.is_empty()).unwrap_or(false);
            if dirty { c + "+" } else { c }
        }
        _ => "dev".into(),
    }
}

/// UTC date of the build, YYYY-MM-DD (days since 1970 -> civil date); SOURCE_DATE_EPOCH when set (reproducible builds).
fn today() -> String {
    let secs = std::env::var("SOURCE_DATE_EPOCH").ok().and_then(|s| s.trim().parse::<u64>().ok())
        .unwrap_or_else(|| std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0));
    let days = (secs / 86400) as i64;
    let z = days + 719468;
    let era = z.div_euclid(146097);
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + if m <= 2 { 1 } else { 0 };
    format!("{y:04}-{m:02}-{d:02}")
}
