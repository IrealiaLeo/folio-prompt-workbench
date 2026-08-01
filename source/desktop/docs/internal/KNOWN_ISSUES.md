# Paused Items

## #13 Settings and collapse handshake

Status: paused after two unsuccessful review cycles on 2026-08-01.

Completed:

- The settings surface contains only three real options: collapse after copy, keep draft after collapse, and default open destination.
- Settings persist in SQLite and explicit Insert / CommandOrControl+K entry points retain fixed behavior.
- Collapse entry points now use a request/confirm token handshake instead of hiding the composer immediately.

Remaining blockers:

- If the user reopens the composer while a clear-on-collapse save is in flight, an expired confirmation can leave the saved draft empty without restoring the previous content.
- A native window operation can partially succeed (composer hidden) before a later operation fails, without rolling the UI back.
- Native window operations currently run while the collapse handshake mutex is held, creating a possible focus-event re-entry risk.

Next continuation should begin with rollback semantics for expired confirmations, transactional/compensating window effects, and moving window operations outside the handshake lock. Do not start a third attempt unless the user explicitly resumes this item.
