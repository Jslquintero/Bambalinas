use crate::{Studio, message};
use std::{sync::atomic::Ordering, time::Duration};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogButtons, MessageDialogKind};
use tauri_plugin_updater::UpdaterExt;

fn splash_status(app: &AppHandle, text: impl AsRef<str>) {
    if let Some(window) = app.get_webview_window("splash") {
        let text = serde_json::to_string(text.as_ref()).unwrap_or_else(|_| "\"\"".into());
        let _ = window.eval(format!(
            "window.setSplashStatus && window.setSplashStatus({text});"
        ));
    }
}

fn splash_progress(app: &AppHandle, percent: f64) {
    if let Some(window) = app.get_webview_window("splash") {
        let _ = window.eval(format!(
            "window.setSplashProgress && window.setSplashProgress({percent:.1});"
        ));
    }
}

fn begin(app: &AppHandle) -> bool {
    !app.state::<Studio>()
        .checking_updates
        .swap(true, Ordering::AcqRel)
}

fn end(app: &AppHandle) {
    app.state::<Studio>()
        .checking_updates
        .store(false, Ordering::Release);
}

/// Busca actualizaciones sin bloquear la interfaz. Se usa desde el menú y el panel.
pub fn check(app: &AppHandle, manual: bool) {
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        if let Err(error) = check_now(&app, manual, false).await {
            message(&app, error, MessageDialogKind::Warning);
        }
    });
}

/// Aprovecha la pantalla de inicio para comprobar actualizaciones antes de abrir el panel.
pub fn check_at_startup(app: &AppHandle) {
    splash_status(app, "Buscando actualizaciones…");
    if let Err(error) = tauri::async_runtime::block_on(check_now(app, false, true)) {
        splash_status(app, "No se pudo comprobar la actualización");
        splash_progress(app, 100.0);
        eprintln!("No se pudieron comprobar las actualizaciones al iniciar: {error}");
    }
}

pub async fn check_now(app: &AppHandle, manual: bool, startup: bool) -> Result<(), String> {
    if !begin(app) {
        return Ok(());
    }
    let result = check_for_update(app, manual, startup).await;
    end(app);
    result
}

fn update_error(app: &AppHandle, startup: bool, error: String) -> Result<(), String> {
    if startup {
        message(app, error, MessageDialogKind::Warning);
        Ok(())
    } else {
        Err(error)
    }
}

async fn check_for_update(
    app: &AppHandle,
    manual: bool,
    startup: bool,
) -> Result<(), String> {
    if !app.config().plugins.0.contains_key("updater") {
        if manual {
            message(
                app,
                "Esta compilación local no tiene un canal de actualizaciones.",
                MessageDialogKind::Info,
            );
        } else if startup {
            splash_status(app, "Preparando tu espacio de producción");
            splash_progress(app, 100.0);
        }
        return Ok(());
    }
    let studio = app.state::<Studio>();
    let handle = app.clone();
    let updater = app
        .updater_builder()
        .configure_client(|client| client.connect_timeout(Duration::from_secs(10)))
        .on_before_exit(move || {
            drop(
                handle
                    .state::<Studio>()
                    .server
                    .lock()
                    .expect("server lock")
                    .take(),
            );
        })
        .build();
    let update = match updater {
        Ok(updater) => updater.check().await,
        Err(error) => Err(error),
    };
    let update = match update {
        Ok(Some(update)) => update,
        Ok(None) => {
            if manual {
                message(
                    app,
                    "Ya tienes la versión más reciente de Stream Buddy.",
                    MessageDialogKind::Info,
                );
            } else if startup {
                splash_status(app, "Ya tienes la última versión de Stream Buddy");
                splash_progress(app, 100.0);
            }
            return Ok(());
        }
        Err(error) if manual => {
            return Err(format!("No se pudieron buscar actualizaciones.\n\n{error}"));
        }
        Err(error) => {
            if startup {
                splash_status(app, "No se pudo comprobar la actualización");
                splash_progress(app, 100.0);
            }
            return Err(error.to_string());
        }
    };
    if startup {
        splash_status(
            app,
            format!("Stream Buddy {} está disponible", update.version),
        );
        splash_progress(app, 100.0);
    }
    let download = app
        .dialog()
        .message(format!("Stream Buddy {} está disponible.", update.version))
        .title("Actualización disponible")
        .buttons(MessageDialogButtons::OkCancelCustom(
            "Actualizar ahora".into(),
            "Más tarde".into(),
        ))
        .blocking_show();
    if !download {
        return Ok(());
    }
    if startup {
        splash_status(app, "Descargando actualización…");
        splash_progress(app, 0.0);
    }
    let progress_app = app.clone();
    let mut received = 0u64;
    let mut shown_percent = -1i64;
    let bytes = update
        .download(
            |length, total| {
                received = received.saturating_add(length as u64);
                if let Some(total) = total.filter(|total| *total > 0) {
                    let percent = (received.saturating_mul(100) / total).min(100) as i64;
                    if percent != shown_percent {
                        shown_percent = percent;
                        splash_progress(&progress_app, percent as f64);
                    }
                }
            },
            || splash_progress(&progress_app, 100.0),
        )
        .await
        .map_err(|error| {
            format!("No se pudo descargar o verificar la actualización.\n\n{error}")
        });
    let bytes = match bytes {
        Ok(bytes) => bytes,
        Err(error) => return update_error(app, startup, error),
    };
    let install = app
        .dialog()
        .message("El instalador cerrará Stream Buddy. Los overlays volverán a responder cuando se abra de nuevo. Si estás en directo, puedes instalar más tarde.")
        .title("Instalar actualización")
        .buttons(MessageDialogButtons::OkCancelCustom("Instalar".into(), "Más tarde".into()))
        .blocking_show();
    if !install {
        return Ok(());
    }
    if startup {
        splash_status(app, "Instalando actualización…");
        splash_progress(app, 100.0);
    }
    if let Err(error) = update.install(bytes) {
        let mut server = studio.server.lock().expect("server lock");
        if server.is_none() {
            *server = Some(studio.installation.start(None).map_err(|restart_error|
                format!("No se pudo instalar la actualización.\n\n{error}\n\nNo se pudo reiniciar el servidor local.\n\n{restart_error}")
            )?);
        }
        return update_error(
            app,
            startup,
            format!("No se pudo instalar la actualización.\n\n{error}"),
        );
    }
    Ok(())
}
