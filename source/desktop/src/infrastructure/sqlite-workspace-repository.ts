import Database from "@tauri-apps/plugin-sql";
import { SCHEMA_VERSION, type LibraryPrompt, type PromptDocument, type PromptFolder, type PromptVersion, type ReusableBlock, type WorkspaceState } from "../domain/models";
import { createSeedWorkspace, createVersionLabel } from "../domain/seed";
import type { WorkspaceRepository } from "./workspace-repository";

interface PromptRow {
  id: string;
  title: string;
  content: string;
  updated_at: number;
}

interface BlockRow {
  id: string;
  title: string;
  tag: string;
  content: string;
  folder_id: string | null;
  created_at: number;
  updated_at: number;
}

interface VersionRow {
  id: string;
  prompt_id: string;
  label: string;
  title: string;
  content: string;
  reason: string;
  created_at: number;
}

interface FolderRow {
  id: string;
  name: string;
  created_at: number;
  updated_at: number;
}

interface LibraryPromptRow {
  id: string;
  folder_id: string;
  title: string;
  content: string;
  tags: string;
  created_at: number;
  updated_at: number;
}

/**
 * SQLite is authoritative in the desktop app. Schema creation and evolution are
 * owned exclusively by Tauri migrations; duplicating DDL here would make app
 * upgrades depend on which layer happened to initialize first.
 */
export class SqliteWorkspaceRepository implements WorkspaceRepository {
  private database: Database | null = null;

  async initialize(): Promise<void> {
    this.database = await Database.load("sqlite:folio.db");

    const prompts = await this.database.select<PromptRow[]>("SELECT * FROM prompts LIMIT 1");
    if (prompts.length === 0) {
      const seed = createSeedWorkspace();
      await this.savePrompt(seed.prompt);
      for (const folder of seed.folders) await this.saveFolder(folder);
      for (const prompt of seed.libraryPrompts) await this.saveLibraryPrompt(prompt);
      for (const tag of seed.tags) await this.saveTag(tag);
      for (const version of seed.versions) await this.saveVersion(version);
      for (const block of seed.reusableBlocks) {
        await this.saveReusableBlock(block);
      }
    } else {
      const libraryRows = await this.database.select<LibraryPromptRow[]>("SELECT * FROM library_prompts LIMIT 1");
      if (libraryRows.length === 0) {
        const seed = createSeedWorkspace();
        for (const folder of seed.folders) await this.saveFolder(folder);
        for (const prompt of seed.libraryPrompts) await this.saveLibraryPrompt(prompt);
        for (const tag of seed.tags) await this.saveTag(tag);
      }
    }
    const folders = await this.database.select<FolderRow[]>("SELECT * FROM prompt_folders LIMIT 1");
    if (folders.length === 0) {
      const now = new Date().toISOString();
      await this.saveFolder({ id: "folder-inbox", name: "未分类", createdAt: now, updatedAt: now });
    }
    await this.seedMissingDemoData();
  }

  private async seedMissingDemoData(): Promise<void> {
    const seed = createSeedWorkspace();
    const database = this.requireDatabase();
    const folderRows = await database.select<{ id: string }[]>("SELECT id FROM prompt_folders");
    const promptRows = await database.select<{ id: string }[]>("SELECT id FROM library_prompts");
    const tagRows = await database.select<{ name: string }[]>("SELECT name FROM prompt_tags");
    const blockRows = await database.select<{ id: string }[]>("SELECT id FROM reusable_contents");
    const versionRows = await database.select<{ id: string }[]>("SELECT id FROM prompt_versions");
    const folders = new Set(folderRows.map((row) => row.id));
    const prompts = new Set(promptRows.map((row) => row.id));
    const tags = new Set(tagRows.map((row) => row.name));
    const blocks = new Set(blockRows.map((row) => row.id));
    const versions = new Set(versionRows.map((row) => row.id));

    for (const folder of seed.folders) if (!folders.has(folder.id)) await this.saveFolder(folder);
    for (const prompt of seed.libraryPrompts) if (!prompts.has(prompt.id)) await this.saveLibraryPrompt(prompt);
    for (const tag of seed.tags) if (!tags.has(tag)) await this.saveTag(tag);
    for (const block of seed.reusableBlocks) if (!blocks.has(block.id)) await this.saveReusableBlock(block);
    for (const version of seed.versions) if (!versions.has(version.id)) await this.saveVersion(version);
  }

