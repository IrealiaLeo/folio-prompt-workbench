import Database from "@tauri-apps/plugin-sql";
import { SCHEMA_VERSION, type PromptDocument, type PromptVersion, type ReusableBlock, type WorkspaceState } from "../domain/models";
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
      for (const block of seed.reusableBlocks) {
        await this.saveReusableBlock(block);
      }
    }
  }

  async loadWorkspace(): Promise<WorkspaceState> {
    const database = this.requireDatabase();
    const [promptRows, blockRows] = await Promise.all([
      database.select<PromptRow[]>("SELECT * FROM prompts ORDER BY updated_at DESC LIMIT 1"),
      database.select<BlockRow[]>("SELECT * FROM reusable_contents ORDER BY updated_at DESC"),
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

  async saveReusableBlock(block: ReusableBlock): Promise<void> {
    await this.requireDatabase().execute(
      `INSERT INTO reusable_contents (id, title, content, tag, use_count, created_at, updated_at)
       VALUES ($1, $2, $3, $4, 0, $5, $6)
       ON CONFLICT(id) DO UPDATE SET
         title = excluded.title,
         content = excluded.content,
         tag = excluded.tag,
         updated_at = excluded.updated_at`,
      [
        block.id,
        block.title,
        block.content,
        block.category,
        Date.parse(block.createdAt),
        Date.parse(block.updatedAt),
      ],
    );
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
      await database.execute("DELETE FROM reusable_contents");
      await database.execute("DELETE FROM prompts");
      await this.savePrompt(workspace.prompt);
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
}
