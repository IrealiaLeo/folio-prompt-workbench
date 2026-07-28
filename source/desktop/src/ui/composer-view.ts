import {
  APP_VERSION,
  MAX_VERSIONS,
  type ComposerMode,
  type PromptVersion,
  type ReusableBlock,
  type WorkspaceState,
} from "../domain/models";
import {
  extractSections,
  insertAtRange,
  makeReusableInsertion,
  suggestedTitle,
} from "../domain/markdown";
import { createVersionLabel, makeId } from "../domain/seed";
import { parseWorkspaceExport, serializeWorkspace } from "../domain/workspace-transfer";
import type { WorkspaceRepository } from "../infrastructure/workspace-repository";
import type { PlatformAdapter } from "../platform/platform-adapter";
import { createElement, formatTimestamp, queryRequired } from "./dom";
import { MarkdownEditor } from "./markdown-editor";

interface EditorRange {
  start: number;
  end: number;
  scrollTop: number;
  scrollLeft: number;
}

interface SelectionSnapshot {
  start: number;
  end: number;
  content: string;
  revision: number;
}

type SaveStatus = "saved" | "saving" | "failed";

export class ComposerView {
  private workspace: WorkspaceState | null = null;
  private mode: ComposerMode = "quick";
  private pinned = true;
  private saveTimer: number | undefined;
  private saveQueue: Promise<void> = Promise.resolve();
  private documentRevision = 0;
  private insertionRange: EditorRange = { start: 0, end: 0, scrollTop: 0, scrollLeft: 0 };
  private insertionHighlight: { start: number; end: number } | null = null;
  private selectionSnapshot: SelectionSnapshot | null = null;
  private paletteCommitted = false;
  private pendingReusableContent = "";
  private outlineExpanded = false;

  private title!: HTMLInputElement;
  private editor!: MarkdownEditor;
  private saveStatus!: HTMLElement;
  private characterCount!: HTMLElement;
  private sectionCount!: HTMLElement;
  private sectionContext!: HTMLElement;
  private selectionAction!: HTMLButtonElement;
  private paletteDialog!: HTMLDialogElement;
  private paletteSearch!: HTMLInputElement;
  private paletteList!: HTMLElement;
  private reusableDialog!: HTMLDialogElement;
  private reusableForm!: HTMLFormElement;
  private reusableTitle!: HTMLInputElement;
  private reusableCategory!: HTMLSelectElement;
  private reusableContent!: HTMLTextAreaElement;
  private outlineList!: HTMLElement;
  private outlinePane!: HTMLElement;
  private outlineToggle!: HTMLButtonElement;
  private outlineCount!: HTMLElement;
  private versionsDialog!: HTMLDialogElement;
  private versionList!: HTMLElement;
  private modeButton!: HTMLButtonElement;
  private pinButton!: HTMLButtonElement;

  constructor(
    private readonly root: HTMLElement,
    private readonly repository: WorkspaceRepository,
    private readonly platform: PlatformAdapter,
  ) {}

