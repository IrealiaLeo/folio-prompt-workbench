import { MemoryWorkspaceRepository } from "../../src/infrastructure/memory-workspace-repository";
import type { LibraryPrompt } from "../../src/domain/models";
import type { PlatformAdapter, WindowEntry } from "../../src/platform/platform-adapter";
import { ComposerView } from "../../src/ui/composer-view";
import { OrbView } from "../../src/ui/orb-view";
import "../../src/styles.css";

class CountingRepository extends MemoryWorkspaceRepository {
  saveLibraryPromptCalls = 0;

  override async saveLibraryPrompt(prompt: LibraryPrompt): Promise<void> {
    this.saveLibraryPromptCalls += 1;
    await super.saveLibraryPrompt(prompt);
  }
}

class BrowserTestPlatform implements PlatformAdapter {
  async getWindowEntry(): Promise<WindowEntry> { return "composer"; }
  async copyText(_text: string): Promise<void> {}
  async openComposer(): Promise<void> {}
  async showOrbContextMenu(): Promise<void> {}
  async requestCollapse(): Promise<number> { return 1; }
  async confirmCollapse(_requestId: number): Promise<boolean> { return true; }
  async rejectCollapse(_requestId: number): Promise<void> {}
  async setComposerMode(_mode: "quick" | "full"): Promise<void> {}
  async setPinned(_pinned: boolean): Promise<void> {}
  async startWindowDrag(): Promise<void> {}
  async exportWorkspaceFile(_content: string): Promise<string | null> { return null; }
  async importWorkspaceFile(): Promise<{ content: string; source: string } | null> { return null; }
  async createSafetyBackup(_content: string): Promise<string> { return "test"; }
  async takeStartupWarning(): Promise<string | null> { return null; }
  async onQuitRequested(_handler: () => Promise<void>): Promise<() => void> { return () => undefined; }
  async onDefaultOpenRequested(_handler: () => void): Promise<() => void> { return () => undefined; }
  async onCollapseRequested(_handler: (request: { requestId: number }) => void): Promise<() => void> { return () => undefined; }
  async confirmQuit(): Promise<void> {}
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function cardById(promptId: string): HTMLElement {
  const card = document.querySelector<HTMLElement>(`.library-item[data-prompt-id="${promptId}"]`);
  assert(card, `card missing: ${promptId}`);
  return card;
}

function groupByFolderId(folderId: string): HTMLElement {
  const heading = document.querySelector<HTMLElement>(`.library-group-heading[data-folder-id="${folderId}"]`);
  const group = heading?.closest<HTMLElement>(".library-group");
  assert(group, `folder group missing: ${folderId}`);
  return group;
}

function dispatchPointer(
  target: HTMLElement,
  type: "pointerdown" | "pointermove" | "pointerup",
  clientX: number,
  clientY: number,
): void {
  target.dispatchEvent(new PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    pointerId: 1,
    pointerType: "mouse",
    button: 0,
    buttons: type === "pointerup" ? 0 : 1,
    clientX,
    clientY,
  }));
}

async function waitFor(predicate: () => boolean, message: string): Promise<void> {
  const deadline = performance.now() + 1500;
  while (!predicate()) {
    if (performance.now() > deadline) throw new Error(message);
    await new Promise((resolve) => window.setTimeout(resolve, 10));
  }
}

function editorText(): string {
  return document.querySelector<HTMLElement>(".cm-content")?.textContent ?? "";
}

