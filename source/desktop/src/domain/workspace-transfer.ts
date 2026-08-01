import {
  SCHEMA_VERSION,
  type PromptVersion,
  type WorkspaceState,
} from "./models";

export interface WorkspaceExport {
  format: "folio-workspace";
  schemaVersion: number;
  exportedAt: string;
  workspace: WorkspaceState;
}

export function serializeWorkspace(workspace: WorkspaceState): string {
  const payload: WorkspaceExport = {
    format: "folio-workspace",
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    workspace,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseWorkspaceExport(source: string): WorkspaceState {
  const payload: unknown = JSON.parse(source);
  if (!isRecord(payload) || payload.format !== "folio-workspace") {
    throw new Error("不是 Folio 工作区文件。");
  }
  if (payload.schemaVersion !== SCHEMA_VERSION) {
    throw new Error(`不支持的数据版本：${String(payload.schemaVersion)}`);
  }
  const workspace = normalizeWorkspace(payload.workspace);
  if (!workspace || !isWorkspace(workspace)) {
    throw new Error("工作区内容不完整或格式错误。");
  }
  return structuredClone(workspace);
}

function normalizeWorkspace(value: unknown): unknown {
  if (!isRecord(value)) return null;
  const folders = Array.isArray(value.folders) ? value.folders : [];
  const fallbackFolderId = folders.find((folder) => isRecord(folder) && folder.name === "未分类")?.id;
  const legacyPrompts = Array.isArray(value.reusableBlocks)
    ? value.reusableBlocks.filter(isLegacyReusableBlock).map((block) => ({
      id: `imported-${block.id}`,
      title: block.title,
      content: block.content,
      folderId: typeof block.folderId === "string" ? block.folderId : fallbackFolderId,
      tags: block.category ? [block.category] : [],
      createdAt: block.createdAt,
      updatedAt: block.updatedAt,
    })).filter((prompt) => typeof prompt.folderId === "string")
    : [];
  return {
    ...value,
    libraryPrompts: [...(Array.isArray(value.libraryPrompts) ? value.libraryPrompts : []), ...legacyPrompts],
    folders,
    tags: Array.isArray(value.tags) ? value.tags : [],
    settings: isRecord(value.settings) ? value.settings : {
      collapseAfterCopy: true,
      retainDraftOnClose: true,
      defaultEntry: "draft",
      shortcut: "CommandOrControl+Shift+Space",
    },
  };
}

function isWorkspace(value: unknown): value is WorkspaceState {
  if (!isRecord(value) || value.schemaVersion !== SCHEMA_VERSION) {
    return false;
  }
  const prompt = value.prompt;
  return isRecord(prompt)
    && hasStrings(prompt, ["id", "title", "content", "updatedAt"])
    && Array.isArray(value.libraryPrompts)
    && value.libraryPrompts.every(isLibraryPrompt)
    && Array.isArray(value.folders)
    && value.folders.every(isFolder)
    && Array.isArray(value.tags)
    && value.tags.every((tag) => typeof tag === "string")
    && isSettings(value.settings)
    && Array.isArray(value.versions)
    && value.versions.every(isPromptVersion);
}

function isFolder(value: unknown): boolean {
  return isRecord(value) && hasStrings(value, ["id", "name", "createdAt", "updatedAt"]);
}

function isLibraryPrompt(value: unknown): boolean {
  return isRecord(value)
    && hasStrings(value, ["id", "title", "content", "folderId", "createdAt", "updatedAt"])
    && Array.isArray(value.tags)
    && value.tags.every((tag) => typeof tag === "string");
}

function isSettings(value: unknown): boolean {
  return isRecord(value)
    && typeof value.collapseAfterCopy === "boolean"
    && typeof value.retainDraftOnClose === "boolean"
    && (value.defaultEntry === "draft" || value.defaultEntry === "library")
    && typeof value.shortcut === "string";
}

function isLegacyReusableBlock(value: unknown): value is Record<string, unknown> & {
  id: string; title: string; category: string; content: string; createdAt: string; updatedAt: string;
} {
  return isRecord(value)
    && hasStrings(value, ["id", "title", "category", "content", "createdAt", "updatedAt"]);
}

function isPromptVersion(value: unknown): value is PromptVersion {
  return isRecord(value)
    && hasStrings(value, ["id", "promptId", "label", "title", "content", "createdAt"]);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function hasStrings(value: Record<string, unknown>, keys: string[]): boolean {
  return keys.every((key) => typeof value[key] === "string");
}
