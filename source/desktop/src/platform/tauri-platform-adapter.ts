import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { Menu } from "@tauri-apps/api/menu";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { writeText } from "@tauri-apps/plugin-clipboard-manager";
import { open, save } from "@tauri-apps/plugin-dialog";
import type { ComposerMode } from "../domain/models";
import type { CollapseRequest, PlatformAdapter, WindowEntry } from "./platform-adapter";

export class TauriPlatformAdapter implements PlatformAdapter {
  private orbMenu: Menu | null = null;

  async getWindowEntry(): Promise<WindowEntry> {
    return getCurrentWindow().label === "orb" ? "orb" : "composer";
  }

  async copyText(text: string): Promise<void> {
    await writeText(text);
  }

  async openComposer(): Promise<void> {
    await invoke("show_quick");
  }

  async showOrbContextMenu(): Promise<void> {
    if (!this.orbMenu) {
      this.orbMenu = await Menu.new({
        items: [
          {
            id: "open",
            text: "打开 Folio",
            action: () => void invoke("show_quick"),
          },
          {
            id: "hide",
            text: "隐藏悬浮球",
            action: () => void invoke("hide_orb"),
          },
          {
            id: "quit",
            text: "退出 Folio",
            action: () => void invoke("request_quit"),
          },
        ],
      });
    }
    await this.orbMenu.popup(undefined, getCurrentWindow());
  }

  async requestCollapse(): Promise<number> {
    return invoke<number>("request_collapse");
  }

  async confirmCollapse(requestId: number): Promise<boolean> {
    return invoke<boolean>("confirm_collapse", { requestId });
  }

  async rejectCollapse(requestId: number): Promise<void> {
    await invoke("reject_collapse", { requestId });
  }

  async setComposerMode(_mode: ComposerMode): Promise<void> {
    await invoke("set_composer_mode", { expanded: _mode === "full" });
  }

  async setPinned(pinned: boolean): Promise<void> {
    await invoke("set_pinned", { pinned });
  }

  async startWindowDrag(): Promise<void> {
    await getCurrentWindow().startDragging();
  }

  async exportWorkspaceFile(content: string): Promise<string | null> {
    const path = await save({
      defaultPath: `folio-workspace-${new Date().toISOString().slice(0, 10)}.json`,
      filters: [{ name: "Folio workspace", extensions: ["json"] }],
    });
    if (!path) {
      return null;
    }
    await invoke("write_workspace_file", { path, content });
    return path;
  }

  async importWorkspaceFile(): Promise<{ content: string; source: string } | null> {
    const path = await open({
      multiple: false,
      directory: false,
      filters: [{ name: "Folio workspace", extensions: ["json"] }],
    });
    if (!path || Array.isArray(path)) {
      return null;
    }
    const content = await invoke<string>("read_workspace_file", { path });
    return { content, source: path };
  }

  async createSafetyBackup(content: string): Promise<string> {
    return invoke<string>("create_safety_backup", { content });
  }

  async takeStartupWarning(): Promise<string | null> {
    return invoke<string | null>("take_startup_warning");
  }

  async onQuitRequested(handler: () => Promise<void>): Promise<() => void> {
    return listen("folio://before-quit", () => {
      void handler();
    });
  }

  async onDefaultOpenRequested(handler: () => void): Promise<() => void> {
    return listen("folio://default-open", handler);
  }

  async onCollapseRequested(handler: (request: CollapseRequest) => void): Promise<() => void> {
    return listen<CollapseRequest>("folio://before-collapse", (event) => handler(event.payload));
  }

  async confirmQuit(): Promise<void> {
    await invoke("confirm_quit");
  }
}
