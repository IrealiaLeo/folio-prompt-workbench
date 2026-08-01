import type { ComposerMode } from "../domain/models";
import type { CollapseRequest, PlatformAdapter, WindowEntry } from "./platform-adapter";

export class BrowserPlatformAdapter implements PlatformAdapter {
  private nextCollapseRequestId = 0;
  private pendingCollapseRequestId: number | null = null;
  async getWindowEntry(): Promise<WindowEntry> {
    const entry = new URLSearchParams(window.location.search).get("window");
    return entry === "orb" ? "orb" : "composer";
  }

  async copyText(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
  }

  async openComposer(): Promise<void> {
    this.pendingCollapseRequestId = null;
    const url = new URL(window.location.href);
    url.searchParams.set("window", "composer");
    url.searchParams.set("defaultOpen", "1");
    window.location.assign(url);
  }

  async showOrbContextMenu(): Promise<void> {
    return Promise.resolve();
  }

  async requestCollapse(): Promise<number> {
    if (this.pendingCollapseRequestId !== null) return this.pendingCollapseRequestId;
    const requestId = ++this.nextCollapseRequestId;
    this.pendingCollapseRequestId = requestId;
    window.dispatchEvent(new CustomEvent<CollapseRequest>("folio-before-collapse", {
      detail: { requestId },
    }));
    return requestId;
  }

  async confirmCollapse(requestId: number): Promise<boolean> {
    if (this.pendingCollapseRequestId !== requestId) return false;
    this.pendingCollapseRequestId = null;
    const url = new URL(window.location.href);
    url.searchParams.set("window", "orb");
    window.location.assign(url);
    return true;
  }

  async rejectCollapse(requestId: number): Promise<void> {
    if (this.pendingCollapseRequestId === requestId) this.pendingCollapseRequestId = null;
  }

  async setComposerMode(mode: ComposerMode): Promise<void> {
    document.body.dataset.composerMode = mode;
  }

  async setPinned(_pinned: boolean): Promise<void> {
    return Promise.resolve();
  }

  async startWindowDrag(): Promise<void> {
    return Promise.resolve();
  }

  async exportWorkspaceFile(content: string): Promise<string> {
    const url = URL.createObjectURL(new Blob([content], { type: "application/json" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `folio-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
    return anchor.download;
  }

  async importWorkspaceFile(): Promise<{ content: string; source: string } | null> {
    return new Promise((resolve) => {
      const input = document.createElement("input");
      input.type = "file";
      input.accept = ".json,application/json";
      input.addEventListener("change", async () => {
        const file = input.files?.[0];
        resolve(file ? { content: await file.text(), source: file.name } : null);
      }, { once: true });
      input.click();
    });
  }

  async createSafetyBackup(content: string): Promise<string> {
    return this.exportWorkspaceFile(content);
  }

  async takeStartupWarning(): Promise<string | null> {
    return null;
  }

  async onQuitRequested(_handler: () => Promise<void>): Promise<() => void> {
    return Promise.resolve(() => undefined);
  }

  async onDefaultOpenRequested(handler: () => void): Promise<() => void> {
    const listener = () => handler();
    window.addEventListener("folio-default-open", listener);
    if (new URLSearchParams(window.location.search).get("defaultOpen") === "1") queueMicrotask(handler);
    return () => window.removeEventListener("folio-default-open", listener);
  }

  async onCollapseRequested(handler: (request: CollapseRequest) => void): Promise<() => void> {
    const listener = (event: Event) => {
      handler((event as CustomEvent<CollapseRequest>).detail);
    };
    window.addEventListener("folio-before-collapse", listener);
    return () => window.removeEventListener("folio-before-collapse", listener);
  }

  async confirmQuit(): Promise<void> {
    return Promise.resolve();
  }
}
