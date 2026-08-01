import { describe, expect, it } from "vitest";
import {
  extractSections,
  insertAtRange,
  makeReusableInsertion,
  scanMarkdownLines,
  suggestedTitle,
} from "../src/domain/markdown";
import { markdownLineClassNames } from "../src/ui/markdown-editor";

describe("Markdown domain rules", () => {
  it("extracts level-two through level-six headings and preserves hierarchy ranges", () => {
    const source = "# Prompt\n\n## 背景\n\n内容\n\n### 子项\n\n#### 细节\n\n## 验收\n\n##### 深层条件\n\n###### 最终检查";
    const sections = extractSections(source);

    expect(sections.map(({ title, level }) => ({ title, level }))).toEqual([
      { title: "背景", level: 2 },
      { title: "子项", level: 3 },
      { title: "细节", level: 4 },
      { title: "验收", level: 2 },
      { title: "深层条件", level: 5 },
      { title: "最终检查", level: 6 },
    ]);
    expect(source.slice(sections[0]?.start, sections[0]?.end).trim()).toBe(
      "## 背景\n\n内容\n\n### 子项\n\n#### 细节",
    );
  });

  it("ignores document titles and headings inside backtick or tilde fences", () => {
    const source = [
      "# 文档标题",
      "## 正文章节 ##",
      "```markdown",
      "## 代码示例",
      "```",
      "~~~",
      "### 另一个代码示例",
      "~~~",
      "#### 正文细节",
    ].join("\n");

    expect(extractSections(source).map(({ title, level }) => ({ title, level }))).toEqual([
      { title: "正文章节", level: 2 },
      { title: "正文细节", level: 4 },
    ]);
  });

  it.each([
    { marker: "```", invalidClose: "```not-a-close" },
    { marker: "~~~", invalidClose: "~~~not-a-close" },
  ])("keeps headings after $invalidClose visually inside the $marker fence", ({ marker, invalidClose }) => {
    const source = [marker, invalidClose, "## 仍是代码", marker, "## 正文标题"].join("\n");
    const classes = markdownLineClassNames(source);

    expect(classes[2]?.classes).toContain("cm-md-code-block");
    expect(classes[2]?.classes).not.toContain("cm-md-heading");
    expect(classes[4]?.classes).toContain("cm-md-heading");
    expect(extractSections(source).map((section) => section.title)).toEqual(["正文标题"]);
  });

  it("closes a fence only with the same marker, sufficient length and trailing whitespace", () => {
    const source = [
      "   ````markdown",
      "~~~",
      "```",
      "````not-a-close",
      "## 仍在代码中",
      "  ````   ",
      "## 已离开代码",
      "    ~~~",
      "### 四空格不会开启围栏",
    ].join("\n");
    const lines = scanMarkdownLines(source);

    expect(lines.slice(0, 6).every((line) => line.inFencedCode)).toBe(true);
    expect(lines[5]?.closesFence).toBe(true);
    expect(extractSections(source).map((section) => section.title)).toEqual([
      "已离开代码",
      "四空格不会开启围栏",
    ]);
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
