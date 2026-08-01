use crate::commands;
use tauri::{
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    App,
};

pub fn install(app: &App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "打开 Folio", true, None::<&str>)?;
    let collapse = MenuItem::with_id(app, "collapse", "显示悬浮球", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出 Folio", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &collapse, &quit])?;

    let icon = app
        .default_window_icon()
        .cloned()
        .ok_or_else(|| tauri::Error::AssetNotFound("default Folio icon".into()))?;
    let builder = TrayIconBuilder::with_id("folio-tray")
        .icon(icon)
        .tooltip("Folio Prompt Composer")
        .menu(&menu)
        .show_menu_on_left_click(true)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "open" => {
                if let Err(error) = commands::show_quick_internal(app) {
                    log::error!("failed to open composer from tray: {error}");
                }
            }
            "collapse" => {
                if let Err(error) = commands::request_collapse_internal(app) {
                    log::error!("failed to request collapse from tray: {error}");
                }
            }
            "quit" => {
                if let Err(error) = commands::request_quit_internal(app) {
                    // Keeping the process alive is safer than silently losing
                    // the final debounced edit when the save handshake fails.
                    log::error!("failed to request a safe quit: {error}");
                }
            }
            _ => {}
        });

    builder.build(app)?;

    Ok(())
}
