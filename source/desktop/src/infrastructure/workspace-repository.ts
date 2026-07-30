import type {
  PromptDocument,
  LibraryPrompt,
  PromptFolder,
  PromptVersion,
  ReusableBlock,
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
  deleteTag(tag: string): Promise<void>;
  saveReusableBlock(block: ReusableBlock): Promise<void>;
  deleteReusableBlock(id: string): Promise<void>;
  saveVersion(version: PromptVersion): Promise<void>;
  deleteVersion(id: string): Promise<void>;
  deleteVersionsBeyond(promptId: string, limit: number): Promise<void>;
  replaceWorkspace(workspace: WorkspaceState): Promise<void>;
}
