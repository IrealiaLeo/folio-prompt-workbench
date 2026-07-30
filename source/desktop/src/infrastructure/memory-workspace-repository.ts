import { MAX_VERSIONS, type LibraryPrompt, type PromptDocument, type PromptFolder, type PromptVersion, type ReusableBlock, type WorkspaceState } from "../domain/models";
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

  async saveLibraryPrompt(prompt: LibraryPrompt): Promise<void> {
    const index = this.state.libraryPrompts.findIndex((item) => item.id === prompt.id);
    if (index >= 0) this.state.libraryPrompts[index] = structuredClone(prompt);
    else this.state.libraryPrompts.unshift(structuredClone(prompt));
  }

  async deleteLibraryPrompt(id: string): Promise<void> {
    this.state.libraryPrompts = this.state.libraryPrompts.filter((prompt) => prompt.id !== id);
  }

  async saveFolder(folder: PromptFolder): Promise<void> {
    const index = this.state.folders.findIndex((item) => item.id === folder.id);
    if (index >= 0) this.state.folders[index] = structuredClone(folder);
    else this.state.folders.unshift(structuredClone(folder));
  }

  async deleteFolder(id: string): Promise<void> {
    this.state.folders = this.state.folders.filter((folder) => folder.id !== id);
    const fallback = this.state.folders.find((folder) => folder.name === "未分类");
    if (fallback) {
      this.state.libraryPrompts = this.state.libraryPrompts.map((prompt) => prompt.folderId === id ? { ...prompt, folderId: fallback.id } : prompt);
    }
  }

  async saveTag(tag: string): Promise<void> {
    if (tag && !this.state.tags.includes(tag)) this.state.tags.push(tag);
  }

  async deleteTag(tag: string): Promise<void> {
    this.state.tags = this.state.tags.filter((item) => item !== tag);
    this.state.libraryPrompts = this.state.libraryPrompts.map((prompt) => ({ ...prompt, tags: prompt.tags.filter((item) => item !== tag) }));
  }

  async saveReusableBlock(block: ReusableBlock): Promise<void> {
    const index = this.state.reusableBlocks.findIndex((item) => item.id === block.id);
    if (index >= 0) {
      this.state.reusableBlocks[index] = structuredClone(block);
    } else {
      this.state.reusableBlocks.unshift(structuredClone(block));
    }
  }

  async deleteReusableBlock(id: string): Promise<void> {
    this.state.reusableBlocks = this.state.reusableBlocks.filter((block) => block.id !== id);
  }

  async saveVersion(version: PromptVersion): Promise<void> {
    this.state.versions.unshift(structuredClone(version));
    this.state.versions = this.state.versions.slice(0, MAX_VERSIONS);
  }

  async deleteVersion(id: string): Promise<void> {
    this.state.versions = this.state.versions.filter((version) => version.id !== id);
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
