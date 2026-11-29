fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new().commands(&["check_updates"]),
        ),
    )
    .expect("failed to run tauri-build");
}
