import { describe, expect, it, vi } from "vitest";
import {
  executeCopy,
  librarySurfaceForEntry,
  shouldCollapseAfterCopy,
  type CopySurface,
} from "../src/ui/copy-use-case";

function createPlatformMock(options: { copyFails?: boolean; collapseFails?: boolean } = {}) {
  return {
    copyText: options.copyFails
      ? vi.fn(async () => { throw new Error("clipboard unavailable"); })
      : vi.fn(async () => undefined),
    collapseComposer: options.collapseFails
      ? vi.fn(async () => { throw new Error("window unavailable"); })
      : vi.fn(async () => undefined),
  };
}

describe("copy surface behavior", () => {
  it("uses one library with distinct footer and shortcut surface contexts", () => {
    expect(librarySurfaceForEntry("footer")).toBe("full-library");
    expect(librarySurfaceForEntry("shortcut")).toBe("compact-insert");
  });

  it.each([
    ["full-library", false, true],
    ["compact-insert", false, false],
    ["draft", true, true],
    ["draft", false, false],
  ] satisfies Array<[CopySurface, boolean, boolean]>) (
    "%s with draft setting %s collapses: %s",
    (surface, setting, expected) => {
      expect(shouldCollapseAfterCopy(surface, setting)).toBe(expected);
    },
  );

  it.each([
    ["full-library", false, 1],
    ["compact-insert", false, 0],
    ["draft", true, 1],
    ["draft", false, 0],
  ] satisfies Array<[CopySurface, boolean, number]>) (
    "runs the platform behavior for %s",
    async (surface, setting, collapseCalls) => {
      const platform = createPlatformMock();
      const rawMarkdown = "  ## 原始标题\n\n- [ ] 任务\n`code`\n\n";

      const result = await executeCopy({
        content: rawMarkdown,
        surface,
        collapseDraftAfterCopy: setting,
        platform,
      });

      expect(result).toBe("copied");
      expect(platform.copyText).toHaveBeenCalledWith(rawMarkdown);
      expect(platform.collapseComposer).toHaveBeenCalledTimes(collapseCalls);
    },
  );

  it.each([
    ["full-library", false],
    ["compact-insert", false],
    ["draft", true],
    ["draft", false],
  ] satisfies Array<[CopySurface, boolean]>) (
    "never collapses %s when clipboard writing fails",
    async (surface, setting) => {
      const platform = createPlatformMock({ copyFails: true });

      const result = await executeCopy({
        content: "# 原始 Markdown",
        surface,
        collapseDraftAfterCopy: setting,
        platform,
      });

      expect(result).toBe("copy-failed");
      expect(platform.collapseComposer).not.toHaveBeenCalled();
    },
  );

  it("reports a collapse failure separately after a successful copy", async () => {
    const platform = createPlatformMock({ collapseFails: true });

    const result = await executeCopy({
      content: "正文",
      surface: "full-library",
      collapseDraftAfterCopy: false,
      platform,
    });

    expect(result).toBe("collapse-failed");
    expect(platform.copyText).toHaveBeenCalledWith("正文");
    expect(platform.collapseComposer).toHaveBeenCalledOnce();
  });
});
