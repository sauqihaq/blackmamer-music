fn main() {
    println!("cargo:rerun-if-changed=src/player-eq.js");
    tauri_build::build()
}
