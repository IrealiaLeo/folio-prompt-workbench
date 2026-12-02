import { describe, expect, it } from "vitest";
import type { LibraryPrompt, PromptVersion } from "../src/domain/models";
import { MemoryWorkspaceRepository } from "../src/infrastructure/memory-workspace-repository";

describe("MemoryWorkspaceRepository contract", () => {
  it("returns detached state and persists prompt changes", async () => {
    const repository = new MemoryWorkspaceRepository();
    await repository.initialize();
    const original = await repository.loadWorkspace();
    const updated = {
      ...original.prompt,
      title: "新的 Prompt",
      content: "## 新章节\n\n内容",
      updatedAt: "2026-07-24T00:00:00.000Z",
    };

    original.prompt.title = "只修改调用方副本";
    await repository.savePrompt(updated);
    const reloaded = await repository.loadWorkspace();

    expect(reloaded.prompt).toEqual(updated);
  });

  it("adds a library Prompt and complete document versions", async () => {
    const repository = new MemoryWorkspaceRepository();
    await repository.initialize();
    const workspace = await repository.loadWorkspace();
    const prompt: LibraryPrompt = {
      id: "prompt-test",
      title: "测试规范",
      content: "保持数据完整。",
      folderId: workspace.folders[0]!.id,
      createdAt: "2026-07-24T00:00:00.000Z",
      updatedAt: "2026-07-24T00:00:00.000Z",
    };
    const version: PromptVersion = {
      id: "version-test",
      promptId: workspace.prompt.id,
      label: "恢复前安全快照",
      title: "旧标题",
      content: "旧正文",
      createdAt: "2026-07-24T00:00:01.000Z",
    };

    await repository.saveLibraryPrompt(prompt);
    await repository.createVersion(version);
    const reloaded = await repository.loadWorkspace();

    expect(reloaded.libraryPrompts[0]).toEqual(prompt);
    expect(reloaded.versions[0]).toEqual(version);
  });

  it("retains every manually created version until the user deletes it", async () => {
    const repository = new MemoryWorkspaceRepository();
    const workspace = await repository.loadWorkspace();
    const initialCount = workspace.versions.length;
    for (let index = 0; index < 25; index += 1) {
      await repository.createVersion({
        id: `version-${index}`,
        promptId: workspace.prompt.id,
        label: `版本 ${index}`,
        title: workspace.prompt.title,
        content: `${index}`,
        createdAt: new Date(index).toISOString(),
      });
    }

    const reloaded = await repository.loadWorkspace();
    expect(reloaded.versions).toHaveLength(initialCount + 25);
  });

  it("keeps generated history suffixes monotonic after deleting a snapshot", async () => {
    const repository = new MemoryWorkspaceRepository();
    const input = (id: string, label: string): PromptVersion => ({
      id,
      promptId: "primary-prompt",
      label,
      title: "V3 顺序验证",
      content: id,
      createdAt: "2026-08-03T14:00:00.000Z",
    });
    const first = await repository.createVersion(input("v3-1", "08/03 14:00 V3 顺序验证"));
    const second = await repository.createVersion(input("v3-2", "08/03 14:01 V3 顺序验证"));
    await repository.deleteVersion(second.id);
    const third = await repository.createVersion(input("v3-3", "08/03 14:02 V3 顺序验证"));

    expect(first.label).toMatch(/V3 顺序验证$/);
    expect(second.label).toMatch(/V3 顺序验证1$/);
    expect(third.label).toMatch(/V3 顺序验证2$/);
  });

  it("renames and deletes only the selected manual version", async () => {
    const repository = new MemoryWorkspaceRepository();
    const workspace = await repository.loadWorkspace();
    const version: PromptVersion = {
      id: "manual-history",
      promptId: workspace.prompt.id,
      label: "初始名称",
      title: "",
      content: "历史正文",
      createdAt: "2026-08-01T00:00:00.000Z",
    };
    await repository.createVersion(version);
    await repository.renameVersion(version.id, "调研问题清单 v1");
    let reloaded = await repository.loadWorkspace();
    expect(reloaded.versions.find((item) => item.id === version.id)?.label).toBe("调研问题清单 v1");
    expect(reloaded.versions.find((item) => item.id === version.id)?.title).toBe("");

    await repository.deleteVersion(version.id);
    reloaded = await repository.loadWorkspace();
    expect(reloaded.versions.some((item) => item.id === version.id)).toBe(false);
  });

  it("restores a draft and creates its safety snapshot as one repository operation", async () => {
    const repository = new MemoryWorkspaceRepository();
    const workspace = await repository.loadWorkspace();
    const safety: PromptVersion = {
      id: "safety",
      promptId: workspace.prompt.id,
      label: "恢复前安全快照",
      title: workspace.prompt.title,
      content: workspace.prompt.content,
      createdAt: "2026-08-01T01:00:00.000Z",
    };
    const restored = { ...workspace.prompt, title: "旧版", content: "旧版正文", updatedAt: "2026-08-01T01:00:01.000Z" };

    await repository.restoreVersion(safety, restored);
    const reloaded = await repository.loadWorkspace();
    expect(reloaded.prompt).toEqual(restored);
    expect(reloaded.versions[0]).toEqual(safety);
  });

  it("restores a draft without creating an automatic snapshot when requested", async () => {
    const repository = new MemoryWorkspaceRepository();
    const workspace = await repository.loadWorkspace();
    const restored = { ...workspace.prompt, title: "不保存当前", content: "直接恢复", updatedAt: "2026-08-03T01:00:01.000Z" };

    await repository.restoreVersion(null, restored);
    const reloaded = await repository.loadWorkspace();
    expect(reloaded.prompt).toEqual(restored);
    expect(reloaded.versions).toHaveLength(workspace.versions.length);
  });
});
