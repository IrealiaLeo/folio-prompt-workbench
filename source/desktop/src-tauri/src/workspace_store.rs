use serde::Deserialize;
use sqlx::{Sqlite, SqlitePool, Transaction};
use tauri::State;
use tauri_plugin_sql::{DbInstances, DbPool};

use crate::database::DATABASE_URL;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PromptWrite {
    id: String,
    title: String,
    content: String,
    updated_at: i64,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryPromptWrite {
    id: String,
    folder_id: String,
    title: String,
    content: String,
    created_at: i64,
    updated_at: i64,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderWrite {
    id: String,
    name: String,
    created_at: i64,
    updated_at: i64,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VersionWrite {
    id: String,
    prompt_id: String,
    label: String,
    title: String,
    content: String,
    created_at: i64,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsWrite {
    collapse_after_copy: bool,
    retain_draft_on_close: bool,
    shortcut: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceWrite {
    prompt: PromptWrite,
    library_prompts: Vec<LibraryPromptWrite>,
    folders: Vec<FolderWrite>,
    versions: Vec<VersionWrite>,
    settings: SettingsWrite,
}

fn persistence_error(action: &str, error: impl std::fmt::Display) -> String {
    log::error!("{action} failed: {error}");
    format!("{action} failed")
}

async fn sqlite_pool(instances: &DbInstances) -> Result<SqlitePool, String> {
    let databases = instances.0.read().await;
    match databases.get(DATABASE_URL) {
        Some(DbPool::Sqlite(pool)) => Ok(pool.clone()),
        _ => Err("Folio database is not ready".to_owned()),
    }
}

async fn write_prompt(
    transaction: &mut Transaction<'_, Sqlite>,
    prompt: &PromptWrite,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO prompts (id, title, content, status, created_at, updated_at) \
         VALUES (?, ?, ?, 'draft', ?, ?) \
         ON CONFLICT(id) DO UPDATE SET title = excluded.title, content = excluded.content, updated_at = excluded.updated_at",
    )
    .bind(&prompt.id)
    .bind(&prompt.title)
    .bind(&prompt.content)
    .bind(prompt.updated_at)
    .bind(prompt.updated_at)
    .execute(&mut **transaction)
    .await?;
    Ok(())
}

async fn write_folder(
    transaction: &mut Transaction<'_, Sqlite>,
    folder: &FolderWrite,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO prompt_folders (id, name, created_at, updated_at) VALUES (?, ?, ?, ?) \
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at",
    )
    .bind(&folder.id)
    .bind(&folder.name)
    .bind(folder.created_at)
    .bind(folder.updated_at)
    .execute(&mut **transaction)
    .await?;
    Ok(())
}

async fn write_library_prompt(
    transaction: &mut Transaction<'_, Sqlite>,
    prompt: &LibraryPromptWrite,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO library_prompts (id, folder_id, title, content, created_at, updated_at) \
         VALUES (?, ?, ?, ?, ?, ?) \
         ON CONFLICT(id) DO UPDATE SET folder_id = excluded.folder_id, title = excluded.title, \
         content = excluded.content, updated_at = excluded.updated_at",
    )
    .bind(&prompt.id)
    .bind(&prompt.folder_id)
    .bind(&prompt.title)
    .bind(&prompt.content)
    .bind(prompt.created_at)
    .bind(prompt.updated_at)
    .execute(&mut **transaction)
    .await?;
    Ok(())
}

async fn write_version(
    transaction: &mut Transaction<'_, Sqlite>,
    version: &VersionWrite,
) -> Result<(), sqlx::Error> {
    sqlx::query(
        "INSERT INTO prompt_versions (id, prompt_id, label, title, content, reason, created_at) \
         VALUES (?, ?, ?, ?, ?, 'manual', ?)",
    )
    .bind(&version.id)
    .bind(&version.prompt_id)
    .bind(&version.label)
    .bind(&version.title)
    .bind(&version.content)
    .bind(version.created_at)
    .execute(&mut **transaction)
    .await?;
    Ok(())
}

async fn write_settings(
    transaction: &mut Transaction<'_, Sqlite>,
    settings: &SettingsWrite,
) -> Result<(), sqlx::Error> {
    let values = [
        (
            "collapseAfterCopy",
            settings.collapse_after_copy.to_string(),
        ),
        (
            "retainDraftOnClose",
            settings.retain_draft_on_close.to_string(),
        ),
        ("shortcut", settings.shortcut.clone()),
    ];
    for (key, value) in values {
        sqlx::query(
            "INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?) \
             ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at",
        )
        .bind(key)
        .bind(value)
        .bind(timestamp_ms())
        .execute(&mut **transaction)
        .await?;
    }
    Ok(())
}

fn timestamp_ms() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_millis() as i64
}

async fn seed_workspace(
    transaction: &mut Transaction<'_, Sqlite>,
    workspace: &WorkspaceWrite,
    include_draft: bool,
) -> Result<(), sqlx::Error> {
    if include_draft {
        write_prompt(transaction, &workspace.prompt).await?;
    }
    for folder in &workspace.folders {
        write_folder(transaction, folder).await?;
    }
    for prompt in &workspace.library_prompts {
        write_library_prompt(transaction, prompt).await?;
    }
    if include_draft {
        for version in &workspace.versions {
            write_version(transaction, version).await?;
        }
        write_settings(transaction, &workspace.settings).await?;
    }
    Ok(())
}

async fn initialize_workspace_in_pool(
    pool: &SqlitePool,
    workspace: &WorkspaceWrite,
) -> Result<(), sqlx::Error> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    let prompt_count = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM prompts")
        .fetch_one(&mut *transaction)
        .await?;
    let library_count = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM library_prompts")
        .fetch_one(&mut *transaction)
        .await?;
    if prompt_count == 0 {
        seed_workspace(&mut transaction, workspace, true).await?;
    } else if library_count == 0 {
        seed_workspace(&mut transaction, workspace, false).await?;
    }
    transaction.commit().await
}

