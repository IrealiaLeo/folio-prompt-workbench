PRAGMA foreign_keys = ON;

-- Keep the old table as rollback evidence, but move every legacy reusable item
-- into the single Prompt library used by the product from schema 5 onward.
INSERT OR IGNORE INTO prompt_folders (id, name, created_at, updated_at)
VALUES ('folder-inbox', '未分类', 0, 0);

INSERT OR IGNORE INTO prompt_tags (name, created_at)
SELECT trim(tag), created_at
FROM reusable_contents
WHERE trim(tag) <> '';

CREATE TABLE IF NOT EXISTS legacy_reusable_imports (
  legacy_id TEXT PRIMARY KEY NOT NULL,
  library_prompt_id TEXT UNIQUE NOT NULL
);

INSERT OR IGNORE INTO legacy_reusable_imports (legacy_id, library_prompt_id)
SELECT
  reusable.id,
  CASE
    WHEN EXISTS (
      SELECT 1 FROM library_prompts WHERE id = 'migrated-' || reusable.id
    ) THEN 'migrated-' || reusable.id || '-legacy-' || lower(hex(CAST(reusable.id AS BLOB))) || '-' || reusable.created_at
    ELSE 'migrated-' || reusable.id
  END
FROM reusable_contents AS reusable;

INSERT INTO library_prompts
  (id, folder_id, title, content, tags, created_at, updated_at)
SELECT
  import.library_prompt_id,
  COALESCE(folder.id, 'folder-inbox'),
  reusable.title,
  reusable.content,
  CASE
    WHEN trim(reusable.tag) = '' THEN '[]'
    ELSE json_array(trim(reusable.tag))
  END,
  reusable.created_at,
  reusable.updated_at
FROM reusable_contents AS reusable
JOIN legacy_reusable_imports AS import ON import.legacy_id = reusable.id
LEFT JOIN prompt_folders AS folder ON folder.id = reusable.folder_id
WHERE true
ON CONFLICT(id) DO UPDATE SET
  folder_id = excluded.folder_id,
  title = excluded.title,
  content = excluded.content,
  tags = excluded.tags,
  updated_at = excluded.updated_at;

CREATE INDEX IF NOT EXISTS idx_library_prompts_updated_at
  ON library_prompts(updated_at DESC);
