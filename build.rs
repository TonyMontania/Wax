fn main() {
    // The app icon is embedded at build time: a new icon has to rebuild it (Tauri only watches its config)
    println!("cargo:rerun-if-changed=icons");
    println!("cargo:rerun-if-changed=tauri.conf.json");
    tauri_build::build()
}
