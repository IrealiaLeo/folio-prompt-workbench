# V2 x Alpha9 implementation map

Baseline: `main@v0.1.0-alpha.3-macos-v2`

Working branch: `feature/preview-V2✖️Alpha9-fusion`

## P0 implementation scope

| # | Contract item | Primary implementation | Verification |
|---|---|---|---|
| 1 | One Prompt library and two insertion surfaces | `models.ts`, repositories, `composer-view.ts`, legacy migration | Domain/repository/UI tests; browser and desktop smoke |
| 2 | Working single-level folders and drag assignment | `composer-view.ts`, `styles.css`, repository | Pointer/drag event tests; manual drag matrix |
| 3 | Multi-tag editing and filtering | `composer-view.ts`, repository | OR-filter/search tests and UI smoke |
| 4 | Unified create/edit form | `composer-view.ts`, repository atomic save | Create/edit from every entry |
| 5 | Startup readiness and atomic persistence | loading shell, `workspace_store.rs`, repository | TypeScript build, Rust tests/check, cold-start stress |
| 6 | Append-only safe migration | `0005_unify_prompt_library.sql`, `database.rs`, docs | clean/upgrade/restart/failure migration tests |

## Later contract mapping

| # | Contract item | Planned implementation | Planned verification |
|---|---|---|---|
| 7 | Markdown and outline | `markdown.ts`, `markdown-editor.ts`, outline UI | parser and navigation tests |
| 8 | Draft return and clear | composer draft state and undo flow | interaction tests |
| 9 | Manual draft history | repository, history dialog | create/rename/view/delete/restore tests |
| 10 | Copy and collapse policy | platform adapter and entry context | clipboard behavior matrix |
| 11 | Compact search/list layout | library markup and CSS | viewport screenshots |
| 12 | Icon and brand consistency | SVG/assets/Tauri icons | Retina and transparent-window review |
| 13 | Effective settings only | settings repository and UI | persisted behavior tests |
| 14 | Realistic demo data | `seed.ts` | clean-profile review |
| 15 | Regression automation | Vitest, Rust/sqlite and UI event tests | CI-equivalent local run |
| 16 | macOS real-machine acceptance | Tauri app/package | signed/unsigned Mac matrix |
| 17 | Engineering documentation | docs and changelog | handoff review |

## Constraints

- Existing migrations `0001`-`0004` are immutable; schema changes start at `0005`.
- The legacy `reusable_contents` table is retained only as migration evidence and rollback data. It is not a product object or UI source after migration.
- No merge to `main` is part of this preview.
