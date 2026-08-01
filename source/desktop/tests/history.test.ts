import { describe, expect, it } from "vitest";
import { HISTORY_ACTION_ORDER, historyDisplayTitle, restoreSafetyLabel } from "../src/domain/history";
import type { PromptVersion } from "../src/domain/models";
import { executeDeleteHistory, executeOpenHistory } from "../src/ui/history-use-cases";

const version: PromptVersion = {
  id: "version-1",
  promptId: "draft",
  label: "需求边界 v1",
  title: "",
  content: "## 边界\n\n正文",
  createdAt: "2026-08-01T00:00:00.000Z",
};

describe("draft history behavior", () => {
  it("shows a fallback title without writing it into the snapshot", () => {
    expect(historyDisplayTitle(version)).toBe("无标题草稿");
    expect(version.title).toBe("");
    expect(restoreSafetyLabel(version)).toBe("恢复前 · 无标题草稿");
  });

  it("places delete before restore in the actual action order", () => {
    expect(HISTORY_ACTION_ORDER).toEqual(["delete", "restore"]);
    expect(HISTORY_ACTION_ORDER.indexOf("delete")).toBeLessThan(HISTORY_ACTION_ORDER.indexOf("restore"));
  });

  it("saves the current draft before opening history", async () => {
    const calls: string[] = [];
    const opened = await executeOpenHistory({
      isDraft: true,
      saveCurrent: async () => { calls.push("save"); return true; },
      open: () => { calls.push("open"); },
    });

    expect(opened).toBe(true);
    expect(calls).toEqual(["save", "open"]);
  });

  it("does not open history for a library Prompt or after a failed save", async () => {
    let opens = 0;
    const open = () => { opens += 1; };
    expect(await executeOpenHistory({ isDraft: false, saveCurrent: async () => true, open })).toBe(false);
    expect(await executeOpenHistory({ isDraft: true, saveCurrent: async () => false, open })).toBe(false);
    expect(opens).toBe(0);
  });

  it("requires confirmation before deleting a history version", async () => {
    let destructiveCalls = 0;
    let deleteCalls = 0;
    const deleted = await executeDeleteHistory({
      confirmed: false,
      markDestructiveOperation: () => { destructiveCalls += 1; },
      remove: async () => { deleteCalls += 1; },
    });

    expect(deleted).toBe(false);
    expect({ destructiveCalls, deleteCalls }).toEqual({ destructiveCalls: 0, deleteCalls: 0 });
  });
});
