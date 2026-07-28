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

export interface ReusableBlock {
  id: string;
  title: string;
  category: string;
  content: string;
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
  reusableBlocks: ReusableBlock[];
  versions: PromptVersion[];
}

export interface MarkdownSection {
  title: string;
  start: number;
  end: number;
}
