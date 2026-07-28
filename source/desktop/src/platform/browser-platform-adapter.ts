import type { ComposerMode } from "../domain/models";
import type { PlatformAdapter, WindowEntry } from "./platform-adapter";

export class BrowserPlatformAdapter implements PlatformAdapter {
  async getWindowEntry(): Promise<WindowEntry> {
    const entry = new URLSearchParams(window.location.search).get("window");
    return entry === "orb" ? "orb" : "composer";
  }

  async copyText(text: string): Promise<void> {
    await navigator.clipboard.writeText(text);
  }

  async openComposer(): Promise<void> {
    const url = new URL(window.location.href);
    url.searchParams.set("window", "composer");
    window.location.assign(url);
  }

  async showOrbContextMenu(): Promise<void> {
    return Promise.resolve();
  }

  async collapseComposer(): Promise<void> {
    const url = new URL(window.location.href);
    url.searchParams.set("window", "orb");
    window.location.assign(url);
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

  async confirmQuit(): Promise<void> {
    return Promise.resolve();
  }
}
