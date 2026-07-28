import {
  SCHEMA_VERSION,
  type PromptVersion,
  type ReusableBlock,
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
  if (!isWorkspace(payload.workspace)) {
    throw new Error("工作区内容不完整或格式错误。");
  }
  return structuredClone(payload.workspace);
}

function isWorkspace(value: unknown): value is WorkspaceState {
  if (!isRecord(value) || value.schemaVersion !== SCHEMA_VERSION) {
    return false;
  }
  const prompt = value.prompt;
  return isRecord(prompt)
    && hasStrings(prompt, ["id", "title", "content", "updatedAt"])
    && Array.isArray(value.reusableBlocks)
    && value.reusableBlocks.every(isReusableBlock)
    && Array.isArray(value.versions)
    && value.versions.every(isPromptVersion);
}

function isReusableBlock(value: unknown): value is ReusableBlock {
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
