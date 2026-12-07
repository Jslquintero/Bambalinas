#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod server;
mod updates;

use server::{ADDRESS, Installation, Server, URL};
use std::{
    collections::hash_map::DefaultHasher,
    fs,
    hash::{Hash, Hasher},
    io,
    net::TcpListener,
    path::{Path, PathBuf},
    sync::Mutex,
    thread,
    time::Instant,
};
use tauri::{
    App, AppHandle, Manager, RunEvent, WebviewUrl, WebviewWindowBuilder,
    menu::MenuBuilder,
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::NewWindowResponse,
    window::Color,
};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

const SPLASH_HTML: &str = include_str!("../splash.html");
const SPLASH_MINIMUM: std::time::Duration = std::time::Duration::from_millis(1400);

struct Studio {
    installation: Installation,
    server: Mutex<Option<Server>>,
    output_windows: Mutex<()>,
    checking_updates: std::sync::atomic::AtomicBool,
    installing_update: std::sync::atomic::AtomicBool,
    last_update_check: std::sync::atomic::AtomicU64,
    pending_update: Mutex<Option<updates::UpdateInfo>>,
}

fn create_splash(app: &AppHandle) -> Result<(), String> {
    let url = tauri::Url::parse("bambalinas-splash://localhost/").map_err(|error| error.to_string())?;
    let version = serde_json::to_string(env!("CARGO_PKG_VERSION")).expect("valid package version");
    WebviewWindowBuilder::new(app, "splash", WebviewUrl::CustomProtocol(url))
        .title("Bambalinas")
        .inner_size(460.0, 320.0)
        .resizable(false)
        .maximizable(false)
        .minimizable(false)
        .decorations(false)
        .skip_taskbar(true)
        .center()
        .initialization_script(format!("window.__SPLASH_VERSION__ = {version};"))
        .build()
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn close_splash(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("splash") {
        let _ = window.close();
    }
}

fn message(app: &AppHandle, text: impl Into<String>, kind: MessageDialogKind) {
    app.dialog()
        .message(text)
        .title("Bambalinas")
        .kind(kind)
        .blocking_show();
}

fn download_name(filename: &str) -> String {
    const RESERVED: [&str; 22] = [
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7",
        "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    let base = Path::new(filename)
        .file_name()
        .and_then(|name| name.to_str())
        .unwrap_or("bambalinas");
    let mut name: String = base
        .chars()
        .map(|character| {
            if character.is_control() || matches!(character, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*') {
                '-'
            } else {
                character
            }
        })
        .collect();
    name = name.trim_matches(|character| character == ' ' || character == '.').to_string();
    if name.is_empty() {
        return "bambalinas".into();
    }
    let stem = name.split('.').next().unwrap_or_default().to_ascii_uppercase();
    if RESERVED.contains(&stem.as_str()) {
        name.insert(0, '_');
    }
    name
}

fn download_filter(name: &str) -> Option<(&'static str, &'static str)> {
    match Path::new(name)
        .extension()
        .and_then(|extension| extension.to_str())
        .map(str::to_ascii_lowercase)
        .as_deref()
    {
        Some("json") => Some(("Archivo JSON", "json")),
        Some("css") => Some(("Archivo CSS", "css")),
        Some("txt") => Some(("Archivo de texto", "txt")),
        _ => None,
    }
}

/// Guarda una descarga generada por el panel usando el diálogo nativo de Windows.
#[tauri::command]
async fn save_download_file(
    app: AppHandle,
    filename: String,
    content: String,
) -> Result<Option<String>, String> {
    let filename = download_name(&filename);
    let mut dialog = app
        .dialog()
        .file()
        .set_title("Guardar archivo")
        .set_file_name(&filename);
    if let Some((label, extension)) = download_filter(&filename) {
        dialog = dialog.add_filter(label, &[extension]);
    }
    let Some(target) = dialog
        .blocking_save_file()
        .and_then(|path| path.into_path().ok())
    else {
        return Ok(None);
    };
    fs::write(&target, content)
        .map_err(|error| format!("No se pudo guardar el archivo: {error}"))?;
    Ok(Some(target.to_string_lossy().into_owned()))
}

fn output_label(url: &str) -> String {
    let mut hasher = DefaultHasher::new();
    url.hash(&mut hasher);
    format!("output-{:016x}", hasher.finish())
}

#[derive(Clone, Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct OverlayOptions {
    #[serde(default = "default_opacity")]
    opacity: u8,
    #[serde(default)]
    click_through: bool,
    #[serde(default = "default_true")]
    always_on_top: bool,
    #[serde(default)]
    decorated: bool,
    #[serde(default)]
    skip_taskbar: bool,
}

fn default_opacity() -> u8 {
    100
}

fn default_true() -> bool {
    true
}

#[cfg(target_os = "windows")]
fn apply_window_opacity(window: &tauri::WebviewWindow, opacity: u8) {
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        GetWindowLongPtrW, LWA_ALPHA, SetLayeredWindowAttributes, SetWindowLongPtrW, GWL_EXSTYLE,
        WS_EX_LAYERED,
    };
    let webview: &tauri::webview::Webview = window.as_ref();
    let Ok(hwnd) = webview.window().hwnd() else {
        return;
    };
    let raw = hwnd.0 as isize;
    let handle = raw as windows_sys::Win32::Foundation::HWND;
    let alpha = (opacity.clamp(20, 100) as f32 * 255.0 / 100.0) as u8;
    unsafe {
        let style = GetWindowLongPtrW(handle, GWL_EXSTYLE);
        SetWindowLongPtrW(handle, GWL_EXSTYLE, style | WS_EX_LAYERED as isize);
        let _ = SetLayeredWindowAttributes(handle, 0, alpha, LWA_ALPHA);
    }
}

