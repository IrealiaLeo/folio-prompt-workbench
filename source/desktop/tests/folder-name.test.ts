import { describe, expect, it } from "vitest";
import { validateFolderName, uniqueFolderName } from "../src/domain/folder-name";
import type { PromptFolder } from "../src/domain/models";

const folders: PromptFolder[] = [
  { id: "inbox", name: "未分类", createdAt: "", updatedAt: "" },
  { id: "one", name: "需求分析", createdAt: "", updatedAt: "" },
  { id: "two", name: "需求分析（1）", createdAt: "", updatedAt: "" },
];

describe("folder name rules", () => {
  it("normalizes blank names and accepts Chinese, Latin, and punctuation", () => {
    expect(validateFolderName("   ")).toEqual({ valid: true, name: "未命名" });
    expect(validateFolderName("需求 A/B（v2）")).toEqual({ valid: true, name: "需求 A/B（v2）" });
  });

  it("rejects controls, emoji, and names over twelve user characters", () => {
    expect(validateFolderName("需求\n分析").valid).toBe(false);
    expect(validateFolderName("需求😀").valid).toBe(false);
    expect(validateFolderName("一二三四五六七八九十一个名").reason).toBe("too-long");
  });

  it("adds full-width numeric suffixes without counting the suffix as user input", () => {
    expect(uniqueFolderName("需求分析", folders)).toBe("需求分析（2）");
    expect(uniqueFolderName("需求分析", folders, "one")).toBe("需求分析");
    expect(uniqueFolderName("未命名", folders)).toBe("未命名");
  });
});
