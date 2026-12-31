use std::path::Path;
use std::process::Command;

fn main() {
    // Before tauri_build, which copies the sidecar next to the app binary
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        build_voice_engine();
        write_permission_texts();
    }
    tauri_build::build()
}

// Compiles the speech engine to where tauri.macos.conf.json's externalBin expects it
fn build_voice_engine() {
    const SOURCE: &str = "engine/main.swift";
    println!("cargo:rerun-if-changed={SOURCE}");

    let target = std::env::var("TARGET").unwrap();
    let output = format!("binaries/voice-engine-{target}");

    // tauri_build makes cargo watch the output too, so writing it triggers one more run of
    // this script; without this check that would repeat on every build
    let modified = |path: &str| Path::new(path).metadata().and_then(|m| m.modified()).ok();
    if modified(&output) > modified(SOURCE) {
        return;
    }

    let sdk = Command::new("xcrun")
        .args(["--sdk", "macosx", "--show-sdk-version"])
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
        .unwrap_or_default();
    let major: u32 = sdk.split('.').next().and_then(|v| v.parse().ok()).unwrap_or(0);
    if major < 26 {
        panic!("Building the speech engine needs the macOS 26 SDK or newer (found: '{sdk}'). Install Xcode 26 or its command line tools and select it with xcode-select.");
    }

    // The app itself still runs on older systems; there the engine just fails to start and
    // is reported as unsupported
    let arch = if target.starts_with("aarch64") { "arm64" } else { "x86_64" };
    std::fs::create_dir_all("binaries").unwrap();
    let status = Command::new("xcrun")
        .args(["--sdk", "macosx", "swiftc", "-O", "-target"])
        .arg(format!("{arch}-apple-macos26.0"))
        .args([SOURCE, "-o", &output])
        // The tauri CLI sets this to the app's own minimum version
        .env_remove("MACOSX_DEPLOYMENT_TARGET")
        .status()
        .expect("failed to run swiftc");
    if !status.success() {
        panic!("swiftc failed to compile {SOURCE}");
    }
}

// macOS shows these in its own permission windows, in the system language, from <code>.lproj folders
// in the app bundle (see tauri.macos.conf.json). The texts are those of the interface.
fn write_permission_texts() {
    const TEXTS: &str = "../src/i18n/ui";
    println!("cargo:rerun-if-changed={TEXTS}");

    for entry in std::fs::read_dir(TEXTS).unwrap() {
        let path = entry.unwrap().path();
        let code = path.file_stem().unwrap().to_str().unwrap();
        let folder = match code {
            "no" => "nb",
            "tl" => "fil",
            "zh" => "zh-Hans",
            "zh-TW" => "zh-Hant",
            other => other,
        };
        let texts: serde_json::Value = serde_json::from_slice(&std::fs::read(&path).unwrap()).unwrap();
        let line = |key: &str, text: &str| {
            let text = texts[text].as_str().unwrap().replace('\\', "\\\\").replace('"', "\\\"");
            format!("\"{key}\" = \"{text}\";\n")
        };
        let strings = line("NSMicrophoneUsageDescription", "system.microphone")
            + &line("NSAppleEventsUsageDescription", "system.appleEvents");

        let folder = format!("permission-texts/{folder}.lproj");
        let file = format!("{folder}/InfoPlist.strings");
        // Written only when it changed, or the watched output would trigger another run
        if std::fs::read_to_string(&file).ok().as_ref() != Some(&strings) {
            std::fs::create_dir_all(folder).unwrap();
            std::fs::write(file, strings).unwrap();
        }
    }
}