#[cfg(not(target_os = "windows"))]
fn apply_window_opacity(_window: &tauri::WebviewWindow, _opacity: u8) {}

fn apply_overlay_options(window: &tauri::WebviewWindow, options: &OverlayOptions) {
    let _ = window.set_decorations(options.decorated);
    let _ = window.set_always_on_top(options.always_on_top);
    let _ = window.set_skip_taskbar(options.skip_taskbar);
    let _ = window.set_ignore_cursor_events(options.click_through);
    apply_window_opacity(window, options.opacity);
}

#[cfg(target_os = "windows")]
fn cursor_inside_rect(window: &tauri::WebviewWindow, rect: [f64; 4]) -> bool {
    use windows_sys::Win32::Foundation::{HWND, POINT};
    use windows_sys::Win32::Graphics::Gdi::ClientToScreen;
    use windows_sys::Win32::UI::WindowsAndMessaging::GetCursorPos;

    let webview: &tauri::webview::Webview = window.as_ref();
    let Ok(hwnd) = webview.window().hwnd() else {
        return false;
    };
    let handle = hwnd.0 as isize as HWND;
    let mut cursor = POINT { x: 0, y: 0 };
    let mut origin = POINT { x: 0, y: 0 };
    unsafe {
        if GetCursorPos(&mut cursor) == 0 || ClientToScreen(handle, &mut origin) == 0 {
            return false;
        }
    }
    let scale = window.scale_factor().unwrap_or(1.0);
    let left = origin.x as f64 + rect[0] * scale;
    let top = origin.y as f64 + rect[1] * scale;
    let right = left + rect[2] * scale;
    let bottom = top + rect[3] * scale;
    let x = cursor.x as f64;
    let y = cursor.y as f64;
    x >= left && x <= right && y >= top && y <= bottom
}

/// Deja pasar los clics salvo cuando el cursor está sobre el botón del candado.
#[tauri::command]
async fn sync_output_click_through(
    app: AppHandle,
    url: String,
    rect: [f64; 4],
) -> Result<bool, String> {
    let parsed = tauri::Url::parse(&url)
        .map_err(|_| "La salida no tiene un enlace válido.".to_string())?;
    let Some(window) = app.get_webview_window(&output_label(parsed.as_str())) else {
        return Ok(false);
    };
    #[cfg(target_os = "windows")]
    let ignore = !cursor_inside_rect(&window, rect);
    #[cfg(not(target_os = "windows"))]
    let ignore = false;
    window
        .set_ignore_cursor_events(ignore)
        .map_err(|error| error.to_string())?;
    Ok(ignore)
}