  async mount(): Promise<void> {
    document.body.className = "composer-surface";
    document.body.dataset.composerMode = this.mode;
    this.renderShell();
    this.cacheElements();
    this.bindEvents();

    await this.repository.initialize();
    this.workspace = await this.repository.loadWorkspace();
    this.renderWorkspace();
    this.updateOutlinePresentation();
    this.editor.focus();
    const startupWarning = await this.platform.takeStartupWarning();
    if (startupWarning) {
      this.toast(startupWarning, "error");
    }
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <section class="composer" aria-label="Folio Prompt 编辑器">
        <header class="titlebar" data-drag-region>
          <div class="brand-lockup">
            <span class="mini-mark" aria-hidden="true"><i></i><i></i></span>
            <span class="brand-name">Folio</span>
            <span class="brand-context">本地写作</span>
          </div>
          <div class="window-actions">
            <span class="save-status" data-save-status="saved" aria-live="polite">已保存</span>
            <span class="version-label">v${APP_VERSION}</span>
            <button class="icon-button is-active" data-action="pin" type="button" aria-pressed="true" aria-label="当前窗口保持置顶，点击取消" title="取消置顶">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 4 6 0-1 5 3 3v2H7v-2l3-3-1-5Z"/><path d="M12 14v7"/></svg>
            </button>
            <button class="icon-button" data-action="collapse" type="button" aria-label="收起为悬浮球" title="收起">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12h12"/></svg>
            </button>
            <button class="icon-button" data-action="mode" type="button" aria-label="进入全屏" title="全屏">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4H4v4M16 4h4v4M20 16v4h-4M4 16v4h4"/></svg>
            </button>
          </div>
        </header>

        <div class="workspace-shell">
          <aside class="outline-pane is-collapsed" aria-label="Prompt 大纲">
            <button class="outline-toggle" data-action="outline-toggle" type="button" aria-expanded="false">
              <span>大纲</span>
              <small data-outline-count>0</small>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 7 5 5-5 5"/></svg>
            </button>
            <div class="outline-content">
              <header><span>OUTLINE</span><small>结构导航</small></header>
              <nav class="outline-list"></nav>
            </div>
          </aside>

          <div class="document-column">
            <div class="document-heading">
              <input class="prompt-title" aria-label="Prompt 标题" maxlength="120" />
              <div class="document-tools">
                <button class="text-button" data-action="versions" type="button">版本</button>
              </div>
            </div>

            <div class="paper">
              <div class="section-context"><span></span><strong>开始写作</strong></div>
              <div class="prompt-editor"></div>
              <button class="selection-action" type="button" hidden>保存选中内容</button>
            </div>
          </div>
        </div>

        <footer class="composer-footer">
          <div class="document-stats">
            <span><strong data-stat="characters">0</strong> 字符</span>
            <span><strong data-stat="sections">0</strong> 章节</span>
            <span class="local-note">仅保存在本机</span>
          </div>
          <div class="primary-actions">
            <button class="reuse-button" data-action="palette" type="button">
              <span>＋</span> 复用 <kbd>Ctrl K</kbd>
            </button>
            <button class="icon-button footer-icon" data-action="save-prompt" type="button" aria-label="整篇存入复用库" title="整篇存入复用库">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-3.5L6 20V4Z"/><path d="M9 9h6M12 6v6"/></svg>
            </button>
            <button class="copy-button" data-action="copy" type="button" aria-label="复制 Prompt" title="复制成功后收起">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
            </button>
          </div>
        </footer>
      </section>

      <dialog class="folio-dialog palette-dialog">
        <header class="dialog-search">
          <span aria-hidden="true">⌕</span>
          <input type="search" placeholder="搜索规范、格式、验收标准…" autocomplete="off" />
          <kbd>Esc</kbd>
        </header>
        <div class="dialog-caption"><span>插入到当前光标</span><button type="button" data-action="new-reusable">＋ 新建</button></div>
        <div class="palette-list"></div>
      </dialog>

      <dialog class="folio-dialog form-dialog reusable-dialog">
        <form method="dialog">
          <header class="dialog-title"><div><small>REUSABLE TEXT</small><h2>保存为复用内容</h2></div><button type="button" class="icon-button" data-close-reusable aria-label="关闭">×</button></header>
          <label><span>名称</span><input name="title" required maxlength="60" /></label>
          <label><span>类型</span><select name="category"><option>短指令</option><option>章节</option><option>完整 Prompt</option></select></label>
          <label><span>内容</span><textarea name="content" required rows="9"></textarea></label>
          <footer><button type="button" class="secondary-button" data-close-reusable>取消</button><button type="submit" class="primary-button">保存</button></footer>
        </form>
      </dialog>

      <dialog class="folio-dialog side-dialog versions-dialog">
        <header class="dialog-title"><div><small>HISTORY</small><h2>版本快照</h2></div><button class="icon-button" data-close aria-label="关闭">×</button></header>
        <div class="create-version"><span>保存一个可恢复节点</span><button class="primary-button" data-action="create-version">创建版本</button></div>
        <div class="version-list"></div>
      </dialog>

      <div class="toast-region" aria-live="polite"></div>
    `;
  }

  private cacheElements(): void {
    this.title = queryRequired<HTMLInputElement>(".prompt-title", this.root);
    const editorHost = queryRequired<HTMLElement>(".prompt-editor", this.root);
    this.editor = new MarkdownEditor(editorHost, {
      onChange: () => this.onDocumentInput(),
      onSelectionChange: () => {
        this.updateSelectionAction();
        this.updateCurrentSection();
      },
      onScroll: () => this.updateCurrentSection(),
      onBlur: () => window.setTimeout(() => this.updateSelectionAction(), 0),
      onClick: () => {
        const range = this.insertionHighlight;
        if (range && (this.editor.selectionStart < range.start || this.editor.selectionStart > range.end)) {
          this.clearInsertionHighlight();
        }
      },
      onKeydown: (event) => this.handleEditorShortcut(event),
    });
    this.saveStatus = queryRequired<HTMLElement>(".save-status", this.root);
    this.characterCount = queryRequired<HTMLElement>('[data-stat="characters"]', this.root);
    this.sectionCount = queryRequired<HTMLElement>('[data-stat="sections"]', this.root);
    this.sectionContext = queryRequired<HTMLElement>(".section-context strong", this.root);
    this.selectionAction = queryRequired<HTMLButtonElement>(".selection-action", this.root);
    this.paletteDialog = queryRequired<HTMLDialogElement>(".palette-dialog", this.root);
    this.paletteSearch = queryRequired<HTMLInputElement>(".palette-dialog input", this.root);
    this.paletteList = queryRequired<HTMLElement>(".palette-list", this.root);
    this.reusableDialog = queryRequired<HTMLDialogElement>(".reusable-dialog", this.root);
    this.reusableForm = queryRequired<HTMLFormElement>(".reusable-dialog form", this.root);
    this.reusableTitle = queryRequired<HTMLInputElement>('input[name="title"]', this.reusableForm);
    this.reusableCategory = queryRequired<HTMLSelectElement>('select[name="category"]', this.reusableForm);
    this.reusableContent = queryRequired<HTMLTextAreaElement>('textarea[name="content"]', this.reusableForm);
    this.outlineList = queryRequired<HTMLElement>(".outline-list", this.root);
    this.outlinePane = queryRequired<HTMLElement>(".outline-pane", this.root);
    this.outlineToggle = queryRequired<HTMLButtonElement>(".outline-toggle", this.root);
    this.outlineCount = queryRequired<HTMLElement>("[data-outline-count]", this.root);
    this.versionsDialog = queryRequired<HTMLDialogElement>(".versions-dialog", this.root);
    this.versionList = queryRequired<HTMLElement>(".version-list", this.root);
    this.modeButton = queryRequired<HTMLButtonElement>('[data-action="mode"]', this.root);
    this.pinButton = queryRequired<HTMLButtonElement>('[data-action="pin"]', this.root);
  }

  private bindEvents(): void {
    this.title.addEventListener("input", () => this.onDocumentInput());
    this.root.addEventListener("pointerdown", (event) => {
      const target = event.target instanceof Element ? event.target : null;
      if (this.insertionHighlight && !target?.closest(".prompt-editor")) {
        this.clearInsertionHighlight();
      }
    });

    this.root.addEventListener("click", (event) => {
      const target = event.target instanceof Element ? event.target.closest<HTMLElement>("[data-action]") : null;
      if (target?.dataset.action) {
        void this.handleAction(target.dataset.action);
      }
    });

    const dragRegion = queryRequired<HTMLElement>("[data-drag-region]", this.root);
    dragRegion.addEventListener("pointerdown", (event) => {
      const interactiveTarget = event.target instanceof Element
        ? event.target.closest("button, input, textarea, select, a")
        : null;
      if (event.button === 0 && !interactiveTarget) {
        void this.platform.startWindowDrag();
      }
    });

    this.selectionAction.addEventListener("mousedown", (event) => event.preventDefault());
    this.selectionAction.addEventListener("click", () => this.openReusableForSelection());
    this.paletteSearch.addEventListener("input", () => this.renderPalette());
    this.paletteDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.paletteDialog));
    this.paletteDialog.addEventListener("close", () => {
      if (!this.paletteCommitted) {
        this.editor.focus();
        this.editor.setSelectionRange(this.insertionRange.start, this.insertionRange.end);
        this.editor.scrollTop = this.insertionRange.scrollTop;
        this.editor.scrollLeft = this.insertionRange.scrollLeft;
      }
      this.paletteCommitted = false;
    });
    this.reusableDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.reusableDialog));
    this.versionsDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.versionsDialog));
    this.reusableForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.saveReusableFromForm();
    });
    for (const closeButton of this.root.querySelectorAll<HTMLButtonElement>("[data-close-reusable]")) {
      closeButton.addEventListener("click", () => this.reusableDialog.close());
    }

    for (const closeButton of this.root.querySelectorAll<HTMLButtonElement>("[data-close]")) {
      closeButton.addEventListener("click", () => {
        const dialog = closeButton.closest<HTMLDialogElement>("dialog");
        dialog?.close();
      });
    }
  }

  private renderWorkspace(): void {
    const workspace = this.requireWorkspace();
    this.title.value = workspace.prompt.title;
    this.editor.setValue(workspace.prompt.content);
    this.renderDocumentMeta();
    this.renderPalette();
    this.renderOutline();
    this.renderVersions();
    this.setSaveStatus("saved");
  }

  private onDocumentInput(): void {
    const workspace = this.requireWorkspace();
    this.insertionHighlight = null;
    this.documentRevision += 1;
    this.selectionSnapshot = null;
    workspace.prompt = {
      ...workspace.prompt,
      title: this.title.value,
      content: this.editor.getValue(),
      updatedAt: new Date().toISOString(),
    };
    this.renderDocumentMeta();
    this.scheduleSave();
  }

  private scheduleSave(): void {
    this.setSaveStatus("saving");
    window.clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      void this.savePromptNow();
    }, 450);
  }

  private savePromptNow(): Promise<boolean> {
    const revision = this.documentRevision;
    const snapshot = structuredClone(this.requireWorkspace().prompt);
    let result = false;

    const operation = this.saveQueue.then(async () => {
      try {
        await this.repository.savePrompt(snapshot);
        result = true;
        if (revision === this.documentRevision) {
          this.setSaveStatus("saved");
        }
      } catch {
        if (revision === this.documentRevision) {
          this.setSaveStatus("failed");
          this.toast("草稿保存失败，请不要关闭窗口。", "error");
        }
      }
    });
    this.saveQueue = operation.catch(() => undefined);
    return operation.then(() => result);
  }

  async flushBeforeQuit(): Promise<boolean> {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    while (true) {
      const revision = this.documentRevision;
      const saved = await this.savePromptNow();
      if (!saved) {
        return false;
      }
      if (revision === this.documentRevision) {
        return true;
      }
    }
  }

  private setSaveStatus(status: SaveStatus): void {
    const labels: Record<SaveStatus, string> = {
      saved: "已保存",
      saving: "保存中…",
      failed: "保存失败",
    };
    this.saveStatus.dataset.saveStatus = status;
    this.saveStatus.textContent = labels[status];
  }

  private renderDocumentMeta(): void {
    const content = this.editor.getValue();
    const sections = extractSections(content);
    this.characterCount.textContent = String(content.length);
    this.sectionCount.textContent = String(sections.length);
    this.updateCurrentSection();
    this.renderOutline();
  }

  private updateCurrentSection(): void {
    const caret = this.editor.selectionStart;
    const sections = extractSections(this.editor.getValue());
    const active = [...sections].reverse().find((section) => section.start <= caret);
    this.sectionContext.textContent = active?.title ?? "开始写作";
    for (const item of this.outlineList.querySelectorAll<HTMLElement>(".outline-item")) {
      item.classList.toggle("is-current", item.dataset.sectionStart === String(active?.start));
    }
  }

  private updateSelectionAction(): void {
    const start = this.editor.selectionStart;
    const end = this.editor.selectionEnd;
    const content = this.editor.getValue().slice(start, end);
    const valid = content.trim().length >= 3;
    this.selectionSnapshot = valid
      ? { start, end, content, revision: this.documentRevision }
      : null;
    this.selectionAction.hidden = !valid;
  }

  private handleEditorShortcut(event: KeyboardEvent): boolean {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      this.openPalette();
      return true;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "s") {
      event.preventDefault();
      void this.savePromptNow();
      return true;
    }
    if (
      (event.ctrlKey || event.metaKey)
      && event.shiftKey
      && event.key.toLowerCase() === "c"
    ) {
      event.preventDefault();
      void this.copyAndCollapse();
      return true;
    }
    return false;
  }

  private async handleAction(action: string): Promise<void> {
    switch (action) {
      case "collapse":
        await this.platform.collapseComposer();
        break;
      case "mode":
        await this.toggleMode();
        break;
      case "pin":
        await this.togglePinned();
        break;
      case "versions":
        this.renderVersions();
        this.versionsDialog.showModal();
        break;
      case "palette":
        this.openPalette();
        break;
      case "save-prompt":
        this.openReusable(this.editor.getValue(), this.title.value || "完整 Prompt", "完整 Prompt");
        break;
      case "outline-toggle":
        this.toggleOutline();
        break;
      case "import":
        await this.importWorkspace();
        break;
      case "export":
        await this.exportWorkspace();
        break;
      case "copy":
        await this.copyAndCollapse();
        break;
      case "new-reusable":
        this.paletteCommitted = true;
        this.paletteDialog.close();
        this.openReusable("", "", "章节");
        break;
      case "create-version":
        await this.createVersion();
        break;
      default:
        break;
    }
  }

  private async toggleMode(): Promise<void> {
    const nextMode: ComposerMode = this.mode === "quick" ? "full" : "quick";
    try {
      await this.platform.setComposerMode(nextMode);
      this.mode = nextMode;
      document.body.dataset.composerMode = nextMode;
      this.modeButton.title = nextMode === "quick" ? "全屏" : "返回快速窗";
      this.modeButton.setAttribute("aria-label", this.modeButton.title);
      this.updateOutlinePresentation();
    } catch {
      this.toast("窗口模式切换失败。", "error");
    }
  }

  private toggleOutline(): void {
    if (this.mode !== "quick") {
      return;
    }
    this.outlineExpanded = !this.outlineExpanded;
    this.updateOutlinePresentation();
  }

  private updateOutlinePresentation(): void {
    const expanded = this.mode === "full" || this.outlineExpanded;
    this.outlinePane.classList.toggle("is-collapsed", !expanded);
    this.outlineToggle.setAttribute("aria-expanded", String(expanded));
    this.outlineToggle.title = expanded ? "收起大纲" : "展开大纲";
  }

  private async togglePinned(): Promise<void> {
    const next = !this.pinned;
    try {
      await this.platform.setPinned(next);
      this.pinned = next;
      this.pinButton.classList.toggle("is-active", next);
      this.pinButton.setAttribute("aria-pressed", String(next));
      this.pinButton.title = next ? "取消置顶" : "保持置顶";
      this.pinButton.setAttribute(
        "aria-label",
        next ? "当前窗口保持置顶，点击取消" : "当前窗口失焦收起，点击保持置顶",
      );
      this.toast(next ? "窗口将保持置顶" : "失焦后自动收起");
    } catch {
      this.toast("窗口行为切换失败。", "error");
    }
  }

  private async copyAndCollapse(): Promise<void> {
    const content = this.getFullPrompt();
    if (!this.editor.getValue().trim()) {
      this.toast("Prompt 还是空的。", "error");
      return;
    }

    try {
      const saved = await this.flushBeforeQuit();
      if (!saved) {
        return;
      }
      await this.platform.copyText(content);
      this.toast("已复制");
      await this.platform.collapseComposer();
    } catch {
      // Failure deliberately leaves the window open: losing the user's context
      // after an unsuccessful copy would make the primary workflow unreliable.
      this.toast("复制失败，窗口已保持打开。", "error");
    }
  }

  private async exportWorkspace(): Promise<void> {
    try {
      if (!(await this.flushBeforeQuit())) {
        return;
      }
      const path = await this.platform.exportWorkspaceFile(
        serializeWorkspace(this.requireWorkspace()),
      );
      if (path) {
        this.toast("工作区已导出");
      }
    } catch {
      this.toast("导出失败，现有数据未受影响。", "error");
    }
  }

  private async importWorkspace(): Promise<void> {
    try {
      const selected = await this.platform.importWorkspaceFile();
      if (!selected) {
        return;
      }
      const incoming = parseWorkspaceExport(selected.content);
      const accepted = window.confirm(
        `将导入「${incoming.prompt.title || "未命名 Prompt"}」和 `
        + `${incoming.reusableBlocks.length} 条复用内容。\n\n`
        + "当前工作区会先自动备份，然后被替换。是否继续？",
      );
      if (!accepted) {
        return;
      }

      if (!(await this.flushBeforeQuit())) {
        return;
      }
      const currentPayload = serializeWorkspace(this.requireWorkspace());
      await this.platform.createSafetyBackup(currentPayload);
      await this.repository.replaceWorkspace(incoming);

      this.workspace = incoming;
      this.documentRevision += 1;
      this.selectionSnapshot = null;
      this.insertionHighlight = null;
      this.renderWorkspace();
      this.editor.focus();
      this.toast("导入完成，旧工作区已安全备份");
    } catch (error) {
      const message = error instanceof Error ? error.message : "未知错误";
      this.toast(`导入失败：${message}`, "error");
    }
  }

  private getFullPrompt(): string {
    const title = this.title.value.trim();
    const body = this.editor.getValue().trimEnd();
    return title ? `# ${title}\n\n${body}` : body;
  }

