import { describe, expect, it } from "vitest";
import { formatFatalErrorMessage } from "../src/ui/error-message";

describe("fatal error diagnostics", () => {
  it("keeps JavaScript Error messages", () => {
    expect(formatFatalErrorMessage(new Error("database unavailable"))).toBe("database unavailable");
  });

  it("keeps string rejections returned by Tauri", () => {
    expect(formatFatalErrorMessage("no such table: library_prompts")).toBe("no such table: library_prompts");
  });

  it("reads only known diagnostic fields from serializable rejections", () => {
    expect(formatFatalErrorMessage({ message: "migration conflict", content: "private prompt" })).toBe("migration conflict");
    expect(formatFatalErrorMessage({ content: "private prompt" })).toBe("发生未知错误。");
  });

  it("falls back for empty or absent diagnostics", () => {
    expect(formatFatalErrorMessage(null)).toBe("发生未知错误。");
    expect(formatFatalErrorMessage("   ")).toBe("发生未知错误。");
  });
});
