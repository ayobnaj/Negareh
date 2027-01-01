import type { EditorView } from "@codemirror/view";
import type { EditorApi, EditorDialogue, EditorHashtag, EditorReference } from "./features";

const referencePattern = /@([^\s.,!?;:()[\]{}<>](?:[^.,!?;:()[\]{}<>]*[^\s.,!?;:()[\]{}<>])?)/gu;
const hashtagPattern = /(^|\s)(#[\p{L}\p{N}_-]+)/gu;
const dialoguePattern = /^<([^:\n>]+):([^\n>]*)>$/u;

export function createEditorApi(view: EditorView): EditorApi {
  return {
    getReferences(): EditorReference[] {
      const results: EditorReference[] = [];
      for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
        const line = view.state.doc.line(lineNo);
        referencePattern.lastIndex = 0;
        for (const match of line.text.matchAll(referencePattern)) {
          const from = line.from + (match.index ?? 0);
          results.push({ name: match[1].trim(), from, to: from + match[0].length });
        }
      }
      return results;
    },
    getHashtags(): EditorHashtag[] {
      const results: EditorHashtag[] = [];
      for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
        const line = view.state.doc.line(lineNo);
        hashtagPattern.lastIndex = 0;
        for (const match of line.text.matchAll(hashtagPattern)) {
          const tag = match[2];
          const from = line.from + (match.index ?? 0) + match[1].length;
          results.push({ tag: tag.slice(1), from, to: from + tag.length });
        }
      }
      return results;
    },
    getDialogues(): EditorDialogue[] {
      const results: EditorDialogue[] = [];
      for (let lineNo = 1; lineNo <= view.state.doc.lines; lineNo += 1) {
        const line = view.state.doc.line(lineNo);
        const match = dialoguePattern.exec(line.text);
        if (match) results.push({
          speaker: match[1].trim(),
          text: match[2],
          from: line.from,
          to: line.to,
        });
      }
      return results;
    },
    focus: () => view.focus(),
    insertText: text => view.dispatch(view.state.replaceSelection(text)),
    formatSelection(before, after = before) {
      const selection = view.state.selection.main;
      const selectedText = view.state.sliceDoc(selection.from, selection.to);
      const insertedText = `${before}${selectedText}${after}`;
      const cursorStart = selection.from + before.length;
      const cursorEnd = cursorStart + selectedText.length;
      view.dispatch({
        changes: { from: selection.from, to: selection.to, insert: insertedText },
        selection: {
          anchor: selectedText ? cursorStart : cursorStart,
          head: selectedText ? cursorEnd : cursorStart,
        },
      });
      view.focus();
    },
    replaceSelectionWithDialogue(speaker) {
      const selectedText = view.state.sliceDoc(
        view.state.selection.main.from,
        view.state.selection.main.to,
      );
      const dialogue = `<${speaker.trim() || "Speaker"}:${selectedText}>`;
      view.dispatch(view.state.replaceSelection(dialogue));
      view.focus();
    },
  };
}
