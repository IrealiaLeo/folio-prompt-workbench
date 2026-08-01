export const APP_VERSION = "0.1.0-alpha.3";
export const SCHEMA_VERSION = 1;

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
  defaultEntry: "draft" | "library";
  shortcut: string;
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
  versions: PromptVersion[];
}

export interface MarkdownSection {
  title: string;
  level: number;
  start: number;
  end: number;
}
