# Folio macOS V3 archive note

Date: 2026-08-01

Branch: `feature/preview-V2✖️Alpha9-fusion`

Tag: `v0.1.0-alpha.3-macos-v3`

## Product changes

- Unified the former Prompt and reusable-content objects into one Prompt library.
- Added searchable library groups, multi-tag filtering, single-level folders, and drag-to-folder assignment.
- Added complete Prompt create, edit, copy, insert, delete, folder selection, and tag selection flows.
- Added tag creation from the leading plus control in the Prompt editor.
- Added folder creation, rename, and guarded deletion. Deleting a folder moves its Prompts to the system inbox.
- Preserved cursor and viewport position when inserting a Prompt, with a temporary insertion highlight.
- Added draft clear confirmation and one-time undo without deleting library content.
- Added manual history creation, preview, restore, and deletion.
- Updated the app icon, settings/history controls, modal spacing, and compact desktop presentation.

## Persistence

- Product data is stored through the repository boundary in SQLite.
- Prompt saves and newly introduced tags commit atomically through native Rust commands.
- Folder deletion and Prompt reassignment commit in one SQLite transaction.
- The schema 5 migration preserves legacy reusable content while migrating it into the unified Prompt library.

## Verification

- TypeScript production build: passed.
- Vitest: 12 files, 81 tests passed.
- Browser DOM interaction test: passed, including all-card drag assignment, tag creation, folder rename, and folder deletion.
- Rust tests: 16 passed, including migration, atomic persistence, restore, settings, backup, and collapse-state coverage.

## Known risk

- The collapse handshake rollback edge cases documented in `KNOWN_ISSUES.md` remain paused under the two-attempt rule. This archive does not claim those cases are resolved.
- This commit remains on the preview feature branch and is not merged into `main`.
