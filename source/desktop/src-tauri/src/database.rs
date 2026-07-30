use tauri_plugin_sql::{Migration, MigrationKind};

pub const DATABASE_URL: &str = "sqlite:folio.db";

/// The SQL plugin executes pending migrations inside a transaction. A failure
/// therefore rolls the whole migration back instead of leaving a partial schema.
pub fn migrations() -> Vec<Migration> {
    vec![
        Migration {
            version: 1,
            description: "create_local_prompt_workspace",
            sql: include_str!("../migrations/0001_initial.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 2,
            description: "add_prompt_library",
            sql: include_str!("../migrations/0002_prompt_library.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 3,
            description: "add_prompt_tags",
            sql: include_str!("../migrations/0003_prompt_tags.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 4,
            description: "add_reusable_content_folders",
            sql: include_str!("../migrations/0004_reusable_folders.sql"),
            kind: MigrationKind::Up,
        },
    ]
}
