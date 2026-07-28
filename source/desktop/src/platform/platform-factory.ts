import { isTauriRuntime } from "../infrastructure/repository-factory";
import { BrowserPlatformAdapter } from "./browser-platform-adapter";
import type { PlatformAdapter } from "./platform-adapter";
import { TauriPlatformAdapter } from "./tauri-platform-adapter";

export function createPlatformAdapter(): PlatformAdapter {
  return isTauriRuntime()
    ? new TauriPlatformAdapter()
    : new BrowserPlatformAdapter();
}