  private openPalette(): void {
    this.paletteCommitted = false;
    this.insertionRange = {
      start: this.editor.selectionStart,
      end: this.editor.selectionEnd,
      scrollTop: this.editor.scrollTop,
      scrollLeft: this.editor.scrollLeft,
    };
    this.paletteSearch.value = "";
    this.renderPalette();
    this.paletteDialog.showModal();
    this.paletteSearch.focus();
  }

  private renderPalette(): void {
    if (!this.workspace) {
      return;
    }
    const query = this.paletteSearch?.value.trim().toLocaleLowerCase("zh-CN") ?? "";
    const blocks = this.workspace.reusableBlocks.filter((block) =>
      `${block.title} ${block.category} ${block.content}`.toLocaleLowerCase("zh-CN").includes(query),
    );
    this.paletteList.replaceChildren();

    if (blocks.length === 0) {
      const empty = createElement("p", "empty-state");
      empty.textContent = "没有匹配内容";
      this.paletteList.append(empty);
      return;
    }

    for (const block of blocks) {
      const button = createElement("button", "palette-item");
      button.type = "button";
      const header = createElement("span", "palette-item-header");
      const category = createElement("small");
      category.textContent = block.category;
      const title = createElement("strong");
      title.textContent = block.title;
      header.append(category, title);
      const preview = createElement("span", "palette-preview");
      preview.textContent = block.content;
      button.append(header, preview);
      button.addEventListener("click", () => this.insertReusable(block));
      this.paletteList.append(button);
    }
  }

