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
  saveTag(tag: string): Promise<void>;
  renameTag(currentName: string, nextName: string): Promise<void>;
  deleteTag(tag: string): Promise<void>;
  createVersion(version: PromptVersion): Promise<void>;
  renameVersion(id: string, label: string): Promise<void>;
  restoreVersion(safetySnapshot: PromptVersion, restoredPrompt: PromptDocument): Promise<void>;
  deleteVersion(id: string): Promise<void>;
  replaceWorkspace(workspace: WorkspaceState): Promise<void>;
}
