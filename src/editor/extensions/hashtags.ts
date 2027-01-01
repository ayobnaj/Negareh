import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, ViewPlugin, type DecorationSet, type EditorView } from "@codemirror/view";

const hashtagPattern = /(^|\s)(#[\p{L}\p{N}_-]+)/gu;

function buildDecorations(view: EditorView): DecorationSet {
  const builder = new RangeSetBuilder<Decoration>();
  for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
    const line = view.state.doc.line(lineNo);
    hashtagPattern.lastIndex = 0;
    for (const match of line.text.matchAll(hashtagPattern)) {
      const tag = match[2];
      const from = line.from + (match.index ?? 0) + match[1].length;
      builder.add(from, from + tag.length, Decoration.mark({ class: "cm-negareh-hashtag" }));
    }
  }
  return builder.finish();
}

export const hashtagsExtension = ViewPlugin.fromClass(class {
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
