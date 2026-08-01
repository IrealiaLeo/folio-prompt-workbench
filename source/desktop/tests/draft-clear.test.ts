import { describe, expect, it } from "vitest";
import { DraftClearUndo, executeClearDraft, isClearUndoShortcut } from "../src/domain/draft-clear";
import { MemoryWorkspaceRepository } from "../src/infrastructure/memory-workspace-repository";
import { SerializedSaveQueue } from "../src/ui/serialized-save-queue";

describe("draft clear and undo", () => {
  it("restores the entire title and body only once", () => {
    const undo = new DraftClearUndo();
    const original = { title: "PRD 边界", content: "## 目标\n\n保留正文" };
    const cleared = undo.clear(original);

    expect(cleared).toEqual({ title: "", content: "" });
    expect(undo.undo(cleared)).toEqual(original);
    expect(undo.undo(cleared)).toBeNull();
  });

  it("remains available after ordinary editing", () => {
    const undo = new DraftClearUndo();
    const cleared = undo.clear({ title: "旧标题", content: "旧正文" });
    const ordinarilyEdited = { ...cleared, content: "清空后临时输入的内容" };

    expect(undo.undo(ordinarilyEdited)).toEqual({ title: "旧标题", content: "旧正文" });
  });

  it("expires after a destructive operation or a new session begins", () => {
    const undo = new DraftClearUndo();
    undo.clear({ title: "旧标题", content: "旧正文" });
    undo.invalidate();

    expect(undo.available).toBe(false);
    expect(undo.undo({ title: "", content: "" })).toBeNull();
    expect(new DraftClearUndo().available).toBe(false);
  });

  it("makes cancellation a complete no-op for content, snapshot, revision and saves", () => {
    const undo = new DraftClearUndo();
    const original = { title: "原始标题", content: "原始正文" };
    undo.clear(original);
    let title = "普通编辑";
    let content = "新增内容";
    let revision = 7;
    let saveCalls = 3;
    let destructiveCalls = 0;

    const applied = executeClearDraft({
      current: { title, content },
      confirmed: false,
      undo,
      markDestructiveOperation: () => { destructiveCalls += 1; },
      apply: (next) => {
        title = next.title;
        content = next.content;
        revision += 1;
        saveCalls += 1;
      },
    });

    expect(applied).toBe(false);
    expect({ title, content, revision, saveCalls, destructiveCalls }).toEqual({
      title: "普通编辑",
      content: "新增内容",
      revision: 7,
      saveCalls: 3,
      destructiveCalls: 0,
    });
    expect(undo.available).toBe(true);
    expect(undo.undo({ title, content })).toEqual(original);
  });

  it("returns Ctrl/Meta+Z to the editor when no clear snapshot exists", () => {
    const ctrlZ = { ctrlKey: true, metaKey: false, shiftKey: false, key: "z" };
    const metaZ = { ctrlKey: false, metaKey: true, shiftKey: false, key: "Z" };

    expect(isClearUndoShortcut(ctrlZ, false)).toBe(false);
    expect(isClearUndoShortcut(metaZ, false)).toBe(false);
    expect(isClearUndoShortcut(ctrlZ, true)).toBe(true);
    expect(isClearUndoShortcut(metaZ, true)).toBe(true);
  });

  it("serializes clear and undo saves so an empty write cannot win the race", async () => {
    const queue = new SerializedSaveQueue();
    let persisted = { title: "旧标题", content: "旧正文" };
    let releaseClear!: () => void;
    const clearGate = new Promise<void>((resolve) => { releaseClear = resolve; });

    const clearing = queue.enqueue(async () => {
      await clearGate;
      persisted = { title: "", content: "" };
    });
    const restoring = queue.enqueue(async () => {
      persisted = { title: "旧标题", content: "旧正文" };
    });

    releaseClear();
    await Promise.all([clearing, restoring]);
    expect(persisted).toEqual({ title: "旧标题", content: "旧正文" });
  });

  it("continues saving after the previous queued operation rejects", async () => {
    const queue = new SerializedSaveQueue();
    let persisted = "旧内容";
    await expect(queue.enqueue(async () => { throw new Error("disk unavailable"); })).rejects.toThrow();
    await queue.enqueue(async () => { persisted = "恢复后的内容"; });

    expect(persisted).toBe("恢复后的内容");
  });

  it("reloads the last saved draft into a rebuilt view session", async () => {
    const repository = new MemoryWorkspaceRepository();
    await repository.initialize();
    const workspace = await repository.loadWorkspace();
    const saved = { ...workspace.prompt, title: "重启后标题", content: "重启后正文" };
    await repository.savePrompt(saved);

    const rebuiltViewState = await repository.loadWorkspace();
    expect(rebuiltViewState.prompt).toEqual(saved);
    expect(new DraftClearUndo().available).toBe(false);
  });
});
