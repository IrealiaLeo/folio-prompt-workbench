import type { PromptVersion } from "./models";

export const HISTORY_ACTION_ORDER = ["delete", "restore"] as const;

export function historyDisplayTitle(version: PromptVersion): string {
  return version.title.trim() || "无标题草稿";
}

export function restoreSafetyLabel(draft: Pick<PromptVersion, "title">): string {
  return `恢复前 · ${draft.title.trim() || "无标题草稿"}`;
}
