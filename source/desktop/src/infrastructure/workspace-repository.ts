import type {
  PromptDocument,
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
  saveReusableBlock(block: ReusableBlock): Promise<void>;
  saveVersion(version: PromptVersion): Promise<void>;
  deleteVersionsBeyond(promptId: string, limit: number): Promise<void>;
  replaceWorkspace(workspace: WorkspaceState): Promise<void>;
}
