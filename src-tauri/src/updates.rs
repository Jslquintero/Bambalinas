use crate::{Studio, message};
use serde::Serialize;
use std::{
    sync::atomic::Ordering,
    time::{Duration, SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri_plugin_updater::{Update, UpdaterExt};

/// Las comprobaciones automáticas se espacian para no molestar a GitHub ni
/// consumir red mientras la aplicación está abierta.
const AUTO_CHECK_INTERVAL: u64 = 6 * 60 * 60;

/// Información mínima de una actualización lista para mostrarse en el panel.
#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateInfo {
    pub version: String,
    pub current_version: String,
    pub date: Option<i64>,
    pub body: Option<String>,
}

/// Resultado de una comprobación. `checked` distingue una consulta completada
/// de una que se saltó por el throttle o porque ya había otra en curso.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateStatus {
    pub checked: bool,
    pub update: Option<UpdateInfo>,
}

fn now_seconds() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0)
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

fn has_channel(app: &AppHandle) -> bool {
    app.config().plugins.0.contains_key("updater")
}

fn pending(app: &AppHandle) -> Option<UpdateInfo> {
    app.state::<Studio>()
        .pending_update
        .lock()
        .expect("update lock")
        .clone()
}

fn set_pending(app: &AppHandle, update: Option<UpdateInfo>) {
    *app.state::<Studio>()
        .pending_update
        .lock()
        .expect("update lock") = update;
}

fn info(update: &Update) -> UpdateInfo {
    UpdateInfo {
        version: update.version.clone(),
        current_version: update.current_version.clone(),
        date: update.date.as_ref().map(|date| date.unix_timestamp()),
        body: update.body.clone(),
    }
}

/// Envía un evento al panel sin añadir la API oficial de Tauri al frontend.
/// El splash ya usa el mismo patrón (`window.eval` con una función global).
fn emit(app: &AppHandle, event: &str, payload: &impl Serialize) {
    let Some(window) = app.get_webview_window("main") else {
        return;
    };
    let Ok(payload) = serde_json::to_string(payload) else {
        return;
    };
    let Ok(event) = serde_json::to_string(event) else {
        return;
    };
    let _ = window.eval(format!(
        "window.dispatchEvent(new CustomEvent({event}, {{ detail: {payload} }}));"
    ));
}

async fn find_update(app: &AppHandle) -> Result<Option<Update>, String> {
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
        .build()
        .map_err(|error| error.to_string())?;
    updater.check().await.map_err(|error| error.to_string())
}

/// Busca una actualización respetando el intervalo automático.
///
/// `checked` indica si la consulta llegó a ejecutarse. La información
/// encontrada se conserva en `Studio` para que el panel pueda recuperarla
/// aunque haya perdido el evento o el throttle haya saltado la comprobación.
pub async fn check(app: &AppHandle, manual: bool) -> Result<UpdateStatus, String> {
    if !has_channel(app) {
        return if manual {
            Err("Esta compilación local no tiene un canal de actualizaciones.".into())
        } else {
            Ok(UpdateStatus {
                checked: false,
                update: None,
            })
        };
    }
    if app
        .state::<Studio>()
        .installing_update
        .load(Ordering::Acquire)
    {
        return Ok(UpdateStatus {
            checked: false,
            update: pending(app),
        });
    }
    if !manual {
        let last = app
            .state::<Studio>()
            .last_update_check
            .load(Ordering::Acquire);
        if now_seconds().saturating_sub(last) < AUTO_CHECK_INTERVAL {
            return Ok(UpdateStatus {
                checked: false,
                update: pending(app),
            });
        }
    }
    if !begin(app) {
        return Ok(UpdateStatus {
            checked: false,
            update: pending(app),
        });
    }
    let result = find_update(app).await;
    let finished = now_seconds();
    // Un fallo de red no debe bloquear la siguiente comprobación 6 horas:
    // reintenta en unos minutos sin llegar a hacer polling continuo.
    let mark = if result.is_err() {
        finished
            .saturating_sub(AUTO_CHECK_INTERVAL)
            .saturating_add(15 * 60)
    } else {
        finished
    };
    app.state::<Studio>()
        .last_update_check
        .store(mark, Ordering::Release);
    end(app);
    match result {
        Ok(Some(update)) => {
            let update = info(&update);
            set_pending(app, Some(update.clone()));
            Ok(UpdateStatus {
                checked: true,
                update: Some(update),
            })
        }
        Ok(None) => {
            set_pending(app, None);
            Ok(UpdateStatus {
                checked: true,
                update: None,
            })
        }
        Err(error) if manual => Err(format!("No se pudieron buscar actualizaciones.\n\n{error}")),
        Err(_) => Ok(UpdateStatus {
            checked: true,
            update: pending(app),
        }),
    }
}

/// Comprobación manual desde la bandeja del sistema.
pub async fn check_manual(app: &AppHandle) -> Result<(), String> {
    let UpdateStatus { checked, update } = check(app, true).await?;
    if let Some(update) = update {
        emit(app, "stream-buddy:update-available", &update);
    } else if checked {
        message(
            app,
            "Ya tienes la versión más reciente de Stream Buddy.",
            MessageDialogKind::Info,
        );
    }
    Ok(())
}

/// Descarga e instala la actualización disponible.
///
/// Devuelve `false` si ya no hay una versión nueva (por ejemplo, si otra
/// ventana actualizó antes). En Windows la instalación cierra la aplicación.
pub async fn install(app: &AppHandle) -> Result<bool, String> {
    if !has_channel(app) {
        return Err("Esta compilación local no tiene un canal de actualizaciones.".into());
    }
    if app
        .state::<Studio>()
        .installing_update
        .swap(true, Ordering::AcqRel)
    {
        return Err("Ya se está instalando una actualización.".into());
    }
    let result = install_now(app).await;
    app.state::<Studio>()
        .installing_update
        .store(false, Ordering::Release);
    result
}

async fn install_now(app: &AppHandle) -> Result<bool, String> {
    let Some(update) = find_update(app)
        .await
        .map_err(|error| format!("No se pudieron buscar actualizaciones.\n\n{error}"))?
    else {
        set_pending(app, None);
        return Ok(false);
    };
    set_pending(app, Some(info(&update)));
    emit(
        app,
        "stream-buddy:update-progress",
        &serde_json::json!({ "percent": 0 }),
    );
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
                        emit(
                            &progress_app,
                            "stream-buddy:update-progress",
                            &serde_json::json!({ "percent": percent }),
                        );
                    }
                }
            },
            || {
                emit(
                    &progress_app,
                    "stream-buddy:update-progress",
                    &serde_json::json!({ "percent": 100 }),
                );
            },
        )
        .await
        .map_err(|error| {
            format!("No se pudo descargar o verificar la actualización.\n\n{error}")
        })?;
    emit(
        app,
        "stream-buddy:update-progress",
        &serde_json::json!({ "percent": 100 }),
    );
    if let Err(error) = update.install(bytes) {
        let studio = app.state::<Studio>();
        let mut server = studio.server.lock().expect("server lock");
        if server.is_none() {
            *server = Some(studio.installation.start(None).map_err(|restart_error| {
                format!(
                    "No se pudo instalar la actualización.\n\n{error}\n\nNo se pudo reiniciar el servidor local.\n\n{restart_error}"
                )
            })?);
        }
        return Err(format!("No se pudo instalar la actualización.\n\n{error}"));
    }
    Ok(true)
}
