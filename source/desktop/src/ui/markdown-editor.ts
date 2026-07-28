import {
  EditorState,
  StateEffect,
  StateField,
  type Extension,
} from "@codemirror/state";
import {
  Decoration,
  EditorView,
  keymap,
  placeholder,
  type DecorationSet,
} from "@codemirror/view";
import {
  defaultKeymap,
  history,
  historyKeymap,
} from "@codemirror/commands";
import {
  HighlightStyle,
  syntaxHighlighting,
} from "@codemirror/language";
import { markdown } from "@codemirror/lang-markdown";
import { tags } from "@lezer/highlight";

export interface MarkdownEditorCallbacks {
  onChange: () => void;
  onSelectionChange: () => void;
  onScroll: () => void;
  onBlur: () => void;
  onClick: () => void;
  onKeydown: (event: KeyboardEvent) => boolean;
}

interface HighlightRange {
  start: number;
  end: number;
}

const setInsertionHighlight = StateEffect.define<HighlightRange | null>();

const insertionHighlightField = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(value, transaction) {
    let next = transaction.docChanged ? Decoration.none : value.map(transaction.changes);
    for (const effect of transaction.effects) {
      if (effect.is(setInsertionHighlight)) {
        next = effect.value
          ? Decoration.set([
              Decoration.mark({ class: "cm-insert-highlight" }).range(
                effect.value.start,
                effect.value.end,
              ),
            ])
          : Decoration.none;
      }
    }
    return next;
  },
  provide: (field) => EditorView.decorations.from(field),
});

