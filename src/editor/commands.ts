import { moveLineDown, moveLineUp, toggleComment } from "@codemirror/commands";
import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { keymap } from "@codemirror/view";

export function wrapSelection(view: EditorView, before: string, after = before): boolean {
  if (view.state.facet(EditorState.readOnly)) return false;
  const selection = view.state.selection.main;
  const selectedText = view.state.sliceDoc(selection.from, selection.to);
  const cursorStart = selection.from + before.length;
  const cursorEnd = cursorStart + selectedText.length;

  view.dispatch({
    changes: {
      from: selection.from,
      to: selection.to,
      insert: `${before}${selectedText}${after}`,
    },
    selection: {
      anchor: cursorStart,
      head: selectedText ? cursorEnd : cursorStart,
    },
  });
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
  { key: "Mod-b", run: view => wrapSelection(view, "**") },
  { key: "Mod-i", run: view => wrapSelection(view, "*") },
  { key: "Mod-Shift-1", run: view => toggleLinePrefix(view, "# ") },
  { key: "Mod-Shift-8", run: view => toggleLinePrefix(view, "- ") },
  { key: "Mod-Shift-9", run: view => toggleLinePrefix(view, "> ") },
]);
