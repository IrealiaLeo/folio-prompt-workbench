use parking_lot::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

#[derive(Debug)]
pub struct ComposerState {
    pub expanded: bool,
    pub pinned: bool,
}

impl Default for ComposerState {
    fn default() -> Self {
        Self {
            expanded: false,
            pinned: true,
        }
    }
}

#[derive(Debug, Default)]
pub struct AppState {
    quitting: AtomicBool,
    pub composer: Mutex<ComposerState>,
    startup_warning: Mutex<Option<String>>,
}

impl AppState {
    pub fn begin_quit(&self) {
        self.quitting.store(true, Ordering::Release);
    }

    pub fn is_quitting(&self) -> bool {
        self.quitting.load(Ordering::Acquire)
    }

    pub fn set_startup_warning(&self, warning: String) {
        *self.startup_warning.lock() = Some(warning);
    }

    pub fn take_startup_warning(&self) -> Option<String> {
        self.startup_warning.lock().take()
    }
}
