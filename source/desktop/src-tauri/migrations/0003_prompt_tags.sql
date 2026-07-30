PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS prompt_tags (
    name TEXT PRIMARY KEY NOT NULL,
    created_at INTEGER NOT NULL
);
