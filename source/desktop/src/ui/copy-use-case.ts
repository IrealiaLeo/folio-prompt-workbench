export type CopySurface = "draft" | "full-library" | "compact-insert";
export type LibraryEntry = "footer" | "shortcut";
export type CopyResult = "copied" | "copy-failed" | "collapse-failed";

interface CopyPlatform {
  copyText(text: string): Promise<void>;
  collapseComposer(): Promise<void>;
}

interface CopyRequest {
  content: string;
  surface: CopySurface;
  collapseDraftAfterCopy: boolean;
  platform: CopyPlatform;
}

export function librarySurfaceForEntry(entry: LibraryEntry): Extract<CopySurface, "full-library" | "compact-insert"> {
  return entry === "footer" ? "full-library" : "compact-insert";
}

export function shouldCollapseAfterCopy(
  surface: CopySurface,
  collapseDraftAfterCopy: boolean,
): boolean {
  if (surface === "full-library") return true;
  if (surface === "compact-insert") return false;
  return collapseDraftAfterCopy;
}

export async function executeCopy(request: CopyRequest): Promise<CopyResult> {
  try {
    // The content is deliberately passed through unchanged. Titles, UI labels,
    // rendered Markdown, and selection decorations are never clipboard input.
    await request.platform.copyText(request.content);
  } catch {
    return "copy-failed";
  }

  if (!shouldCollapseAfterCopy(request.surface, request.collapseDraftAfterCopy)) {
    return "copied";
  }

  try {
    await request.platform.collapseComposer();
    return "copied";
  } catch {
    return "collapse-failed";
  }
}