function markdownLineDecorations(state: EditorState): DecorationSet {
  const decorations: Array<ReturnType<Decoration["range"]>> = [];
  for (let lineNumber = 1; lineNumber <= state.doc.lines; lineNumber += 1) {
    const line = state.doc.line(lineNumber);
    const text = line.text;
    const heading = /^(#{1,3})\s/.exec(text);
    if (heading) {
      decorations.push(
        Decoration.line({
          class: `cm-md-heading cm-md-heading-${heading[1]?.length ?? 1}`,
        }).range(line.from),
      );
      continue;
    }
    if (/^\s*>\s?/.test(text)) {
      decorations.push(Decoration.line({ class: "cm-md-quote" }).range(line.from));
    } else if (/^\s*(?:[-+*]|\d+\.)\s/.test(text)) {
      decorations.push(Decoration.line({ class: "cm-md-list" }).range(line.from));
    } else if (/^\s*```/.test(text)) {
      decorations.push(Decoration.line({ class: "cm-md-fence" }).range(line.from));
    }
  }
  return Decoration.set(decorations, true);
}

const markdownLineField = StateField.define<DecorationSet>({
  create: markdownLineDecorations,
  update(value, transaction) {
    return transaction.docChanged ? markdownLineDecorations(transaction.state) : value;
  },
  provide: (field) => EditorView.decorations.from(field),
});

const markdownHighlightStyle = HighlightStyle.define([
  { tag: tags.heading, color: "#20231f", fontWeight: "650" },
  { tag: [tags.strong, tags.emphasis], color: "#24352c" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: [tags.monospace, tags.string], color: "#496255" },
  { tag: tags.quote, color: "#67746d" },
  { tag: [tags.link, tags.url], color: "#39775d", textDecoration: "underline" },
  { tag: tags.meta, color: "#8a958d" },
]);

const editorTheme = EditorView.theme({
  "&": {
    height: "100%",
    color: "#292d29",
    backgroundColor: "transparent",
  },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily: '"Source Han Serif SC", "Noto Serif CJK SC", "Songti SC", serif',
    fontSize: "18px",
    lineHeight: "1.9",
  },
  ".cm-content": {
    minHeight: "100%",
    padding: "10px 36px 56px",
    caretColor: "#39775d",
  },
  ".cm-line": {
    padding: "0",
  },
  ".cm-focused": {
    outline: "none",
  },
  ".cm-cursor, .cm-dropCursor": {
    borderLeftColor: "#39775d",
  },
  ".cm-selectionBackground, ::selection": {
    backgroundColor: "#cfe5d9 !important",
  },
  ".cm-placeholder": {
    color: "#a5ada7",
    fontStyle: "normal",
  },
  ".cm-gutters": {
    display: "none",
  },
  ".cm-md-heading": {
    color: "#20231f",
    fontFamily: '"Inter", "PingFang SC", "Microsoft YaHei", sans-serif',
    fontWeight: "680",
    lineHeight: "1.45",
    paddingTop: "0.46em",
    paddingBottom: "0.16em",
  },
  ".cm-md-heading-1": {
    fontSize: "1.32em",
  },
  ".cm-md-heading-2": {
    fontSize: "1.17em",
  },
  ".cm-md-heading-3": {
    fontSize: "1.06em",
  },
  ".cm-md-list": {
    paddingLeft: "0.35em",
  },
  ".cm-md-quote": {
    color: "#637069",
    borderLeft: "3px solid #c9d8d0",
    paddingLeft: "12px",
    backgroundColor: "rgba(236, 243, 239, 0.58)",
  },
  ".cm-md-fence": {
    color: "#4f6257",
    backgroundColor: "rgba(231, 237, 233, 0.72)",
  },
  ".cm-insert-highlight": {
    backgroundColor: "rgba(197, 222, 209, 0.76)",
    borderRadius: "4px",
    boxShadow: "0 0 0 2px rgba(94, 145, 118, 0.14)",
  },
});

export class MarkdownEditor {
  private readonly view: EditorView;
  private suppressChange = false;

  constructor(
    parent: HTMLElement,
    callbacks: MarkdownEditorCallbacks,
  ) {
    const extensions: Extension[] = [
      markdown(),
      syntaxHighlighting(markdownHighlightStyle),
      markdownLineField,
      insertionHighlightField,
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      EditorView.lineWrapping,
      placeholder("从这里开始写 Prompt…\n\n使用 ## 创建章节，按 Ctrl/⌘ + K 插入复用内容。"),
      editorTheme,
      EditorView.updateListener.of((update) => {
        if (update.docChanged && !this.suppressChange) {
          callbacks.onChange();
        }
        if (update.selectionSet) {
          callbacks.onSelectionChange();
        }
      }),
      EditorView.domEventHandlers({
        scroll: () => {
          callbacks.onScroll();
          return false;
        },
        blur: () => {
          callbacks.onBlur();
          return false;
        },
        click: () => {
          callbacks.onClick();
          return false;
        },
        keydown: (event) => callbacks.onKeydown(event),
      }),
      EditorView.contentAttributes.of({
        "aria-label": "Prompt 正文",
        spellcheck: "false",
      }),
    ];

    this.view = new EditorView({
      state: EditorState.create({ doc: "", extensions }),
      parent,
    });
  }

  getValue(): string {
    return this.view.state.doc.toString();
  }

  setValue(content: string): void {
    this.suppressChange = true;
    this.view.dispatch({
      changes: { from: 0, to: this.view.state.doc.length, insert: content },
      selection: { anchor: Math.min(content.length, this.selectionStart) },
    });
    this.suppressChange = false;
  }

  get selectionStart(): number {
    return this.view.state.selection.main.from;
  }

  get selectionEnd(): number {
    return this.view.state.selection.main.to;
  }

  setSelectionRange(start: number, end: number): void {
    const length = this.view.state.doc.length;
    const anchor = Math.max(0, Math.min(start, length));
    const head = Math.max(anchor, Math.min(end, length));
    this.view.dispatch({ selection: { anchor, head } });
  }

  get scrollTop(): number {
    return this.view.scrollDOM.scrollTop;
  }

  set scrollTop(value: number) {
    this.view.scrollDOM.scrollTop = value;
  }

  get scrollLeft(): number {
    return this.view.scrollDOM.scrollLeft;
  }

  set scrollLeft(value: number) {
    this.view.scrollDOM.scrollLeft = value;
  }

  focus(): void {
    this.view.focus();
  }

  showInsertionHighlight(start: number, end: number): void {
    this.view.dispatch({
      effects: setInsertionHighlight.of({ start, end }),
    });
  }

  clearInsertionHighlight(): void {
    this.view.dispatch({ effects: setInsertionHighlight.of(null) });
  }

  scrollTo(position: number): void {
    this.view.dispatch({
      effects: EditorView.scrollIntoView(position, { y: "center" }),
    });
  }

  destroy(): void {
    this.view.destroy();
  }
}
