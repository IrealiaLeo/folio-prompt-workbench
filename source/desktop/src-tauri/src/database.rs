use sqlx::{sqlite::SqliteConnectOptions, Connection, Executor, SqliteConnection};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use tauri_plugin_sql::{Migration, MigrationKind};

pub const DATABASE_URL: &str = "sqlite:folio.db";

async fn create_consistent_backup(source: &Path, destination: &Path) -> Result<(), String> {
    let options = SqliteConnectOptions::new()
        .filename(source)
        .create_if_missing(false);
    let mut connection = SqliteConnection::connect_with(&options)
        .await
        .map_err(|error| format!("open pre-migration database: {error}"))?;
    let escaped_destination = destination.to_string_lossy().replace('\'', "''");
    connection
        .execute(format!("VACUUM INTO '{escaped_destination}'").as_str())
        .await
        .map_err(|error| format!("create consistent pre-migration backup: {error}"))?;
    connection.close().await.map_err(|error| error.to_string())
}

pub fn backup_before_schema_5(app: &AppHandle) -> Result<Option<PathBuf>, String> {
    let app_data = app
        .path()
        .app_data_dir()
        .map_err(|error| error.to_string())?;
    let source = app_data.join("folio.db");
    if !source.exists() {
        return Ok(None);
    }
    let backup_dir = app_data.join("backups");
    std::fs::create_dir_all(&backup_dir).map_err(|error| error.to_string())?;
    let destination = backup_dir.join("before-schema-5-consistent.db");
    if !destination.exists() {
        tauri::async_runtime::block_on(create_consistent_backup(&source, &destination))?;
    }
    Ok(Some(destination))
}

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
        Migration {
            version: 5,
            description: "unify_prompt_library",
            sql: include_str!("../migrations/0005_unify_prompt_library.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 6,
            description: "remove_prompt_tags",
            sql: include_str!("../migrations/0006_remove_tags.sql"),
            kind: MigrationKind::Up,
        },
        Migration {
            version: 7,
            description: "add_manual_version_sequences",
            sql: include_str!("../migrations/0007_version_sequences.sql"),
            kind: MigrationKind::Up,
        },
    ]
}

#[cfg(test)]
mod tests {
    use super::*;

    #[tokio::test]
    async fn consistent_backup_contains_committed_wal_data() {
        let token = std::process::id();
        let source = std::env::temp_dir().join(format!("folio-backup-source-{token}.db"));
        let destination = std::env::temp_dir().join(format!("folio-backup-destination-{token}.db"));
        let _ = std::fs::remove_file(&source);
        let _ = std::fs::remove_file(&destination);

        let options = SqliteConnectOptions::new()
            .filename(&source)
            .create_if_missing(true);
        let mut writer = SqliteConnection::connect_with(&options)
            .await
            .expect("open source");
        writer
            .execute("PRAGMA journal_mode = WAL")
            .await
            .expect("enable WAL");
        writer
            .execute("CREATE TABLE evidence (value TEXT NOT NULL)")
            .await
            .expect("create table");
        writer
            .execute("INSERT INTO evidence VALUES ('committed')")
            .await
            .expect("insert data");

        create_consistent_backup(&source, &destination)
            .await
            .expect("create backup");
        let backup_options = SqliteConnectOptions::new()
            .filename(&destination)
            .create_if_missing(false);
        let mut backup = SqliteConnection::connect_with(&backup_options)
            .await
            .expect("open backup");
        let value = sqlx::query_scalar::<_, String>("SELECT value FROM evidence")
            .fetch_one(&mut backup)
            .await
            .expect("read backup");
        assert_eq!(value, "committed");

        writer.close().await.expect("close source");
        backup.close().await.expect("close backup");
        let _ = std::fs::remove_file(&source);
        let _ = std::fs::remove_file(source.with_extension("db-wal"));
        let _ = std::fs::remove_file(source.with_extension("db-shm"));
        let _ = std::fs::remove_file(&destination);
    }

    #[tokio::test]
    async fn schema_4_backup_remains_unmigrated_before_source_reaches_schema_5() {
        let token = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let source = std::env::temp_dir().join(format!("folio-schema4-source-{token}.db"));
        let destination = std::env::temp_dir().join(format!("folio-schema4-backup-{token}.db"));
        let options = SqliteConnectOptions::new()
            .filename(&source)
            .create_if_missing(true);
        let mut database = SqliteConnection::connect_with(&options)
            .await
            .expect("open source");
        for sql in [
            include_str!("../migrations/0001_initial.sql"),
            include_str!("../migrations/0002_prompt_library.sql"),
            include_str!("../migrations/0003_prompt_tags.sql"),
            include_str!("../migrations/0004_reusable_folders.sql"),
        ] {
            sqlx::raw_sql(sql)
                .execute(&mut database)
                .await
                .expect("apply schema 4 migration");
        }
        database
            .execute("INSERT INTO reusable_contents (id, title, content, tag, created_at, updated_at) VALUES ('old', '旧内容', '正文', '规范', 1, 2)")
            .await
            .expect("seed schema 4 row");

        create_consistent_backup(&source, &destination)
            .await
            .expect("back up schema 4");
        sqlx::raw_sql(include_str!("../migrations/0005_unify_prompt_library.sql"))
            .execute(&mut database)
            .await
            .expect("migrate source to schema 5");

        let source_schema_5 = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'legacy_reusable_imports'",
        )
        .fetch_one(&mut database)
        .await
        .expect("inspect source schema");
        let migrated_rows = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM library_prompts WHERE id = 'migrated-old'",
        )
        .fetch_one(&mut database)
        .await
        .expect("inspect migrated source data");

        let backup_options = SqliteConnectOptions::new()
            .filename(&destination)
            .create_if_missing(false);
        let mut backup = SqliteConnection::connect_with(&backup_options)
            .await
            .expect("open schema 4 backup");
        let backup_schema_5 = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'legacy_reusable_imports'",
        )
        .fetch_one(&mut backup)
        .await
        .expect("inspect backup schema");
        let legacy_rows = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM reusable_contents")
            .fetch_one(&mut backup)
            .await
            .expect("inspect backup data");

        assert_eq!((source_schema_5, migrated_rows), (1, 1));
        assert_eq!((backup_schema_5, legacy_rows), (0, 1));

        database.close().await.expect("close source");
        backup.close().await.expect("close backup");
        let _ = std::fs::remove_file(&source);
        let _ = std::fs::remove_file(&destination);
    }
}