fn build_output_window(
    app: &AppHandle,
    url: &str,
    options: Option<&OverlayOptions>,
) -> Result<(), String> {
    let parsed = tauri::Url::parse(url)
        .map_err(|_| "La salida no tiene un enlace válido.".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("La salida debe usar un enlace HTTP o HTTPS.".into());
    }
    let label = output_label(parsed.as_str());
    if let Some(window) = app.get_webview_window(&label) {
        let _ = window.set_always_on_top(true);
        let _ = window.show();
        let _ = window.unminimize();
        if let Some(options) = options {
            apply_overlay_options(&window, options);
        }
        return window.set_focus().map_err(|error| error.to_string());
    }
    let title = if options.is_some() { "Actividad · Bambalinas" } else { "Salida · Bambalinas" };
    let mut builder = WebviewWindowBuilder::new(app, label, WebviewUrl::External(parsed))
        .title(title)
        .inner_size(1280.0, 720.0)
        .min_inner_size(280.0, 200.0)
        .always_on_top(true);
    if let Some(options) = options {
        builder = builder
            .inner_size(420.0, 720.0)
            .transparent(true)
            .background_color(Color(0, 0, 0, 0))
            .decorations(options.decorated)
            .shadow(false)
            .skip_taskbar(options.skip_taskbar);
    }
    let window = builder.build().map_err(|error| error.to_string())?;
    if let Some(options) = options {
        apply_overlay_options(&window, options);
    }
    let _ = window.show();
    window.set_focus().map_err(|error| error.to_string())
}

/// Abre una salida local en una ventana propia y reutiliza la que ya esté abierta.
#[tauri::command]
async fn open_output_window(
    app: AppHandle,
    url: String,
    options: Option<OverlayOptions>,
) -> Result<(), String> {
    let studio = app.state::<Studio>();
    let _guard = studio.output_windows.lock().expect("output window lock");
    build_output_window(&app, &url, options.as_ref())
}

/// Actualiza la opacidad, el click-through y el marco de una salida ya abierta.
#[tauri::command]
async fn update_output_window(
    app: AppHandle,
    url: String,
    options: OverlayOptions,
) -> Result<(), String> {
    let parsed = tauri::Url::parse(&url)
        .map_err(|_| "La salida no tiene un enlace válido.".to_string())?;
    if let Some(window) = app.get_webview_window(&output_label(parsed.as_str())) {
        apply_overlay_options(&window, &options);
    }
    Ok(())
}

/// Cierra la ventana de una salida concreta.
#[tauri::command]
async fn close_output_window(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = tauri::Url::parse(&url)
        .map_err(|_| "La salida no tiene un enlace válido.".to_string())?;
    if let Some(window) = app.get_webview_window(&output_label(parsed.as_str())) {
        window.close().map_err(|error| error.to_string())?;
    }
    Ok(())
}

/// Permite arrastrar la ventana de salida desde cualquier zona del panel.
#[tauri::command]
async fn start_output_drag(window: tauri::WebviewWindow) -> Result<(), String> {
    window.start_dragging().map_err(|error| error.to_string())
}

/// Cierra la ventana de salida que invoca el comando.
#[tauri::command]
async fn close_current_output(window: tauri::WebviewWindow) -> Result<(), String> {
    window.close().map_err(|error| error.to_string())
}

/// Abre un enlace externo en el navegador predeterminado del usuario.
#[tauri::command]
async fn open_external_url(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = tauri::Url::parse(&url)
        .map_err(|_| "El enlace no es válido.".to_string())?;
    if !matches!(parsed.scheme(), "http" | "https") {
        return Err("Solo se pueden abrir enlaces HTTP o HTTPS.".into());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|error| format!("No se pudo abrir el navegador: {error}"))
}

