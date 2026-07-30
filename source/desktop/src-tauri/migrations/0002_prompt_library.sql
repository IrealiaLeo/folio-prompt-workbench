PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS prompt_folders (
    id TEXT PRIMARY KEY NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS library_prompts (
    id TEXT PRIMARY KEY NOT NULL,
    folder_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    tags TEXT NOT NULL DEFAULT '[]',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (folder_id) REFERENCES prompt_folders(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_library_prompts_folder_updated
    ON library_prompts(folder_id, updated_at DESC);
