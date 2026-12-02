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
  if (containsRemovedLibraryFields(payload.workspace)) {
    throw new Error("V3 工作区不接受标签或旧复用内容字段。");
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
  return {
    ...value,
    libraryPrompts: Array.isArray(value.libraryPrompts) ? value.libraryPrompts : [],
    folders,
    settings: normalizeSettings(value.settings),
  };
}

function normalizeSettings(value: unknown): WorkspaceState["settings"] {
  if (!isRecord(value)) {
    return {
      collapseAfterCopy: true,
      retainDraftOnClose: true,
      shortcut: "CommandOrControl+Shift+Space",
    };
  }
  return {
    collapseAfterCopy: value.collapseAfterCopy !== false,
    retainDraftOnClose: value.retainDraftOnClose !== false,
    shortcut: typeof value.shortcut === "string" && value.shortcut
      ? value.shortcut
      : "CommandOrControl+Shift+Space",
  };
}

function containsRemovedLibraryFields(value: unknown): boolean {
  if (!isRecord(value)) return false;
  if ("tags" in value || "tag" in value || "category" in value || "reusableBlocks" in value) {
    return true;
  }
  return Array.isArray(value.libraryPrompts)
    && value.libraryPrompts.some((prompt) => containsRemovedLibraryFields(prompt));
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
    && isSettings(value.settings)
    && Array.isArray(value.versions)
    && value.versions.every(isPromptVersion);
}

function isFolder(value: unknown): boolean {
  return isRecord(value) && hasStrings(value, ["id", "name", "createdAt", "updatedAt"]);
}

function isLibraryPrompt(value: unknown): boolean {
  return isRecord(value)
    && hasStrings(value, ["id", "title", "content", "folderId", "createdAt", "updatedAt"]);
}

function isSettings(value: unknown): boolean {
  return isRecord(value)
    && typeof value.collapseAfterCopy === "boolean"
    && typeof value.retainDraftOnClose === "boolean"
    && typeof value.shortcut === "string";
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
