export interface DraftText {
  title: string;
  content: string;
}

export interface ClearUndoShortcut {
  ctrlKey: boolean;
  metaKey: boolean;
  shiftKey: boolean;
  key: string;
}

export function isClearUndoShortcut(event: ClearUndoShortcut, undoAvailable: boolean): boolean {
  return undoAvailable
    && (event.ctrlKey || event.metaKey)
    && !event.shiftKey
    && event.key.toLowerCase() === "z";
}

interface ClearDraftUseCase {
  current: DraftText;
  confirmed: boolean;
  undo: DraftClearUndo;
  markDestructiveOperation: () => void;
  apply: (next: DraftText) => void;
}

export function executeClearDraft(input: ClearDraftUseCase): boolean {
  if (!input.confirmed) return false;
  input.markDestructiveOperation();
  input.apply(input.undo.clear(input.current));
  return true;
}

export class DraftClearUndo {
  private snapshot: DraftText | null = null;

  get available(): boolean {
    return this.snapshot !== null;
  }

  clear(current: DraftText): DraftText {
    this.snapshot = { ...current };
    return { title: "", content: "" };
  }

  undo(_current: DraftText): DraftText | null {
    if (!this.snapshot) return null;
    const restored = this.snapshot;
    this.snapshot = null;
    return { ...restored };
  }

  invalidate(): void {
    this.snapshot = null;
  }
}
