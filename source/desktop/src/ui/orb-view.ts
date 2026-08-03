import type { PlatformAdapter } from "../platform/platform-adapter";
import { queryRequired } from "./dom";
import brandIconUrl from "../../src-tauri/icons/app-icon.svg?url";

export class OrbView {
  constructor(
    private readonly root: HTMLElement,
    private readonly platform: PlatformAdapter,
  ) {}

  mount(): void {
    document.body.className = "orb-surface";
    this.root.innerHTML = `
      <button class="folio-orb" type="button" aria-label="打开 Folio Prompt 编辑器" title="打开 Folio">
        <span class="orb-brand-shell" aria-hidden="true"><img class="orb-brand-icon" src="${brandIconUrl}" alt="" /></span>
        <span class="orb-pulse" aria-hidden="true"></span>
      </button>
    `;

    const orb = queryRequired<HTMLButtonElement>(".folio-orb", this.root);
    const openComposer = () => {
      void this.platform.openComposer().catch(() => {
        orb.classList.add("is-error");
        window.setTimeout(() => orb.classList.remove("is-error"), 800);
      });
    };

    const dragThreshold = 6;
    let pressOrigin: { x: number; y: number } | null = null;
    let dragging = false;

    orb.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) {
        return;
      }
      pressOrigin = { x: event.clientX, y: event.clientY };
      dragging = false;
      event.preventDefault();
    });
    orb.addEventListener("pointermove", (event) => {
      if (!pressOrigin || dragging) {
        return;
      }
      const distance = Math.hypot(
        event.clientX - pressOrigin.x,
        event.clientY - pressOrigin.y,
      );
      if (distance < dragThreshold) {
        return;
      }
      dragging = true;
      orb.classList.add("is-dragging");
      void this.platform.startWindowDrag().finally(() => {
        window.setTimeout(() => orb.classList.remove("is-dragging"), 80);
      });
    });
    orb.addEventListener("pointerup", (event) => {
      if (event.button !== 0 || !pressOrigin) {
        return;
      }
      const shouldOpen = !dragging;
      pressOrigin = null;
      dragging = false;
      if (shouldOpen) {
        openComposer();
      }
    });
    orb.addEventListener("pointercancel", () => {
      pressOrigin = null;
      dragging = false;
      orb.classList.remove("is-dragging");
    });
    orb.addEventListener("click", (event) => {
      // Pointer activation is handled above so a short click and a window drag
      // can be distinguished. detail === 0 preserves keyboard activation.
      if (event.detail === 0) {
        openComposer();
      }
    });
    orb.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      void this.platform.showOrbContextMenu().catch(() => {
        orb.classList.add("is-error");
        window.setTimeout(() => orb.classList.remove("is-error"), 800);
      });
    });
  }
}
