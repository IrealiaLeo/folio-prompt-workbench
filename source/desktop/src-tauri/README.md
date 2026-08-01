# Folio native shell

This directory owns operating-system integration. Prompt editing and reusable
content business logic belong to the TypeScript application one level above.

## Runtime model

- `orb` is a 60 × 60 transparent, borderless, always-on-top window. It is the
  only visible window at process startup.
- `composer` is created at startup but hidden. Rust commands switch it between
  a resizable quick window and a maximized workspace window.
- Closing `composer` returns to `orb`; only the tray menu or the `quit` command
  terminates the process.
- A second process is rejected by the single-instance plugin and surfaces the
  existing composer.
- The default shortcut is `Ctrl+Shift+Space` on Windows and
  `Command+Shift+Space` on macOS.

Production uses Tauri's embedded `../dist` assets. `devUrl` is used only by
`tauri dev`; release builds do not start or depend on an HTTP server.

## Source map

| Path | Responsibility |
|---|---|
| `src/lib.rs` | Plugin composition, lifecycle hooks, close interception |
| `src/commands.rs` | Stable frontend-to-native window command contract |
| `src/platform.rs` | Windows/macOS shortcut, positioning and window differences |
| `src/database.rs` | SQLite URL and ordered migration registry |
| `src/state.rs` | Small process-only window state; no product data |
| `src/tray.rs` | Native tray/menu-bar menu |
| `migrations/` | Append-only, transactional SQLite schema history |
| `capabilities/main.json` | Least-privilege frontend permissions |
| `tauri.conf.json` | Product identity, windows, CSP, embedded asset build |

## Native command contract

The frontend invokes these commands with `@tauri-apps/api/core`:

- `show_quick()`
- `show_orb()`
- `set_composer_mode(expanded) -> { expanded, pinned }`
- `set_pinned({ pinned }) -> { expanded, pinned }`
- `quit()`

Window dragging and edge-resizing use the Tauri window APIs. Their two explicit
permissions are granted in `capabilities/main.json`; arbitrary filesystem or
shell access is deliberately not granted.

## Local database

The Rust setup creates any required pre-migration backup before the frontend explicitly loads `sqlite:folio.db`.
Migration 1 creates:

- `prompts`
- `reusable_contents`
- `prompt_versions`
- `settings`

The SQL plugin executes migrations in a transaction. Add future schema changes
as new, monotonically numbered files and migration registry entries; never edit
a migration already shipped to users.

The frontend has SQL read/write permission but no general filesystem access.
Import/export goes through explicit native file dialogs.

## Platform boundaries

- `transparent` requires `macOSPrivateApi`, so this configuration targets
  Developer ID + notarized direct distribution rather than the Mac App Store.
- `skipTaskbar` is not supported by macOS; accessory activation policy and the
  menu-bar tray provide the equivalent product behavior.
- Window focus, multi-Space visibility, mixed-DPI placement, global shortcut
  conflicts, signing and notarization require real Windows/macOS validation.
- Window position is deliberately process-only. A fresh launch returns both
  windows to the current primary monitor's lower-right area.

## Validation

From `desktop/`:

```text
pnpm install
pnpm build
pnpm tauri info
pnpm desktop:dev
```

From `desktop/src-tauri/`, with Rust installed:

```text
cargo fmt --check
cargo check
```

Minimum supported Rust is 1.77.2. Public release builds still require platform
code signing: Windows signing on Windows; macOS Developer ID signing and
notarization on macOS.
