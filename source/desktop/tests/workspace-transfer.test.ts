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
});
