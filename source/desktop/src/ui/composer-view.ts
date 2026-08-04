import {
  type ComposerMode,
  type LibraryPrompt,
  type PromptFolder,
  type PromptVersion,
  type WorkspaceState,
} from "../domain/models";
import {
  extractSections,
  insertAtRange,
  suggestedTitle,
} from "../domain/markdown";
import { DraftClearUndo, executeClearDraft, isClearUndoShortcut } from "../domain/draft-clear";
import { decideDraftAfterCollapse, destinationForOpen, saveDraftForCollapse } from "../domain/settings";
import { createManualVersionLabel, HISTORY_ACTION_ORDER, historyDisplayTitle } from "../domain/history";
import { uniqueFolderName, validateFolderName } from "../domain/folder-name";
import { makeId } from "../domain/seed";
import { buildLibraryListModel, libraryPromptInsertion, orderFoldersForLibrary } from "../domain/library";
import type { WorkspaceRepository } from "../infrastructure/workspace-repository";
import type { PlatformAdapter } from "../platform/platform-adapter";
import { createElement, formatTimestamp, queryRequired } from "./dom";
import { MarkdownEditor } from "./markdown-editor";
import { executeDeleteHistory, executeOpenHistory } from "./history-use-cases";
import { executeCopy, type CopyResult, type CopySurface } from "./copy-use-case";
import { closeLibraryOnEscape } from "./library-panel";
import { LibraryDragCoordinator } from "./library-drag-coordinator";
import { SerializedSaveQueue } from "./serialized-save-queue";
import { CollapseCoordinator } from "./collapse-coordinator";
import brandIconUrl from "../../src-tauri/icons/app-icon.svg?url";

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
  private pinned = false;
  private saveTimer: number | undefined;
  private readonly saveQueue = new SerializedSaveQueue();
  private readonly versionQueue = new SerializedSaveQueue();
  private readonly clearUndo = new DraftClearUndo();
  private documentRevision = 0;
  private insertionRange: EditorRange = { start: 0, end: 0, scrollTop: 0, scrollLeft: 0 };
  private insertionHighlight: { start: number; end: number } | null = null;
  private selectionSnapshot: SelectionSnapshot | null = null;
  private outlineExpanded = false;
  private editingLibraryPromptId: string | null = null;
  private entryMode: "draft" | "library" = "draft";
  private ready = false;
  private collapsedFolderIds = new Set<string>();
  private draggingPromptId: string | null = null;
  private libraryDrag!: LibraryDragCoordinator;
  private readonly collapseCoordinator: CollapseCoordinator;

  private title!: HTMLInputElement;
  private editor!: MarkdownEditor;
  private saveStatus!: HTMLElement;
  private characterCount!: HTMLElement;
  private sectionCount!: HTMLElement;
  private sectionContext!: HTMLElement;
  private selectionAction!: HTMLButtonElement;
  private outlineList!: HTMLElement;
  private outlinePane!: HTMLElement;
  private outlineToggle!: HTMLButtonElement;
  private outlineCount!: HTMLElement;
  private versionsDialog!: HTMLDialogElement;
  private versionList!: HTMLElement;
  private historyPreviewDialog!: HTMLDialogElement;
  private historyPreviewTitle!: HTMLElement;
  private historyPreviewMeta!: HTMLElement;
  private historyPreviewContent!: HTMLElement;
  private previewVersionId: string | null = null;
  private modeButton!: HTMLButtonElement;
  private pinButton!: HTMLButtonElement;
  private clearConfirmDialog!: HTMLDialogElement;
  private clearUndoToast: HTMLButtonElement | null = null;
  private libraryDialog!: HTMLDialogElement;
  private librarySearch!: HTMLInputElement;
  private libraryList!: HTMLElement;
  private libraryFormDialog!: HTMLDialogElement;
  private libraryForm!: HTMLFormElement;
  private libraryFolder!: HTMLSelectElement;
  private settingsDialog!: HTMLDialogElement;
  private settingsForm!: HTMLFormElement;
  private folderFormDialog!: HTMLDialogElement;
  private folderForm!: HTMLFormElement;
  private folderManagementList!: HTMLElement;
  private folderFormAssignToPrompt = false;
  private editingFolderId: string | null = null;
  private creatingFolder = false;
  private folderDeleteDialog!: HTMLDialogElement;
  private folderDeleteName!: HTMLElement;
  private pendingFolderDeleteId: string | null = null;
  private restoreConfirmDialog!: HTMLDialogElement;
  private pendingRestoreVersionId: string | null = null;

  constructor(
    private readonly root: HTMLElement,
    private readonly repository: WorkspaceRepository,
    private readonly platform: PlatformAdapter,
  ) {
    this.collapseCoordinator = new CollapseCoordinator({
      platform,
      prepare: () => this.prepareCollapse(),
      onFailure: (message) => this.toast(message, "error"),
    });
  }

  async mount(): Promise<void> {
    document.body.className = "composer-surface";
    document.body.dataset.composerMode = this.mode;
    this.renderShell();
    this.cacheElements();
    try {
      await this.repository.initialize();
      this.workspace = await this.repository.loadWorkspace();
      this.renderWorkspace();
      this.bindEvents();
      this.ready = true;
      await this.platform.onDefaultOpenRequested(() => this.applyDefaultOpenEntry());
      await this.platform.onCollapseRequested((request) => {
        void this.collapseCoordinator.handle(request.requestId);
      });
      this.applyDefaultOpenEntry();
      queryRequired<HTMLElement>(".composer", this.root).classList.remove("is-loading");
      queryRequired<HTMLElement>(".composer", this.root).removeAttribute("aria-busy");
      queryRequired<HTMLElement>(".startup-loading", this.root).remove();
      this.updateOutlinePresentation();
      this.editor.focus();
    } catch (error) {
      queryRequired<HTMLElement>(".startup-loading strong", this.root).textContent = "本地工作区无法打开";
      throw error;
    }
    const startupWarning = await this.platform.takeStartupWarning();
    if (startupWarning) {
      this.toast(startupWarning, "error");
    }
  }

  private renderShell(): void {
    this.root.innerHTML = `
      <section class="composer is-loading" aria-label="Folio Prompt 编辑器" aria-busy="true">
        <div class="startup-loading" role="status"><span class="loading-spinner" aria-hidden="true"></span><strong>正在打开本地工作区</strong></div>
        <header class="titlebar" data-drag-region>
          <div class="brand-lockup">
            <span class="brand-icon-shell" aria-hidden="true"><img class="brand-icon" src="${brandIconUrl}" alt="" /></span>
            <span class="brand-name">Folio</span>
          </div>
          <div class="window-actions">
            <span class="save-status" data-save-status="saved" aria-live="polite" hidden>已保存</span>
            <button class="icon-button" data-action="settings" type="button" aria-label="打开设置" title="设置">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.09a2 2 0 0 1 1 1.74v.5a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.38a2 2 0 0 0-.73-2.73l-.15-.09a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2Z"/><circle cx="12" cy="12" r="3"/></svg>
            </button>
            <button class="icon-button" data-action="pin" type="button" aria-pressed="false" aria-label="当前窗口失焦后收起，点击保持置顶" title="保持置顶">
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
               <div class="outline-heading" aria-hidden="true">大纲</div>
               <nav class="outline-list"></nav>
            </div>
          </aside>

          <div class="document-column">
            <div class="document-heading">
              <input class="prompt-title" aria-label="Prompt 标题" maxlength="120" />
              <div class="document-tools">
                <button class="text-button version-button" data-action="versions" type="button" aria-label="打开历史" title="历史">
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 8.5V4.5h4"/><path d="M5.2 7.1A8 8 0 1 1 4 13"/><path d="M12 8v4.5l3 1.5"/></svg><span>历史</span>
                </button>
              </div>
            </div>

            <div class="paper">
              <div class="section-context"><span></span><strong>开始写作</strong></div>
               <div class="prompt-editor"></div>
               <p class="editor-empty-hint" data-editor-empty-hint>使用 ## 创建章节，按 Ctrl/⌘ + K 插入 Prompt。</p>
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
            <button class="icon-button footer-icon danger-icon" data-action="clear-document" type="button" aria-label="清空当前草稿" title="清空当前草稿">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>
            </button>
            <button class="copy-button" data-action="copy" type="button" aria-label="复制 Prompt" title="复制成功后收起">
              <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="11" height="11" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg>
            </button>
          </div>
        </footer>
      </section>

      <dialog class="folio-dialog side-dialog versions-dialog">
        <header class="dialog-title"><div><small>HISTORY</small><h2>历史</h2></div><button class="icon-button" data-close aria-label="关闭">×</button></header>
        <div class="create-version"><span>只保存当前草稿快照</span><button class="primary-button" data-action="create-version">保存草稿</button></div>
        <div class="version-list"></div>
      </dialog>

      <dialog class="folio-dialog history-preview-dialog">
        <header class="dialog-title"><div><small>HISTORY</small><h2 data-history-preview-title>无标题草稿</h2></div><button class="icon-button" data-close aria-label="关闭历史查看">×</button></header>
        <div class="history-preview-meta" data-history-preview-meta></div>
        <pre class="history-preview-content" data-history-preview-content></pre>
        <footer><button type="button" class="secondary-button" data-close>关闭</button><button type="button" class="primary-button" data-action="restore-history-preview">恢复此版本</button></footer>
      </dialog>

      <dialog class="folio-dialog side-dialog library-dialog">
        <header class="dialog-search library-dialog-search">
          <span aria-hidden="true">⌕</span>
          <input class="library-search" type="search" placeholder="搜索标题或内容…" />
         </header>
         <div class="library-list"></div>
         <button class="secondary-button library-manage-folder" data-action="new-folder" type="button" aria-label="管理文件夹" title="管理文件夹"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H10l2 2h6.5A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/></svg><span>管理</span></button>
       </dialog>

      <dialog class="folio-dialog form-dialog library-form-dialog">
        <form method="dialog">
          <header class="dialog-title"><div><small>PROMPT LIBRARY</small><h2>Prompt 入库</h2></div><button type="button" class="icon-button" data-close-library-form aria-label="关闭">×</button></header>
          <label><span>标题</span><input name="library-title" required maxlength="120" /></label>
          <label><span>文件夹</span><div class="folder-picker"><select name="library-folder" required></select><button type="button" class="secondary-button" data-action="new-folder-form">＋ 新建</button></div></label>
          <label><span>Prompt 内容</span><textarea name="library-content" required rows="9"></textarea></label>
          <footer><button type="button" class="secondary-button" data-close-library-form>取消</button><button type="submit" class="primary-button">保存</button></footer>
        </form>
      </dialog>

      <dialog class="folio-dialog form-dialog settings-dialog">
        <form method="dialog">
          <header class="dialog-title"><div><small>SETTINGS</small><h2>设置</h2></div><button type="button" class="icon-button" data-close-settings aria-label="关闭">×</button></header>
          <label class="setting-check"><input name="collapse-after-copy" type="checkbox" /><span>复制后自动收起</span></label>
          <label class="setting-check"><input name="retain-draft" type="checkbox" /><span>收起后保留当前内容</span></label>
          <footer><button type="button" class="secondary-button" data-close-settings>取消</button><button type="submit" class="primary-button">保存设置</button></footer>
        </form>
      </dialog>

      <dialog class="folio-dialog clear-confirm-dialog" aria-labelledby="clear-confirm-title">
        <header class="dialog-title"><div><small>CLEAR DRAFT</small><h2 id="clear-confirm-title">清空当前草稿？</h2></div><button type="button" class="icon-button" data-close-clear-confirm aria-label="关闭">×</button></header>
        <p>此操作只会清空当前草稿，不会删除 Prompt 库中的内容。清空后可撤销一次。</p>
        <footer><button type="button" class="secondary-button" data-close-clear-confirm>取消</button><button type="button" class="primary-button danger-button" data-action="confirm-clear-document">确认清空</button></footer>
      </dialog>

      <dialog class="folio-dialog form-dialog folder-form-dialog">
        <form method="dialog">
          <header class="dialog-title"><div><small>FOLDER</small><h2>文件夹管理</h2></div><button type="button" class="icon-button" data-close-folder-form aria-label="关闭">×</button></header>
          <section class="folder-management-section" aria-label="已有文件夹"><header class="folder-management-heading"><h3>已有文件夹</h3><button type="button" class="icon-button folder-add-button" data-action="new-folder-inline" aria-label="新建文件夹" title="新建文件夹">+</button></header><div class="folder-management-list" data-folder-management-list></div></section>
          <footer><button type="button" class="secondary-button" data-close-folder-form>完成</button></footer>
        </form>
      </dialog>

      <dialog class="folio-dialog restore-confirm-dialog" aria-labelledby="restore-confirm-title">
        <header class="dialog-title"><div><small>RESTORE DRAFT</small><h2 id="restore-confirm-title">是否保存当前草稿板内容？</h2></div><button type="button" class="icon-button" data-close-restore-confirm aria-label="取消恢复">×</button></header>
        <p>当前草稿板中还有内容。选择“保存”会先按历史规则保存当前草稿，再恢复所选版本。</p>
        <footer><button type="button" class="secondary-button" data-action="restore-cancel">取消</button><button type="button" class="secondary-button" data-action="restore-discard">不保存</button><button type="button" class="primary-button" data-action="restore-save">保存</button></footer>
      </dialog>

      <dialog class="folio-dialog folder-delete-dialog" aria-labelledby="folder-delete-title">
        <header class="dialog-title"><div><small>DELETE FOLDER</small><h2 id="folder-delete-title">删除文件夹？</h2></div><button type="button" class="icon-button" data-close-folder-delete aria-label="关闭">×</button></header>
        <p>“<strong data-folder-delete-name></strong>”中的 Prompt 将移动到“未分类”，不会被删除。</p>
        <footer><button type="button" class="secondary-button" data-close-folder-delete>取消</button><button type="button" class="primary-button danger-button" data-action="confirm-delete-folder">确认删除</button></footer>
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
    this.outlineList = queryRequired<HTMLElement>(".outline-list", this.root);
    this.outlinePane = queryRequired<HTMLElement>(".outline-pane", this.root);
    this.outlineToggle = queryRequired<HTMLButtonElement>(".outline-toggle", this.root);
    this.outlineCount = queryRequired<HTMLElement>("[data-outline-count]", this.root);
    this.versionsDialog = queryRequired<HTMLDialogElement>(".versions-dialog", this.root);
    this.versionList = queryRequired<HTMLElement>(".version-list", this.root);
    this.historyPreviewDialog = queryRequired<HTMLDialogElement>(".history-preview-dialog", this.root);
    this.historyPreviewTitle = queryRequired<HTMLElement>("[data-history-preview-title]", this.historyPreviewDialog);
    this.historyPreviewMeta = queryRequired<HTMLElement>("[data-history-preview-meta]", this.historyPreviewDialog);
    this.historyPreviewContent = queryRequired<HTMLElement>("[data-history-preview-content]", this.historyPreviewDialog);
    this.modeButton = queryRequired<HTMLButtonElement>('[data-action="mode"]', this.root);
    this.pinButton = queryRequired<HTMLButtonElement>('[data-action="pin"]', this.root);
    this.clearConfirmDialog = queryRequired<HTMLDialogElement>(".clear-confirm-dialog", this.root);
    this.libraryDialog = queryRequired<HTMLDialogElement>(".library-dialog", this.root);
    this.librarySearch = queryRequired<HTMLInputElement>(".library-search", this.root);
    this.libraryList = queryRequired<HTMLElement>(".library-list", this.root);
    this.libraryDrag = new LibraryDragCoordinator({
      list: this.libraryList,
      repository: this.repository,
      getWorkspace: () => this.requireWorkspace(),
      onRefresh: () => this.renderLibrary(),
      onMoved: () => this.toast("Prompt 已移动到文件夹"),
      onError: () => this.toast("移动失败。", "error"),
      onStateChange: (promptId) => { this.draggingPromptId = promptId; },
    });
    this.libraryFormDialog = queryRequired<HTMLDialogElement>(".library-form-dialog", this.root);
    this.libraryForm = queryRequired<HTMLFormElement>(".library-form-dialog form", this.root);
    this.libraryFolder = queryRequired<HTMLSelectElement>('select[name="library-folder"]', this.libraryForm);
    this.settingsDialog = queryRequired<HTMLDialogElement>(".settings-dialog", this.root);
    this.settingsForm = queryRequired<HTMLFormElement>(".settings-dialog form", this.root);
    this.folderFormDialog = queryRequired<HTMLDialogElement>(".folder-form-dialog", this.root);
    this.folderForm = queryRequired<HTMLFormElement>(".folder-form-dialog form", this.root);
    this.folderManagementList = queryRequired<HTMLElement>("[data-folder-management-list]", this.folderForm);
    this.folderDeleteDialog = queryRequired<HTMLDialogElement>(".folder-delete-dialog", this.root);
    this.folderDeleteName = queryRequired<HTMLElement>("[data-folder-delete-name]", this.folderDeleteDialog);
    this.restoreConfirmDialog = queryRequired<HTMLDialogElement>(".restore-confirm-dialog", this.root);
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
    this.selectionAction.addEventListener("click", () => this.openSelectionInLibraryForm());
    this.librarySearch.addEventListener("input", () => this.renderLibrary());
    this.libraryDialog.addEventListener("keydown", (event) => {
      closeLibraryOnEscape(event, this.libraryDialog);
    });
    this.libraryDialog.addEventListener("close", () => {
      if (this.insertionHighlight) {
        this.restoreEditorContext(this.insertionRange.end);
      }
    });
    this.libraryDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.libraryDialog));
    this.libraryFormDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.libraryFormDialog));
    this.clearConfirmDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.clearConfirmDialog));
    this.libraryFormDialog.addEventListener("close", () => {
      this.editingLibraryPromptId = null;
      this.libraryForm.reset();
    });
    this.settingsDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.settingsDialog));
    this.versionsDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.versionsDialog));
    this.versionsDialog.addEventListener("close", () => this.editor.focus());
    this.historyPreviewDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.historyPreviewDialog));
    this.historyPreviewDialog.addEventListener("close", () => { this.previewVersionId = null; });
    this.restoreConfirmDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.restoreConfirmDialog));
    this.restoreConfirmDialog.addEventListener("close", () => { this.pendingRestoreVersionId = null; });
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
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-close-clear-confirm]")) {
      button.addEventListener("click", () => this.clearConfirmDialog.close());
    }
    this.settingsForm.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.saveSettings();
    });
    this.folderFormDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.folderFormDialog));
    this.folderFormDialog.addEventListener("close", () => this.resetFolderEditor());
    this.folderDeleteDialog.addEventListener("click", (event) => this.closeOnBackdrop(event, this.folderDeleteDialog));
    this.folderDeleteDialog.addEventListener("close", () => { this.pendingFolderDeleteId = null; });
    this.folderForm.addEventListener("submit", (event) => event.preventDefault());
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-close-folder-form]")) {
      button.addEventListener("click", () => this.folderFormDialog.close());
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-close-folder-delete]")) {
      button.addEventListener("click", () => this.folderDeleteDialog.close());
    }
    for (const button of this.root.querySelectorAll<HTMLButtonElement>("[data-close-restore-confirm]")) {
      button.addEventListener("click", () => this.restoreConfirmDialog.close());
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
    this.invalidateClearUndo();
    this.entryMode = "draft";
    this.editingLibraryPromptId = null;
    this.title.value = workspace.prompt.title;
    this.editor.setValue(workspace.prompt.content);
    queryRequired<HTMLButtonElement>('[data-action="versions"]', this.root).hidden = false;
    this.renderDocumentMeta();
    this.renderOutline();
    this.renderVersions();
    this.renderLibraryFilters();
    this.setSaveStatus("saved");
  }

  private openClearConfirmation(): void {
    const current = { title: this.title.value, content: this.editor.getValue() };
    if (!current.title && !current.content) {
      this.toast("当前编辑页已经是空的。");
      return;
    }
    this.clearConfirmDialog.showModal();
  }

  private async clearCurrentDocument(): Promise<void> {
    const current = { title: this.title.value, content: this.editor.getValue() };
    const applied = executeClearDraft({
      current,
      confirmed: true,
      undo: this.clearUndo,
      markDestructiveOperation: () => this.markDestructiveOperation(),
      apply: (cleared) => {
        this.title.value = cleared.title;
        this.editor.setValue(cleared.content);
        this.onDocumentInput();
      },
    });
    if (!applied) return;
    this.clearConfirmDialog.close();
    const saved = await this.flushBeforeQuit();
    if (!saved) {
      const restored = this.clearUndo.undo({ title: this.title.value, content: this.editor.getValue() });
      if (restored) {
        this.title.value = restored.title;
        this.editor.setValue(restored.content);
        this.onDocumentInput();
      }
      this.dismissClearUndoToast();
      this.editor.focus();
      this.toast("清空保存失败，当前草稿已恢复。", "error");
      return;
    }
    this.editor.focus();
    this.showClearUndoToast();
  }

  private async undoClear(): Promise<boolean> {
    const restored = this.clearUndo.undo({ title: this.title.value, content: this.editor.getValue() });
    if (!restored) return false;
    this.title.value = restored.title;
    this.editor.setValue(restored.content);
    this.onDocumentInput();
    this.dismissClearUndoToast();
    const saved = await this.flushBeforeQuit();
    this.editor.focus();
    if (!saved) {
      this.toast("草稿已恢复，但暂时保存失败，请不要关闭窗口。", "error");
      return false;
    }
    this.toast("已恢复清空前的标题和正文");
    return true;
  }

  private showClearUndoToast(): void {
    this.dismissClearUndoToast();
    const region = queryRequired<HTMLElement>(".toast-region", this.root);
    const toast = createElement("button", "toast clear-undo-toast");
    toast.type = "button";
    toast.textContent = "当前草稿已清空，点击可撤销";
    toast.addEventListener("click", () => { void this.undoClear(); });
    region.append(toast);
    this.clearUndoToast = toast;
  }

  private dismissClearUndoToast(): void {
    this.clearUndoToast?.remove();
    this.clearUndoToast = null;
  }

  private invalidateClearUndo(): void {
    this.clearUndo.invalidate();
    this.dismissClearUndoToast();
  }

  private markDestructiveOperation(): void {
    this.invalidateClearUndo();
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

    const operation = this.saveQueue.enqueue(async () => {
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
    this.saveStatus.hidden = status === "saved";
  }

  private renderDocumentMeta(): void {
    const content = this.editor.getValue();
    const sections = extractSections(content);
    this.root.classList.toggle("is-editor-empty", content.length === 0);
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
    if (isClearUndoShortcut(event, this.clearUndo.available)) {
      event.preventDefault();
      void this.undoClear();
      return true;
    }
    if (
      this.entryMode === "draft"
      && (this.mode === "quick" || this.mode === "full")
      && (event.ctrlKey || event.metaKey)
      && event.key.toLowerCase() === "k"
    ) {
      event.preventDefault();
      this.openLibrary(destinationForOpen("shortcut"));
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
    if (!this.ready) return;
    switch (action) {
      case "collapse":
        await this.collapseCoordinator.request();
        break;
      case "mode":
        await this.toggleMode();
        break;
      case "pin":
        await this.togglePinned();
        break;
      case "versions":
        await this.openHistory();
        break;
      case "library":
        this.openLibrary(destinationForOpen("insert-button"));
        break;
      case "new-folder":
        this.openFolderForm(false);
        break;
      case "new-folder-form":
        this.openFolderForm(true);
        break;
      case "new-folder-inline":
        this.startNewFolder();
        break;
      case "restore-cancel":
        this.restoreConfirmDialog.close();
        break;
      case "restore-save":
        await this.confirmRestore(true);
        break;
      case "restore-discard":
        await this.confirmRestore(false);
        break;
      case "settings":
        this.openSettings();
        break;
      case "save-prompt":
        this.openNewLibraryForm();
        break;
      case "outline-toggle":
        this.toggleOutline();
        break;
      case "copy":
        await this.copyAndCollapse();
        break;
      case "clear-document":
        this.openClearConfirmation();
        break;
      case "confirm-clear-document":
        await this.clearCurrentDocument();
        break;
      case "confirm-delete-folder":
        await this.deletePendingFolder();
        break;
      case "create-version":
        await this.createVersion();
        break;
      case "restore-history-preview":
        await this.restorePreviewedVersion();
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
    const content = this.editor.getValue();
    if (!content.trim()) {
      this.toast("Prompt 还是空的。", "error");
      return;
    }

    const saved = await this.flushBeforeQuit();
    if (!saved) {
      return;
    }
    const result = await executeCopy({
      content,
      surface: "draft",
      collapseDraftAfterCopy: this.requireWorkspace().settings.collapseAfterCopy,
      platform: this.copyPlatformWithCollapsePolicy(),
    });
    this.reportCopyResult(result);
  }

  private insertLibraryPrompt(prompt: LibraryPrompt): void {
    const insertion = libraryPromptInsertion(prompt);
    const insertionPoint = this.insertionRange.end;
    const result = insertAtRange(
      this.editor.getValue(),
      insertionPoint,
      insertionPoint,
      insertion,
    );
    this.editor.setValue(result.content, result.insertedEnd);
    this.onDocumentInput();
    this.showInsertionHighlight(result.insertedStart, result.insertedEnd);
    this.insertionRange = { ...this.insertionRange, start: result.insertedEnd, end: result.insertedEnd };
    this.libraryDialog.close();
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

  private openSelectionInLibraryForm(): void {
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
    this.openNewLibraryForm({ title: suggestedTitle(snapshot.content), content: snapshot.content });
  }

  private renderOutline(): void {
    if (!this.editor) {
      return;
    }
    const sections = extractSections(this.editor.getValue());
    this.outlineCount.textContent = String(sections.length);
    this.outlineList.replaceChildren();
    const active = [...sections].reverse().find((section) => section.start <= this.editor.selectionStart);
    let primaryIndex = 0;
    sections.forEach((section) => {
      const button = createElement("button", "outline-item");
      button.type = "button";
      button.dataset.sectionStart = String(section.start);
      button.dataset.headingLevel = String(section.level);
      button.style.setProperty("--outline-depth", String(section.level - 2));
      button.classList.toggle("is-current", section.start === active?.start);
      button.innerHTML = "<span></span><strong></strong>";
      if (section.level === 2) primaryIndex += 1;
      queryRequired("span", button).textContent = section.level === 2
        ? String(primaryIndex).padStart(2, "0")
        : "·";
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

  private async openHistory(): Promise<void> {
    if (this.entryMode !== "draft") {
      this.toast("历史仅适用于当前编辑页。", "error");
      return;
    }
    await executeOpenHistory({
      isDraft: this.entryMode === "draft",
      saveCurrent: () => this.flushBeforeQuit(),
      open: () => {
        this.renderVersions();
        this.versionsDialog.showModal();
      },
    });
  }

  private async createVersion(): Promise<void> {
    if (this.entryMode !== "draft") {
      this.toast("只有草稿支持历史版本。", "error");
      return;
    }
    try {
      if (!(await this.flushBeforeQuit())) {
        return;
      }
      await this.versionQueue.enqueue(async () => {
        const workspace = this.requireWorkspace();
        const prompt = workspace.prompt;
        const timestamp = new Date().toISOString();
        const version: PromptVersion = {
          id: makeId("version"),
          promptId: prompt.id,
          label: createManualVersionLabel(new Date(timestamp), prompt.title, workspace.versions),
          title: prompt.title,
          content: prompt.content,
          createdAt: timestamp,
        };
        const savedVersion = await this.repository.createVersion(version);
        workspace.versions.unshift(savedVersion);
        this.renderVersions();
      });
      this.toast("草稿已保存");
    } catch {
      this.toast("草稿保存失败。", "error");
    }
  }

  private renderVersions(): void {
    if (!this.workspace) {
      return;
    }
    this.versionList.replaceChildren();
    if (this.workspace.versions.length === 0) {
      const empty = createElement("p", "empty-state");
      empty.textContent = "还没有手动保存的草稿。";
      this.versionList.append(empty);
      return;
    }
    for (const version of this.workspace.versions) {
      const item = createElement("article", "version-item");
      const summary = createElement("button", "version-summary");
      summary.type = "button";
      summary.setAttribute("aria-label", `查看历史版本 ${version.label}`);
      const title = createElement("strong");
      title.textContent = version.label;
      const time = createElement("span");
      time.textContent = `${historyDisplayTitle(version)} · ${formatTimestamp(version.createdAt)} · ${version.content.length} 字符`;
      summary.append(title, time);
      summary.addEventListener("click", () => this.viewVersion(version));
      const restore = createElement("button", "secondary-button");
      restore.type = "button";
      restore.textContent = "恢复";
      restore.addEventListener("click", () => {
        this.requestRestoreVersion(version);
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
      const actionButtons = { delete: remove, restore };
      for (const action of HISTORY_ACTION_ORDER) actions.append(actionButtons[action]);
      item.append(summary, actions);
      this.versionList.append(item);
    }
  }

  private viewVersion(version: PromptVersion): void {
    this.previewVersionId = version.id;
    this.historyPreviewTitle.textContent = historyDisplayTitle(version);
    this.historyPreviewMeta.textContent = `${version.label} · ${formatTimestamp(version.createdAt)}`;
    this.historyPreviewContent.textContent = version.content || "（此版本正文为空）";
    this.historyPreviewDialog.showModal();
  }

  private async restorePreviewedVersion(): Promise<void> {
    const version = this.requireWorkspace().versions.find((item) => item.id === this.previewVersionId);
    if (!version) return;
    this.historyPreviewDialog.close();
    this.requestRestoreVersion(version);
  }

  private async deleteVersion(version: PromptVersion): Promise<void> {
    const confirmed = window.confirm(`删除历史版本「${version.label}」？此操作无法撤销。`);
    try {
      const deleted = await executeDeleteHistory({
        confirmed,
        markDestructiveOperation: () => this.markDestructiveOperation(),
        remove: () => this.repository.deleteVersion(version.id),
      });
      if (!deleted) return;
      const workspace = this.requireWorkspace();
      workspace.versions = workspace.versions.filter((item) => item.id !== version.id);
      this.renderVersions();
      this.toast("版本已删除");
    } catch {
      this.toast("版本删除失败。", "error");
    }
  }

  private requestRestoreVersion(version: PromptVersion): void {
    if (this.entryMode !== "draft") return;
    const current = { title: this.title.value, content: this.editor.getValue() };
    if (!current.title.trim() && !current.content.trim()) {
      void this.performRestoreVersion(version, false);
      return;
    }
    this.pendingRestoreVersionId = version.id;
    this.restoreConfirmDialog.showModal();
  }

  private async confirmRestore(saveCurrent: boolean): Promise<void> {
    const version = this.requireWorkspace().versions.find((item) => item.id === this.pendingRestoreVersionId);
    this.restoreConfirmDialog.close();
    if (version) await this.performRestoreVersion(version, saveCurrent);
  }

  private async performRestoreVersion(version: PromptVersion, saveCurrent: boolean): Promise<void> {
    if (this.entryMode !== "draft") return;
    this.markDestructiveOperation();
    window.clearTimeout(this.saveTimer);
    this.saveTimer = undefined;
    await this.saveQueue.wait();
    const workspace = this.requireWorkspace();
    const restoredPrompt = {
      ...workspace.prompt,
      title: version.title,
      content: version.content,
      updatedAt: new Date().toISOString(),
    };
    try {
      let savedSnapshot: PromptVersion | null = null;
      if (saveCurrent) {
        const timestamp = new Date().toISOString();
        savedSnapshot = {
          id: makeId("version"),
          promptId: workspace.prompt.id,
          label: createManualVersionLabel(new Date(timestamp), this.title.value, workspace.versions),
          title: this.title.value,
          content: this.editor.getValue(),
          createdAt: timestamp,
        };
      }
      await this.versionQueue.enqueue(async () => {
        // Keep the optional safety snapshot and restore in the repository's
        // native transaction so a failed restore cannot leave a half-saved
        // history entry behind.
        await this.repository.restoreVersion(savedSnapshot, restoredPrompt);
      });
      workspace.prompt = restoredPrompt;
      if (savedSnapshot) workspace.versions.unshift(savedSnapshot);
      this.title.value = version.title;
      this.editor.setValue(version.content);
      this.insertionHighlight = null;
      this.editor.clearInsertionHighlight();
      this.renderVersions();
      this.versionsDialog.close();
      this.renderDocumentMeta();
      this.setSaveStatus("saved");
      this.toast("已恢复版本");
    } catch {
      this.toast(saveCurrent ? "当前草稿保存或版本恢复失败" : "版本恢复失败。", "error");
    }
  }

  private renderLibraryFilters(): void {
    const workspace = this.requireWorkspace();
    this.libraryFolder.replaceChildren();
    for (const folder of orderFoldersForLibrary(workspace.folders)) this.libraryFolder.append(new Option(folder.name, folder.id));
  }

  private openFolderForm(assignToPrompt: boolean): void {
    this.folderFormAssignToPrompt = assignToPrompt;
    this.resetFolderEditor();
    this.renderFolderManagement();
    this.folderFormDialog.showModal();
    if (assignToPrompt) this.startNewFolder();
  }

  private startNewFolder(): void {
    if (this.editingFolderId || this.creatingFolder) return;
    this.creatingFolder = true;
    this.renderFolderManagement();
    this.focusFolderEditor("new", false);
  }

  private async saveFolderInline(folderId: string | null, rawName: string): Promise<void> {
    const workspace = this.requireWorkspace();
    const validation = validateFolderName(rawName);
    if (!validation.valid) {
      this.toast(validation.reason === "too-long" ? "文件夹名称最多 12 个字符" : "文件夹名称不能包含换行、控制字符或表情符号", "error");
      return;
    }
    const existing = folderId ? workspace.folders.find((folder) => folder.id === folderId) : undefined;
    if (folderId && (!existing || existing.id === "folder-inbox")) return;
    const name = uniqueFolderName(validation.name, workspace.folders, folderId);
    const now = new Date().toISOString();
    const folder: PromptFolder = existing
      ? { ...existing, name, updatedAt: now }
      : { id: makeId("folder"), name, createdAt: now, updatedAt: now };
    const selectedFolderId = this.libraryFolder.value;
    try {
      await this.repository.saveFolder(folder);
      if (existing) Object.assign(existing, folder);
      else workspace.folders.unshift(folder);
      this.renderLibraryFilters();
      this.libraryFolder.value = !existing && this.folderFormAssignToPrompt ? folder.id : selectedFolderId;
      this.renderLibrary();
      const wasEditing = Boolean(existing);
      this.resetFolderEditor();
      this.renderFolderManagement();
      if (!wasEditing && this.folderFormAssignToPrompt) this.folderFormDialog.close();
      this.toast(wasEditing ? "文件夹已重命名" : "文件夹已创建");
    } catch { this.toast(existing ? "文件夹重命名失败。" : "文件夹创建失败。", "error"); }
  }

  private resetFolderEditor(): void {
    this.editingFolderId = null;
    this.creatingFolder = false;
  }

  private startFolderRename(folderId: string): void {
    const folder = this.requireWorkspace().folders.find((item) => item.id === folderId);
    if (!folder || folder.id === "folder-inbox") return;
    this.creatingFolder = false;
    this.editingFolderId = folder.id;
    this.renderFolderManagement();
    this.focusFolderEditor(folder.id, true);
  }

  private cancelFolderEdit(): void {
    this.resetFolderEditor();
    this.renderFolderManagement();
  }

  private focusFolderEditor(folderId: string, select: boolean): void {
    window.requestAnimationFrame(() => {
      const input = this.folderManagementList.querySelector<HTMLInputElement>(`input[data-folder-edit-id="${CSS.escape(folderId)}"]`);
      if (!input) return;
      input.focus();
      if (select) input.select();
    });
  }

  private requestFolderDelete(folderId: string): void {
    const folder = this.requireWorkspace().folders.find((item) => item.id === folderId);
    if (!folder || folder.id === "folder-inbox") return;
    this.pendingFolderDeleteId = folder.id;
    this.folderDeleteName.textContent = folder.name;
    this.folderDeleteDialog.showModal();
  }

  private async deletePendingFolder(): Promise<void> {
    const folderId = this.pendingFolderDeleteId;
    if (!folderId) return;
    const workspace = this.requireWorkspace();
    const fallback = workspace.folders.find((folder) => folder.id === "folder-inbox");
    if (!fallback) {
      this.toast("缺少“未分类”文件夹，无法安全删除。", "error");
      return;
    }
    try {
      await this.repository.deleteFolder(folderId);
      workspace.folders = workspace.folders.filter((folder) => folder.id !== folderId);
      workspace.libraryPrompts = workspace.libraryPrompts.map((prompt) => (
        prompt.folderId === folderId ? { ...prompt, folderId: fallback.id } : prompt
      ));
      this.pendingFolderDeleteId = null;
      this.folderDeleteDialog.close();
      if (this.editingFolderId === folderId) this.resetFolderEditor();
      this.renderLibraryFilters();
      this.renderLibrary();
      this.renderFolderManagement();
      this.toast("文件夹已删除，Prompt 已移至未分类");
    } catch {
      this.toast("文件夹删除失败。", "error");
    }
  }

  private renderFolderManagement(): void {
    this.renderFolderManagementInline();
  }

  private renderFolderManagementInline(): void {
    const workspace = this.requireWorkspace();
    this.folderManagementList.replaceChildren();
    if (this.creatingFolder) {
      this.folderManagementList.append(this.createFolderManagementRow(null, "", 0));
    }
    for (const folder of workspace.folders) {
      const count = workspace.libraryPrompts.filter((prompt) => prompt.folderId === folder.id).length;
      this.folderManagementList.append(this.createFolderManagementRow(folder.id, folder.name, count));
    }
  }

  private createFolderManagementRow(folderId: string | null, currentName: string, count: number): HTMLElement {
    const workspace = this.requireWorkspace();
    const editing = folderId === null ? this.creatingFolder : this.editingFolderId === folderId;
    const row = createElement("div", "folder-management-row");
    const meta = createElement("div", "folder-management-meta");
    const name = editing ? createElement("input") : createElement("strong");
    if (editing) {
      const input = name as HTMLInputElement;
      input.type = "text";
      input.value = currentName;
      input.maxLength = 12;
      input.placeholder = "未命名";
      input.dataset.folderEditId = folderId ?? "new";
      input.setAttribute("aria-label", folderId ? `编辑 ${currentName}` : "新建文件夹名称");
    } else {
      name.textContent = currentName;
      if (folderId && folderId !== "folder-inbox") {
        name.tabIndex = 0;
        name.title = "重命名";
        name.addEventListener("click", () => this.startFolderRename(folderId));
        name.addEventListener("keydown", (event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            this.startFolderRename(folderId);
          }
        });
      }
    }
    const total = createElement("small");
    total.textContent = `${count} 个 Prompt`;
    meta.append(name, total);
    const actions = createElement("div", "folder-management-actions");
    if (editing) {
      const input = name as HTMLInputElement;
      input.addEventListener("keydown", (event) => {
        if (event.key === "Enter") {
          event.preventDefault();
          void this.saveFolderInline(folderId, input.value);
        } else if (event.key === "Escape") {
          event.preventDefault();
          this.cancelFolderEdit();
        }
      });
      const save = createElement("button", "icon-button");
      save.type = "button";
      save.setAttribute("aria-label", "完成编辑");
      save.title = "完成编辑";
      save.innerHTML = "<span aria-hidden=\"true\">✓</span>";
      save.addEventListener("click", () => { void this.saveFolderInline(folderId, input.value); });
      actions.append(save);
      const cancel = createElement("button", "icon-button");
      cancel.type = "button";
      cancel.setAttribute("aria-label", "取消编辑");
      cancel.title = "取消编辑";
      cancel.innerHTML = "<span aria-hidden=\"true\">×</span>";
      cancel.addEventListener("click", () => this.cancelFolderEdit());
      actions.append(cancel);
    } else if (folderId && folderId !== "folder-inbox") {
      const folder = workspace.folders.find((item) => item.id === folderId);
      if (!folder) return row;
      const rename = createElement("button", "icon-button");
      rename.type = "button";
      rename.setAttribute("aria-label", `重命名 ${folder.name}`);
      rename.title = "重命名";
      rename.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.7 3.7 3.7-.7L18.6 7.9a2.1 2.1 0 0 1-3-3z"/><path d="m14.5 6.5 3 3"/></svg>`;
      rename.addEventListener("click", () => this.startFolderRename(folder.id));
      actions.append(rename);
      const remove = createElement("button", "icon-button danger-icon");
      remove.type = "button";
      remove.setAttribute("aria-label", `删除 ${folder.name}`);
      remove.title = "删除";
      remove.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7h12l-1 13H7L6 7M9 7V4h6v3"/></svg>`;
      remove.addEventListener("click", () => this.requestFolderDelete(folder.id));
      actions.append(remove);
    }
    row.append(meta, actions);
    return row;
  }

  private openLibrary(surface: Extract<CopySurface, "full-library" | "compact-insert">): void {
    this.libraryDialog.dataset.surface = surface;
    this.insertionRange = {
      start: this.editor.selectionStart,
      end: this.editor.selectionEnd,
      scrollTop: this.editor.scrollTop,
      scrollLeft: this.editor.scrollLeft,
    };
    this.renderLibraryFilters();
    this.librarySearch.value = "";
    this.renderLibrary();
    this.libraryDialog.showModal();
  }

  private renderLibrary(): void {
    if (!this.workspace) return;
    const query = this.librarySearch.value.trim().toLocaleLowerCase("zh-CN");
    const { folderGroups, ungroupedPrompts } = buildLibraryListModel(
      orderFoldersForLibrary(this.workspace.folders),
      this.workspace.libraryPrompts,
      query,
    );
    this.libraryDrag.resetTargets();
    this.libraryList.replaceChildren();
    if (folderGroups.length === 0 && ungroupedPrompts.length === 0) {
      const empty = createElement("p", "empty-state");
      empty.textContent = "还没有匹配的入库 Prompt";
      this.libraryList.append(empty);
      return;
    }
    for (const { folder, prompts: folderPrompts, collapsedByDefault } of folderGroups) {
      const itemCount = folderPrompts.length;
      const group = createElement("section", "library-group");
      const initiallyCollapsed = collapsedByDefault || this.collapsedFolderIds.has(folder.id);
      if (initiallyCollapsed) group.classList.add("is-collapsed");
      const heading = createElement("header", "library-group-heading");
      heading.innerHTML = `<span class="folder-name"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 6.5A2.5 2.5 0 0 1 5.5 4H10l2 2h6.5A2.5 2.5 0 0 1 21 8.5v8A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5z"/></svg><strong></strong><small></small></span><button class="icon-button folder-toggle" type="button" aria-label="收起文件夹" aria-expanded="true" title="收起"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>`;
      queryRequired("strong", heading).textContent = folder.name;
      queryRequired("small", heading).textContent = `${itemCount} 个 Prompt`;
      const initialToggle = queryRequired<HTMLButtonElement>(".folder-toggle", heading);
      initialToggle.setAttribute("aria-expanded", String(!initiallyCollapsed));
      initialToggle.setAttribute("aria-label", initiallyCollapsed ? "展开文件夹" : "收起文件夹");
      initialToggle.title = initiallyCollapsed ? "展开" : "收起";
      const items = createElement("div", "library-group-items");
      heading.dataset.folderId = folder.id;
      const toggleFolder = () => {
        if (this.draggingPromptId) return;
        const collapsed = group.classList.toggle("is-collapsed");
        if (collapsed) this.collapsedFolderIds.add(folder.id);
        else this.collapsedFolderIds.delete(folder.id);
        const toggle = queryRequired<HTMLButtonElement>(".folder-toggle", heading);
        toggle.setAttribute("aria-expanded", String(!collapsed));
        toggle.setAttribute("aria-label", collapsed ? "展开文件夹" : "收起文件夹");
        toggle.title = collapsed ? "展开" : "收起";
      };
      heading.addEventListener("click", toggleFolder);
      group.append(heading);
      this.bindFolderDropTarget(group, folder.id);
      folderPrompts.forEach((prompt) => items.append(this.createLibraryPromptItem(prompt)));
      group.append(items);
      this.libraryList.append(group);
    }
    for (const prompt of ungroupedPrompts) {
      this.libraryList.append(this.createLibraryPromptItem(prompt));
    }
  }

  private createLibraryPromptItem(prompt: LibraryPrompt): HTMLElement {
    const item = createElement("article", "library-item");
    item.dataset.promptId = prompt.id;
    item.innerHTML = `<div class="library-item-main"><strong></strong><span class="library-preview"></span><small></small></div><div class="library-item-actions"><button class="icon-button" data-library-action="edit" aria-label="编辑或移动文件夹" title="编辑或移动文件夹"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 16.5-.7 3.7 3.7-.7L18.6 7.9a2.1 2.1 0 0 1-3-3z"/><path d="m14.5 6.5 3 3"/></svg></button><button class="icon-button" data-library-action="delete" aria-label="删除" title="删除"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg></button></div>`;
    queryRequired("strong", item).textContent = prompt.title || "未命名 Prompt";
    queryRequired(".library-preview", item).textContent = prompt.content;
    const folderName = this.requireWorkspace().folders.find((folder) => folder.id === prompt.folderId)?.name ?? "未分类";
    queryRequired("small", item).textContent = folderName;
    item.addEventListener("click", (event) => {
      if (!(event.target instanceof Element) || event.target.closest(".library-item-actions")) return;
      if (this.libraryDrag.consumeClickAfterDrag(prompt.id)) return;
      this.insertLibraryPrompt(prompt);
    });
    this.bindCardDrag(item, prompt.id);
    item.querySelectorAll<HTMLButtonElement>("[data-library-action]").forEach((button) => button.addEventListener("click", (event) => {
      event.stopPropagation();
      const action = button.dataset.libraryAction;
      if (action === "edit") {
        this.libraryDialog.close();
        this.openEditLibraryForm(prompt.id);
      }
      if (action === "delete") void this.deleteLibraryPrompt(prompt);
    }));
    return item;
  }

  private bindCardDrag(item: HTMLElement, itemId: string): void {
    this.libraryDrag.bindCard(item, itemId);
  }

  private bindFolderDropTarget(group: HTMLElement, folderId: string): void {
    const target = queryRequired<HTMLElement>(".library-group-heading", group);
    this.libraryDrag.bindFolder(group, target, folderId);
  }

  private openNewLibraryForm(prefill?: { title?: string; content?: string }): void {
    this.editingLibraryPromptId = null;
    this.openLibraryForm(null, prefill);
  }

  private openEditLibraryForm(promptId: string): void {
    const workspace = this.requireWorkspace();
    const prompt = workspace.libraryPrompts.find((item) => item.id === promptId);
    if (!prompt) {
      this.toast("Prompt 不存在或已被删除。", "error");
      return;
    }
    this.editingLibraryPromptId = prompt.id;
    this.openLibraryForm(prompt);
  }

  private openLibraryForm(current: LibraryPrompt | null, prefill?: { title?: string; content?: string }): void {
    const workspace = this.requireWorkspace();
    if (workspace.folders.length === 0) {
      this.toast("请先创建文件夹。", "error");
      return;
    }
    this.renderLibraryFilters();
    queryRequired<HTMLHeadingElement>("h2", this.libraryForm).textContent = current ? "Prompt 编辑" : "Prompt 入库";
    queryRequired<HTMLInputElement>('input[name="library-title"]', this.libraryForm).value = current?.title ?? prefill?.title ?? this.title.value;
    this.libraryFolder.value = current?.folderId ?? workspace.folders.at(0)?.id ?? "";
    queryRequired<HTMLTextAreaElement>('textarea[name="library-content"]', this.libraryForm).value = current?.content ?? prefill?.content ?? this.editor.getValue();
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
      createdAt: existing?.createdAt ?? timestamp,
      updatedAt: timestamp,
    };
    try {
      await this.repository.saveLibraryPrompt(prompt);
      if (existing) Object.assign(existing, prompt);
      else workspace.libraryPrompts.unshift(prompt);
      this.editingLibraryPromptId = null;
      this.libraryFormDialog.close();
      this.renderLibraryFilters();
      this.renderLibrary();
      this.toast(existing ? "Prompt 已更新" : "Prompt 已入库");
    } catch { this.toast("Prompt 入库失败。", "error"); }
  }

  private reportCopyResult(result: CopyResult): void {
    if (result === "copy-failed") {
      this.toast("复制失败，窗口已保持打开。", "error");
      return;
    }
    if (result === "collapse-failed") {
      this.toast("已复制，但窗口收起失败。", "error");
      return;
    }
    this.toast("已复制");
  }

  private async deleteLibraryPrompt(prompt: LibraryPrompt): Promise<void> {
    if (!window.confirm(`删除「${prompt.title}」？`)) return;
    this.markDestructiveOperation();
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
    this.settingsDialog.showModal();
  }

  private async saveSettings(): Promise<void> {
    const workspace = this.requireWorkspace();
    const settings = {
      ...workspace.settings,
      collapseAfterCopy: queryRequired<HTMLInputElement>('input[name="collapse-after-copy"]', this.settingsForm).checked,
      retainDraftOnClose: queryRequired<HTMLInputElement>('input[name="retain-draft"]', this.settingsForm).checked,
    };
    try {
      await this.repository.replaceWorkspace({ ...workspace, settings });
      workspace.settings = settings;
      this.settingsDialog.close();
      this.toast("设置已保存");
    } catch {
      this.toast("设置保存失败。", "error");
    }
  }

  private copyPlatformWithCollapsePolicy(): {
    copyText: (text: string) => Promise<void>;
    collapseComposer: () => Promise<void>;
  } {
    return {
      copyText: (text) => this.platform.copyText(text),
      collapseComposer: () => this.collapseComposerWithPolicy(),
    };
  }

  private async collapseComposerWithPolicy(): Promise<void> {
    if (!(await this.collapseCoordinator.request())) {
      throw new Error("Collapse handshake was not committed.");
    }
  }

  private async prepareCollapse(): Promise<boolean> {
    const workspace = this.requireWorkspace();
    const current = { title: this.title.value, content: this.editor.getValue() };
    const decision = decideDraftAfterCollapse(workspace.settings, current);
    return saveDraftForCollapse(decision, {
      applyClear: (next) => {
        this.markDestructiveOperation();
        this.clearUndo.clear(current);
        this.title.value = next.title;
        this.editor.setValue(next.content);
        this.onDocumentInput();
        this.dismissClearUndoToast();
      },
      save: () => this.flushBeforeQuit(),
      restore: () => {
        this.clearUndo.invalidate();
        this.title.value = current.title;
        this.editor.setValue(current.content);
        this.onDocumentInput();
        this.dismissClearUndoToast();
      },
    });
  }

  private applyDefaultOpenEntry(): void {
    if (!this.ready) return;
    // Orb/global reopen always returns to the draft board. Reset the webview
    // presentation as well as the native window so a minimized full window
    // cannot reopen with its expanded outline/layout still mounted.
    if (this.mode !== "quick") {
      this.mode = "quick";
      this.outlineExpanded = false;
      document.body.dataset.composerMode = "quick";
      this.modeButton.title = "全屏";
      this.modeButton.setAttribute("aria-label", "全屏");
      this.updateOutlinePresentation();
    }
    if (this.libraryDialog.open) this.libraryDialog.close();
    this.editor.focus();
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
