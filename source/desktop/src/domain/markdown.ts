import type { MarkdownSection } from "./models";

interface OutlineHeading {
  title: string;
  level: number;
  start: number;
}

export interface MarkdownSourceLine {
  text: string;
  start: number;
  inFencedCode: boolean;
  opensFence: boolean;
  closesFence: boolean;
}

export function scanMarkdownLines(markdown: string): MarkdownSourceLine[] {
  const result: MarkdownSourceLine[] = [];
  const lines = markdown.matchAll(/[^\r\n]*(?:\r\n|\n|\r|$)/gu);
  let fence: { marker: "`" | "~"; length: number } | null = null;

  for (const lineMatch of lines) {
    const sourceLine = lineMatch[0];
    if (!sourceLine) break;
    const text = sourceLine.replace(/(?:\r\n|\n|\r)$/u, "");
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(text);
    let opensFence = false;
    let closesFence = false;

    if (fence) {
      closesFence = Boolean(
        fenceMatch
        && fenceMatch[1]?.[0] === fence.marker
        && fenceMatch[1].length >= fence.length
        && !fenceMatch[2]?.trim(),
      );
      result.push({
        text,
        start: lineMatch.index ?? 0,
        inFencedCode: true,
        opensFence,
        closesFence,
      });
      if (closesFence) fence = null;
      continue;
    }

    if (fenceMatch) {
      const marker = fenceMatch[1] ?? "```";
      fence = { marker: marker[0] as "`" | "~", length: marker.length };
      opensFence = true;
    }
    result.push({
      text,
      start: lineMatch.index ?? 0,
      inFencedCode: opensFence,
      opensFence,
      closesFence,
    });
  }
  return result;
}

function extractOutlineHeadings(markdown: string): OutlineHeading[] {
  const headings: OutlineHeading[] = [];
  for (const line of scanMarkdownLines(markdown)) {
    if (line.inFencedCode) continue;
    const heading = /^(#{2,6})[ \t]+(.+?)(?:[ \t]+#+[ \t]*)?$/u.exec(line.text);
    if (heading) {
      headings.push({
        title: heading[2]?.trim() || "未命名章节",
        level: heading[1]?.length ?? 2,
        start: line.start,
      });
    }
  }
  return headings;
}

export function extractSections(markdown: string): MarkdownSection[] {
  const headings = extractOutlineHeadings(markdown);
  return headings.map((heading, index) => {
    const nextPeerOrParent = headings
      .slice(index + 1)
      .find((candidate) => candidate.level <= heading.level);
    return {
      title: heading.title,
      level: heading.level,
      start: heading.start,
      end: nextPeerOrParent?.start ?? markdown.length,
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