async fn save_library_prompt_in_pool(
    pool: &SqlitePool,
    prompt: &LibraryPromptWrite,
) -> Result<(), sqlx::Error> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    write_library_prompt(&mut transaction, prompt).await?;
    transaction.commit().await
}

fn display_version_title(title: &str) -> String {
    let normalized = title.trim();
    if normalized.is_empty() {
        "未命名草稿".to_owned()
    } else {
        normalized.to_owned()
    }
}

fn is_history_timestamp_prefix(value: &str) -> bool {
    let bytes = value.as_bytes();
    bytes.len() == 11
        && bytes[0].is_ascii_digit()
        && bytes[1].is_ascii_digit()
        && bytes[2] == b'/'
        && bytes[3].is_ascii_digit()
        && bytes[4].is_ascii_digit()
        && bytes[5] == b' '
        && bytes[6].is_ascii_digit()
        && bytes[7].is_ascii_digit()
        && bytes[8] == b':'
        && bytes[9].is_ascii_digit()
        && bytes[10].is_ascii_digit()
}

fn existing_manual_sequence(label: &str, title: &str) -> Option<i64> {
    let display_title = display_version_title(title);
    let marker = format!(" {display_title}");
    let marker_start = label.find(&marker)?;
    if !is_history_timestamp_prefix(&label[..marker_start]) {
        return None;
    }
    let suffix = &label[marker_start + marker.len()..];
    if suffix.is_empty() {
        Some(0)
    } else {
        suffix.parse::<i64>().ok()
    }
}

fn manual_label_base(label: &str, title: &str) -> String {
    let display_title = display_version_title(title);
    let marker = format!(" {display_title}");
    let Some(marker_start) = label.find(&marker) else {
        return label.to_owned();
    };
    let suffix = &label[marker_start + marker.len()..];
    if suffix.is_empty() || suffix.chars().all(|character| character.is_ascii_digit()) {
        label[..marker_start + marker.len()].to_owned()
    } else {
        label.to_owned()
    }
}

async fn allocate_manual_version_label(
    transaction: &mut Transaction<'_, Sqlite>,
    version: &VersionWrite,
) -> Result<String, sqlx::Error> {
    let title_key = version.title.trim().to_owned();
    let current = sqlx::query_scalar::<_, i64>(
        "SELECT next_sequence FROM prompt_version_sequences WHERE prompt_id = ? AND title_key = ?",
    )
    .bind(&version.prompt_id)
    .bind(&title_key)
    .fetch_optional(&mut **transaction)
    .await?;
    let next_sequence = if let Some(next) = current {
        next
    } else {
        let labels = sqlx::query_scalar::<_, String>(
            "SELECT label FROM prompt_versions WHERE prompt_id = ? AND trim(title) = ? AND reason = 'manual'",
        )
        .bind(&version.prompt_id)
        .bind(&title_key)
        .fetch_all(&mut **transaction)
        .await?;
        labels
            .iter()
            .filter_map(|label| existing_manual_sequence(label, &version.title))
            .max()
            .map_or(0, |sequence| sequence + 1)
    };
    sqlx::query(
        "INSERT INTO prompt_version_sequences (prompt_id, title_key, next_sequence) VALUES (?, ?, ?) \
         ON CONFLICT(prompt_id, title_key) DO UPDATE SET next_sequence = excluded.next_sequence",
    )
    .bind(&version.prompt_id)
    .bind(&title_key)
    .bind(next_sequence + 1)
    .execute(&mut **transaction)
    .await?;

    let base = manual_label_base(&version.label, &version.title);
    Ok(if next_sequence == 0 {
        base
    } else {
        format!("{base}{next_sequence}")
    })
}

