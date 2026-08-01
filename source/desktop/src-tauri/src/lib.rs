mod commands;
mod database;
mod platform;
mod state;
mod tray;
mod workspace_store;

use state::AppState;
use tauri::{Manager, WindowEvent};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let shortcut = platform::default_global_shortcut();
    let shortcut_for_handler = shortcut.clone();

    tauri::Builder::default()
        // Keep single-instance first so a second launch can surface the existing
        // composer instead of creating a second SQLite writer.
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Err(error) = commands::show_quick_internal(app) {
                log::error!("failed to surface existing Folio instance: {error}");
            }
        }))
        .plugin(
            tauri_plugin_log::Builder::new()
                .level(log::LevelFilter::Info)
                .build(),
        )
        .plugin(
            tauri_plugin_global_shortcut::Builder::new()
                .with_handler(move |app, received, event| {
                    if received == &shortcut_for_handler && event.state() == ShortcutState::Pressed
                    {
                        if let Err(error) = commands::toggle_visibility_internal(app) {
                            log::error!("global shortcut action failed: {error}");
                        }
                    }
                })
                .build(),
        )
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_os::init())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_sql::Builder::default()
                .add_migrations(database::DATABASE_URL, database::migrations())
                .build(),
        )
        .manage(AppState::default())
        .invoke_handler(tauri::generate_handler![
            commands::show_quick,
            commands::request_collapse,
            commands::confirm_collapse,
            commands::reject_collapse,
            commands::hide_orb,
            commands::request_quit,
            commands::set_composer_mode,
            commands::set_pinned,
            commands::confirm_quit,
            commands::write_workspace_file,
            commands::read_workspace_file,
            commands::create_safety_backup,
            commands::take_startup_warning,
            workspace_store::initialize_workspace_atomic,
            workspace_store::save_library_prompt_atomic,
            workspace_store::create_version_atomic,
            workspace_store::rename_version_atomic,
            workspace_store::delete_version_atomic,
            workspace_store::restore_version_atomic,
            workspace_store::rename_tag_atomic,
            workspace_store::delete_tag_atomic,
            workspace_store::delete_folder_atomic,
            workspace_store::replace_workspace_atomic
        ])
        .setup(move |app| {
            // SQL is not preloaded. This consistent snapshot therefore completes
            // before the webview can call Database.load and execute migrations.
            database::backup_before_schema_5(app.handle())?;
            platform::configure_application(app)?;
            platform::place_initial_windows(app.handle())?;
            tray::install(app)?;
            if let Err(error) = app.global_shortcut().register(shortcut.clone()) {
                // A shortcut can already be owned by another application.
                // Folio should still launch and remain usable through the orb.
                log::warn!("global shortcut registration failed: {error}");
                app.state::<AppState>().set_startup_warning(
                    "全局快捷键注册失败，可能已被其他应用占用；仍可单击悬浮球打开 Folio。"
                        .to_owned(),
                );
            }

            let app_handle = app.handle().clone();
            if let Some(composer) = app.get_webview_window("composer") {
                composer.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        let state = app_handle.state::<AppState>();
                        if !state.is_quitting() {
                            api.prevent_close();
                            if let Err(error) = commands::request_collapse_internal(&app_handle) {
                                log::error!("failed to request collapse on close: {error}");
                            }
                        }
                    }

                    if let WindowEvent::Focused(false) = event {
                        let state = app_handle.state::<AppState>();
                        let should_collapse = !state.composer.lock().pinned && !state.is_quitting();
                        if should_collapse {
                            if let Err(error) = commands::request_collapse_internal(&app_handle) {
                                log::error!("failed to request collapse on focus loss: {error}");
                            }
                        }
                    }
                });
            }

            let app_handle = app.handle().clone();
            if let Some(orb) = app.get_webview_window("orb") {
                orb.on_window_event(move |event| {
                    if let WindowEvent::CloseRequested { api, .. } = event {
                        if !app_handle.state::<AppState>().is_quitting() {
                            // The orb has no close chrome. Guarding CloseRequested
                            // still prevents Alt+F4 from silently killing the app.
                            api.prevent_close();
                        }
                    }
                });
            }

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to run Folio desktop application");
}
