import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, ViewPlugin, type DecorationSet, type EditorView } from "@codemirror/view";
import { keymap } from "@codemirror/view";

const dialoguePattern = /^<([^:\n>]+):([^\n>]*)>$/u;

function buildDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
    const line = view.state.doc.line(lineNo);
    const match = dialoguePattern.exec(line.text);
    if (!match) continue;
    const speakerStart = line.from + 1;
    builder.add(speakerStart, speakerStart + match[1].length,
      Decoration.mark({ class: "cm-negareh-dialogue-speaker" }));
    const textStart = speakerStart + match[1].length + 1;
    if (match[2].length > 0) {
      builder.add(textStart, textStart + match[2].length,
        Decoration.mark({ class: "cm-negareh-dialogue-text" }));
    }
  }
  return builder.finish();
}

// Enter on a completed dialogue line starts a normal line after the dialogue.
function exitDialogueOnEnter(view: EditorView): boolean {
  const selection = view.state.selection.main;
  if (!selection.empty) return false;
  const line = view.state.doc.lineAt(selection.head);
  if (selection.head !== line.to || !dialoguePattern.test(line.text)) return false;
  view.dispatch({
    changes: { from: line.to, insert: "\n" },
    selection: { anchor: line.to + 1 },
    scrollIntoView: true,
  });
  return true;
}

export const dialogueExtension = [
  ViewPlugin.fromClass(class {
    decorations: DecorationSet;

    constructor(view: EditorView) {
      this.decorations = buildDecorations(view);
    }

    update(update: { docChanged: boolean; viewportChanged: boolean; view: EditorView }) {
      if (update.docChanged || update.viewportChanged) {
        this.decorations = buildDecorations(update.view);
      }
    }
  }, {
    decorations: value => value.decorations,
  }),
  keymap.of([{ key: "Enter", run: exitDialogueOnEnter, precedence: 100 }]),
];
