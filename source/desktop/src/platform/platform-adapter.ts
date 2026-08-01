import type { ComposerMode } from "../domain/models";

export type WindowEntry = "orb" | "composer";
export interface CollapseRequest { requestId: number }

/**
 * All operating-system behavior goes through this port. Keeping it narrow makes
 * focus/clipboard/window regressions testable without a running desktop shell.
 */
export interface PlatformAdapter {
  getWindowEntry(): Promise<WindowEntry>;
  copyText(text: string): Promise<void>;
  openComposer(): Promise<void>;
  showOrbContextMenu(): Promise<void>;
  requestCollapse(): Promise<number>;
  confirmCollapse(requestId: number): Promise<boolean>;
  rejectCollapse(requestId: number): Promise<void>;
  setComposerMode(mode: ComposerMode): Promise<void>;
  setPinned(pinned: boolean): Promise<void>;
  startWindowDrag(): Promise<void>;
  exportWorkspaceFile(content: string): Promise<string | null>;
  importWorkspaceFile(): Promise<{ content: string; source: string } | null>;
  createSafetyBackup(content: string): Promise<string>;
  takeStartupWarning(): Promise<string | null>;
  onQuitRequested(handler: () => Promise<void>): Promise<() => void>;
  onDefaultOpenRequested(handler: () => void): Promise<() => void>;
  onCollapseRequested(handler: (request: CollapseRequest) => void): Promise<() => void>;
  confirmQuit(): Promise<void>;
}
