import type { LibraryPrompt, WorkspaceState } from "../domain/models";
import type { WorkspaceRepository } from "../infrastructure/workspace-repository";

type DragElement = HTMLElement;

interface PointerSession {
  pointerId: number;
  promptId: string;
  card: DragElement;
  startX: number;
  startY: number;
  dragging: boolean;
}

interface DragCoordinatorOptions {
  list: DragElement;
  repository: Pick<WorkspaceRepository, "saveLibraryPrompt">;
  getWorkspace(): WorkspaceState;
  onRefresh(): void;
  onMoved(): void;
  onError(): void;
  onStateChange(promptId: string | null): void;
}

export async function assignPromptToFolder(
  repository: Pick<WorkspaceRepository, "saveLibraryPrompt">,
  workspace: WorkspaceState,
  promptId: string,
  folderId: string,
  now = new Date().toISOString(),
): Promise<LibraryPrompt | null> {
  const prompt = workspace.libraryPrompts.find((item) => item.id === promptId);
  if (!prompt || prompt.folderId === folderId) return null;
  const updated = { ...prompt, folderId, updatedAt: now };
  await repository.saveLibraryPrompt(updated);
  Object.assign(prompt, updated);
  return updated;
}

export class LibraryDragCoordinator {
  private readonly groups = new Map<string, { group: DragElement; target: DragElement }>();
  private activeCard: DragElement | null = null;
  private pointerSession: PointerSession | null = null;
  private activeFolderId: string | null = null;
  private suppressClickPromptId: string | null = null;
  private suppressClickTimer: number | ReturnType<typeof globalThis.setTimeout> | undefined;
  private pending: Promise<void> = Promise.resolve();

  constructor(private readonly options: DragCoordinatorOptions) {}

  bindCard(card: DragElement, promptId: string): void {
    card.addEventListener("pointerdown", (event) => {
      if (event.button !== 0 || (event.target instanceof Element && event.target.closest("button, input, select, textarea, a"))) {
        return;
      }
      this.detachPointerListeners();
      this.pointerSession = {
        pointerId: event.pointerId,
        promptId,
        card,
        startX: event.clientX,
        startY: event.clientY,
        dragging: false,
      };
      window.addEventListener("pointermove", this.handlePointerMove, true);
      window.addEventListener("pointerup", this.handlePointerUp, true);
      window.addEventListener("pointercancel", this.handlePointerCancel, true);
    });
  }

  bindFolder(group: DragElement, target: DragElement, folderId: string): void {
    target.dataset.dragFolderId = folderId;
    this.groups.set(folderId, { group, target });
  }

  resetTargets(): void {
    this.finish();
    this.groups.clear();
  }

  whenSettled(): Promise<void> {
    return this.pending;
  }

  consumeClickAfterDrag(promptId: string): boolean {
    if (this.suppressClickPromptId !== promptId) return false;
    this.clearClickSuppression();
    return true;
  }

  private async assign(promptId: string, folderId: string): Promise<void> {
    try {
      const moved = await assignPromptToFolder(
        this.options.repository,
        this.options.getWorkspace(),
        promptId,
        folderId,
      );
      if (!moved) return;
      this.options.onRefresh();
      this.options.onMoved();
    } catch {
      this.options.onError();
    }
  }

  private readonly handlePointerMove = (event: PointerEvent): void => {
    const session = this.pointerSession;
    if (!session || event.pointerId !== session.pointerId) return;
    if (!session.dragging) {
      const distance = Math.hypot(event.clientX - session.startX, event.clientY - session.startY);
      if (distance < 6) return;
      session.dragging = true;
      this.activeCard = session.card;
      session.card.classList.add("is-dragging");
      this.options.list.classList.add("is-dragging-mode");
      this.groups.forEach(({ group }) => group.classList.add("is-drag-collapsed"));
      this.options.onStateChange(session.promptId);
    }
    event.preventDefault();
    this.highlightTarget(this.folderIdFromPointer(event));
  };

  private readonly handlePointerUp = (event: PointerEvent): void => {
    const session = this.pointerSession;
    if (!session || event.pointerId !== session.pointerId) return;
    this.detachPointerListeners();
    if (!session.dragging) {
      this.pointerSession = null;
      return;
    }
    event.preventDefault();
    const folderId = this.folderIdFromPointer(event) ?? this.activeFolderId;
    this.armClickSuppression(session.promptId);
    if (!folderId) {
      this.finish();
      return;
    }
    this.pending = this.assign(session.promptId, folderId).finally(() => this.finish());
  };

  private readonly handlePointerCancel = (event: PointerEvent): void => {
    if (this.pointerSession?.pointerId !== event.pointerId) return;
    this.detachPointerListeners();
    this.finish();
  };

  private folderIdFromPointer(event: PointerEvent): string | null {
    const eventTarget = event.target instanceof Element ? event.target : null;
    const pointTarget = document.elementFromPoint(event.clientX, event.clientY);
    return eventTarget?.closest<HTMLElement>("[data-drag-folder-id]")?.dataset.dragFolderId
      ?? pointTarget?.closest<HTMLElement>("[data-drag-folder-id]")?.dataset.dragFolderId
      ?? null;
  }

  private highlightTarget(folderId: string | null): void {
    this.activeFolderId = folderId;
    this.groups.forEach(({ group }, id) => group.classList.toggle("is-drop-target", id === folderId));
  }

  private armClickSuppression(promptId: string): void {
    this.suppressClickPromptId = promptId;
    window.clearTimeout(this.suppressClickTimer);
    this.suppressClickTimer = window.setTimeout(() => this.clearClickSuppression(), 0);
  }

  private detachPointerListeners(): void {
    window.removeEventListener("pointermove", this.handlePointerMove, true);
    window.removeEventListener("pointerup", this.handlePointerUp, true);
    window.removeEventListener("pointercancel", this.handlePointerCancel, true);
  }

  private finish(): void {
    this.detachPointerListeners();
    this.activeCard?.classList.remove("is-dragging");
    this.options.list.classList.remove("is-dragging-mode");
    this.groups.forEach(({ group }) => {
      group.classList.remove("is-drag-collapsed");
      group.classList.remove("is-drop-target");
    });
    this.pointerSession = null;
    this.activeCard = null;
    this.activeFolderId = null;
    this.options.onStateChange(null);
  }

  private clearClickSuppression(): void {
    window.clearTimeout(this.suppressClickTimer);
    this.suppressClickTimer = undefined;
    this.suppressClickPromptId = null;
  }
}
