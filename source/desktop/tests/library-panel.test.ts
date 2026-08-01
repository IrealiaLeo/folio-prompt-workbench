import { describe, expect, it, vi } from "vitest";
import { closeLibraryOnEscape } from "../src/ui/library-panel";

describe("Prompt library keyboard interaction", () => {
  it("closes an open library dialog when Escape is pressed", () => {
    const event = { key: "Escape", preventDefault: vi.fn(), stopPropagation: vi.fn() };
    const dialog = { open: true, close: vi.fn() };

    expect(closeLibraryOnEscape(event, dialog)).toBe(true);
    expect(event.preventDefault).toHaveBeenCalledOnce();
    expect(event.stopPropagation).toHaveBeenCalledOnce();
    expect(dialog.close).toHaveBeenCalledOnce();
  });

  it("does not close for another key or an already closed dialog", () => {
    const event = { key: "Enter", preventDefault: vi.fn(), stopPropagation: vi.fn() };
    const dialog = { open: true, close: vi.fn() };
    expect(closeLibraryOnEscape(event, dialog)).toBe(false);

    event.key = "Escape";
    dialog.open = false;
    expect(closeLibraryOnEscape(event, dialog)).toBe(false);
    expect(dialog.close).not.toHaveBeenCalled();
  });
});
