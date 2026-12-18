fn main() {
    println!("cargo:rerun-if-changed=src/player-eq.js");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        // Keep the native player loadable on devices using 16 KiB pages with NDK r27.
        println!("cargo:rustc-link-arg-cdylib=-Wl,-z,max-page-size=16384");
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("ios") {
        println!("cargo:rerun-if-changed=mobile/Playback.m");
        println!("cargo:rerun-if-changed=Info.ios.plist");
        println!("cargo:rustc-link-lib=framework=AVFoundation");
        cc::Build::new().file("mobile/Playback.m").flag("-fobjc-arc").compile("bm_playback");
    }
    tauri_build::build()
}
