import { type LibraryPrompt, type PromptDocument, type PromptFolder, type PromptVersion, type WorkspaceState } from "../domain/models";
import { createManualVersionLabel } from "../domain/history";
import { createSeedWorkspace } from "../domain/seed";
import type { WorkspaceRepository } from "./workspace-repository";

const GENERATED_HISTORY_LABEL = /^\d{2}\/\d{2} \d{2}:\d{2} /;

export class MemoryWorkspaceRepository implements WorkspaceRepository {
  private state: WorkspaceState = createSeedWorkspace();
  private readonly nextManualSequence = new Map<string, number>();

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
    const fallback = this.state.folders.find((folder) => folder.id === "folder-inbox");
    if (fallback) {
      this.state.libraryPrompts = this.state.libraryPrompts.map((prompt) => prompt.folderId === id ? { ...prompt, folderId: fallback.id } : prompt);
    }
  }

  async createVersion(version: PromptVersion): Promise<PromptVersion> {
    let saved = structuredClone(version);
    if (GENERATED_HISTORY_LABEL.test(version.label)) {
      const key = `${version.promptId}\u0000${version.title.trim()}`;
      const displayTitle = version.title.trim() || "无标题草稿";
      const timestampPrefix = version.label.match(GENERATED_HISTORY_LABEL)?.[0] ?? "";
      const currentNext = this.nextManualSequence.get(key);
      const synthetic = currentNext === undefined || currentNext === 0
        ? []
        : [{
            ...version,
            id: `synthetic-${key}`,
            label: `${timestampPrefix}${displayTitle}${currentNext - 1}`,
          }];
      const assignedLabel = createManualVersionLabel(new Date(version.createdAt), version.title, [
        ...this.state.versions,
        ...synthetic,
      ]);
      saved = { ...saved, label: assignedLabel };
      const assignedTimestampPrefix = assignedLabel.match(GENERATED_HISTORY_LABEL)?.[0] ?? "";
      const suffixText = assignedLabel.slice(assignedTimestampPrefix.length + displayTitle.length);
      const suffix = suffixText === "" ? 0 : Number(suffixText) || 0;
      this.nextManualSequence.set(key, Math.max(currentNext ?? 0, suffix + 1));
    }
    this.state.versions.unshift(saved);
    return structuredClone(saved);
  }

  async renameVersion(id: string, label: string): Promise<void> {
    const version = this.state.versions.find((item) => item.id === id);
    if (!version) throw new Error("History version does not exist.");
    version.label = label;
  }

  async restoreVersion(safetySnapshot: PromptVersion | null, restoredPrompt: PromptDocument): Promise<void> {
    if (safetySnapshot) this.state.versions.unshift(structuredClone(safetySnapshot));
    this.state.prompt = structuredClone(restoredPrompt);
  }

  async deleteVersion(id: string): Promise<void> {
    this.state.versions = this.state.versions.filter((version) => version.id !== id);
  }

  async replaceWorkspace(workspace: WorkspaceState): Promise<void> {
    this.nextManualSequence.clear();
    this.state = structuredClone(workspace);
  }
}