fn select_import(app: &AppHandle, local: &std::path::Path) -> Option<PathBuf> {
    while !local.join("data").exists() && app.dialog()
        .message("Puedes importar los perfiles, ajustes, composiciones y recursos de una instalación anterior (Stream Buddy o Bambalinas).")
        .title("Importar datos")
        .buttons(MessageDialogButtons::OkCancelCustom("Elegir carpeta".into(), "Empezar sin importar".into()))
        .blocking_show()
    {
        if let Some(folder) = app.dialog().file().set_title("Selecciona la instalación anterior o su carpeta data").blocking_pick_folder()
            .and_then(|folder| folder.into_path().ok())
        {
            return Some(folder);
        }
    }
    None
}

fn launch(app: &AppHandle) -> Result<(), String> {
    let studio = app.state::<Studio>();
    fs::create_dir_all(&studio.installation.local).map_err(|error| error.to_string())?;
    if let Err(error) = TcpListener::bind(ADDRESS) {
        return Err(if error.kind() == std::io::ErrorKind::AddrInUse {
            "El puerto 17900 está ocupado. Cierra el programa que lo utiliza y vuelve a abrir Bambalinas.".into()
        } else {
            error.to_string()
        });
    }
    let import = select_import(app, &studio.installation.local);
    *studio.server.lock().expect("server lock") =
        Some(studio.installation.start(import.as_deref())?);
    let url: tauri::Url = URL.parse().expect("valid panel URL");
    let origin = url.origin();
    let navigation = app.clone();
    let popups = app.clone();
    let popup_origin = origin.clone();
    WebviewWindowBuilder::new(app, "main", WebviewUrl::External(url))
        .title("Bambalinas")
        .inner_size(1280.0, 840.0)
        .visible(false)
        .initialization_script("window.__BAMBALINAS_DESKTOP__ = true;")
        .data_directory(studio.installation.local.join("webview"))
        .disable_drag_drop_handler()
        .on_navigation(move |url| {
            if url.origin() == origin {
                return true;
            }
            if matches!(url.scheme(), "http" | "https") {
                let _ = navigation.opener().open_url(url.as_str(), None::<&str>);
            }
            false
        })
        .on_new_window(move |url, _| {
            if url.origin() == popup_origin {
                let target = url.to_string();
                let app = popups.clone();
                std::thread::spawn(move || {
                    let studio = app.state::<Studio>();
                    let _guard = studio.output_windows.lock().expect("output window lock");
                    let _ = build_output_window(&app, &target, None);
                });
                return NewWindowResponse::Deny;
            }
            if matches!(url.scheme(), "http" | "https") {
                let _ = popups.opener().open_url(url.as_str(), None::<&str>);
            }
            NewWindowResponse::Deny
        })
        .build()
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn show_panel(app: &AppHandle) {
    close_splash(app);
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.show();
        let _ = window.unminimize();
        let _ = window.set_focus();
    }
}

fn copy_directory(source: &Path, destination: &Path) -> io::Result<()> {
    fs::create_dir_all(destination)?;
    for entry in fs::read_dir(source)? {
        let entry = entry?;
        let target = destination.join(entry.file_name());
        let kind = entry.file_type()?;
        if kind.is_dir() {
            copy_directory(&entry.path(), &target)?;
        } else if kind.is_file() {
            fs::copy(entry.path(), &target)?;
        }
    }
    Ok(())
}

/// Migra automáticamente los datos de Stream Buddy la primera vez que se abre
/// Bambalinas, para que los perfiles y ajustes anteriores sigan disponibles.
fn migrate_legacy_data(root: &Path, local: &Path) {
    if local.join("data").exists() {
        return;
    }
    let legacy = root.join("Stream Buddy").join("data");
    if !legacy.is_dir() {
        return;
    }
    let destination = local.join("data");
    if let Err(error) = copy_directory(&legacy, &destination) {
        eprintln!("No se pudieron migrar los datos de Stream Buddy: {error}");
        let _ = fs::remove_dir_all(&destination);
    }
}