  private insertReusable(block: ReusableBlock): void {
    const insertion = makeReusableInsertion(
      block.title,
      block.content,
      block.category !== "短指令" && block.category !== "完整 Prompt",
    );
    const insertionPoint = this.insertionRange.end;
    const result = insertAtRange(
      this.editor.getValue(),
      insertionPoint,
      insertionPoint,
      insertion,
    );
    this.editor.setValue(result.content);
    this.paletteCommitted = true;
    this.paletteDialog.close();
    this.onDocumentInput();
    this.showInsertionHighlight(result.insertedStart, result.insertedEnd);
    this.restoreEditorContext(result.insertedEnd);
    this.toast(`已插入「${block.title}」`);
  }

  private clearInsertionHighlight(): void {
    if (!this.insertionHighlight) {
      return;
    }
    this.insertionHighlight = null;
    this.editor.clearInsertionHighlight();
  }

  private showInsertionHighlight(start: number, end: number): void {
    this.insertionHighlight = { start, end };
    this.editor.showInsertionHighlight(start, end);
  }

  private restoreEditorContext(caret: number): void {
    const { scrollTop, scrollLeft } = this.insertionRange;
    const restore = () => {
      this.editor.focus();
      this.editor.setSelectionRange(caret, caret);
      this.editor.scrollTop = scrollTop;
      this.editor.scrollLeft = scrollLeft;
      this.updateCurrentSection();
    };
    restore();
    window.requestAnimationFrame(restore);
  }

