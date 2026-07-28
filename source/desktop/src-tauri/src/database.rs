use tauri_plugin_sql::{Migration, MigrationKind};

pub const DATABASE_URL: &str = "sqlite:folio.db";

/// The SQL plugin executes pending migrations inside a transaction. A failure
/// therefore rolls the whole migration back instead of leaving a partial schema.
pub fn migrations() -> Vec<Migration> {
    vec![Migration {
        version: 1,
        description: "create_local_prompt_workspace",
        sql: include_str!("../migrations/0001_initial.sql"),
        kind: MigrationKind::Up,
    }]
}
