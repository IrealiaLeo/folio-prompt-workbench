export const APP_VERSION = "0.1.0-alpha.3";
export const SCHEMA_VERSION = 1;
export const MAX_VERSIONS = 20;

export type ComposerMode = "quick" | "full";

export interface PromptDocument {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
}

export interface PromptFolder {
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryPrompt {
  id: string;
  title: string;
  content: string;
  folderId: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceSettings {
  collapseAfterCopy: boolean;
  retainDraftOnClose: boolean;
  defaultEntry: "draft" | "last";
  shortcut: string;
}

export interface ReusableBlock {
  id: string;
  title: string;
  category: string;
  content: string;
  folderId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface PromptVersion {
  id: string;
  promptId: string;
  label: string;
  title: string;
  content: string;
  createdAt: string;
}

export interface WorkspaceState {
  schemaVersion: number;
  prompt: PromptDocument;
  libraryPrompts: LibraryPrompt[];
  folders: PromptFolder[];
  tags: string[];
  settings: WorkspaceSettings;
  reusableBlocks: ReusableBlock[];
  versions: PromptVersion[];
}

export interface MarkdownSection {
  title: string;
  start: number;
  end: number;
}