fn setup(app: &mut App) -> Result<(), Box<dyn std::error::Error>> {
    let executable = std::env::current_exe()?;
    let local_root = app.path().local_data_dir()?;
    let local = local_root.join("Bambalinas");
    migrate_legacy_data(&local_root, &local);
    app.manage(Studio {
        installation: Installation {
            bin: executable
                .parent()
                .expect("executable directory")
                .to_path_buf(),
            app: app.path().resource_dir()?.join("app"),
            local,
        },
        server: Mutex::new(None),
        output_windows: Mutex::new(()),
        checking_updates: false.into(),
        installing_update: false.into(),
        last_update_check: std::sync::atomic::AtomicU64::new(0),
        pending_update: Mutex::new(None),
    });
    let tray_menu = MenuBuilder::new(app)
        .text("show", "Abrir Bambalinas")
        .text("check-updates", "Buscar actualizaciones")
        .separator()
        .text("quit", "Salir")
        .build()?;
    TrayIconBuilder::new()
        .icon(app.default_window_icon().ok_or("Falta el icono de Bambalinas")?.clone())
        .tooltip("Bambalinas")
        .menu(&tray_menu)
        .show_menu_on_left_click(false)
        .on_tray_icon_event(|tray, event| {
            if matches!(event, TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. }) {
                show_panel(tray.app_handle());
            }
        })
        .build(app)?;
    let handle = app.handle().clone();
    if let Err(error) = create_splash(&handle) {
        eprintln!("No se pudo mostrar la pantalla de inicio: {error}");
    }
    thread::spawn(move || {
        let started = Instant::now();
        match launch(&handle) {
            Ok(()) => {
                if let Some(remaining) = SPLASH_MINIMUM.checked_sub(started.elapsed()) {
                    thread::sleep(remaining);
                }
                if let Some(window) = handle.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
                close_splash(&handle);
            }
            Err(error) => {
                close_splash(&handle);
                message(
                    &handle,
                    format!("No se pudo abrir Bambalinas.\n\n{error}"),
                    MessageDialogKind::Error,
                );
                handle.exit(1);
            }
        }
    });
    Ok(())
}

#[tauri::command]
async fn check_updates(
    app: AppHandle,
    manual: Option<bool>,
) -> Result<updates::UpdateStatus, String> {
    updates::check(&app, manual.unwrap_or(false)).await
}

#[tauri::command]
async fn install_update(app: AppHandle) -> Result<bool, String> {
    updates::install(&app).await
}

fn main() {
    let context = tauri::generate_context!();
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            show_panel(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(
                    tauri_plugin_window_state::StateFlags::SIZE
                        | tauri_plugin_window_state::StateFlags::POSITION,
                )
                .with_denylist(&["splash"])
                .build(),
        );
    let builder = if context.config().plugins.0.contains_key("updater") {
        builder.plugin(tauri_plugin_updater::Builder::new().build())
    } else {
        builder
    };
    builder
        .register_uri_scheme_protocol("bambalinas-splash", |_context, _request| {
            tauri::http::Response::builder()
                .header("Content-Type", "text/html; charset=utf-8")
                .body(SPLASH_HTML.as_bytes().to_vec())
                .expect("valid splash response")
        })
        .invoke_handler(tauri::generate_handler![
            check_updates,
            install_update,
            save_download_file,
            open_output_window,
            update_output_window,
            sync_output_click_through,
            close_output_window,
            start_output_drag,
            close_current_output,
            open_external_url
        ])
        .setup(setup)
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    if window.hide().is_ok() {
                        api.prevent_close();
                    }
                }
            }
        })
        .on_menu_event(|app, event| match event.id().as_ref() {
            "show" => show_panel(app),
            "check-updates" => {
                show_panel(app);
                let handle = app.clone();
                tauri::async_runtime::spawn(async move {
                    if let Err(error) = updates::check_manual(&handle).await {
                        message(&handle, error, MessageDialogKind::Warning);
                    }
                });
            }
            "quit" => app.exit(0),
            _ => {}
        })
        .build(context)
        .expect("could not initialize Bambalinas")
        .run(|app, event| {
            if let RunEvent::Exit = event {
                drop(
                    app.state::<Studio>()
                        .server
                        .lock()
                        .expect("server lock")
                        .take(),
                );
            }
        });
}
