import type {
  PromptDocument,
  LibraryPrompt,
  PromptFolder,
  PromptVersion,
  WorkspaceState,
} from "../domain/models";

/**
 * This interface is the persistence boundary of the product.
 * UI and use cases never need to know whether data lives in SQLite or memory.
 */
export interface WorkspaceRepository {
  initialize(): Promise<void>;
  loadWorkspace(): Promise<WorkspaceState>;
  savePrompt(prompt: PromptDocument): Promise<void>;
  saveLibraryPrompt(prompt: LibraryPrompt): Promise<void>;
  deleteLibraryPrompt(id: string): Promise<void>;
  saveFolder(folder: PromptFolder): Promise<void>;
  deleteFolder(id: string): Promise<void>;
  createVersion(version: PromptVersion): Promise<PromptVersion>;
  renameVersion(id: string, label: string): Promise<void>;
  /** Restore a version, optionally recording a user-requested pre-restore snapshot. */
  restoreVersion(safetySnapshot: PromptVersion | null, restoredPrompt: PromptDocument): Promise<void>;
  deleteVersion(id: string): Promise<void>;
  replaceWorkspace(workspace: WorkspaceState): Promise<void>;
}
