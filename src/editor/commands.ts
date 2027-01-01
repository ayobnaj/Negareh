import { moveLineDown, moveLineUp, toggleComment } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { keymap } from "@codemirror/view";

export function toggleWrappedSelection(view: EditorView, before: string, after = before): boolean {
  if (view.state.facet(EditorState.readOnly)) return false;
  const selection = view.state.selection.main;
  const selectedText = view.state.sliceDoc(selection.from, selection.to);
  const hasSelection = selection.from !== selection.to;
  const isWrapped = hasSelection
    && selection.from >= before.length
    && selection.to + after.length <= view.state.doc.length
    && view.state.sliceDoc(selection.from - before.length, selection.from) === before
    && view.state.sliceDoc(selection.to, selection.to + after.length) === after;

  if (isWrapped) {
    const from = selection.from - before.length;
    const to = selection.to + after.length;
    const anchor = view.state.selection.main.anchor - before.length;
    const head = view.state.selection.main.head - before.length;
    view.dispatch({
      changes: { from, to, insert: selectedText },
      selection: { anchor, head },
    });
  } else {
    const cursorStart = selection.from + before.length;
    const cursorEnd = cursorStart + selectedText.length;
    const { anchor, head } = view.state.selection.main;
    const forward = anchor <= head;
    view.dispatch({
      changes: {
        from: selection.from,
        to: selection.to,
        insert: `${before}${selectedText}${after}`,
      },
      selection: {
        anchor: selectedText ? (forward ? cursorStart : cursorEnd) : cursorStart,
        head: selectedText ? (forward ? cursorEnd : cursorStart) : cursorStart,
      },
    });
  }
  view.focus();
  return true;
}

export function toggleLinePrefix(view: EditorView, prefix: string): boolean {
  if (view.state.facet(EditorState.readOnly)) return false;
  const selection = view.state.selection.main;
  const firstLine = view.state.doc.lineAt(selection.from);
  let lastLine = view.state.doc.lineAt(selection.to);

  if (selection.to > selection.from && selection.to === lastLine.from) {
    lastLine = view.state.doc.line(lastLine.number - 1);
  }

  const lines = [];
  for (let number = firstLine.number; number <= lastLine.number; number += 1) {
    lines.push(view.state.doc.line(number));
  }

  const removePrefix = lines.every(line => line.text.startsWith(prefix));
  const changes = lines
    .filter(line => removePrefix ? line.text.startsWith(prefix) : !line.text.startsWith(prefix))
    .map(line => removePrefix
      ? { from: line.from, to: line.from + prefix.length, insert: "" }
      : { from: line.from, insert: prefix });

  if (changes.length > 0) view.dispatch({ changes });
  view.focus();
  return true;
}

// Editor commands are shared by the toolbar API and keyboard shortcuts.
export const editorKeymap = keymap.of([
  { key: "Alt-ArrowUp", run: moveLineUp, preventDefault: true },
  { key: "Alt-ArrowDown", run: moveLineDown, preventDefault: true },
  { key: "Mod-/", run: toggleComment },
  { key: "Mod-b", run: view => toggleWrappedSelection(view, "**") },
  { key: "Mod-i", run: view => toggleWrappedSelection(view, "*") },
  { key: "Mod-Shift-1", run: view => toggleLinePrefix(view, "# ") },
  { key: "Mod-Shift-8", run: view => toggleLinePrefix(view, "- ") },
  { key: "Mod-Shift-9", run: view => toggleLinePrefix(view, "> ") },
]);