  async loadWorkspace(): Promise<WorkspaceState> {
    const database = this.requireDatabase();
    const [promptRows, blockRows, folderRows, libraryRows, tagRows, settingRows] = await Promise.all([
      database.select<PromptRow[]>("SELECT * FROM prompts ORDER BY updated_at DESC LIMIT 1"),
      database.select<BlockRow[]>("SELECT * FROM reusable_contents ORDER BY updated_at DESC"),
      database.select<FolderRow[]>("SELECT * FROM prompt_folders ORDER BY updated_at DESC"),
      database.select<LibraryPromptRow[]>("SELECT * FROM library_prompts ORDER BY updated_at DESC"),
      database.select<{ name: string }[]>("SELECT name FROM prompt_tags ORDER BY name ASC"),
      database.select<{ key: string; value: string }[]>("SELECT key, value FROM settings"),
    ]);
    const prompt = promptRows[0];
    if (!prompt) {
      throw new Error("Folio could not load its primary prompt.");
    }
    const versionRows = await database.select<VersionRow[]>(
      "SELECT * FROM prompt_versions WHERE prompt_id = $1 ORDER BY created_at DESC",
      [prompt.id],
    );

    return {
      schemaVersion: SCHEMA_VERSION,
      prompt: this.toPrompt(prompt),
      libraryPrompts: libraryRows.map((row) => this.toLibraryPrompt(row)),
      folders: folderRows.map((row) => this.toFolder(row)),
      settings: this.readSettings(settingRows),
      tags: tagRows.map((row) => row.name),
      reusableBlocks: blockRows.map((row) => this.toBlock(row)),
      versions: versionRows.map((row) => this.toVersion(row)),
    };
  }

  async savePrompt(prompt: PromptDocument): Promise<void> {
    await this.requireDatabase().execute(
      `INSERT INTO prompts (id, title, content, status, created_at, updated_at)
       VALUES ($1, $2, $3, 'draft', $4, $4)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         content = excluded.content,
         updated_at = excluded.updated_at`,
      [prompt.id, prompt.title, prompt.content, Date.parse(prompt.updatedAt)],
    );
  }

  async saveLibraryPrompt(prompt: LibraryPrompt): Promise<void> {
    const timestamp = Date.parse(prompt.updatedAt);
    await this.requireDatabase().execute(
      `INSERT INTO library_prompts (id, folder_id, title, content, tags, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT(id) DO UPDATE SET
         folder_id = excluded.folder_id,
         title = excluded.title,
         content = excluded.content,
         tags = excluded.tags,
         updated_at = excluded.updated_at`,
      [prompt.id, prompt.folderId, prompt.title, prompt.content, JSON.stringify(prompt.tags), Date.parse(prompt.createdAt), timestamp],
    );
  }

  async deleteLibraryPrompt(id: string): Promise<void> {
    await this.requireDatabase().execute("DELETE FROM library_prompts WHERE id = $1", [id]);
  }

  async saveFolder(folder: PromptFolder): Promise<void> {
    await this.requireDatabase().execute(
      `INSERT INTO prompt_folders (id, name, created_at, updated_at)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, updated_at = excluded.updated_at`,
      [folder.id, folder.name, Date.parse(folder.createdAt), Date.parse(folder.updatedAt)],
    );
  }

  async deleteFolder(id: string): Promise<void> {
    const fallback = await this.requireDatabase().select<FolderRow[]>("SELECT * FROM prompt_folders WHERE name = '未分类' AND id <> $1 LIMIT 1", [id]);
    if (fallback[0]) {
      await this.requireDatabase().execute("UPDATE library_prompts SET folder_id = $1 WHERE folder_id = $2", [fallback[0].id, id]);
    }
    await this.requireDatabase().execute("DELETE FROM prompt_folders WHERE id = $1", [id]);
  }

  async saveTag(tag: string): Promise<void> {
    await this.requireDatabase().execute("INSERT OR IGNORE INTO prompt_tags (name, created_at) VALUES ($1, $2)", [tag, Date.now()]);
  }

  async deleteTag(tag: string): Promise<void> {
    await this.requireDatabase().execute("DELETE FROM prompt_tags WHERE name = $1", [tag]);
  }

  async saveReusableBlock(block: ReusableBlock): Promise<void> {
    await this.requireDatabase().execute(
      `INSERT INTO reusable_contents (id, title, content, tag, folder_id, use_count, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, 0, $6, $7)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         content = excluded.content,
         tag = excluded.tag,
         folder_id = excluded.folder_id,
         updated_at = excluded.updated_at`,
      [
        block.id,
        block.title,
        block.content,
        block.category,
        block.folderId ?? null,
        Date.parse(block.createdAt),
        Date.parse(block.updatedAt),
      ],
    );
  }

  async deleteReusableBlock(id: string): Promise<void> {
    await this.requireDatabase().execute("DELETE FROM reusable_contents WHERE id = $1", [id]);
  }

