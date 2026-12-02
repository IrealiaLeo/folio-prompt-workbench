use crate::{
    platform,
    state::{AppState, CollapseRequestAction},
};
use serde::Serialize;
use std::{
    fs,
    path::PathBuf,
    time::{SystemTime, UNIX_EPOCH},
};
use tauri::{AppHandle, Emitter, Manager, State};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WindowMode {
    pub expanded: bool,
    pub pinned: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CollapseRequest {
    pub request_id: u64,
}

fn window(app: &AppHandle, label: &str) -> Result<tauri::WebviewWindow, String> {
    app.get_webview_window(label)
        .ok_or_else(|| format!("required window `{label}` is unavailable"))
}

pub fn show_quick_internal(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<AppState>();
    // Keep invalidation and the visible transition atomic with respect to a
    // concurrent confirm, so an obsolete confirm cannot hide a reopened window.
    let mut collapse = state.collapse.lock();
    collapse.reopen();
    let pinned = {
        let mut composer_state = state.composer.lock();
        composer_state.expanded = false;
        composer_state.pinned
    };
    let composer = window(app, "composer")?;
    let orb = window(app, "orb")?;

    platform::prepare_quick_window(&composer, pinned).map_err(|error| error.to_string())?;
    composer.show().map_err(|error| error.to_string())?;
    composer.set_focus().map_err(|error| error.to_string())?;
    orb.hide().map_err(|error| error.to_string())?;
    app.emit_to("composer", "folio://default-open", ())
        .map_err(|error| error.to_string())?;
    Ok(())
}

fn commit_collapse_internal(app: &AppHandle) -> Result<(), String> {
    let state = app.state::<AppState>();
    state.composer.lock().expanded = false;

    let composer = window(app, "composer")?;
    let orb = window(app, "orb")?;
    if composer.is_maximized().map_err(|error| error.to_string())? {
        composer.unmaximize().map_err(|error| error.to_string())?;
    }
    composer.hide().map_err(|error| error.to_string())?;
    platform::raise_orb_above_dock(&orb).map_err(|error| error.to_string())?;
    orb.show().map_err(|error| error.to_string())?;
    Ok(())
}

pub fn request_collapse_internal(app: &AppHandle) -> Result<u64, String> {
    let state = app.state::<AppState>();
    let action = state.collapse.lock().request();
    let request_id = match action {
        CollapseRequestAction::Emit(request_id) => request_id,
        CollapseRequestAction::Existing(request_id) => request_id,
    };
    // Re-emitting an existing request is safe because the frontend deduplicates
    // by request id, and it recovers if an early webview event was not observed.
    app.emit_to(
        "composer",
        "folio://before-collapse",
        CollapseRequest { request_id },
    )
    .map_err(|error| error.to_string())?;
    Ok(request_id)
}

pub fn hide_orb_internal(app: &AppHandle) -> Result<(), String> {
    window(app, "orb")?
        .hide()
        .map_err(|error| error.to_string())
}

pub fn toggle_visibility_internal(app: &AppHandle) -> Result<(), String> {
    let composer = window(app, "composer")?;
    if composer.is_visible().map_err(|error| error.to_string())? {
        request_collapse_internal(app).map(|_| ())
    } else {
        show_quick_internal(app)
    }
}

pub fn request_quit_internal(app: &AppHandle) -> Result<(), String> {
    // The composer webview remains alive while hidden, so it is the only layer
    // that can flush the latest in-memory draft before the process exits.
    window(app, "composer")?;
    app.emit_to("composer", "folio://before-quit", ())
        .map_err(|error| error.to_string())
}

#[tauri::command]
pub fn show_quick(app: AppHandle) -> Result<(), String> {
    show_quick_internal(&app)
}

#[tauri::command]
pub fn request_collapse(app: AppHandle) -> Result<u64, String> {
    request_collapse_internal(&app)
}

#[tauri::command]
pub fn confirm_collapse(
    app: AppHandle,
    state: State<'_, AppState>,
    request_id: u64,
) -> Result<bool, String> {
    // Hold the handshake lock through the window transition. A concurrent
    // show_quick either invalidates first or runs after this commit and wins.
    let mut collapse = state.collapse.lock();
    if !collapse.confirm(request_id) {
        return Ok(false);
    }
    commit_collapse_internal(&app)?;
    Ok(true)
}

#[tauri::command]
pub fn reject_collapse(state: State<'_, AppState>, request_id: u64) -> bool {
    state.collapse.lock().reject(request_id)
}

#[tauri::command]
pub fn hide_orb(app: AppHandle) -> Result<(), String> {
    hide_orb_internal(&app)
}

#[tauri::command]
pub fn request_quit(app: AppHandle) -> Result<(), String> {
    request_quit_internal(&app)
}

#[tauri::command]
pub fn set_composer_mode(
    app: AppHandle,
    state: State<'_, AppState>,
    expanded: bool,
) -> Result<WindowMode, String> {
    let composer = window(&app, "composer")?;
    let pinned = state.composer.lock().pinned;

    if expanded {
        platform::prepare_expanded_window(&composer, pinned).map_err(|error| error.to_string())?;
    } else {
        platform::prepare_quick_window(&composer, pinned).map_err(|error| error.to_string())?;
    }
    composer.show().map_err(|error| error.to_string())?;
    composer.set_focus().map_err(|error| error.to_string())?;
    state.composer.lock().expanded = expanded;

    Ok(WindowMode { expanded, pinned })
}

#[tauri::command]
pub fn set_pinned(
    app: AppHandle,
    state: State<'_, AppState>,
    pinned: bool,
) -> Result<WindowMode, String> {
    let composer = window(&app, "composer")?;
    let expanded = state.composer.lock().expanded;
    composer
        .set_always_on_top(pinned)
        .map_err(|error| error.to_string())?;
    state.composer.lock().pinned = pinned;

    Ok(WindowMode { expanded, pinned })
}

#[tauri::command]
pub fn confirm_quit(app: AppHandle, state: State<'_, AppState>) {
    state.begin_quit();
    app.exit(0);
}

#[tauri::command]
pub fn write_workspace_file(path: PathBuf, content: String) -> Result<(), String> {
    fs::write(path, content).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn read_workspace_file(path: PathBuf) -> Result<String, String> {
    fs::read_to_string(path).map_err(|error| error.to_string())
}

#[tauri::command]
pub fn create_safety_backup(app: AppHandle, content: String) -> Result<String, String> {
    let backup_dir = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?
        .join("backups");
    fs::create_dir_all(&backup_dir).map_err(|error| error.to_string())?;
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_err(|error| error.to_string())?
        .as_millis();
    let path = backup_dir.join(format!("before-import-{timestamp}.json"));
    fs::write(&path, content).map_err(|error| error.to_string())?;
    Ok(path.to_string_lossy().into_owned())
}

#[tauri::command]
pub fn take_startup_warning(state: State<'_, AppState>) -> Option<String> {
    state.take_startup_warning()
}
