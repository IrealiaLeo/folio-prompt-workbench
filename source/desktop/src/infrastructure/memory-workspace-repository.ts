import { MAX_VERSIONS, type PromptDocument, type PromptVersion, type ReusableBlock, type WorkspaceState } from "../domain/models";
import { createSeedWorkspace } from "../domain/seed";
import type { WorkspaceRepository } from "./workspace-repository";

export class MemoryWorkspaceRepository implements WorkspaceRepository {
  private state: WorkspaceState = createSeedWorkspace();

  async initialize(): Promise<void> {
    return Promise.resolve();
  }

  async loadWorkspace(): Promise<WorkspaceState> {
    return structuredClone(this.state);
  }

  async savePrompt(prompt: PromptDocument): Promise<void> {
    this.state.prompt = structuredClone(prompt);
  }

  async saveReusableBlock(block: ReusableBlock): Promise<void> {
    const index = this.state.reusableBlocks.findIndex((item) => item.id === block.id);
    if (index >= 0) {
      this.state.reusableBlocks[index] = structuredClone(block);
    } else {
      this.state.reusableBlocks.unshift(structuredClone(block));
    }
  }

  async saveVersion(version: PromptVersion): Promise<void> {
    this.state.versions.unshift(structuredClone(version));
    this.state.versions = this.state.versions.slice(0, MAX_VERSIONS);
  }

  async deleteVersionsBeyond(promptId: string, limit: number): Promise<void> {
    const retained = this.state.versions
      .filter((version) => version.promptId === promptId)
      .slice(0, limit);
    const otherPrompts = this.state.versions.filter((version) => version.promptId !== promptId);
    this.state.versions = [...retained, ...otherPrompts];
  }

  async replaceWorkspace(workspace: WorkspaceState): Promise<void> {
    this.state = structuredClone(workspace);
  }
}
