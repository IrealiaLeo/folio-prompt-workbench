import { defineConfig } from "vitest/config";

const runtimeEnv = (globalThis as typeof globalThis & {
  process?: { env?: Record<string, string | undefined> };
}).process?.env ?? {};

export default defineConfig({
  clearScreen: false,
  server: {
    host: "127.0.0.1",
    port: 1420,
    strictPort: true,
    watch: {
      ignored: ["**/src-tauri/**"],
    },
  },
  envPrefix: ["VITE_", "TAURI_ENV_*"],
  build: {
    target: runtimeEnv.TAURI_ENV_PLATFORM === "windows" ? "chrome105" : "safari13",
    minify: runtimeEnv.TAURI_ENV_DEBUG ? false : "oxc",
    sourcemap: Boolean(runtimeEnv.TAURI_ENV_DEBUG),
  },
  test: {
    environment: "node",
    include: ["tests/**/*.test.ts"],
  },
});
