ALTER TABLE reusable_contents ADD COLUMN folder_id TEXT REFERENCES prompt_folders(id) ON DELETE SET NULL;
