import {
  MAX_VERSIONS,
  type ComposerMode,
  type LibraryPrompt,
  type PromptFolder,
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
  private editingLibraryPromptId: string | null = null;
  private editingReusableBlockId: string | null = null;
  private entryMode: "draft" | "library" | "reuse" = "draft";
  private libraryTagFilters: string[] = [];
  private draggingPromptId: string | null = null;
  private draggingItemKind: "prompt" | "legacy" = "prompt";
  private pointerDrag: { item: HTMLElement; itemId: string; kind: "prompt" | "legacy"; pointerId: number; startX: number; startY: number; active: boolean; folderId: string } | null = null;
  private suppressLibraryClick = false;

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
  private entryStatus!: HTMLElement;
  private libraryDialog!: HTMLDialogElement;
  private librarySearch!: HTMLInputElement;
  private libraryList!: HTMLElement;
  private libraryFormDialog!: HTMLDialogElement;
  private libraryForm!: HTMLFormElement;
  private libraryFolder!: HTMLSelectElement;
  private libraryTagInput!: HTMLInputElement;
  private selectedTags!: HTMLElement;
  private tagSuggestions!: HTMLElement;
  private selectedLibraryTags: string[] = [];
  private settingsDialog!: HTMLDialogElement;
  private settingsForm!: HTMLFormElement;
  private folderFormDialog!: HTMLDialogElement;
  private folderForm!: HTMLFormElement;
  private folderFormName!: HTMLInputElement;
  private folderFormAssignToPrompt = false;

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
            <span class="brand-context" hidden>本地写作</span>
          </div>
          <div class="window-actions">
            <span class="save-status" data-save-status="saved" aria-live="polite" hidden>已保存</span>
            <span class="entry-status" data-entry-status hidden>草稿</span>
            <button class="icon-button" data-action="settings" type="button" aria-label="打开设置" title="设置">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.64 5.64l1.42 1.42M16.94 16.94l1.42 1.42M18.36 5.64l-1.42 1.42M7.06 16.94l-1.42 1.42"/><circle cx="12" cy="12" r="3.5"/><path d="M19.4 15a1.8 1.8 0 0 0 .36 2l.05.05-2.12 2.12-.05-.05a1.8 1.8 0 0 0-2-.36 1.8 1.8 0 0 0-1.1 1.65V20.5h-3v-.09a1.8 1.8 0 0 0-1.1-1.65 1.8 1.8 0 0 0-2 .36l-.05.05-2.12-2.12.05-.05a1.8 1.8 0 0 0 .36-2 1.8 1.8 0 0 0-1.65-1.1H5v-3h.09a1.8 1.8 0 0 0 1.65-1.1 1.8 1.8 0 0 0-.36-2l-.05-.05 2.12-2.12.05.05a1.8 1.8 0 0 0 2 .36 1.8 1.8 0 0 0 1.1-1.65V5.5h3v.09a1.8 1.8 0 0 0 1.1 1.65 1.8 1.8 0 0 0 2-.36l.05-.05 2.12 2.12-.05.05a1.8 1.8 0 0 0-.36 2 1.8 1.8 0 0 0 1.65 1.1H19v3h-.09A1.8 1.8 0 0 0 19.4 15Z"/></svg>
            </button>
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
              <nav class="outline-list"></nav>
            </div>
          </aside>

          <div class="document-column">
            <div class="document-heading">
              <input class="prompt-title" aria-label="Prompt 标题" maxlength="120" />
              <div class="document-tools">
                <button class="text-button version-button" data-action="versions" type="button" aria-label="打开版本" title="版本">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18H6z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg><span>版本</span>
                </button>
                <button class="text-button" data-action="return-draft" type="button" hidden>返回草稿</button>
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
          </div>
          <div class="primary-actions">
            <button class="reuse-button" data-action="library" type="button">
              <span>＋</span> 插入 <kbd>Ctrl K</kbd>
            </button>
            <button class="icon-button footer-icon" data-action="save-prompt" type="button" aria-label="Prompt 入库" title="Prompt 入库">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h12v16l-6-3.5L6 20V4Z"/><path d="M9 9h6M12 6v6"/></svg>
            </button>
            <button class="icon-button footer-icon danger-icon" data-action="clear-document" type="button" aria-label="清空当前页面" title="清空当前页面">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>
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

      <dialog class="folio-dialog side-dialog library-dialog">
        <header class="dialog-search library-dialog-search">
          <span aria-hidden="true">⌕</span>
          <input class="library-search" type="search" placeholder="搜索标题、内容或 Tag…" />
          <kbd>Esc</kbd>
        </header>
        <div class="library-toolbar">
          <div class="library-tag-filters" aria-label="按标签筛选"></div>
          <button class="secondary-button library-new-folder" data-action="new-folder" type="button">＋ 文件夹</button>
        </div>
        <div class="library-insert-hint">插入到当前光标</div>
        <div class="library-list"></div>
      </dialog>

      <dialog class="folio-dialog form-dialog library-form-dialog">
        <form method="dialog">
          <header class="dialog-title"><div><small>PROMPT LIBRARY</small><h2>Prompt 入库</h2></div><button type="button" class="icon-button" data-close-library-form aria-label="关闭">×</button></header>
          <label><span>标题</span><input name="library-title" required maxlength="120" /></label>
          <label><span>文件夹</span><div class="folder-picker"><select name="library-folder" required></select><button type="button" class="secondary-button" data-action="new-folder-form">＋ 新建</button></div></label>
          <label><span>Tag（可选）</span><div class="tag-picker"><div class="selected-tags" data-selected-tags></div><input name="library-tag-input" placeholder="输入后按回车新增" /></div><div class="tag-suggestions" data-tag-suggestions></div></label>
          <label><span>Prompt 内容</span><textarea name="library-content" required rows="9"></textarea></label>
          <footer><button type="button" class="secondary-button" data-close-library-form>取消</button><button type="submit" class="primary-button">保存</button></footer>
        </form>
      </dialog>

      <dialog class="folio-dialog form-dialog settings-dialog">
        <form method="dialog">
          <header class="dialog-title"><div><small>SETTINGS</small><h2>设置</h2></div><button type="button" class="icon-button" data-close-settings aria-label="关闭">×</button></header>
          <label class="setting-check"><input name="collapse-after-copy" type="checkbox" /><span>复制后自动收起悬浮球</span></label>
          <label class="setting-check"><input name="retain-draft" type="checkbox" /><span>关闭时保留当前草稿</span></label>
          <label><span>默认打开位置</span><select name="default-entry"><option value="draft">草稿</option><option value="last">上次位置</option></select></label>
          <footer><button type="button" class="secondary-button" data-close-settings>取消</button><button type="submit" class="primary-button">保存设置</button></footer>
        </form>
      </dialog>

      <dialog class="folio-dialog form-dialog folder-form-dialog">
        <form method="dialog">
          <header class="dialog-title"><div><small>FOLDER</small><h2>新建文件夹</h2></div><button type="button" class="icon-button" data-close-folder-form aria-label="关闭">×</button></header>
          <label><span>文件夹名称</span><input name="folder-name" required maxlength="60" placeholder="例如：需求分析" /></label>
          <footer><button type="button" class="secondary-button" data-close-folder-form>取消</button><button type="submit" class="primary-button">创建</button></footer>
        </form>
      </dialog>

      <div class="toast-region" aria-live="polite"></div>
    `;
  }

  private cacheElements(): void {
    const settingsButton = queryRequired<HTMLButtonElement>('[data-action="settings"]', this.root);
    settingsButton.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5a2 2 0 0 1 2 2v.18a2 2 0 0 0 1.1 1.78l.16.08a2 2 0 0 0 2.06-.12l.15-.1a2 2 0 0 1 2.73.73l.22.38a2 2 0 0 1-.73 2.73l-.16.1a2 2 0 0 0-1 1.8v.18a2 2 0 0 0 1 1.78l.16.1a2 2 0 0 1 .73 2.73l-.22.38a2 2 0 0 1-2.73.73l-.15-.1a2 2 0 0 0-2.06-.12l-.16.08A2 2 0 0 0 14 18.32v.18a2 2 0 0 1-2 2h-.44a2 2 0 0 1-2-2v-.18a2 2 0 0 0-1.1-1.78l-.16-.08a2 2 0 0 0-2.06.12l-.15.1a2 2 0 0 1-2.73-.73l-.22-.38a2 2 0 0 1 .73-2.73l.16-.1a2 2 0 0 0 1-1.78v-.18a2 2 0 0 0-1-1.8l-.16-.1a2 2 0 0 1-.73-2.73l.22-.38a2 2 0 0 1 2.73-.73l.15.1a2 2 0 0 0 2.06.12l.16-.08A2 2 0 0 0 10 5.68V5.5a2 2 0 0 1 2-2z"/><circle cx="12" cy="12" r="3"/></svg>`;
    settingsButton.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.51a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/></svg>`;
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
    this.entryStatus = queryRequired<HTMLElement>("[data-entry-status]", this.root);
    this.libraryDialog = queryRequired<HTMLDialogElement>(".library-dialog", this.root);
    this.librarySearch = queryRequired<HTMLInputElement>(".library-search", this.root);
    this.libraryList = queryRequired<HTMLElement>(".library-list", this.root);
    this.libraryFormDialog = queryRequired<HTMLDialogElement>(".library-form-dialog", this.root);
    this.libraryForm = queryRequired<HTMLFormElement>(".library-form-dialog form", this.root);
    this.libraryFolder = queryRequired<HTMLSelectElement>('select[name="library-folder"]', this.libraryForm);
    this.libraryTagInput = queryRequired<HTMLInputElement>('input[name="library-tag-input"]', this.libraryForm);
    this.selectedTags = queryRequired<HTMLElement>("[data-selected-tags]", this.libraryForm);
    this.tagSuggestions = queryRequired<HTMLElement>("[data-tag-suggestions]", this.libraryForm);
    this.settingsDialog = queryRequired<HTMLDialogElement>(".settings-dialog", this.root);
    this.settingsForm = queryRequired<HTMLFormElement>(".settings-dialog form", this.root);
    this.folderFormDialog = queryRequired<HTMLDialogElement>(".folder-form-dialog", this.root);
    this.folderForm = queryRequired<HTMLFormElement>(".folder-form-dialog form", this.root);
    this.folderFormName = queryRequired<HTMLInputElement>('input[name="folder-name"]', this.folderForm);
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
    this.librarySearch.addEventListener("input", () => this.renderLibrary());
    this.libraryTagInput.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && this.libraryTagInput.value.trim()) {
        event.preventDefault();
        void this.addTag(this.libraryTagInput.value.trim());
        this.libraryTagInput.value = "";
      }
    });
    this.libraryDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.libraryDialog));
    this.libraryFormDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.libraryFormDialog));
    this.settingsDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.settingsDialog));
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
    this.libraryForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.saveLibraryFromForm();
    });
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-close-library-form]")) {
      button.addEventListener("click", () => this.libraryFormDialog.close());
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-close-settings]")) {
      button.addEventListener("click", () => this.settingsDialog.close());
    }
    this.settingsForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.saveSettings();
    });
    this.folderFormDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.folderFormDialog));
    this.folderForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.saveFolderFromForm();
    });
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-close-folder-form]")) {
      button.addEventListener("click", () => this.folderFormDialog.close());
    }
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
    this.entryMode = "draft";
    this.editingLibraryPromptId = null;
    this.title.value = workspace.prompt.title;
    this.editor.setValue(workspace.prompt.content);
    this.entryStatus.textContent = "草稿 · 自动保存";
    queryRequired<HTMLButtonElement>('[data-action="versions"]', this.root).hidden = false;
    queryRequired<HTMLButtonElement>('[data-action="return-draft"]', this.root).hidden = true;
    this.renderDocumentMeta();
    this.renderPalette();
    this.renderOutline();
    this.renderVersions();
    this.renderLibraryFilters();
    this.setSaveStatus("saved");
  }

  private returnToDraft(): void {
    const column = queryRequired<HTMLElement>(".document-column", this.root);
    column.classList.remove("is-returning");
    void column.offsetWidth;
    column.classList.add("is-returning");
    window.setTimeout(() => {
      this.renderWorkspace();
      this.editor.focus();
      column.classList.remove("is-returning");
    }, 480);
  }

  private clearCurrentDocument(): void {
    if (!this.title.value && !this.editor.getValue()) return;
    this.title.value = "";
    this.editor.setValue("");
    this.onDocumentInput();
    this.toast("当前页面已清空");
  }

  private onDocumentInput(): void {
    const workspace = this.requireWorkspace();
    this.insertionHighlight = null;
    this.documentRevision += 1;
    this.selectionSnapshot = null;
    const updatedAt = new Date().toISOString();
    if (this.entryMode !== "library") {
      workspace.prompt = { ...workspace.prompt, title: this.title.value, content: this.editor.getValue(), updatedAt };
    } else if (this.editingLibraryPromptId) {
      const prompt = workspace.libraryPrompts.find((item) => item.id === this.editingLibraryPromptId);
      if (prompt) Object.assign(prompt, { title: this.title.value, content: this.editor.getValue(), updatedAt });
    }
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
    const workspace = this.requireWorkspace();
    const snapshot = structuredClone(workspace.prompt);
    const librarySnapshot = this.editingLibraryPromptId
      ? structuredClone(workspace.libraryPrompts.find((item) => item.id === this.editingLibraryPromptId))
      : null;
    let result = false;

    const operation = this.saveQueue.then(async () => {
      try {
        if (librarySnapshot) await this.repository.saveLibraryPrompt(librarySnapshot);
        else await this.repository.savePrompt(snapshot);
        result = true;
        if (revision === this.documentRevision) {
          this.setSaveStatus("saved");
        }
      } catch {
        if (revision === this.documentRevision) {
          this.setSaveStatus("failed");
          this.toast(librarySnapshot ? "Prompt 保存失败，请不要关闭窗口。" : "草稿保存失败，请不要关闭窗口。", "error");
        }
      }
    });
    this.saveQueue = operation.catch(() => undefined);
    return operation.then(() => result);
  }

  async flushBeforeQuit(clearDraft = false): Promise<boolean> {
    window.clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    if (clearDraft && this.entryMode === "draft" && !this.requireWorkspace().settings.retainDraftOnClose) {
      const workspace = this.requireWorkspace();
      workspace.prompt = { ...workspace.prompt, title: "", content: "", updatedAt: new Date().toISOString() };
    }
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
      case "library":
        this.openLibrary();
        break;
      case "new-folder":
        this.openFolderForm(false);
        break;
      case "new-folder-form":
        this.openFolderForm(true);
        break;
      case "settings":
        this.openSettings();
        break;
      case "return-draft":
        this.returnToDraft();
        break;
      case "palette":
        this.openPalette();
        break;
      case "save-prompt":
        this.openLibraryForm();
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
      case "clear-document":
        this.clearCurrentDocument();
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
      if (this.entryMode !== "reuse" && this.requireWorkspace().settings.collapseAfterCopy) {
        await this.platform.collapseComposer();
      }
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
    const blocks: Array<ReusableBlock | LibraryPrompt> = [
      ...this.workspace.reusableBlocks,
      ...this.workspace.libraryPrompts,
    ].filter((block) => `${block.title} ${"category" in block ? block.category : "Prompt"} ${block.content}`.toLocaleLowerCase("zh-CN").includes(query));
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
      category.textContent = "category" in block ? block.category : "Prompt";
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

  private insertReusable(block: ReusableBlock | LibraryPrompt): void {
    const category = "category" in block ? block.category : "完整 Prompt";
    const insertion = makeReusableInsertion(
      block.title,
      block.content,
      category !== "短指令" && category !== "完整 Prompt",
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
    if (this.paletteDialog.open) this.paletteDialog.close();
    this.onDocumentInput();
    this.showInsertionHighlight(result.insertedStart, result.insertedEnd);
    this.restoreEditorContext(result.insertedEnd);
    this.toast(`已插入「${block.title}」`);
  }

  private insertFromLibrary(block: ReusableBlock | LibraryPrompt): void {
    this.libraryDialog.close();
    this.insertReusable(block);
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

  private openReusable(content: string, title: string, _category: string): void {
    this.editingLibraryPromptId = null;
    this.openLibraryForm();
    const existing = this.editingReusableBlockId
      ? this.requireWorkspace().reusableBlocks.find((item) => item.id === this.editingReusableBlockId)
      : null;
    queryRequired<HTMLInputElement>('input[name="library-title"]', this.libraryForm).value = title;
    queryRequired<HTMLTextAreaElement>('textarea[name="library-content"]', this.libraryForm).value = content;
    if (existing?.folderId) this.libraryFolder.value = existing.folderId;
    this.selectedLibraryTags = existing?.category ? [existing.category] : [];
    this.renderTagPicker();
    this.libraryTagInput.focus();
  }

  private async saveReusableFromForm(): Promise<void> {
    const title = this.reusableTitle.value.trim();
    const content = this.reusableContent.value.trim() || this.pendingReusableContent.trim();
    if (!title || !content) {
      return;
    }
    const timestamp = new Date().toISOString();
    const existing = this.editingReusableBlockId
      ? this.requireWorkspace().reusableBlocks.find((item) => item.id === this.editingReusableBlockId)
      : null;
    const block: ReusableBlock = {
      id: existing?.id ?? makeId("block"),
      title,
      category: this.reusableCategory.value,
      content,
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
    };

    try {
      await this.repository.saveReusableBlock(block);
      if (existing) Object.assign(existing, block);
      else this.requireWorkspace().reusableBlocks.unshift(block);
      this.reusableDialog.close();
      this.reusableForm.reset();
      this.pendingReusableContent = "";
      this.renderPalette();
      this.toast(existing ? "复用内容已更新" : "已存入复用库");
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
    if (this.entryMode !== "draft") {
      this.toast("只有草稿支持历史版本。", "error");
      return;
    }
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
      title.title = "双击可修改版本名称";
      title.addEventListener("dblclick", () => {
        const nextLabel = window.prompt("修改版本名称", version.label)?.trim();
        if (nextLabel && nextLabel !== version.label) {
          version.label = nextLabel;
          void this.renameVersion(version);
        }
      });
      const time = createElement("span");
      time.textContent = `${formatTimestamp(version.createdAt)} · ${version.content.length} 字符`;
      copy.append(title, time);
      const restore = createElement("button", "secondary-button");
      restore.type = "button";
      restore.textContent = "恢复";
      restore.addEventListener("click", () => {
        void this.restoreVersion(version);
      });
      const actions = createElement("div", "version-actions");
      const remove = createElement("button", "icon-button version-delete");
      remove.type = "button";
      remove.title = "删除版本";
      remove.setAttribute("aria-label", "删除版本");
      remove.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>`;
      remove.addEventListener("click", () => {
        void this.deleteVersion(version);
      });
      actions.append(remove, restore);
      item.append(copy, actions);
      this.versionList.append(item);
    }
  }

  private async deleteVersion(version: PromptVersion): Promise<void> {
    try {
      await this.repository.deleteVersion(version.id);
      const workspace = this.requireWorkspace();
      workspace.versions = workspace.versions.filter((item) => item.id !== version.id);
      this.renderVersions();
      this.toast("版本已删除");
    } catch {
      this.toast("版本删除失败。", "error");
    }
  }

  private async restoreVersion(version: PromptVersion): Promise<void> {
    if (this.entryMode !== "draft") return;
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

  private async renameVersion(_version: PromptVersion): Promise<void> {
    try {
      await this.repository.replaceWorkspace(this.requireWorkspace());
      this.renderVersions();
      this.toast("版本名称已更新");
    } catch {
      this.toast("版本名称保存失败。", "error");
    }
  }

  private renderLibraryFilters(): void {
    const workspace = this.requireWorkspace();
    this.libraryFolder.replaceChildren();
    for (const folder of workspace.folders) this.libraryFolder.append(new Option(folder.name, folder.id));
    this.renderTagPicker();
  }

  private openFolderForm(assignToPrompt: boolean): void {
    this.folderFormAssignToPrompt = assignToPrompt;
    this.folderForm.reset();
    this.folderFormDialog.showModal();
    this.folderFormName.focus();
  }

  private async saveFolderFromForm(): Promise<void> {
    const name = this.folderFormName.value.trim();
    if (!name) return;
    const now = new Date().toISOString();
    const folder: PromptFolder = { id: makeId("folder"), name, createdAt: now, updatedAt: now };
    try {
      await this.repository.saveFolder(folder);
      this.requireWorkspace().folders.unshift(folder);
      this.folderFormDialog.close();
      this.renderLibraryFilters();
      if (this.folderFormAssignToPrompt) this.libraryFolder.value = folder.id;
      this.renderLibrary();
      this.toast("文件夹已创建");
    } catch { this.toast("文件夹创建失败。", "error"); }
  }

  private openLibrary(): void {
    this.insertionRange = {
      start: this.editor.selectionStart,
      end: this.editor.selectionEnd,
      scrollTop: this.editor.scrollTop,
      scrollLeft: this.editor.scrollLeft,
    };
    this.renderLibraryFilters();
    this.librarySearch.value = "";
    this.libraryTagFilters = [];
    this.renderLibrary();
    this.libraryDialog.showModal();
  }

  private renderLibrary(): void {
    if (!this.workspace) return;
    const query = this.librarySearch.value.trim().toLocaleLowerCase("zh-CN");
    this.renderLibraryTagFilters();
    const prompts = this.workspace.libraryPrompts.filter((prompt) => {
      const matchesQuery = !query || `${prompt.title} ${prompt.content} ${prompt.tags.join(" ")} ${prompt.tags.map((tag) => `#${tag}`).join(" ")}`.toLocaleLowerCase("zh-CN").includes(query);
      const matchesTag = this.libraryTagFilters.every((tag) => prompt.tags.includes(tag));
      return matchesQuery && matchesTag;
    });
    const reusable = this.workspace.reusableBlocks.filter((block) => {
      const matchesQuery = !query || `${block.title} ${block.category} ${block.content}`.toLocaleLowerCase("zh-CN").includes(query);
      const matchesTag = this.libraryTagFilters.every((tag) => block.category === tag);
      return matchesQuery && matchesTag;
    });
    const matchingFolders = this.workspace.folders.filter((folder) => query && folder.name.toLocaleLowerCase("zh-CN").includes(query));
    this.libraryList.replaceChildren();
    if (prompts.length === 0 && reusable.length === 0 && matchingFolders.length === 0) {
      const empty = createElement("p", "empty-state");
      empty.textContent = "还没有匹配的入库 Prompt";
      this.libraryList.append(empty);
      return;
    }
    for (const folder of this.workspace.folders) {
      const folderMatchesQuery = Boolean(query) && folder.name.toLocaleLowerCase("zh-CN").includes(query);
      const folderPrompts = folderMatchesQuery
        ? this.workspace.libraryPrompts.filter((prompt) => prompt.folderId === folder.id && this.libraryTagFilters.every((tag) => prompt.tags.includes(tag)))
        : prompts.filter((prompt) => prompt.folderId === folder.id);
      const folderReusable = folderMatchesQuery
        ? this.workspace.reusableBlocks.filter((block) => block.folderId === folder.id && this.libraryTagFilters.every((tag) => block.category === tag))
        : reusable.filter((block) => block.folderId === folder.id);
      const itemCount = folderPrompts.length + folderReusable.length;
      if (itemCount === 0) continue;
      const group = createElement("section", "library-group");
      const heading = createElement("header", "library-group-heading");
      heading.innerHTML = `<span class="folder-name"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H10l2 2h6.5A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/></svg><strong></strong><small></small></span>`;
      queryRequired("strong", heading).textContent = folder.name;
      queryRequired("small", heading).textContent = `${itemCount} 个 Prompt`;
      const items = createElement("div", "library-group-items");
      heading.dataset.folderId = folder.id;
      heading.addEventListener("click", () => group.classList.toggle("is-collapsed"));
      group.append(heading);
      this.bindFolderDropTarget(group, folder.id);
      folderPrompts.forEach((prompt) => items.append(this.createLibraryPromptItem(prompt)));
      folderReusable.forEach((block) => items.append(this.createReusablePromptItem(block)));
      group.append(items);
      this.libraryList.append(group);
    }
    const unfiled = prompts.filter((prompt) => !this.workspace?.folders.some((folder) => folder.id === prompt.folderId));
    const unfiledReusable = reusable.filter((block) => !this.workspace?.folders.some((folder) => folder.id === block.folderId));
    const unfiledCount = unfiled.length + unfiledReusable.length;
    if (unfiledCount > 0) {
      const group = createElement("section", "library-group");
      const heading = createElement("header", "library-group-heading");
      heading.innerHTML = `<span class="folder-name"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H10l2 2h6.5A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/></svg><strong>未分类</strong><small>${unfiledCount} 个 Prompt</small></span>`;
      const items = createElement("div", "library-group-items");
      heading.addEventListener("click", () => group.classList.toggle("is-collapsed"));
      group.append(heading);
      unfiled.forEach((prompt) => items.append(this.createLibraryPromptItem(prompt)));
      unfiledReusable.forEach((block) => items.append(this.createReusablePromptItem(block)));
      group.append(items);
      this.libraryList.append(group);
    }
  }

  private renderLibraryTagFilters(): void {
    const filters = this.libraryDialog.querySelector<HTMLElement>(".library-tag-filters");
    if (!filters || !this.workspace) return;
    filters.replaceChildren();
    for (const tag of this.workspace.tags) {
      const selected = this.libraryTagFilters.includes(tag);
      const button = createElement("button", `tag-chip ${selected ? "is-selected" : ""}`.trim());
      button.type = "button";
      button.textContent = `#${tag}`;
      button.setAttribute("aria-pressed", String(selected));
      button.addEventListener("click", () => {
        this.libraryTagFilters = selected
          ? this.libraryTagFilters.filter((item) => item !== tag)
          : [...this.libraryTagFilters, tag];
        this.renderLibrary();
      });
      filters.append(button);
    }
  }

  private createLibraryPromptItem(prompt: LibraryPrompt): HTMLElement {
    const item = createElement("article", "library-item");
    item.draggable = true;
    item.innerHTML = `<div class="library-item-main"><strong></strong><span class="library-preview"></span><small></small></div><div class="library-item-actions"><button class="icon-button" data-library-action="copy" aria-label="复制" title="复制"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button><button class="icon-button" data-library-action="reuse" aria-label="复用" title="复用"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 0 1 13.6-5.7L20 8.7M20 4v4.7h-4.7M20 12a8 8 0 0 1-13.6 5.7L4 15.3M4 20v-4.7h4.7"/></svg></button><button class="icon-button" data-library-action="edit" aria-label="编辑" title="编辑"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.7 3.7 3.7-.7L18.6 7.9a2.1 2.1 0 0 0-3-3z"/><path d="m14.5 6.5 3 3"/></svg></button><button class="icon-button" data-library-action="delete" aria-label="删除" title="删除"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>`;
    // Card insertion replaces the former dedicated reuse action.
    item.querySelector('[data-library-action="reuse"]')?.remove();
    queryRequired("strong", item).textContent = prompt.title || "未命名 Prompt";
    queryRequired(".library-preview", item).textContent = prompt.content;
    queryRequired("small", item).textContent = prompt.tags.length ? prompt.tags.map((tag) => `#${tag}`).join(" ") : "Prompt";
    item.addEventListener("click", (event) => {
      if (!(event.target instanceof Element) || event.target.closest(".library-item-actions")) return;
      if (this.suppressLibraryClick) {
        this.suppressLibraryClick = false;
        return;
      }
      this.insertFromLibrary(prompt);
    });
    item.addEventListener("pointerdown", (event) => this.beginPointerDrag(event, item, prompt.id, "prompt"));
    this.bindNativeCardDrag(item, prompt.id, "prompt");
    item.querySelectorAll<HTMLButtonElement>("[data-library-action]").forEach((button) => button.addEventListener("click", (event) => {
      event.stopPropagation();
      const action = button.dataset.libraryAction;
      if (action === "copy") void this.copyLibraryPrompt(prompt);
      if (action === "edit") {
        this.libraryDialog.close();
        this.editingLibraryPromptId = prompt.id;
        this.openLibraryForm();
      }
      if (action === "delete") void this.deleteLibraryPrompt(prompt);
    }));
    return item;
  }

  private createReusablePromptItem(block: ReusableBlock): HTMLElement {
    const item = createElement("article", "library-item");
    item.draggable = true;
    item.innerHTML = `<div class="library-item-main"><strong></strong><span class="library-preview"></span><small></small></div><div class="library-item-actions"><button class="icon-button" data-library-action="copy" aria-label="复制" title="复制"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg></button><button class="icon-button" data-library-action="edit" aria-label="编辑" title="编辑"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.7 3.7 3.7-.7L18.6 7.9a2.1 2.1 0 0 0-3-3z"/><path d="m14.5 6.5 3 3"/></svg></button><button class="icon-button" data-library-action="delete" aria-label="删除" title="删除"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>`;
    queryRequired("strong", item).textContent = block.title || "未命名 Prompt";
    queryRequired(".library-preview", item).textContent = block.content;
    queryRequired("small", item).textContent = block.category ? `#${block.category}` : "Prompt";
    item.addEventListener("click", (event) => {
      if (!(event.target instanceof Element) || event.target.closest(".library-item-actions")) return;
      if (this.suppressLibraryClick) {
        this.suppressLibraryClick = false;
        return;
      }
      this.insertFromLibrary(block);
    });
    item.addEventListener("pointerdown", (event) => this.beginPointerDrag(event, item, block.id, "legacy"));
    this.bindNativeCardDrag(item, block.id, "legacy");
    item.querySelectorAll<HTMLButtonElement>("[data-library-action]").forEach((button) => button.addEventListener("click", (event) => {
      event.stopPropagation();
      const action = button.dataset.libraryAction;
      if (action === "copy") void this.copyReusableBlock(block);
      if (action === "edit") {
        this.libraryDialog.close();
        this.editingReusableBlockId = block.id;
        this.openReusable(block.content, block.title, block.category);
      }
      if (action === "delete") void this.deleteReusableBlock(block);
    }));
    return item;
  }

  private bindNativeCardDrag(item: HTMLElement, itemId: string, kind: "prompt" | "legacy"): void {
    item.addEventListener("dragstart", (event) => {
      this.draggingPromptId = itemId;
      this.draggingItemKind = kind;
      event.dataTransfer?.setData("text/plain", itemId);
      event.dataTransfer?.setData("application/x-folio-card-kind", kind);
      if (event.dataTransfer) event.dataTransfer.effectAllowed = "move";
      this.libraryList.classList.add("is-dragging-mode");
      item.classList.add("is-dragging");
    });
    item.addEventListener("dragend", () => {
      this.draggingPromptId = null;
      item.classList.remove("is-dragging");
      this.libraryList.classList.remove("is-dragging-mode");
      this.libraryList.querySelectorAll<HTMLElement>(".is-drop-target").forEach((target) => target.classList.remove("is-drop-target"));
    });
  }

  private bindFolderDropTarget(group: HTMLElement, folderId: string): void {
    const target = queryRequired<HTMLElement>(".library-group-heading", group);
    const markTarget = (event: DragEvent) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "move";
      group.classList.add("is-drop-target");
    };
    target.addEventListener("dragenter", markTarget);
    target.addEventListener("dragover", markTarget);
    target.addEventListener("dragleave", () => group.classList.remove("is-drop-target"));
    target.addEventListener("drop", (event) => {
      event.preventDefault();
      group.classList.remove("is-drop-target");
      const promptId = event.dataTransfer?.getData("text/plain") || this.draggingPromptId;
      const kind = event.dataTransfer?.getData("application/x-folio-card-kind") || this.draggingItemKind;
      if (promptId && kind === "legacy") void this.moveReusableBlock(promptId, folderId);
      if (promptId && kind !== "legacy") void this.moveLibraryPrompt(promptId, folderId);
    });
  }

  private beginPointerDrag(event: PointerEvent, item: HTMLElement, itemId: string, kind: "prompt" | "legacy"): void {
    if (event.button !== 0 || (event.target instanceof Element && event.target.closest(".library-item-actions"))) return;
    window.getSelection()?.removeAllRanges();
    this.pointerDrag = { item, itemId, kind, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, active: false, folderId: "" };
    item.setPointerCapture?.(event.pointerId);
    item.addEventListener("pointermove", this.handlePointerDragMove);
    item.addEventListener("pointerup", this.handlePointerDragEnd, { once: true });
    item.addEventListener("pointercancel", this.handlePointerDragEnd, { once: true });
  }

  private handlePointerDragMove = (event: PointerEvent): void => {
    const drag = this.pointerDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    const distance = Math.hypot(event.clientX - drag.startX, event.clientY - drag.startY);
    if (!drag.active && distance < 6) return;
    if (!drag.active) {
      drag.active = true;
      event.preventDefault();
      drag.item.classList.add("is-dragging");
      this.libraryList.classList.add("is-dragging-mode");
      this.suppressLibraryClick = true;
    }
    const hovered = document.elementFromPoint(event.clientX, event.clientY);
    const heading = hovered instanceof Element ? hovered.closest<HTMLElement>(".library-group-heading") : null;
    const group = heading?.closest<HTMLElement>(".library-group") ?? null;
    this.libraryList.querySelectorAll<HTMLElement>(".library-group").forEach((target) => target.classList.toggle("is-drop-target", target === group));
    drag.folderId = heading?.dataset.folderId ?? "";
  };

  private handlePointerDragEnd = (event: PointerEvent): void => {
    const drag = this.pointerDrag;
    if (!drag || event.pointerId !== drag.pointerId) return;
    if (drag.active && drag.folderId) {
      if (drag.kind === "prompt") void this.moveLibraryPrompt(drag.itemId, drag.folderId);
      else void this.moveReusableBlock(drag.itemId, drag.folderId);
    }
    drag.item.classList.remove("is-dragging");
    this.libraryList.classList.remove("is-dragging-mode");
    this.libraryList.querySelectorAll<HTMLElement>(".is-drop-target").forEach((target) => target.classList.remove("is-drop-target"));
    drag.item.removeEventListener("pointermove", this.handlePointerDragMove);
    this.pointerDrag = null;
    this.draggingPromptId = null;
    window.setTimeout(() => { this.suppressLibraryClick = false; }, 0);
  };

  private async moveLibraryPrompt(promptId: string, folderId: string): Promise<void> {
    const workspace = this.requireWorkspace();
    const prompt = workspace.libraryPrompts.find((item) => item.id === promptId);
    if (!prompt || prompt.folderId === folderId) return;
    const updated = { ...prompt, folderId, updatedAt: new Date().toISOString() };
    try {
      await this.repository.saveLibraryPrompt(updated);
      Object.assign(prompt, updated);
      this.renderLibrary();
      this.toast(folderId ? "Prompt 已移动到文件夹" : "Prompt 已移出文件夹");
    } catch { this.toast("移动失败。", "error"); }
  }

  private async moveReusableBlock(blockId: string, folderId: string): Promise<void> {
    const workspace = this.requireWorkspace();
    const block = workspace.reusableBlocks.find((item) => item.id === blockId);
    if (!block || block.folderId === folderId) return;
    const updated = { ...block, folderId, updatedAt: new Date().toISOString() };
    try {
      await this.repository.saveReusableBlock(updated);
      Object.assign(block, updated);
      this.renderLibrary();
      this.toast("Prompt 已移动到文件夹");
    } catch {
      this.toast("移动失败。", "error");
    }
  }

  private async copyReusableBlock(block: ReusableBlock): Promise<void> {
    try {
      await this.platform.copyText(block.content);
      this.toast("已复制");
      if (this.requireWorkspace().settings.collapseAfterCopy) await this.platform.collapseComposer();
    } catch { this.toast("复制失败。", "error"); }
  }

  private async deleteReusableBlock(block: ReusableBlock): Promise<void> {
    try {
      await this.repository.deleteReusableBlock(block.id);
      this.requireWorkspace().reusableBlocks = this.requireWorkspace().reusableBlocks.filter((item) => item.id !== block.id);
      this.renderLibrary();
      this.renderPalette();
      this.toast("复用内容已删除");
    } catch { this.toast("删除失败。", "error"); }
  }

  private openLibraryForm(): void {
    const workspace = this.requireWorkspace();
    if (workspace.folders.length === 0) {
      const now = new Date().toISOString();
      const folder: PromptFolder = { id: makeId("folder"), name: "未分类", createdAt: now, updatedAt: now };
      workspace.folders.push(folder);
      void this.repository.saveFolder(folder);
    }
    this.renderLibraryFilters();
    const current = this.editingLibraryPromptId ? workspace.libraryPrompts.find((prompt) => prompt.id === this.editingLibraryPromptId) : null;
    queryRequired<HTMLHeadingElement>("h2", this.libraryForm).textContent = current ? "Prompt 编辑" : "Prompt 入库";
    queryRequired<HTMLInputElement>('input[name="library-title"]', this.libraryForm).value = current?.title ?? this.title.value;
    this.libraryFolder.value = current?.folderId ?? workspace.folders.at(0)?.id ?? "";
    this.selectedLibraryTags = [...(current?.tags ?? [])];
    this.renderTagPicker();
    queryRequired<HTMLTextAreaElement>('textarea[name="library-content"]', this.libraryForm).value = current?.content ?? this.editor.getValue();
    this.libraryFormDialog.showModal();
  }

  private async saveLibraryFromForm(): Promise<void> {
    const workspace = this.requireWorkspace();
    const title = queryRequired<HTMLInputElement>('input[name="library-title"]', this.libraryForm).value.trim();
    const content = queryRequired<HTMLTextAreaElement>('textarea[name="library-content"]', this.libraryForm).value.trim();
    if (!title || !content || !this.libraryFolder.value) return;
    const existing = this.editingLibraryPromptId ? workspace.libraryPrompts.find((prompt) => prompt.id === this.editingLibraryPromptId) : null;
    const timestamp = new Date().toISOString();
    const prompt: LibraryPrompt = {
      id: existing?.id ?? makeId("prompt"),
      title,
      content,
      folderId: this.libraryFolder.value,
      tags: [...this.selectedLibraryTags],
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
    };
    try {
      for (const tag of prompt.tags) await this.repository.saveTag(tag);
      await this.repository.saveLibraryPrompt(prompt);
      if (existing) Object.assign(existing, prompt);
      else workspace.libraryPrompts.unshift(prompt);
      if (this.editingReusableBlockId) {
        await this.repository.deleteReusableBlock(this.editingReusableBlockId);
        workspace.reusableBlocks = workspace.reusableBlocks.filter((block) => block.id !== this.editingReusableBlockId);
        this.editingReusableBlockId = null;
      }
      this.libraryFormDialog.close();
      this.renderLibraryFilters();
      this.renderLibrary();
      this.toast(existing ? "Prompt 已更新" : "Prompt 已入库");
    } catch { this.toast("Prompt 入库失败。", "error"); }
  }

  private renderTagPicker(): void {
    if (!this.selectedTags || !this.tagSuggestions || !this.workspace) return;
    this.selectedTags.replaceChildren();
    for (const tag of this.workspace.tags) {
      const selected = this.selectedLibraryTags.includes(tag);
      const chip = createElement("button", `tag-chip ${selected ? "is-selected" : ""}`.trim());
      chip.type = "button";
      chip.textContent = selected ? `${tag} ×` : tag;
      chip.addEventListener("click", () => {
        this.selectedLibraryTags = selected
          ? this.selectedLibraryTags.filter((item) => item !== tag)
          : [...this.selectedLibraryTags, tag];
        this.renderTagPicker();
      });
      this.selectedTags.append(chip);
    }
    const add = createElement("button", "tag-add-button");
    add.type = "button";
    add.textContent = "+";
    add.setAttribute("aria-label", "新增标签");
    add.title = "新增标签";
    add.addEventListener("click", () => this.libraryTagInput.focus());
    this.selectedTags.append(add);
    this.tagSuggestions.replaceChildren();
  }

  private async addTag(tag: string): Promise<void> {
    const normalized = tag.replace(/^#/, "").trim();
    if (!normalized || this.selectedLibraryTags.includes(normalized)) return;
    try {
      await this.repository.saveTag(normalized);
      if (!this.requireWorkspace().tags.includes(normalized)) this.requireWorkspace().tags.push(normalized);
      this.selectedLibraryTags.push(normalized);
      this.renderTagPicker();
    } catch { this.toast("标签创建失败。", "error"); }
  }

  private async copyLibraryPrompt(prompt: LibraryPrompt): Promise<void> {
    try {
      await this.platform.copyText(prompt.title ? `# ${prompt.title}\n\n${prompt.content}` : prompt.content);
      this.toast("已复制");
      if (this.requireWorkspace().settings.collapseAfterCopy) await this.platform.collapseComposer();
    } catch { this.toast("复制失败。", "error"); }
  }

  private async deleteLibraryPrompt(prompt: LibraryPrompt): Promise<void> {
    if (!window.confirm(`删除「${prompt.title}」？`)) return;
    try {
      await this.repository.deleteLibraryPrompt(prompt.id);
      this.requireWorkspace().libraryPrompts = this.requireWorkspace().libraryPrompts.filter((item) => item.id !== prompt.id);
      this.renderLibrary();
      this.toast("Prompt 已删除");
    } catch { this.toast("删除失败。", "error"); }
  }

  private openSettings(): void {
    const settings = this.requireWorkspace().settings;
    queryRequired<HTMLInputElement>('input[name="collapse-after-copy"]', this.settingsForm).checked = settings.collapseAfterCopy;
    queryRequired<HTMLInputElement>('input[name="retain-draft"]', this.settingsForm).checked = settings.retainDraftOnClose;
    queryRequired<HTMLSelectElement>('select[name="default-entry"]', this.settingsForm).value = settings.defaultEntry;
    this.settingsDialog.showModal();
  }

  private async saveSettings(): Promise<void> {
    const workspace = this.requireWorkspace();
    workspace.settings = {
      ...workspace.settings,
      collapseAfterCopy: queryRequired<HTMLInputElement>('input[name="collapse-after-copy"]', this.settingsForm).checked,
      retainDraftOnClose: queryRequired<HTMLInputElement>('input[name="retain-draft"]', this.settingsForm).checked,
      defaultEntry: queryRequired<HTMLSelectElement>('select[name="default-entry"]', this.settingsForm).value as "draft" | "last",
    };
    await this.repository.replaceWorkspace(workspace);
    this.settingsDialog.close();
    this.toast("设置已保存");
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
