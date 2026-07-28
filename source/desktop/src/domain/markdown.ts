import type { MarkdownSection } from "./models";

const LEVEL_TWO_HEADING = /^##\s+(.+)$/gm;

export function extractSections(markdown: string): MarkdownSection[] {
  const headings = [...markdown.matchAll(LEVEL_TWO_HEADING)];
  return headings.map((heading, index) => {
    const start = heading.index ?? 0;
    const nextHeading = headings[index + 1];
    return {
      title: heading[1]?.trim() || "未命名章节",
      start,
      end: nextHeading?.index ?? markdown.length,
    };
  });
}

export function makeReusableInsertion(
  blockTitle: string,
  content: string,
  includeHeading = true,
): string {
  if (!includeHeading) {
    return content.trim();
  }
  const cleanTitle = blockTitle.replace(/^#+\s*/, "").trim() || "未命名内容";
  const cleanContent = content
    .trim()
    .replace(
      new RegExp(`^##\\s+${escapeRegExp(cleanTitle)}\\s*(?:\\r?\\n|$)`, "iu"),
      "",
    )
    .trim();
  return `## ${cleanTitle}\n\n${cleanContent}`;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/gu, "\\$&");
}

export function insertAtRange(
  source: string,
  start: number,
  end: number,
  insertion: string,
): { content: string; insertedStart: number; insertedEnd: number } {
  const safeStart = Math.max(0, Math.min(start, source.length));
  const safeEnd = Math.max(safeStart, Math.min(end, source.length));
  const prefix = source.slice(0, safeStart);
  const suffix = source.slice(safeEnd);
  const leadingBreak = prefix.length > 0 && !prefix.endsWith("\n\n") ? "\n\n" : "";
  const trailingBreak = suffix.length > 0 && !suffix.startsWith("\n\n") ? "\n\n" : "";
  const normalized = `${leadingBreak}${insertion.trim()}${trailingBreak}`;

  return {
    content: `${prefix}${normalized}${suffix}`,
    insertedStart: prefix.length + leadingBreak.length,
    insertedEnd: prefix.length + normalized.length - trailingBreak.length,
  };
}

export function suggestedTitle(text: string): string {
  const firstHeading = extractSections(text)[0];
  if (firstHeading) {
    return firstHeading.title.slice(0, 40);
  }

  return text
    .trim()
    .split(/\r?\n/u)
    .find((line) => line.trim().length > 0)
    ?.replace(/^#+\s*/, "")
    .trim()
    .slice(0, 40) || "未命名内容";
}
