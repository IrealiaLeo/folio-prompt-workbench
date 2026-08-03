import { describe, expect, it } from "vitest";
import packageJson from "../package.json";
import tauriConfig from "../src-tauri/tauri.conf.json";
import cargoManifest from "../src-tauri/Cargo.toml?raw";
import loggingSource from "../src-tauri/src/logging.rs?raw";
import modelsSource from "../src/domain/models.ts?raw";
import versionFile from "../VERSION?raw";

const VERSION = "0.1.0-alpha.3.v3.2";
const IDENTIFIER = "app.folio.prompt.v3preview";

describe("V3 Preview application identity", () => {
  it("isolates the development installer and data from other Folio lines", () => {
    expect(tauriConfig.productName).toBe("Folio V3 Preview");
    expect(tauriConfig.identifier).toBe(IDENTIFIER);
    expect(tauriConfig.app.windows.map((window) => window.title)).toEqual([
      "Folio V3 Preview",
      "Folio V3 Preview Prompt Composer",
    ]);
    expect(loggingSource).toContain(`const APP_IDENTIFIER: &str = "${IDENTIFIER}";`);
  });

  it("keeps all active release version sources aligned", () => {
    expect(packageJson.version).toBe(VERSION);
    expect(tauriConfig.version).toBe(VERSION);
    expect(versionFile.trim()).toBe(VERSION);
    expect(cargoManifest).toContain(`version = "${VERSION}"`);
    expect(modelsSource).toContain(`APP_VERSION = "${VERSION}"`);
  });
});
