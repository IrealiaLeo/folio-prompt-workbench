use tauri::{App, AppHandle, Manager, PhysicalPosition, WebviewWindow};
use tauri_plugin_global_shortcut::{Code, Modifiers, Shortcut};

const SCREEN_MARGIN: i32 = 24;

/// Keep OS-specific accelerator semantics in one place. The UI may display a
/// platform-native label while the business action remains identical.
pub fn default_global_shortcut() -> Shortcut {
    #[cfg(target_os = "macos")]
    let modifiers = Modifiers::SUPER | Modifiers::SHIFT;

    #[cfg(not(target_os = "macos"))]
    let modifiers = Modifiers::CONTROL | Modifiers::SHIFT;

    Shortcut::new(Some(modifiers), Code::Space)
}

/// macOS accessory activation keeps the quick companion out of the Dock.
/// Full-screen mode is workspace maximization, not Apple's separate Space.
pub fn configure_application(app: &mut App) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    app.set_activation_policy(tauri::ActivationPolicy::Accessory);

    #[cfg(not(target_os = "macos"))]
    let _ = app;

    Ok(())
}

pub fn place_initial_windows(app: &AppHandle) -> tauri::Result<()> {
    if let Some(orb) = app.get_webview_window("orb") {
        place_bottom_right(&orb, SCREEN_MARGIN)?;
        // Accessory applications can start without presenting configured
        // windows on macOS. Make the entry point explicit at launch.
        orb.set_always_on_top(true)?;
        raise_orb_above_dock(&orb)?;
        orb.show()?;
    }

    if let Some(composer) = app.get_webview_window("composer") {
        place_bottom_right(&composer, SCREEN_MARGIN + 72)?;
        composer.hide()?;
    }

    Ok(())
}

/// The Dock is above a normal floating window on macOS. Keep only the small
/// orb in the status-window layer so it remains reachable without putting the
/// whole editor above system UI.
pub fn raise_orb_above_dock(window: &WebviewWindow) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    {
        let ns_window = window.ns_window()?;
        if ns_window.is_null() {
            return Err(tauri::Error::AssetNotFound("orb NSWindow".into()));
        }

        // SAFETY: Tauri returns the AppKit NSWindow pointer owned by this
        // WebviewWindow and it remains alive for the duration of this call.
        unsafe {
            let ns_window: &objc2_app_kit::NSWindow = &*ns_window.cast();
            ns_window.setLevel(objc2_app_kit::NSStatusWindowLevel);
        }
    }

    #[cfg(not(target_os = "macos"))]
    let _ = window;

    Ok(())
}

fn place_bottom_right(window: &WebviewWindow, margin: i32) -> tauri::Result<()> {
    let monitor = window
        .current_monitor()?
        .or(window.primary_monitor()?)
        .ok_or_else(|| tauri::Error::AssetNotFound("primary monitor".into()))?;

    let monitor_origin = monitor.position();
    let monitor_size = monitor.size();
    let window_size = window.outer_size()?;
    let x = monitor_origin.x + monitor_size.width.saturating_sub(window_size.width) as i32 - margin;
    let y =
        monitor_origin.y + monitor_size.height.saturating_sub(window_size.height) as i32 - margin;

    log::info!(
        "placing window={} monitor=({},{} {}x{}) outer={}x{} target=({}, {})",
        window.label(),
        monitor_origin.x,
        monitor_origin.y,
        monitor_size.width,
        monitor_size.height,
        window_size.width,
        window_size.height,
        x,
        y
    );

    window.set_position(PhysicalPosition::new(
        x.max(monitor_origin.x),
        y.max(monitor_origin.y),
    ))
}

pub fn prepare_quick_window(window: &WebviewWindow, pinned: bool) -> tauri::Result<()> {
    if window.is_maximized()? {
        window.unmaximize()?;
    }
    set_skip_taskbar(window, true)?;
    window.set_always_on_top(pinned)?;
    Ok(())
}

pub fn prepare_expanded_window(window: &WebviewWindow, pinned: bool) -> tauri::Result<()> {
    // Maximizing respects the usable work area on Windows and avoids creating
    // a separate full-screen Space on macOS.
    set_skip_taskbar(window, false)?;
    window.set_always_on_top(pinned)?;
    window.maximize()?;
    Ok(())
}

// macOS has no taskbar. Its equivalent visibility behavior is provided by the
// accessory activation policy and menu-bar item configured during startup.
fn set_skip_taskbar(window: &WebviewWindow, skip: bool) -> tauri::Result<()> {
    #[cfg(target_os = "macos")]
    {
        let _ = (window, skip);
        Ok(())
    }

    #[cfg(not(target_os = "macos"))]
    window.set_skip_taskbar(skip)
}
