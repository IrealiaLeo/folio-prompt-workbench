import "./styles.css";
import { createWorkspaceRepository } from "./infrastructure/repository-factory";
import { createPlatformAdapter } from "./platform/platform-factory";
import { ComposerView } from "./ui/composer-view";
import { OrbView } from "./ui/orb-view";

function renderFatalError(root: HTMLElement, error: unknown): void {
  root.innerHTML = `
    <section class="fatal-error">
      <span>Folio 没有正常启动</span>
      <h1>无法打开本地工作区</h1>
      <p></p>
      <button type="button">重新加载</button>
    </section>
  `;
  const message = root.querySelector("p");
  const reload = root.querySelector("button");
  if (message) {
    message.textContent = error instanceof Error ? error.message : "发生未知错误。";
  }
  reload?.addEventListener("click", () => window.location.reload());
}

async function bootstrap(): Promise<void> {
  const root = document.querySelector<HTMLElement>("#app");
  if (!root) {
    throw new Error("Application root is missing.");
  }

  const platform = createPlatformAdapter();
  const entry = await platform.getWindowEntry();
  if (entry === "orb") {
    new OrbView(root, platform).mount();
    return;
  }

  const composer = new ComposerView(root, createWorkspaceRepository(), platform);
  try {
    await composer.mount();
    await platform.onQuitRequested(async () => {
      const saved = await composer.flushBeforeQuit(true);
      if (saved) {
        await platform.confirmQuit();
      }
    });
  } catch (error) {
    renderFatalError(root, error);
  }
}

void bootstrap().catch((error: unknown) => {
  const root = document.querySelector<HTMLElement>("#app");
  if (root) {
    renderFatalError(root, error);
  }
});
