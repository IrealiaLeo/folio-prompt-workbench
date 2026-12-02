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
import { Strikethrough, TaskList } from "@lezer/markdown";
import { scanMarkdownLines } from "../domain/markdown";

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

export function markdownLineClassNames(markdown: string): Array<{ start: number; classes: string[] }> {
  return scanMarkdownLines(markdown).map((line) => {
    const text = line.text;
    const classes: string[] = [];
    if (line.inFencedCode) {
      classes.push("cm-md-code-block");
      if (line.opensFence) classes.push("cm-md-code-block-first", "cm-md-fence");
      if (line.closesFence) classes.push("cm-md-code-block-last", "cm-md-fence");
      return { start: line.start, classes };
    }

    const heading = /^(#{1,6})\s/.exec(text);
    if (heading) {
      classes.push("cm-md-heading", `cm-md-heading-${heading[1]?.length ?? 1}`);
      return { start: line.start, classes };
    }
    if (/^\s*>\s?/.test(text)) {
      classes.push("cm-md-quote");
    } else if (/^\s*(?:[-+*]|\d+\.)\s/.test(text)) {
      classes.push("cm-md-list");
      if (/^\s*[-+*]\s+\[[ xX]\]\s/u.test(text)) classes.push("cm-md-task");
    } else if (/^\s{0,3}(?:(?:---+|\*\*\*+|___+)\s*)$/u.test(text)) {
      classes.push("cm-md-divider");
    }
    return { start: line.start, classes };
  });
}

function markdownLineDecorations(state: EditorState): DecorationSet {
  const decorations: Array<ReturnType<Decoration["range"]>> = [];
  for (const line of markdownLineClassNames(state.doc.toString())) {
    if (line.classes.length > 0) {
      decorations.push(Decoration.line({ class: line.classes.join(" ") }).range(line.start));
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
  { tag: tags.heading1, color: "#20241f", fontWeight: "700" },
  { tag: tags.heading2, color: "#242a24", fontWeight: "680" },
  { tag: tags.heading3, color: "#2c352e", fontWeight: "650" },
  { tag: [tags.heading4, tags.heading5, tags.heading6], color: "#39463e", fontWeight: "620" },
  { tag: [tags.strong, tags.emphasis], color: "#24352c" },
  { tag: tags.strong, fontWeight: "700" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.strikethrough, color: "#7e8882", textDecoration: "line-through" },
  { tag: [tags.monospace, tags.string], color: "#365846", backgroundColor: "rgba(226, 235, 230, 0.82)", borderRadius: "3px" },
  { tag: tags.quote, color: "#67746d" },
  { tag: [tags.link, tags.url], color: "#39775d", textDecoration: "underline" },
  { tag: tags.contentSeparator, color: "#8aa093" },
  { tag: tags.atom, color: "#398261", fontWeight: "650" },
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
    maxHeight: "1.9em",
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
  ".cm-md-heading-4": {
    fontSize: "1em",
  },
  ".cm-md-heading-5": {
    fontSize: "0.96em",
  },
  ".cm-md-heading-6": {
    fontSize: "0.92em",
    color: "#4a5a51",
  },
  ".cm-md-list": {
    paddingLeft: "0.35em",
  },
  ".cm-md-task": {
    color: "#34463c",
  },
  ".cm-md-quote": {
    color: "#637069",
    borderLeft: "3px solid #c9d8d0",
    paddingLeft: "12px",
    backgroundColor: "rgba(236, 243, 239, 0.58)",
  },
  ".cm-md-fence": {
    color: "#718078",
  },
  ".cm-md-code-block": {
    color: "#3d4c43",
    backgroundColor: "rgba(231, 237, 233, 0.76)",
    fontFamily: '"Cascadia Code", "SFMono-Regular", Consolas, monospace',
    fontSize: "0.9em",
    paddingLeft: "12px",
    paddingRight: "12px",
  },
  ".cm-md-code-block-first": {
    borderTopLeftRadius: "8px",
    borderTopRightRadius: "8px",
    paddingTop: "6px",
  },
  ".cm-md-code-block-last": {
    borderBottomLeftRadius: "8px",
    borderBottomRightRadius: "8px",
    paddingBottom: "6px",
  },
  ".cm-md-divider": {
    color: "#93a198",
    letterSpacing: "0.12em",
    opacity: "0.8",
  },
  ".cm-insert-highlight": {
    backgroundColor: "rgba(104, 157, 130, 0.16)",
    borderRadius: "3px",
    boxShadow: "inset 0 -1px 0 rgba(70, 125, 96, 0.24)",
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
      markdown({ extensions: [Strikethrough, TaskList] }),
      syntaxHighlighting(markdownHighlightStyle),
      markdownLineField,
      insertionHighlightField,
      history(),
      keymap.of([...defaultKeymap, ...historyKeymap]),
      EditorView.lineWrapping,
      // Keep the placeholder to one visual line. A multiline placeholder is
      // rendered inside CodeMirror's first line decoration and makes the empty
      // document caret inherit the hint's full height.
      placeholder("从这里开始写 Prompt…"),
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

  setValue(content: string, caret = this.selectionStart): void {
    this.suppressChange = true;
    this.view.dispatch({
      changes: { from: 0, to: this.view.state.doc.length, insert: content },
      selection: { anchor: Math.max(0, Math.min(content.length, caret)) },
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
