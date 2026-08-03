PRAGMA foreign_keys = ON;

-- V3 removes tags from the product model. Rebuild the two affected legacy
-- tables instead of mutating old migrations so upgrades remain append-only.
CREATE TABLE reusable_contents_v6 (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,
    use_count INTEGER NOT NULL DEFAULT 0 CHECK (use_count >= 0),
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    folder_id TEXT REFERENCES prompt_folders(id) ON DELETE SET NULL
);

INSERT INTO reusable_contents_v6
  (id, title, content, use_count, created_at, updated_at, folder_id)
SELECT id, title, content, use_count, created_at, updated_at, folder_id
FROM reusable_contents;

DROP TABLE reusable_contents;
ALTER TABLE reusable_contents_v6 RENAME TO reusable_contents;

CREATE INDEX idx_reusable_contents_updated_at
    ON reusable_contents(updated_at DESC);

CREATE TABLE library_prompts_v6 (
    id TEXT PRIMARY KEY NOT NULL,
    folder_id TEXT NOT NULL,
    title TEXT NOT NULL DEFAULT '',
    content TEXT NOT NULL DEFAULT '',
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    FOREIGN KEY (folder_id) REFERENCES prompt_folders(id) ON DELETE CASCADE
);

INSERT INTO library_prompts_v6
  (id, folder_id, title, content, created_at, updated_at)
SELECT id, folder_id, title, content, created_at, updated_at
FROM library_prompts;

DROP TABLE library_prompts;
ALTER TABLE library_prompts_v6 RENAME TO library_prompts;

CREATE INDEX idx_library_prompts_folder_updated
    ON library_prompts(folder_id, updated_at DESC);
CREATE INDEX idx_library_prompts_updated_at
    ON library_prompts(updated_at DESC);

DROP TABLE IF EXISTS prompt_tags;
