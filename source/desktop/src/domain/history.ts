import type { PromptVersion } from "./models";

export const HISTORY_ACTION_ORDER = ["delete", "restore"] as const;

const HISTORY_TIMESTAMP_PREFIX = /^\d{2}\/\d{2} \d{2}:\d{2} /;

function formatHistoryTimestamp(date: Date): string {
  const parts = new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const values = new Map(parts.map((part) => [part.type, part.value]));
  return `${values.get("month") ?? "00"}/${values.get("day") ?? "00"} ${values.get("hour") ?? "00"}:${values.get("minute") ?? "00"}`;
}

function generatedSequence(version: PromptVersion, title: string): number | null {
  const displayTitle = version.title.trim() || "无标题草稿";
  if (displayTitle !== title || !HISTORY_TIMESTAMP_PREFIX.test(version.label)) {
    return null;
  }
  const withoutTimestamp = version.label.replace(HISTORY_TIMESTAMP_PREFIX, "");
  if (!withoutTimestamp.startsWith(title)) {
    return null;
  }
  const suffix = withoutTimestamp.slice(title.length);
  if (suffix === "") {
    return 0;
  }
  return /^\d+$/.test(suffix) ? Number(suffix) : null;
}

/**
 * Creates the human-readable manual snapshot label.
 *
 * The first snapshot for a normalized title has no number. Subsequent
 * snapshots use 1, 2, ... and deleted numbers are never reused because the
 * next number is derived from the highest existing generated label.
 */
export function createManualVersionLabel(
  date: Date,
  title: string,
  versions: readonly PromptVersion[],
): string {
  const normalizedTitle = title.trim() || "无标题草稿";
  const sequences = versions
    .map((version) => generatedSequence(version, normalizedTitle))
    .filter((sequence): sequence is number => sequence !== null);
  const suffix = sequences.length === 0 ? "" : String(Math.max(...sequences) + 1);
  return `${formatHistoryTimestamp(date)} ${normalizedTitle}${suffix}`;
}

export function historyDisplayTitle(version: PromptVersion): string {
  return version.title.trim() || "无标题草稿";
}

export function restoreSafetyLabel(draft: Pick<PromptVersion, "title">): string {
  return `恢复前 · ${draft.title.trim() || "无标题草稿"}`;
}
