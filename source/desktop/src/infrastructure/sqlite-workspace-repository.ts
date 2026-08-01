import Database from "@tauri-apps/plugin-sql";
import { invoke } from "@tauri-apps/api/core";
import { SCHEMA_VERSION, type LibraryPrompt, type PromptDocument, type PromptFolder, type PromptVersion, type WorkspaceState } from "../domain/models";
import { createSeedWorkspace, createVersionLabel } from "../domain/seed";
import type { WorkspaceRepository } from "./workspace-repository";

interface PromptRow {
  id: string;
  title: string;
  content: string;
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
    await invoke("initialize_workspace_atomic", {
      workspace: this.toWorkspaceWrite(createSeedWorkspace()),
    });
  }

  async loadWorkspace(): Promise<WorkspaceState> {
    const database = this.requireDatabase();
    const [promptRows, folderRows, libraryRows, tagRows, settingRows] = await Promise.all([
      database.select<PromptRow[]>("SELECT * FROM prompts ORDER BY updated_at DESC LIMIT 1"),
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
    await invoke("save_library_prompt_atomic", {
      prompt: this.toLibraryPromptWrite(prompt),
    });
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
    await invoke("delete_folder_atomic", { folderId: id });
  }

  async saveTag(tag: string): Promise<void> {
    await this.requireDatabase().execute("INSERT OR IGNORE INTO prompt_tags (name, created_at) VALUES ($1, $2)", [tag, Date.now()]);
  }

  async deleteTag(tag: string): Promise<void> {
    await invoke("delete_tag_atomic", { tag });
  }

  async renameTag(currentName: string, nextName: string): Promise<void> {
    await invoke("rename_tag_atomic", { currentName, nextName });
  }

  async createVersion(version: PromptVersion): Promise<void> {
    await invoke("create_version_atomic", { version: this.toVersionWrite(version) });
  }

  async renameVersion(id: string, label: string): Promise<void> {
    await invoke("rename_version_atomic", { versionId: id, label });
  }

  async restoreVersion(safetySnapshot: PromptVersion, restoredPrompt: PromptDocument): Promise<void> {
    await invoke("restore_version_atomic", {
      safetySnapshot: this.toVersionWrite(safetySnapshot),
      restoredPrompt: {
        id: restoredPrompt.id,
        title: restoredPrompt.title,
        content: restoredPrompt.content,
        updatedAt: Date.parse(restoredPrompt.updatedAt),
      },
    });
  }

  async deleteVersion(id: string): Promise<void> {
    await invoke("delete_version_atomic", { versionId: id });
  }

  async replaceWorkspace(workspace: WorkspaceState): Promise<void> {
    await invoke("replace_workspace_atomic", {
      workspace: this.toWorkspaceWrite(workspace),
    });
  }

  private toLibraryPromptWrite(prompt: LibraryPrompt) {
    return {
      id: prompt.id,
      folderId: prompt.folderId,
      title: prompt.title,
      content: prompt.content,
      tags: prompt.tags,
      createdAt: Date.parse(prompt.createdAt),
      updatedAt: Date.parse(prompt.updatedAt),
    };
  }

  private toWorkspaceWrite(workspace: WorkspaceState) {
    return {
      prompt: {
        id: workspace.prompt.id,
        title: workspace.prompt.title,
        content: workspace.prompt.content,
        updatedAt: Date.parse(workspace.prompt.updatedAt),
      },
      libraryPrompts: workspace.libraryPrompts.map((prompt) => this.toLibraryPromptWrite(prompt)),
      folders: workspace.folders.map((folder) => ({
        id: folder.id,
        name: folder.name,
        createdAt: Date.parse(folder.createdAt),
        updatedAt: Date.parse(folder.updatedAt),
      })),
      tags: workspace.tags,
      versions: workspace.versions.map((version) => ({
        id: version.id,
        promptId: version.promptId,
        label: version.label,
        title: version.title,
        content: version.content,
        createdAt: Date.parse(version.createdAt),
      })),
      settings: workspace.settings,
    };
  }

  private toVersionWrite(version: PromptVersion) {
    return {
      id: version.id,
      promptId: version.promptId,
      label: version.label,
      title: version.title,
      content: version.content,
      createdAt: Date.parse(version.createdAt),
    };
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
      defaultEntry: values.get("defaultEntry") === "library" ? "library" : "draft",
      shortcut: values.get("shortcut") || "CommandOrControl+Shift+Space",
    };
  }

}
