import { describe, expect, it } from "vitest";
import { createSeedWorkspace } from "../src/domain/seed";
import { parseWorkspaceExport, serializeWorkspace } from "../src/domain/workspace-transfer";

describe("workspace transfer", () => {
  it("round-trips a valid local workspace", () => {
    const workspace = createSeedWorkspace("2026-07-26T00:00:00.000Z");
    expect(parseWorkspaceExport(serializeWorkspace(workspace))).toEqual(workspace);
  });

  it("rejects unrelated or incomplete JSON", () => {
    expect(() => parseWorkspaceExport('{"format":"other"}')).toThrow();
    expect(() => parseWorkspaceExport('{"format":"folio-workspace","schemaVersion":1}')).toThrow();
  });

  it("rejects removed tag and legacy reusable-content fields", () => {
    const workspace = createSeedWorkspace();
    const payload = JSON.parse(serializeWorkspace(workspace)) as Record<string, unknown>;
    const exportedWorkspace = payload.workspace as Record<string, unknown>;
    exportedWorkspace.tags = ["旧标签"];
    expect(() => parseWorkspaceExport(JSON.stringify(payload))).toThrow("不接受标签");

    delete exportedWorkspace.tags;
    exportedWorkspace.reusableBlocks = [];
    expect(() => parseWorkspaceExport(JSON.stringify(payload))).toThrow("旧复用内容");
  });
});
