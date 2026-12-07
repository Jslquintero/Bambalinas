fn main() {
    tauri_build::try_build(
        tauri_build::Attributes::new().app_manifest(
            tauri_build::AppManifest::new()
                .commands(&["check_updates", "install_update", "save_download_file", "open_output_window", "update_output_window", "sync_output_click_through", "close_output_window", "start_output_drag", "close_current_output", "open_external_url"]),
        ),
    )
    .expect("failed to run tauri-build");
}