  async saveVersion(version: PromptVersion): Promise<void> {
    await this.requireDatabase().execute(
      `INSERT INTO prompt_versions (id, prompt_id, label, title, content, reason, created_at)
       VALUES ($1, $2, $3, $4, $5, 'manual', $6)`,
      [
        version.id,
        version.promptId,
        version.label,
        version.title,
        version.content,
        Date.parse(version.createdAt),
      ],
    );
  }

  async deleteVersion(id: string): Promise<void> {
    await this.requireDatabase().execute("DELETE FROM prompt_versions WHERE id = $1", [id]);
  }

  async deleteVersionsBeyond(promptId: string, limit: number): Promise<void> {
    await this.requireDatabase().execute(
      `DELETE FROM prompt_versions
       WHERE id IN (
         SELECT id FROM prompt_versions
         WHERE prompt_id = $1
         ORDER BY created_at DESC
         LIMIT -1 OFFSET $2
       )`,
      [promptId, limit],
    );
  }

  async replaceWorkspace(workspace: WorkspaceState): Promise<void> {
    const database = this.requireDatabase();
    await database.execute("BEGIN IMMEDIATE");
    try {
      await database.execute("DELETE FROM prompt_versions");
      await database.execute("DELETE FROM library_prompts");
      await database.execute("DELETE FROM prompt_folders");
      await database.execute("DELETE FROM prompt_tags");
      await database.execute("DELETE FROM settings");
      await database.execute("DELETE FROM reusable_contents");
      await database.execute("DELETE FROM prompts");
      await this.savePrompt(workspace.prompt);
      for (const folder of workspace.folders) await this.saveFolder(folder);
      for (const prompt of workspace.libraryPrompts) await this.saveLibraryPrompt(prompt);
      for (const tag of workspace.tags) await this.saveTag(tag);
      await this.saveSettings(workspace.settings);
      for (const block of workspace.reusableBlocks) {
        await this.saveReusableBlock(block);
      }
      for (const version of workspace.versions) {
        await this.saveVersion(version);
      }
      await database.execute("COMMIT");
    } catch (error) {
      await database.execute("ROLLBACK");
      throw error;
    }
  }

  private requireDatabase(): Database {
    if (!this.database) {
      throw new Error("Workspace repository has not been initialized.");
    }
    return this.database;
  }

  private toPrompt(row: PromptRow): PromptDocument {
    return {
      id: row.id,
      title: row.title,
      content: row.content,
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private toBlock(row: BlockRow): ReusableBlock {
    return {
      id: row.id,
      title: row.title,
      category: row.tag,
      content: row.content,
      folderId: row.folder_id ?? undefined,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private toVersion(row: VersionRow): PromptVersion {
    const createdAt = new Date(row.created_at);
    return {
      id: row.id,
      promptId: row.prompt_id,
      label: row.label || createVersionLabel(createdAt),
      title: row.title,
      content: row.content,
      createdAt: createdAt.toISOString(),
    };
  }

  private toFolder(row: FolderRow): PromptFolder {
    return {
      id: row.id,
      name: row.name,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private toLibraryPrompt(row: LibraryPromptRow): LibraryPrompt {
    let tags: string[] = [];
    try {
      const parsed: unknown = JSON.parse(row.tags);
      if (Array.isArray(parsed)) tags = parsed.filter((tag): tag is string => typeof tag === "string");
    } catch {
      tags = row.tags ? row.tags.split(",").map((tag) => tag.trim()).filter(Boolean) : [];
    }
    return {
      id: row.id,
      folderId: row.folder_id,
      title: row.title,
      content: row.content,
      tags,
      createdAt: new Date(row.created_at).toISOString(),
      updatedAt: new Date(row.updated_at).toISOString(),
    };
  }

  private readSettings(rows: Array<{ key: string; value: string }>): WorkspaceState["settings"] {
    const values = new Map(rows.map((row) => [row.key, row.value]));
    return {
      collapseAfterCopy: values.get("collapseAfterCopy") !== "false",
      retainDraftOnClose: values.get("retainDraftOnClose") !== "false",
      defaultEntry: values.get("defaultEntry") === "last" ? "last" : "draft",
      shortcut: values.get("shortcut") || "CommandOrControl+Shift+Space",
    };
  }

  private async saveSettings(settings: WorkspaceState["settings"]): Promise<void> {
    const database = this.requireDatabase();
    const now = Date.now();
    for (const [key, value] of Object.entries(settings)) {
      await database.execute(
        `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, $3)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
        [key, String(value), now],
      );
    }
  }
}