async fn create_version_in_pool(
    pool: &SqlitePool,
    version: &VersionWrite,
) -> Result<String, sqlx::Error> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    let mut assigned = version.clone();
    assigned.label = allocate_manual_version_label(&mut transaction, &assigned).await?;
    write_version(&mut transaction, &assigned).await?;
    transaction.commit().await.map(|()| assigned.label)
}

async fn rename_version_in_pool(
    pool: &SqlitePool,
    version_id: &str,
    label: &str,
) -> Result<(), sqlx::Error> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    let result = sqlx::query("UPDATE prompt_versions SET label = ? WHERE id = ?")
        .bind(label)
        .bind(version_id)
        .execute(&mut *transaction)
        .await?;
    if result.rows_affected() != 1 {
        return Err(sqlx::Error::RowNotFound);
    }
    transaction.commit().await
}

async fn delete_version_in_pool(pool: &SqlitePool, version_id: &str) -> Result<(), sqlx::Error> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    let result = sqlx::query("DELETE FROM prompt_versions WHERE id = ?")
        .bind(version_id)
        .execute(&mut *transaction)
        .await?;
    if result.rows_affected() != 1 {
        return Err(sqlx::Error::RowNotFound);
    }
    transaction.commit().await
}

async fn restore_version_in_pool(
    pool: &SqlitePool,
    safety_snapshot: Option<&VersionWrite>,
    restored_prompt: &PromptWrite,
) -> Result<(), sqlx::Error> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    if let Some(snapshot) = safety_snapshot {
        write_version(&mut transaction, snapshot).await?;
    }
    let result =
        sqlx::query("UPDATE prompts SET title = ?, content = ?, updated_at = ? WHERE id = ?")
            .bind(&restored_prompt.title)
            .bind(&restored_prompt.content)
            .bind(restored_prompt.updated_at)
            .bind(&restored_prompt.id)
            .execute(&mut *transaction)
            .await?;
    if result.rows_affected() != 1 {
        return Err(sqlx::Error::RowNotFound);
    }
    transaction.commit().await
}

async fn delete_folder_in_pool(pool: &SqlitePool, folder_id: &str) -> Result<(), sqlx::Error> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    sqlx::query(
        "INSERT OR IGNORE INTO prompt_folders (id, name, created_at, updated_at) VALUES ('folder-inbox', '未分类', ?, ?)",
    )
    .bind(timestamp_ms())
    .bind(timestamp_ms())
    .execute(&mut *transaction)
    .await?;
    sqlx::query(
        "UPDATE library_prompts SET folder_id = 'folder-inbox', updated_at = ? WHERE folder_id = ?",
    )
    .bind(timestamp_ms())
    .bind(folder_id)
    .execute(&mut *transaction)
    .await?;
    if folder_id != "folder-inbox" {
        sqlx::query("DELETE FROM prompt_folders WHERE id = ?")
            .bind(folder_id)
            .execute(&mut *transaction)
            .await?;
    }
    transaction.commit().await
}

async fn replace_workspace_in_pool(
    pool: &SqlitePool,
    workspace: &WorkspaceWrite,
) -> Result<(), sqlx::Error> {
    let mut transaction = pool.begin_with("BEGIN IMMEDIATE").await?;
    sqlx::query("DELETE FROM prompt_versions")
        .execute(&mut *transaction)
        .await?;
    sqlx::query("DELETE FROM prompt_version_sequences")
        .execute(&mut *transaction)
        .await?;
    sqlx::query("DELETE FROM library_prompts")
        .execute(&mut *transaction)
        .await?;
    sqlx::query("DELETE FROM prompt_folders")
        .execute(&mut *transaction)
        .await?;
    sqlx::query("DELETE FROM settings")
        .execute(&mut *transaction)
        .await?;
    sqlx::query("DELETE FROM prompts")
        .execute(&mut *transaction)
        .await?;
    seed_workspace(&mut transaction, workspace, true).await?;
    transaction.commit().await
}