  private openReusableForSelection(): void {
    const snapshot = this.selectionSnapshot;
    if (
      !snapshot
      || snapshot.revision !== this.documentRevision
      || this.editor.getValue().slice(snapshot.start, snapshot.end) !== snapshot.content
    ) {
      this.updateSelectionAction();
      this.toast("选区已变化，请重新选择。", "error");
      return;
    }
    this.openReusable(snapshot.content, suggestedTitle(snapshot.content), "短指令");
  }

  private openReusable(content: string, title: string, category: string): void {
    this.pendingReusableContent = content;
    this.reusableTitle.value = title;
    this.reusableCategory.value = category;
    this.reusableContent.value = content;
    this.reusableDialog.showModal();
    this.reusableTitle.focus();
    this.reusableTitle.select();
  }

  private async saveReusableFromForm(): Promise<void> {
    const title = this.reusableTitle.value.trim();
    const content = this.reusableContent.value.trim() || this.pendingReusableContent.trim();
    if (!title || !content) {
      return;
    }
    const timestamp = new Date().toISOString();
    const block: ReusableBlock = {
      id: makeId("block"),
      title,
      category: this.reusableCategory.value,
      content,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    try {
      await this.repository.saveReusableBlock(block);
      this.requireWorkspace().reusableBlocks.unshift(block);
      this.reusableDialog.close();
      this.reusableForm.reset();
      this.pendingReusableContent = "";
      this.renderPalette();
      this.toast("已存入复用库");
    } catch {
      this.toast("复用内容保存失败。", "error");
    }
  }

  private renderOutline(): void {
    if (!this.editor) {
      return;
    }
    const sections = extractSections(this.editor.getValue());
    this.outlineCount.textContent = String(sections.length);
    this.outlineList.replaceChildren();
    if (sections.length === 0) {
      const empty = createElement("p", "empty-state");
      empty.textContent = "输入“## 标题”后会在这里生成大纲。";
      this.outlineList.append(empty);
      return;
    }
    const active = [...sections].reverse().find((section) => section.start <= this.editor.selectionStart);
    sections.forEach((section, index) => {
      const button = createElement("button", "outline-item");
      button.type = "button";
      button.dataset.sectionStart = String(section.start);
      button.classList.toggle("is-current", section.start === active?.start);
      button.innerHTML = `<span>${String(index + 1).padStart(2, "0")}</span><strong></strong>`;
      queryRequired("strong", button).textContent = section.title;
      button.addEventListener("click", () => {
        this.editor.focus();
        this.editor.setSelectionRange(section.start, section.start);
        this.editor.scrollTo(section.start);
        this.updateCurrentSection();
      });
      this.outlineList.append(button);
    });
  }

  private async createVersion(): Promise<void> {
    const prompt = this.requireWorkspace().prompt;
    const timestamp = new Date().toISOString();
    const version: PromptVersion = {
      id: makeId("version"),
      promptId: prompt.id,
      label: createVersionLabel(),
      title: prompt.title,
      content: prompt.content,
      createdAt: timestamp,
    };
    try {
      await this.repository.saveVersion(version);
      await this.repository.deleteVersionsBeyond(prompt.id, MAX_VERSIONS);
      const workspace = this.requireWorkspace();
      workspace.versions.unshift(version);
      workspace.versions = workspace.versions.slice(0, MAX_VERSIONS);
      this.renderVersions();
      this.toast("版本已创建");
    } catch {
      this.toast("版本创建失败。", "error");
    }
  }

  private renderVersions(): void {
    if (!this.workspace) {
      return;
    }
    this.versionList.replaceChildren();
    if (this.workspace.versions.length === 0) {
      const empty = createElement("p", "empty-state");
      empty.textContent = "还没有手动创建的版本。";
      this.versionList.append(empty);
      return;
    }
    for (const version of this.workspace.versions) {
      const item = createElement("article", "version-item");
      const copy = createElement("div");
      const title = createElement("strong");
      title.textContent = version.label;
      const time = createElement("span");
      time.textContent = `${formatTimestamp(version.createdAt)} · ${version.content.length} 字符`;
      copy.append(title, time);
      const restore = createElement("button", "secondary-button");
      restore.type = "button";
      restore.textContent = "恢复";
      restore.addEventListener("click", () => {
        void this.restoreVersion(version);
      });
      item.append(copy, restore);
      this.versionList.append(item);
    }
  }

  private async restoreVersion(version: PromptVersion): Promise<void> {
    const workspace = this.requireWorkspace();
    const safetySnapshot: PromptVersion = {
      id: makeId("version"),
      promptId: workspace.prompt.id,
      label: "恢复前安全快照",
      title: workspace.prompt.title,
      content: workspace.prompt.content,
      createdAt: new Date().toISOString(),
    };
    const restoredPrompt = {
      ...workspace.prompt,
      title: version.title,
      content: version.content,
      updatedAt: new Date().toISOString(),
    };
    try {
      await this.repository.saveVersion(safetySnapshot);
      await this.repository.savePrompt(restoredPrompt);
      workspace.prompt = restoredPrompt;
      workspace.versions.unshift(safetySnapshot);
      workspace.versions = workspace.versions.slice(0, MAX_VERSIONS);
      this.title.value = version.title;
      this.editor.setValue(version.content);
      this.insertionHighlight = null;
      this.editor.clearInsertionHighlight();
      this.renderVersions();
      this.versionsDialog.close();
      this.renderDocumentMeta();
      this.setSaveStatus("saved");
      this.toast("已恢复版本");
      try {
        await this.repository.deleteVersionsBeyond(workspace.prompt.id, MAX_VERSIONS);
      } catch {
        this.toast("版本已恢复，但旧快照清理失败。", "error");
      }
    } catch {
      this.toast("版本恢复失败。", "error");
    }
  }

  private closeOnBackdrop(event: MouseEvent, dialog: HTMLDialogElement): void {
    if (event.target === dialog) {
      dialog.close();
    }
  }

  private toast(message: string, kind: "default" | "error" = "default"): void {
    const region = queryRequired<HTMLElement>(".toast-region", this.root);
    const toast = createElement("div", `toast ${kind === "error" ? "is-error" : ""}`.trim());
    toast.textContent = message;
    region.append(toast);
    window.setTimeout(() => toast.remove(), 2400);
  }

  private requireWorkspace(): WorkspaceState {
    if (!this.workspace) {
      throw new Error("Workspace has not been loaded.");
    }
    return this.workspace;
  }
}
