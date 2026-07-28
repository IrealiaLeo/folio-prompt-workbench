use crate::commands;
use tauri::{
    image::Image,
    menu::{Menu, MenuItem},
    tray::TrayIconBuilder,
    App,
};

fn fallback_icon() -> Image<'static> {
    const SIDE: u32 = 32;
    let mut rgba = vec![0_u8; (SIDE * SIDE * 4) as usize];

    for y in 0..SIDE {
        for x in 0..SIDE {
            let index = ((y * SIDE + x) * 4) as usize;
            let dx = x as i32 - 15;
            let dy = y as i32 - 15;
            let inside_orb = dx * dx + dy * dy <= 14 * 14;
            let folio_mark = (x == 11 || x == 12) && (9..=22).contains(&y)
                || (11..=21).contains(&x) && (y == 9 || y == 10 || y == 15);

            if inside_orb {
                let value = if folio_mark { 255 } else { 30 };
                rgba[index..index + 3].fill(value);
                rgba[index + 3] = 255;
            }
        }
    }

    Image::new_owned(rgba, SIDE, SIDE)
}

pub fn install(app: &App) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, "open", "打开 Folio", true, None::<&str>)?;
    let collapse = MenuItem::with_id(app, "collapse", "显示悬浮球", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "退出 Folio", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &collapse, &quit])?;

    let builder = TrayIconBuilder::with_id("folio-tray")
        .icon(fallback_icon())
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
                if let Err(error) = commands::show_orb_internal(app) {
                    log::error!("failed to collapse composer from tray: {error}");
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

    #[cfg(target_os = "macos")]
    let builder = builder.icon_as_template(true);

    builder.build(app)?;

    Ok(())
}
