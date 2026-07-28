import { MemoryWorkspaceRepository } from "./memory-workspace-repository";
import { SqliteWorkspaceRepository } from "./sqlite-workspace-repository";
import type { WorkspaceRepository } from "./workspace-repository";

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriRuntime(): boolean {
  return typeof window.__TAURI_INTERNALS__ !== "undefined";
}

export function createWorkspaceRepository(): WorkspaceRepository {
  return isTauriRuntime()
    ? new SqliteWorkspaceRepository()
    : new MemoryWorkspaceRepository();
}
