import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, ViewPlugin, type DecorationSet, type EditorView } from "@codemirror/view";

// A reference starts with @ and continues until punctuation or the end of the line.
// This keeps multi-word names such as @علی محمد intact.
const referencePattern = /@([^\s.,!?;:()[\]{}<>](?:[^.,!?;:()[\]{}<>]*[^\s.,!?;:()[\]{}<>])?)/gu;

function buildDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
    const line = view.state.doc.line(lineNo);
    referencePattern.lastIndex = 0;
    for (const match of line.text.matchAll(referencePattern)) {
      const value = match[0];
      const from = line.from + (match.index ?? 0);
      builder.add(from, from + value.length, Decoration.mark({ class: "cm-negareh-reference" }));
    }
  }
  return builder.finish();
}

export const referencesExtension = ViewPlugin.fromClass(class {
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
});
