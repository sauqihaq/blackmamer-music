fn main() {
    println!("cargo:rerun-if-changed=src/player-eq.js");
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("android") {
        // Keep the native player loadable on devices using 16 KiB pages with NDK r27.
        println!("cargo:rustc-link-arg-cdylib=-Wl,-z,max-page-size=16384");
    }
    tauri_build::build()
}