#[tauri::command]
pub async fn initialize_workspace_atomic(
    db_instances: State<'_, DbInstances>,
    workspace: WorkspaceWrite,
) -> Result<(), String> {
    let pool = sqlite_pool(&db_instances).await?;
    initialize_workspace_in_pool(&pool, &workspace)
        .await
        .map_err(|error| persistence_error("initialize workspace", error))
}

#[tauri::command]
pub async fn save_library_prompt_atomic(
    db_instances: State<'_, DbInstances>,
    prompt: LibraryPromptWrite,
) -> Result<(), String> {
    let pool = sqlite_pool(&db_instances).await?;
    save_library_prompt_in_pool(&pool, &prompt)
        .await
        .map_err(|error| persistence_error("save library prompt", error))
}

#[tauri::command]
pub async fn create_version_atomic(
    db_instances: State<'_, DbInstances>,
    version: VersionWrite,
) -> Result<String, String> {
    let pool = sqlite_pool(&db_instances).await?;
    create_version_in_pool(&pool, &version)
        .await
        .map_err(|error| persistence_error("create version", error))
}

#[tauri::command]
pub async fn rename_version_atomic(
    db_instances: State<'_, DbInstances>,
    version_id: String,
    label: String,
) -> Result<(), String> {
    let pool = sqlite_pool(&db_instances).await?;
    rename_version_in_pool(&pool, &version_id, &label)
        .await
        .map_err(|error| persistence_error("rename version", error))
}

#[tauri::command]
pub async fn delete_version_atomic(
    db_instances: State<'_, DbInstances>,
    version_id: String,
) -> Result<(), String> {
    let pool = sqlite_pool(&db_instances).await?;
    delete_version_in_pool(&pool, &version_id)
        .await
        .map_err(|error| persistence_error("delete version", error))
}

#[tauri::command]
pub async fn restore_version_atomic(
    db_instances: State<'_, DbInstances>,
    safety_snapshot: Option<VersionWrite>,
    restored_prompt: PromptWrite,
) -> Result<(), String> {
    let pool = sqlite_pool(&db_instances).await?;
    restore_version_in_pool(&pool, safety_snapshot.as_ref(), &restored_prompt)
        .await
        .map_err(|error| persistence_error("restore version", error))
}

#[tauri::command]
pub async fn delete_folder_atomic(
    db_instances: State<'_, DbInstances>,
    folder_id: String,
) -> Result<(), String> {
    let pool = sqlite_pool(&db_instances).await?;
    delete_folder_in_pool(&pool, &folder_id)
        .await
        .map_err(|error| persistence_error("delete folder", error))
}

#[tauri::command]
pub async fn replace_workspace_atomic(
    db_instances: State<'_, DbInstances>,
    workspace: WorkspaceWrite,
) -> Result<(), String> {
    let pool = sqlite_pool(&db_instances).await?;
    replace_workspace_in_pool(&pool, &workspace)
        .await
        .map_err(|error| persistence_error("replace workspace", error))
}

#[cfg(test)]
mod tests {
    use sqlx::sqlite::{SqliteConnectOptions, SqlitePoolOptions};
    use sqlx::Row;

    use super::*;

    async fn test_pool() -> SqlitePool {
        let pool = SqlitePoolOptions::new()
            .max_connections(4)
            .connect("sqlite::memory:?cache=shared")
            .await
            .expect("open test database");
        for sql in [
            include_str!("../migrations/0001_initial.sql"),
            include_str!("../migrations/0002_prompt_library.sql"),
            include_str!("../migrations/0003_prompt_tags.sql"),
            include_str!("../migrations/0004_reusable_folders.sql"),
            include_str!("../migrations/0005_unify_prompt_library.sql"),
            include_str!("../migrations/0006_remove_tags.sql"),
            include_str!("../migrations/0007_version_sequences.sql"),
        ] {
            sqlx::raw_sql(sql)
                .execute(&pool)
                .await
                .expect("apply migration");
        }
        pool
    }

    #[tokio::test]
    async fn v3_schema_has_no_tag_structures_after_cleanup_migration() {
        let pool = test_pool().await;
        let tag_tables = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM sqlite_master WHERE name IN ('prompt_tags', 'prompt_tag_links')",
        )
        .fetch_one(&pool)
        .await
        .expect("inspect removed tag tables");
        let reusable_columns = sqlx::query("PRAGMA table_info(reusable_contents)")
            .fetch_all(&pool)
            .await
            .expect("inspect reusable contents schema");
        let library_columns = sqlx::query("PRAGMA table_info(library_prompts)")
            .fetch_all(&pool)
            .await
            .expect("inspect library prompt schema");

