use std::fs::{self, OpenOptions};
use std::path::{Path, PathBuf};

use tauri::{plugin::TauriPlugin, Wry};
use tauri_plugin_log::{Target, TargetKind};

const LOG_FILE_NAME: &str = "Folio.log";
const APP_IDENTIFIER: &str = "app.folio.prompt.v3preview";

pub fn default_log_directory() -> PathBuf {
    if let Some(override_path) = std::env::var_os("FOLIO_LOG_DIR") {
        return PathBuf::from(override_path);
    }

    #[cfg(target_os = "windows")]
    {
        return std::env::var_os("LOCALAPPDATA")
            .or_else(|| std::env::var_os("USERPROFILE"))
            .map(PathBuf::from)
            .unwrap_or_else(std::env::temp_dir)
            .join(APP_IDENTIFIER)
            .join("logs");
    }
    #[cfg(target_os = "macos")]
    {
        return std::env::var_os("HOME")
            .map(PathBuf::from)
            .unwrap_or_else(std::env::temp_dir)
            .join("Library")
            .join("Logs")
            .join(APP_IDENTIFIER);
    }
    #[cfg(not(any(target_os = "windows", target_os = "macos")))]
    {
        return std::env::var_os("XDG_DATA_HOME")
            .map(PathBuf::from)
            .or_else(|| {
                std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share"))
            })
            .unwrap_or_else(std::env::temp_dir)
            .join(APP_IDENTIFIER)
            .join("logs");
    }
}

pub fn probe_log_directory(path: &Path) -> Result<(), String> {
    fs::create_dir_all(path).map_err(|error| format!("create log directory ({})", error.kind()))?;
    let probe = path.join(".folio-write-test");
    let result = OpenOptions::new()
        .create(true)
        .append(true)
        .open(&probe)
        .and_then(|file| file.sync_all());
    let _ = fs::remove_file(&probe);
    result.map_err(|error| format!("append log file ({})", error.kind()))
}

/// Logging is diagnostic infrastructure. A failed file target must degrade to
/// stderr and never prevent the Tauri application from starting.
pub fn plugin() -> TauriPlugin<Wry> {
    let directory = default_log_directory();
    let target = match probe_log_directory(&directory) {
        Ok(()) => Target::new(TargetKind::Folder {
            path: directory,
            file_name: Some(LOG_FILE_NAME.to_owned()),
        }),
        Err(reason) => {
            eprintln!("Folio log file unavailable: target=folder reason={reason}; fallback=stderr");
            Target::new(TargetKind::Stderr)
        }
    };

    tauri_plugin_log::Builder::new()
        .level(log::LevelFilter::Info)
        .targets([target])
        .build()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writable_directory_is_detected_without_reading_prompt_data() {
        let path = std::env::temp_dir().join(format!("folio-log-probe-{}", std::process::id()));
        let _ = fs::remove_dir_all(&path);
        assert!(probe_log_directory(&path).is_ok());
        let _ = fs::remove_dir_all(&path);
    }

    #[test]
    fn a_file_instead_of_directory_selects_the_fallback_path() {
        let path = std::env::temp_dir().join(format!("folio-log-file-{}", std::process::id()));
        let _ = fs::remove_file(&path);
        fs::write(&path, b"not a directory").expect("create probe collision");
        assert!(probe_log_directory(&path).is_err());
        let _ = fs::remove_file(&path);
    }
}
