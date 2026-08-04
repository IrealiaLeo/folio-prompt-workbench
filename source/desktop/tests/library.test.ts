import { describe, expect, it } from "vitest";
import type { LibraryPrompt, PromptFolder } from "../src/domain/models";
import {
  buildLibraryListModel,
  folderMatchesLibraryQuery,
  groupLibraryResults,
  libraryPromptInsertion,
  orderFoldersForLibrary,
  promptMatchesLibraryFilters,
} from "../src/domain/library";

const prompt: LibraryPrompt = {
  id: "prompt-1",
  title: "接口异常排查清单",
  content: "检查请求参数和服务日志。",
  folderId: "folder-development",
  createdAt: "2026-08-01T00:00:00.000Z",
  updatedAt: "2026-08-01T00:00:00.000Z",
};

describe("Prompt library filters", () => {
  it("keeps the system inbox at the bottom", () => {
    const folders: PromptFolder[] = [
      { id: "folder-inbox", name: "未分类", createdAt: prompt.createdAt, updatedAt: prompt.updatedAt },
      { id: "folder-user", name: "自建文件夹", createdAt: prompt.createdAt, updatedAt: prompt.updatedAt },
    ];
    expect(orderFoldersForLibrary(folders).map((folder) => folder.id)).toEqual(["folder-user", "folder-inbox"]);
  });

  it("searches title and content only", () => {
    expect(promptMatchesLibraryFilters(prompt, "异常")).toBe(true);
    expect(promptMatchesLibraryFilters(prompt, "服务日志")).toBe(true);
    expect(promptMatchesLibraryFilters(prompt, "代码生成")).toBe(false);
  });

  it("matches a folder by its own name", () => {
    const folder: PromptFolder = { id: "folder-1", name: "开发调试", createdAt: prompt.createdAt, updatedAt: prompt.updatedAt };
    expect(folderMatchesLibraryQuery(folder, "开发")).toBe(true);
    expect(promptMatchesLibraryFilters(prompt, "开发")).toBe(false);
  });

  it("renders a folder-name match with that folder's prompts only", () => {
    const folders: PromptFolder[] = [
      { id: "folder-development", name: "开发调试", createdAt: prompt.createdAt, updatedAt: prompt.updatedAt },
      { id: "folder-research", name: "竞品调研", createdAt: prompt.createdAt, updatedAt: prompt.updatedAt },
    ];
    const groups = groupLibraryResults(folders, [prompt], "开发");
    expect(groups).toHaveLength(1);
    expect(groups[0]?.folder.id).toBe("folder-development");
    expect(groups[0]?.prompts).toEqual([prompt]);
    expect(groups[0]?.collapsedByDefault).toBe(true);
  });

  it("keeps a searched folder expanded when one of its prompts also matches", () => {
    const folderPrompt = { ...prompt, title: "开发接口异常排查" };
    const model = buildLibraryListModel(
      [{ id: "folder-development", name: "开发调试", createdAt: prompt.createdAt, updatedAt: prompt.updatedAt }],
      [folderPrompt],
      "开发",
    );

    expect(model.folderGroups[0]?.prompts).toEqual([folderPrompt]);
    expect(model.folderGroups[0]?.folderMatched).toBe(true);
    expect(model.folderGroups[0]?.promptMatched).toBe(true);
    expect(model.folderGroups[0]?.collapsedByDefault).toBe(false);
  });

  it("inserts the Prompt as a level-two section without duplicating its heading", () => {
    expect(libraryPromptInsertion(prompt)).toBe("## 接口异常排查清单\n\n检查请求参数和服务日志。");
    expect(libraryPromptInsertion({ ...prompt, content: "## 接口异常排查清单\n\n检查请求参数和服务日志。" })).toBe(
      "## 接口异常排查清单\n\n检查请求参数和服务日志。",
    );
  });

  it("lists folders first, including empty folders, and keeps their prompts expanded by default", () => {
    const emptyFolder: PromptFolder = {
      id: "folder-empty",
      name: "稍后整理",
      createdAt: prompt.createdAt,
      updatedAt: prompt.updatedAt,
    };
    const model = buildLibraryListModel(
      [
        { id: "folder-development", name: "开发调试", createdAt: prompt.createdAt, updatedAt: prompt.updatedAt },
        emptyFolder,
      ],
      [prompt],
      "",
    );

    expect(model.folderGroups.map((group) => group.folder.id)).toEqual(["folder-development", "folder-empty"]);
    expect(model.folderGroups[0]?.prompts).toEqual([prompt]);
    expect(model.folderGroups[0]?.collapsedByDefault).toBe(false);
    expect(model.folderGroups[1]?.prompts).toEqual([]);
  });

  it("renders prompts without a valid folder directly after folder groups", () => {
    const ungrouped = { ...prompt, id: "prompt-orphan", folderId: "missing-folder" };
    const model = buildLibraryListModel(
      [{ id: "folder-development", name: "开发调试", createdAt: prompt.createdAt, updatedAt: prompt.updatedAt }],
      [ungrouped, prompt],
      "",
    );

    expect(model.folderGroups[0]?.prompts).toEqual([prompt]);
    expect(model.ungroupedPrompts).toEqual([ungrouped]);
  });
});