        assert_eq!(tag_tables, 0);
        assert!(!reusable_columns
            .iter()
            .any(|row| row.get::<String, _>(1) == "tag"));
        assert!(!library_columns
            .iter()
            .any(|row| row.get::<String, _>(1) == "tags"));
    }

    #[tokio::test]
    async fn prompt_commit_is_atomic_without_tag_state() {
        let pool = test_pool().await;
        sqlx::query(
            "INSERT INTO prompt_folders (id, name, created_at, updated_at) VALUES ('f', 'F', 1, 1)",
        )
        .execute(&pool)
        .await
        .expect("seed folder");
        let prompt = LibraryPromptWrite {
            id: "p".to_owned(),
            folder_id: "f".to_owned(),
            title: "T".to_owned(),
            content: "C".to_owned(),
            created_at: 1,
            updated_at: 2,
        };
        save_library_prompt_in_pool(&pool, &prompt)
            .await
            .expect("save prompt");
        let prompts = sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM library_prompts")
            .fetch_one(&pool)
            .await
            .expect("count prompts");
        assert_eq!(prompts, 1);
    }

    #[tokio::test]
    async fn prompt_failure_rolls_back_without_tag_state() {
        let pool = test_pool().await;
        let prompt = LibraryPromptWrite {
            id: "broken".to_owned(),
            folder_id: "missing-folder".to_owned(),
            title: "不会保存".to_owned(),
            content: "正文".to_owned(),
            created_at: 1,
            updated_at: 2,
        };
        assert!(save_library_prompt_in_pool(&pool, &prompt).await.is_err());
    }

    #[tokio::test]
    async fn saved_draft_survives_closing_and_reopening_the_sqlite_pool() {
        let token = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let path = std::env::temp_dir().join(format!("folio-draft-restart-{token}.db"));
        let options = SqliteConnectOptions::new()
            .filename(&path)
            .create_if_missing(true);
        let first_pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(options)
            .await
            .expect("open first pool");
        for sql in [
            include_str!("../migrations/0001_initial.sql"),
            include_str!("../migrations/0002_prompt_library.sql"),
            include_str!("../migrations/0003_prompt_tags.sql"),
            include_str!("../migrations/0004_reusable_folders.sql"),
            include_str!("../migrations/0005_unify_prompt_library.sql"),
            include_str!("../migrations/0006_remove_tags.sql"),
            include_str!("../migrations/0007_version_sequences.sql"),
        ] {
            sqlx::raw_sql(sql)
                .execute(&first_pool)
                .await
                .expect("apply migration");
        }
        let draft = PromptWrite {
            id: "draft-restart".to_owned(),
            title: "重启后仍存在的标题".to_owned(),
            content: "## 重启验证\n\n正文保持不变。".to_owned(),
            updated_at: 1,
        };
        let mut transaction = first_pool.begin().await.expect("begin draft save");
        write_prompt(&mut transaction, &draft)
            .await
            .expect("save draft");
        transaction.commit().await.expect("commit draft save");
        first_pool.close().await;

        let reopened_options = SqliteConnectOptions::new()
            .filename(&path)
            .create_if_missing(false);
        let reopened_pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(reopened_options)
            .await
            .expect("reopen database with a new pool");
        let reloaded = sqlx::query_as::<_, (String, String)>(
            "SELECT title, content FROM prompts WHERE id = 'draft-restart'",
        )
        .fetch_one(&reopened_pool)
        .await
        .expect("reload saved draft");
        assert_eq!(reloaded, (draft.title, draft.content));

        reopened_pool.close().await;
        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_file(path.with_extension("db-wal"));
        let _ = std::fs::remove_file(path.with_extension("db-shm"));
    }

    #[tokio::test]
    async fn settings_survive_replacing_workspace_and_reopening_the_sqlite_pool() {
        let token = std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .expect("system clock")
            .as_nanos();
        let path = std::env::temp_dir().join(format!("folio-settings-restart-{token}.db"));
        let first_pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(
                SqliteConnectOptions::new()
                    .filename(&path)
                    .create_if_missing(true),
            )
            .await
            .expect("open first pool");
        for sql in [
            include_str!("../migrations/0001_initial.sql"),
            include_str!("../migrations/0002_prompt_library.sql"),
            include_str!("../migrations/0003_prompt_tags.sql"),
            include_str!("../migrations/0004_reusable_folders.sql"),
            include_str!("../migrations/0005_unify_prompt_library.sql"),
            include_str!("../migrations/0006_remove_tags.sql"),
            include_str!("../migrations/0007_version_sequences.sql"),
        ] {
            sqlx::raw_sql(sql)
                .execute(&first_pool)
                .await
                .expect("apply migration");
        }
        let workspace = WorkspaceWrite {
            prompt: PromptWrite {
                id: "draft".to_owned(),
                title: "设置重启验证".to_owned(),
                content: "正文".to_owned(),
                updated_at: 1,
            },
            library_prompts: vec![],
            folders: vec![],
            versions: vec![],
            settings: SettingsWrite {
                collapse_after_copy: false,
                retain_draft_on_close: false,
                shortcut: "CommandOrControl+Shift+Space".to_owned(),
            },
        };
        replace_workspace_in_pool(&first_pool, &workspace)
            .await
            .expect("persist settings atomically");
        first_pool.close().await;

        let reopened_pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect_with(
                SqliteConnectOptions::new()
                    .filename(&path)
                    .create_if_missing(false),
            )
            .await
            .expect("reopen database with a new pool");
        let persisted = sqlx::query_as::<_, (String, String)>(
            "SELECT key, value FROM settings WHERE key IN \
             ('collapseAfterCopy', 'retainDraftOnClose') ORDER BY key",
        )
        .fetch_all(&reopened_pool)
        .await
        .expect("reload settings");
        assert_eq!(
            persisted,
            vec![
                ("collapseAfterCopy".to_owned(), "false".to_owned()),
                ("retainDraftOnClose".to_owned(), "false".to_owned()),
            ]
        );
        let legacy_default_count = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM settings WHERE key = 'defaultEntry'",
        )
        .fetch_one(&reopened_pool)
        .await
        .expect("inspect removed default entry setting");
        assert_eq!(legacy_default_count, 0);

        reopened_pool.close().await;
        let _ = std::fs::remove_file(&path);
        let _ = std::fs::remove_file(path.with_extension("db-wal"));
        let _ = std::fs::remove_file(path.with_extension("db-shm"));
    }

    #[tokio::test]
    async fn version_restore_commits_snapshot_and_draft_together() {
        let pool = test_pool().await;
        sqlx::query("INSERT INTO prompts (id, title, content, status, created_at, updated_at) VALUES ('draft', '当前', '当前正文', 'draft', 1, 1)")
            .execute(&pool).await.expect("seed draft");
        let safety = VersionWrite {
            id: "safety".to_owned(),
            prompt_id: "draft".to_owned(),
            label: "恢复前".to_owned(),
            title: "当前".to_owned(),
            content: "当前正文".to_owned(),
            created_at: 2,
        };
        let restored = PromptWrite {
            id: "draft".to_owned(),
            title: "旧版".to_owned(),
            content: "旧版正文".to_owned(),
            updated_at: 3,
        };
        restore_version_in_pool(&pool, Some(&safety), &restored)
            .await
            .expect("restore version");
        let saved_title =
            sqlx::query_scalar::<_, String>("SELECT title FROM prompts WHERE id = 'draft'")
                .fetch_one(&pool)
                .await
                .expect("read draft");
        let snapshot_count = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM prompt_versions WHERE id = 'safety'",
        )
        .fetch_one(&pool)
        .await
        .expect("read snapshot");
        assert_eq!((saved_title, snapshot_count), ("旧版".to_owned(), 1));
    }

    #[tokio::test]
    async fn manual_version_rename_and_delete_commit_through_native_transactions() {
        let pool = test_pool().await;
        sqlx::query("INSERT INTO prompts (id, title, content, status, created_at, updated_at) VALUES ('draft', '', '当前正文', 'draft', 1, 1)")
            .execute(&pool).await.expect("seed draft");
        let version = VersionWrite {
            id: "manual".to_owned(),
            prompt_id: "draft".to_owned(),
            label: "初始名称".to_owned(),
            title: "".to_owned(),
            content: "历史正文".to_owned(),
            created_at: 2,
        };
        create_version_in_pool(&pool, &version)
            .await
            .expect("create manual version");
        rename_version_in_pool(&pool, "manual", "调研问题清单 v1")
            .await
            .expect("rename manual version");
        let renamed = sqlx::query_as::<_, (String, String)>(
            "SELECT label, title FROM prompt_versions WHERE id = 'manual'",
        )
        .fetch_one(&pool)
        .await
        .expect("read renamed version");
        assert_eq!(renamed, ("调研问题清单 v1".to_owned(), "".to_owned()));

        delete_version_in_pool(&pool, "manual")
            .await
            .expect("delete manual version");
        let remaining = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM prompt_versions WHERE id = 'manual'",
        )
        .fetch_one(&pool)
        .await
        .expect("count deleted version");
        assert_eq!(remaining, 0);
    }

    #[tokio::test]
    async fn manual_version_sequence_is_atomic_and_never_reuses_deleted_suffixes() {
        let pool = test_pool().await;
        sqlx::query("INSERT INTO prompts (id, title, content, status, created_at, updated_at) VALUES ('draft-sequence', '竞品调研', '正文', 'draft', 1, 1)")
            .execute(&pool)
            .await
            .expect("seed sequence draft");
        let make_version = |id: &str, label: &str, title: &str| VersionWrite {
            id: id.to_owned(),
            prompt_id: "draft-sequence".to_owned(),
            label: label.to_owned(),
            title: title.to_owned(),
            content: "正文".to_owned(),
            created_at: 2,
        };

        let first = create_version_in_pool(
            &pool,
            &make_version("v1", "08/02 00:00 竞品调研", "竞品调研"),
        )
        .await
        .expect("create first version");
        let second = create_version_in_pool(
            &pool,
            &make_version("v2", "08/02 00:01 竞品调研", "竞品调研"),
        )
        .await
        .expect("create second version");
        assert_eq!(first, "08/02 00:00 竞品调研");
        assert_eq!(second, "08/02 00:01 竞品调研1");

        delete_version_in_pool(&pool, "v2")
            .await
            .expect("delete second version");
        let third = create_version_in_pool(
            &pool,
            &make_version("v3", "08/02 00:02 竞品调研", "竞品调研"),
        )
        .await
        .expect("create third version");
        assert_eq!(third, "08/02 00:02 竞品调研2");

        let other_title = create_version_in_pool(
            &pool,
            &make_version("v4", "08/02 00:03 另一标题", "另一标题"),
        )
        .await
        .expect("create other-title version");
        assert_eq!(other_title, "08/02 00:03 另一标题");
    }

    #[tokio::test]
    async fn failed_version_restore_rolls_back_safety_snapshot() {
        let pool = test_pool().await;
        sqlx::query("INSERT INTO prompts (id, title, content, status, created_at, updated_at) VALUES ('draft', '当前', '当前正文', 'draft', 1, 1)")
            .execute(&pool).await.expect("seed draft");
        let safety = VersionWrite {
            id: "safety".to_owned(),
            prompt_id: "draft".to_owned(),
            label: "恢复前".to_owned(),
            title: "当前".to_owned(),
            content: "当前正文".to_owned(),
            created_at: 2,
        };
        let missing = PromptWrite {
            id: "missing".to_owned(),
            title: "旧版".to_owned(),
            content: "旧版正文".to_owned(),
            updated_at: 3,
        };
        assert!(restore_version_in_pool(&pool, Some(&safety), &missing)
            .await
            .is_err());
        let snapshot_count = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM prompt_versions WHERE id = 'safety'",
        )
        .fetch_one(&pool)
        .await
        .expect("count rolled back snapshot");
        assert_eq!(snapshot_count, 0);
    }

    #[tokio::test]
    async fn migration_moves_legacy_content_into_the_prompt_library() {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("open database");
        for sql in [
            include_str!("../migrations/0001_initial.sql"),
            include_str!("../migrations/0002_prompt_library.sql"),
            include_str!("../migrations/0003_prompt_tags.sql"),
            include_str!("../migrations/0004_reusable_folders.sql"),
        ] {
            sqlx::raw_sql(sql)
                .execute(&pool)
                .await
                .expect("apply old migration");
        }
        sqlx::query("INSERT INTO reusable_contents (id, title, content, tag, created_at, updated_at) VALUES ('old', '旧内容', '正文', '规范', 1, 2)")
            .execute(&pool).await.expect("seed legacy row");
        sqlx::raw_sql(include_str!("../migrations/0005_unify_prompt_library.sql"))
            .execute(&pool)
            .await
            .expect("apply migration 5");
        let title = sqlx::query_scalar::<_, String>(
            "SELECT title FROM library_prompts WHERE id = 'migrated-old'",
        )
        .fetch_one(&pool)
        .await
        .expect("read migrated prompt");
        assert_eq!(title, "旧内容");

        sqlx::raw_sql(include_str!("../migrations/0005_unify_prompt_library.sql"))
            .execute(&pool)
            .await
            .expect("migration remains repeatable");
        let count = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM library_prompts WHERE id = 'migrated-old'",
        )
        .fetch_one(&pool)
        .await
        .expect("count migrated prompt");
        assert_eq!(count, 1);
    }

    #[tokio::test]
    async fn migration_preserves_an_existing_migrated_id_collision() {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("open database");
        for sql in [
            include_str!("../migrations/0001_initial.sql"),
            include_str!("../migrations/0002_prompt_library.sql"),
            include_str!("../migrations/0003_prompt_tags.sql"),
            include_str!("../migrations/0004_reusable_folders.sql"),
        ] {
            sqlx::raw_sql(sql)
                .execute(&pool)
                .await
                .expect("apply old migration");
        }
        sqlx::query("INSERT INTO prompt_folders (id, name, created_at, updated_at) VALUES ('folder-inbox', '未分类', 0, 0)")
            .execute(&pool).await.expect("seed folder");
        sqlx::query("INSERT INTO library_prompts (id, folder_id, title, content, tags, created_at, updated_at) VALUES ('migrated-old', 'folder-inbox', '现有 Prompt', '不得覆盖', '[]', 1, 1)")
            .execute(&pool).await.expect("seed colliding prompt");
        sqlx::query("INSERT INTO reusable_contents (id, title, content, tag, created_at, updated_at) VALUES ('old', '旧复用内容', '迁移正文', '规范', 1, 2)")
            .execute(&pool).await.expect("seed legacy row");
        sqlx::raw_sql(include_str!("../migrations/0005_unify_prompt_library.sql"))
            .execute(&pool)
            .await
            .expect("apply migration 5");

        let existing = sqlx::query_scalar::<_, String>(
            "SELECT content FROM library_prompts WHERE id = 'migrated-old'",
        )
        .fetch_one(&pool)
        .await
        .expect("read existing prompt");
        let migrated_count = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM library_prompts WHERE title = '旧复用内容'",
        )
        .fetch_one(&pool)
        .await
        .expect("count migrated prompt");
        assert_eq!(existing, "不得覆盖");
        assert_eq!(migrated_count, 1);
    }

    #[tokio::test]
    async fn failed_schema_5_migration_rolls_back_its_partial_changes() {
        let pool = SqlitePoolOptions::new()
            .max_connections(1)
            .connect("sqlite::memory:")
            .await
            .expect("open database");
        for sql in [
            include_str!("../migrations/0001_initial.sql"),
            include_str!("../migrations/0002_prompt_library.sql"),
            include_str!("../migrations/0003_prompt_tags.sql"),
            include_str!("../migrations/0004_reusable_folders.sql"),
        ] {
            sqlx::raw_sql(sql)
                .execute(&pool)
                .await
                .expect("apply schema 4 migration");
        }
        sqlx::query("INSERT INTO reusable_contents (id, title, content, tag, created_at, updated_at) VALUES ('old', '旧内容', '正文', '规范', 1, 2)")
            .execute(&pool).await.expect("seed legacy row");
        sqlx::raw_sql(
            "CREATE TRIGGER fail_schema_5 BEFORE INSERT ON library_prompts \
             WHEN NEW.id LIKE 'migrated-%' BEGIN SELECT RAISE(ABORT, 'forced schema 5 failure'); END;",
        )
        .execute(&pool)
        .await
        .expect("install migration failure trigger");
        let mut transaction = pool
            .begin_with("BEGIN IMMEDIATE")
            .await
            .expect("begin migration");
        let failure = sqlx::raw_sql(include_str!("../migrations/0005_unify_prompt_library.sql"))
            .execute(&mut *transaction)
            .await;
        assert!(failure.is_err());
        transaction.rollback().await.expect("rollback migration");
        let folder_count = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM prompt_folders WHERE id = 'folder-inbox'",
        )
        .fetch_one(&pool)
        .await
        .expect("count rolled back folder");
        let tag_count =
            sqlx::query_scalar::<_, i64>("SELECT COUNT(*) FROM prompt_tags WHERE name = '规范'")
                .fetch_one(&pool)
                .await
                .expect("count rolled back tag");
        let mapping_table_count = sqlx::query_scalar::<_, i64>(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name = 'legacy_reusable_imports'",
        )
        .fetch_one(&pool)
        .await
        .expect("inspect rolled back schema");
        assert_eq!((folder_count, tag_count, mapping_table_count), (0, 0, 0));
    }
}