async function run(): Promise<void> {
  const repository = new CountingRepository();
  const initial = await repository.loadWorkspace();
  const orphan: LibraryPrompt = {
    ...initial.libraryPrompts[0]!,
    id: "prompt-browser-unclassified",
    title: "未分类拖拽验证",
    content: "UNCLASSIFIED_INSERT_TOKEN",
    folderId: "missing-folder",
  };
  await repository.saveLibraryPrompt(orphan);
  repository.saveLibraryPromptCalls = 0;

  const root = document.querySelector<HTMLElement>("#app");
  assert(root, "app root missing");
  const view = new ComposerView(root, repository, new BrowserTestPlatform());
  await view.mount();
  const composerBrand = root.querySelector<HTMLImageElement>(".brand-icon");
  assert(composerBrand, "composer brand icon missing");
  assert(composerBrand.src.startsWith("data:image/svg+xml"), "composer brand master was not rendered as SVG");
  assert(!root.querySelector(".brand-context"), "extra brand explanation remained in the titlebar");
  const settingsButton = root.querySelector<HTMLButtonElement>('[data-action="settings"]');
  assert(settingsButton, "settings button missing");
  assert(settingsButton.querySelector("svg"), "settings gear icon missing");
  assert(settingsButton.textContent?.trim() === "", "settings entry contains visible text");
  assert(settingsButton.getAttribute("aria-label") === "打开设置" && settingsButton.title === "设置", "settings accessibility labels missing");
  for (const action of ["pin", "collapse", "mode"]) {
    const button = root.querySelector<HTMLButtonElement>(`[data-action="${action}"]`);
    assert(button?.querySelector("svg") && button.getAttribute("aria-label") && button.title, `window control incomplete: ${action}`);
  }
  const viewInternals = view as unknown as {
    insertLibraryPrompt(prompt: LibraryPrompt): void;
  };
  const productionInsert = viewInternals.insertLibraryPrompt.bind(view);
  let insertCalls = 0;
  viewInternals.insertLibraryPrompt = (prompt) => {
    insertCalls += 1;
    productionInsert(prompt);
  };
  root.querySelector<HTMLButtonElement>('[data-action="library"]')?.click();

  const initialFolder = groupByFolderId("folder-product");
  const initialFolderHeading = initialFolder.querySelector<HTMLElement>(".library-group-heading")!;
  assert(!initialFolder.classList.contains("is-collapsed"), "folder was not expanded by default");
  initialFolderHeading.click();
  assert(initialFolder.classList.contains("is-collapsed"), "folder heading did not collapse its Prompt list");
  initialFolderHeading.click();
  assert(!initialFolder.classList.contains("is-collapsed"), "folder heading did not expand its Prompt list");

  async function verifyDrag(promptId: string, targetFolderId: string): Promise<void> {
    const card = cardById(promptId);
    const beforeEditor = editorText();
    const targetGroup = groupByFolderId(targetFolderId);
    const targetHeading = targetGroup.querySelector<HTMLElement>(".library-group-heading")!;
    const allGroups = [...document.querySelectorAll<HTMLElement>(".library-group")];
    const callsBefore = repository.saveLibraryPromptCalls;
    const insertCallsBefore = insertCalls;
    dispatchPointer(card, "pointerdown", 10, 10);
    dispatchPointer(targetHeading, "pointermove", 40, 40);
    assert(card.classList.contains("is-dragging"), "card did not enter dragging state");
    assert(allGroups.every((group) => group.classList.contains("is-drag-collapsed")), "not every folder collapsed");
    assert(targetGroup.classList.contains("is-drop-target"), "target folder was not highlighted");
    assert(window.getSelection()?.toString() === "", "drag gesture selected page text");
    dispatchPointer(targetHeading, "pointerup", 40, 40);
    card.dispatchEvent(new MouseEvent("click", { bubbles: true }));

    await waitFor(
      () => repository.saveLibraryPromptCalls === callsBefore + 1,
      "folder assignment did not persist exactly once",
    );
    const persisted = await repository.loadWorkspace();
    assert(persisted.libraryPrompts.find((prompt) => prompt.id === promptId)?.folderId === targetFolderId, "folderId not persisted");
    await waitFor(() => groupByFolderId(targetFolderId).contains(cardById(promptId)), "card did not refresh into target folder");
    assert(editorText() === beforeEditor, "drag gesture or trailing click inserted Prompt content");
    assert(insertCalls === insertCallsBefore, "drag gesture called insertLibraryPrompt");
    assert(!document.querySelector(".drag-preview"), "ghost remained after drag");
    assert(!document.querySelector(".is-dragging"), "is-dragging remained after drag");
    assert(!document.querySelector(".is-drop-target"), "is-drop-target remained after drag");
    assert(!document.querySelector(".is-drag-collapsed"), "is-drag-collapsed remained after drag");
  }

  const foldered = initial.libraryPrompts.find((prompt) => prompt.folderId === "folder-product")!;
  await verifyDrag(foldered.id, "folder-development");
  await verifyDrag(orphan.id, "folder-product");

  await new Promise((resolve) => window.setTimeout(resolve, 0));
  const clickable = cardById(orphan.id);
  const beforeClick = editorText();
  const insertCallsBeforeClick = insertCalls;
  clickable.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  const afterClick = editorText();
  assert(afterClick !== beforeClick, "normal card click did not insert");
  assert(insertCalls === insertCallsBeforeClick + 1, "normal card click did not call insertLibraryPrompt exactly once");
  assert(afterClick.split(orphan.content).length - 1 === beforeClick.split(orphan.content).length, "normal click inserted more than once");
  assert(afterClick.startsWith(`## ${orphan.title}`), "Prompt was not inserted as a level-two section at the current cursor");
  assert(!document.querySelector<HTMLDialogElement>(".library-dialog")?.open, "insert window stayed open after insertion");

  root.querySelector<HTMLButtonElement>('[data-action="library"]')?.click();
  cardById(orphan.id).querySelector<HTMLButtonElement>('[data-library-action="edit"]')?.click();
  const editDialog = document.querySelector<HTMLDialogElement>(".library-form-dialog");
  const editForm = editDialog?.querySelector<HTMLFormElement>("form");
  const tagStrip = editDialog?.querySelector<HTMLElement>("[data-selected-tags]");
  assert(editDialog?.open && editForm && tagStrip, "Prompt edit form did not open");
  const tagButtons = [...tagStrip.querySelectorAll<HTMLButtonElement>(".tag-chip")];
  assert(tagButtons.length === initial.tags.length, "Prompt edit form did not render every existing tag");
  const addTagButton = tagStrip.querySelector<HTMLButtonElement>(".tag-add-button");
  assert(addTagButton && tagStrip.firstElementChild === addTagButton, "new-tag button is not first in the tag row");
  assert(!editDialog?.querySelector('input[name="library-tag-input"]'), "legacy enter-to-create tag input remained");
  assert(tagButtons.every((button) => button.textContent?.startsWith("#")), "Prompt edit tags did not use #label chips");
  assert(!tagStrip.querySelector(".tag-chip-action"), "Prompt edit tags still show rename or delete actions");
  const tagStripStyle = getComputedStyle(tagStrip);
  assert(tagStripStyle.flexWrap === "nowrap" && tagStripStyle.overflowX === "auto", "Prompt edit tags are not a horizontal scroller");
  const firstTag = tagButtons[0]!;
  const pressedBefore = firstTag.getAttribute("aria-pressed");
  firstTag.click();
  const refreshedFirstTag = tagStrip.querySelector<HTMLButtonElement>(".tag-chip")!;
  assert(refreshedFirstTag.getAttribute("aria-pressed") !== pressedBefore, "Prompt edit tag could not be selected or deselected");
  assert(getComputedStyle(editForm).overflowY === "auto", "Prompt edit form does not scroll vertically");
  editForm.scrollTop = editForm.scrollHeight;
  await new Promise((resolve) => window.requestAnimationFrame(resolve));
  assert(editForm.scrollHeight <= editForm.clientHeight || editForm.scrollTop > 0, "Prompt edit form could not scroll to its lower content");

  addTagButton.click();
  const tagFormDialog = document.querySelector<HTMLDialogElement>(".tag-form-dialog");
  const tagForm = tagFormDialog?.querySelector<HTMLFormElement>("form");
  const tagName = tagForm?.querySelector<HTMLInputElement>('input[name="tag-name"]');
  assert(tagFormDialog?.open && tagForm && tagName, "clicking new-tag button did not open the tag form");
  tagName.value = "发布检查";
  tagForm.requestSubmit();
  await waitFor(() => !tagFormDialog.open, "new-tag form did not close after creation");
  const workspaceAfterTag = await repository.loadWorkspace();
  assert(workspaceAfterTag.tags.includes("发布检查"), "new tag was not persisted");
  const createdTag = tagStrip.querySelector<HTMLButtonElement>(".tag-chip[aria-pressed='true']:last-of-type");
  assert(createdTag?.textContent === "#发布检查", "new tag was not selected after creation");

  editDialog.querySelector<HTMLButtonElement>("[data-close-library-form]")?.click();
  root.querySelector<HTMLButtonElement>('[data-action="new-folder"]')?.click();
  const folderDialog = document.querySelector<HTMLDialogElement>(".folder-form-dialog");
  const folderForm = folderDialog?.querySelector<HTMLFormElement>("form");
  assert(folderDialog?.open && folderForm, "folder management did not open");
  assert(folderDialog.querySelectorAll(".folder-management-row").length === initial.folders.length, "folder management did not list existing folders");
  folderDialog.querySelector<HTMLButtonElement>('[aria-label="重命名 内容与运营"]')?.click();
  const folderName = folderForm.querySelector<HTMLInputElement>('input[name="folder-name"]')!;
  folderName.value = "内容增长";
  folderForm.requestSubmit();
  await waitFor(
    () => Boolean(document.querySelector<HTMLButtonElement>('[aria-label="删除 内容增长"]')),
    "renamed folder did not refresh in management",
  );
  let workspaceAfterFolder = await repository.loadWorkspace();
  const renamedFolder = workspaceAfterFolder.folders.find((folder) => folder.name === "内容增长");
  assert(renamedFolder, "folder rename was not persisted");
  document.querySelector<HTMLButtonElement>('[aria-label="删除 内容增长"]')?.click();
  const folderDeleteDialog = document.querySelector<HTMLDialogElement>(".folder-delete-dialog");
  assert(folderDeleteDialog?.open, "folder deletion confirmation did not open");
  folderDeleteDialog.querySelector<HTMLButtonElement>('[data-action="confirm-delete-folder"]')?.click();
  await waitFor(() => !folderDeleteDialog.open, "folder deletion confirmation did not close");
  workspaceAfterFolder = await repository.loadWorkspace();
  assert(!workspaceAfterFolder.folders.some((folder) => folder.id === renamedFolder.id), "deleted folder remained in storage");
  assert(
    workspaceAfterFolder.libraryPrompts.filter((prompt) => prompt.id === "prompt-weekly-content").every((prompt) => prompt.folderId === "folder-inbox"),
    "Prompts from deleted folder were not reassigned to unclassified",
  );

  const orbRoot = document.createElement("div");
  document.body.append(orbRoot);
  new OrbView(orbRoot, new BrowserTestPlatform()).mount();
  const orb = orbRoot.querySelector<HTMLButtonElement>(".folio-orb");
  const orbBrand = orbRoot.querySelector<HTMLImageElement>(".orb-brand-icon");
  assert(orb?.title === "打开 Folio" && orb.getAttribute("aria-label"), "orb accessibility labels missing");
  assert(orbBrand?.src === composerBrand.src, "orb and composer use different brand masters");
  const orbStyle = getComputedStyle(orb);
  assert(
    orbStyle.backgroundColor === "rgba(0, 0, 0, 0)" || orbStyle.backgroundColor === "transparent",
    `orb has a square background layer: ${orbStyle.backgroundColor}`,
  );
  assert(orbStyle.boxShadow === "none", "orb has an unwanted shadow");
}

const result = document.querySelector<HTMLElement>("#test-result")!;
run().then(() => {
  result.dataset.status = "passed";
  result.textContent = "passed";
}).catch((error: unknown) => {
  result.dataset.status = "failed";
  result.textContent = error instanceof Error ? error.stack ?? error.message : String(error);
});
