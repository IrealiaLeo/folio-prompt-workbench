import type { DraftText } from "./draft-clear";
import type { WorkspaceSettings } from "./models";

export type OpenTrigger = "default" | "insert-button" | "shortcut";
export type OpenDestination = "draft" | "full-library" | "compact-insert";

export interface CollapseDraftDecision {
  clear: boolean;
  next: DraftText;
}

interface CollapseDraftSaveHooks {
  applyClear: (next: DraftText) => void;
  save: () => Promise<boolean>;
  restore: () => void;
}

export async function saveDraftForCollapse(
  decision: CollapseDraftDecision,
  hooks: CollapseDraftSaveHooks,
): Promise<boolean> {
  if (decision.clear) hooks.applyClear(decision.next);
  const saved = await hooks.save();
  if (!saved && decision.clear) hooks.restore();
  return saved;
}

export function decideDraftAfterCollapse(
  settings: WorkspaceSettings,
  current: DraftText,
): CollapseDraftDecision {
  const clear = !settings.retainDraftOnClose && Boolean(current.title || current.content);
  return {
    clear,
    next: clear ? { title: "", content: "" } : { ...current },
  };
}

export function destinationForOpen(trigger: "insert-button"): "full-library";
export function destinationForOpen(trigger: "shortcut"): "compact-insert";
export function destinationForOpen(trigger: "default"): "draft";
/** @deprecated Kept as a source-compatible bridge for older callers/imported tests. */
export function destinationForOpen(settings: WorkspaceSettings, trigger: "insert-button"): "full-library";
/** @deprecated Kept as a source-compatible bridge for older callers/imported tests. */
export function destinationForOpen(settings: WorkspaceSettings, trigger: "shortcut"): "compact-insert";
/** @deprecated Kept as a source-compatible bridge for older callers/imported tests. */
export function destinationForOpen(settings: WorkspaceSettings, trigger: "default"): "draft";
export function destinationForOpen(
  settingsOrTrigger: WorkspaceSettings | OpenTrigger,
  legacyTrigger?: OpenTrigger,
): OpenDestination {
  const trigger = typeof settingsOrTrigger === "string" ? settingsOrTrigger : legacyTrigger ?? "default";
  if (trigger === "insert-button") return "full-library";
  if (trigger === "shortcut") return "compact-insert";
  return "draft";
}
