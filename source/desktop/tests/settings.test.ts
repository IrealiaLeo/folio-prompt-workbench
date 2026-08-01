import { describe, expect, it } from "vitest";
import { DraftClearUndo } from "../src/domain/draft-clear";
import { createSeedWorkspace } from "../src/domain/seed";
import { decideDraftAfterCollapse, destinationForOpen, saveDraftForCollapse } from "../src/domain/settings";
import { parseWorkspaceExport, serializeWorkspace } from "../src/domain/workspace-transfer";

describe("effective settings behavior", () => {
  it("keeps the three settings through a serialized process restart", () => {
    const workspace = createSeedWorkspace();
    workspace.settings = {
      ...workspace.settings,
      collapseAfterCopy: false,
      retainDraftOnClose: false,
      defaultEntry: "library",
    };

    const restarted = parseWorkspaceExport(serializeWorkspace(workspace));

    expect(restarted.settings).toEqual(workspace.settings);
  });

  it("clears only the draft on collapse and supports one whole-draft undo", () => {
    const workspace = createSeedWorkspace();
    workspace.settings.retainDraftOnClose = false;
    const current = { title: "调研提纲", content: "## 目标\n\n验证真实需求" };
    const decision = decideDraftAfterCollapse(workspace.settings, current);
    const undo = new DraftClearUndo();
    const libraryBefore = structuredClone(workspace.libraryPrompts);

    expect(decision).toEqual({ clear: true, next: { title: "", content: "" } });
    undo.clear(current);
    expect(undo.undo(decision.next)).toEqual(current);
    expect(undo.undo(current)).toBeNull();
    expect(workspace.libraryPrompts).toEqual(libraryBefore);
  });

  it("retains draft content when retain-on-collapse is enabled", () => {
    const workspace = createSeedWorkspace();
    workspace.settings.retainDraftOnClose = true;
    const current = { title: "保留", content: "原始 Markdown" };

    expect(decideDraftAfterCollapse(workspace.settings, current)).toEqual({
      clear: false,
      next: current,
    });
  });

  it("restores the cleared draft when its serialized save fails", async () => {
    const workspace = createSeedWorkspace();
    workspace.settings.retainDraftOnClose = false;
    const current = { title: "未保存标题", content: "未保存正文" };
    const decision = decideDraftAfterCollapse(workspace.settings, current);
    let visible = current;

    await expect(saveDraftForCollapse(decision, {
      applyClear: (next) => { visible = next; },
      save: async () => false,
      restore: () => { visible = current; },
    })).resolves.toBe(false);

    expect(visible).toEqual(current);
  });

  it("applies default entry only to default and orb opening", () => {
    const workspace = createSeedWorkspace();
    workspace.settings.defaultEntry = "library";

    expect(destinationForOpen(workspace.settings, "default")).toBe("full-library");
    expect(destinationForOpen(workspace.settings, "insert-button")).toBe("full-library");
    expect(destinationForOpen(workspace.settings, "shortcut")).toBe("compact-insert");

    workspace.settings.defaultEntry = "draft";
    expect(destinationForOpen(workspace.settings, "default")).toBe("draft");
    expect(destinationForOpen(workspace.settings, "insert-button")).toBe("full-library");
    expect(destinationForOpen(workspace.settings, "shortcut")).toBe("compact-insert");
  });
});
