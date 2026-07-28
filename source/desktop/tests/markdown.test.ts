import { describe, expect, it } from "vitest";
import {
  extractSections,
  insertAtRange,
  makeReusableInsertion,
  suggestedTitle,
} from "../src/domain/markdown";

describe("Markdown domain rules", () => {
  it("extracts only level-two sections and preserves source ranges", () => {
    const source = "# Prompt\n\n## 背景\n\n内容\n\n### 子项\n\n## 验收\n\n完成";
    const sections = extractSections(source);

    expect(sections.map((section) => section.title)).toEqual(["背景", "验收"]);
    expect(source.slice(sections[0]?.start, sections[0]?.end).trim()).toBe(
      "## 背景\n\n内容\n\n### 子项",
    );
  });

  it("formats a reusable section without duplicating an identical heading", () => {
    expect(makeReusableInsertion("开发规范", "## 开发规范\n\n先读文档。")).toBe(
      "## 开发规范\n\n先读文档。",
    );
  });

  it("escapes regular-expression characters in reusable titles", () => {
    expect(makeReusableInsertion("[R&D] 规范", "## [R&D] 规范\n\n内容")).toBe(
      "## [R&D] 规范\n\n内容",
    );
  });

  it("keeps short instructions inline without adding a heading", () => {
    expect(makeReusableInsertion("纠偏", "  先只分析原因  ", false)).toBe("先只分析原因");
  });

  it("inserts at a collapsed selection without removing surrounding text", () => {
    const source = "前文\n\n后文";
    const result = insertAtRange(source, 2, 2, "## 规范\n\n内容");

    expect(result.content).toContain("前文");
    expect(result.content).toContain("后文");
    expect(result.content).toContain("## 规范\n\n内容");
    expect(result.content.slice(result.insertedStart, result.insertedEnd)).toBe(
      "## 规范\n\n内容",
    );
  });

  it("suggests a title from the first section or first non-empty line", () => {
    expect(suggestedTitle("\n## 背景与目标\n\n正文")).toBe("背景与目标");
    expect(suggestedTitle("\n普通第一行\n第二行")).toBe("普通第一行");
  });
});
