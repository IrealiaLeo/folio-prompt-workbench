import { describe, expect, it } from "vitest";
import type { PromptVersion, ReusableBlock } from "../src/domain/models";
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

  it("adds reusable content and complete document versions", async () => {
    const repository = new MemoryWorkspaceRepository();
    await repository.initialize();
    const workspace = await repository.loadWorkspace();
    const block: ReusableBlock = {
      id: "block-test",
      title: "测试规范",
      category: "规范",
      content: "保持数据完整。",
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

    await repository.saveReusableBlock(block);
    await repository.saveVersion(version);
    const reloaded = await repository.loadWorkspace();

    expect(reloaded.reusableBlocks[0]).toEqual(block);
    expect(reloaded.versions[0]).toEqual(version);
  });

  it("enforces an explicit version retention limit", async () => {
    const repository = new MemoryWorkspaceRepository();
    const workspace = await repository.loadWorkspace();
    for (let index = 0; index < 5; index += 1) {
      await repository.saveVersion({
        id: `version-${index}`,
        promptId: workspace.prompt.id,
        label: `版本 ${index}`,
        title: workspace.prompt.title,
        content: `${index}`,
        createdAt: new Date(index).toISOString(),
      });
    }

    await repository.deleteVersionsBeyond(workspace.prompt.id, 2);
    const reloaded = await repository.loadWorkspace();
    expect(reloaded.versions.map((version) => version.id)).toEqual([
      "version-4",
      "version-3",
    ]);
  });
});
