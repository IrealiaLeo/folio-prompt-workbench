use parking_lot::Mutex;
use std::sync::atomic::{AtomicBool, Ordering};

#[derive(Debug)]
pub struct ComposerState {
    pub expanded: bool,
    pub pinned: bool,
}

#[derive(Debug, Default)]
pub struct CollapseHandshake {
    next_request_id: u64,
    pending_request_id: Option<u64>,
}

#[derive(Debug, PartialEq, Eq)]
pub enum CollapseRequestAction {
    Emit(u64),
    Existing(u64),
}

impl CollapseHandshake {
    pub fn request(&mut self) -> CollapseRequestAction {
        if let Some(request_id) = self.pending_request_id {
            return CollapseRequestAction::Existing(request_id);
        }
        self.next_request_id = self.next_request_id.saturating_add(1);
        self.pending_request_id = Some(self.next_request_id);
        CollapseRequestAction::Emit(self.next_request_id)
    }

    pub fn confirm(&mut self, request_id: u64) -> bool {
        if self.pending_request_id != Some(request_id) {
            return false;
        }
        self.pending_request_id = None;
        true
    }

    pub fn reject(&mut self, request_id: u64) -> bool {
        self.confirm(request_id)
    }

    pub fn reopen(&mut self) {
        self.pending_request_id = None;
    }
}

impl Default for ComposerState {
    fn default() -> Self {
        Self {
            expanded: false,
            pinned: false,
        }
    }
}

#[derive(Debug, Default)]
pub struct AppState {
    quitting: AtomicBool,
    pub composer: Mutex<ComposerState>,
    pub collapse: Mutex<CollapseHandshake>,
    startup_warning: Mutex<Option<String>>,
}

#[cfg(test)]
mod tests {
    use super::{CollapseHandshake, CollapseRequestAction};

    #[test]
    fn collapse_requires_confirm_and_deduplicates_requests() {
        let mut handshake = CollapseHandshake::default();
        assert_eq!(handshake.request(), CollapseRequestAction::Emit(1));
        assert_eq!(handshake.request(), CollapseRequestAction::Existing(1));
        assert!(handshake.confirm(1));
        assert!(!handshake.confirm(1));
    }

    #[test]
    fn reopening_invalidates_an_in_flight_confirmation() {
        let mut handshake = CollapseHandshake::default();
        assert_eq!(handshake.request(), CollapseRequestAction::Emit(1));
        handshake.reopen();
        assert!(!handshake.confirm(1));
        assert_eq!(handshake.request(), CollapseRequestAction::Emit(2));
    }

    #[test]
    fn rejection_keeps_the_window_transition_uncommitted() {
        let mut handshake = CollapseHandshake::default();
        assert_eq!(handshake.request(), CollapseRequestAction::Emit(1));
        assert!(handshake.reject(1));
        assert!(!handshake.confirm(1));
    }

    #[test]
    fn native_transition_order_is_request_event_then_confirmed_window_commit() {
        let mut handshake = CollapseHandshake::default();
        let mut effects = Vec::new();
        if let CollapseRequestAction::Emit(request_id) = handshake.request() {
            effects.push(("before-collapse", request_id));
        }
        assert_eq!(effects, vec![("before-collapse", 1)]);
        assert!(!effects.iter().any(|(effect, _)| *effect == "hide-composer"));

        if handshake.confirm(1) {
            effects.push(("hide-composer", 1));
            effects.push(("show-orb", 1));
        }
        assert_eq!(
            effects,
            vec![
                ("before-collapse", 1),
                ("hide-composer", 1),
                ("show-orb", 1),
            ]
        );
    }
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
