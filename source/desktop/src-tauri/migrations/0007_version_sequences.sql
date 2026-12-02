PRAGMA foreign_keys = ON;

-- The counter is intentionally separate from prompt_versions. Deleting a
-- snapshot must not make its suffix available for reuse.
CREATE TABLE IF NOT EXISTS prompt_version_sequences (
    prompt_id TEXT NOT NULL,
    title_key TEXT NOT NULL,
    next_sequence INTEGER NOT NULL DEFAULT 0 CHECK (next_sequence >= 0),
    PRIMARY KEY (prompt_id, title_key),
    FOREIGN KEY (prompt_id) REFERENCES prompts(id) ON DELETE CASCADE
);
