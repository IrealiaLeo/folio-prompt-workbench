import { describe, expect, it, vi } from "vitest";
import { CollapseCoordinator } from "../src/ui/collapse-coordinator";

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

describe("collapse handshake", () => {
  it("confirms only after preparation succeeds", async () => {
    const order: string[] = [];
    const platform = {
      requestCollapse: vi.fn(async () => { order.push("request"); return 7; }),
      confirmCollapse: vi.fn(async () => { order.push("confirm"); return true; }),
      rejectCollapse: vi.fn(async () => { order.push("reject"); }),
    };
    const coordinator = new CollapseCoordinator({
      platform,
      prepare: async () => { order.push("flush"); return true; },
      onFailure: vi.fn(),
    });

    await expect(coordinator.request()).resolves.toBe(true);
    expect(order).toEqual(["request", "flush", "confirm"]);
    expect(platform.rejectCollapse).not.toHaveBeenCalled();
  });

  it("rejects on save failure and never confirms", async () => {
    const error = vi.fn();
    const platform = {
      requestCollapse: vi.fn(async () => 8),
      confirmCollapse: vi.fn(async () => true),
      rejectCollapse: vi.fn(async () => undefined),
    };
    const coordinator = new CollapseCoordinator({
      platform,
      prepare: async () => false,
      onFailure: error,
    });

    await expect(coordinator.request()).resolves.toBe(false);
    expect(platform.rejectCollapse).toHaveBeenCalledWith(8);
    expect(platform.confirmCollapse).not.toHaveBeenCalled();
    expect(error).toHaveBeenCalledWith(expect.stringContaining("内容已保留"));
  });

  it("uses one save and one confirm for duplicate delivery of the same request", async () => {
    const save = deferred<boolean>();
    const platform = {
      requestCollapse: vi.fn(async () => 9),
      confirmCollapse: vi.fn(async () => true),
      rejectCollapse: vi.fn(async () => undefined),
    };
    const prepare = vi.fn(() => save.promise);
    const coordinator = new CollapseCoordinator({ platform, prepare, onFailure: vi.fn() });

    const first = coordinator.handle(9);
    const duplicate = coordinator.handle(9);
    expect(first).toBe(duplicate);
    save.resolve(true);

    await expect(Promise.all([first, duplicate])).resolves.toEqual([true, true]);
    await expect(coordinator.handle(9)).resolves.toBe(true);
    expect(prepare).toHaveBeenCalledOnce();
    expect(platform.confirmCollapse).toHaveBeenCalledOnce();
  });

  it("treats an obsolete confirmation after a quick reopen as a no-op", async () => {
    const platform = {
      requestCollapse: vi.fn(async () => 10),
      confirmCollapse: vi.fn(async () => false),
      rejectCollapse: vi.fn(async () => undefined),
    };
    const coordinator = new CollapseCoordinator({
      platform,
      prepare: async () => true,
      onFailure: vi.fn(),
    });

    await expect(coordinator.request()).resolves.toBe(false);
    expect(platform.confirmCollapse).toHaveBeenCalledWith(10);
    expect(platform.rejectCollapse).not.toHaveBeenCalled();
  });
});
