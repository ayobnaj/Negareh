import { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import { toggleLinePrefix, toggleWrappedSelection } from "./commands";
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
    insertText: text => {
      if (!view.state.facet(EditorState.readOnly)) view.dispatch(view.state.replaceSelection(text));
    },
    getSelectedText: () => view.state.sliceDoc(view.state.selection.main.from, view.state.selection.main.to),
    formatSelection: (before, after = before) => toggleWrappedSelection(view, before, after),
    toggleLinePrefix: prefix => toggleLinePrefix(view, prefix),
    replaceSelectionWithDialogue(speaker) {
      if (view.state.facet(EditorState.readOnly)) return false;
      const selection = view.state.selection.main;
      if (selection.empty) return false;

      const safeSpeaker = speaker.trim().replace(/[:<>\r\n]/gu, " ");
      if (!safeSpeaker) return false;

      const selectedText = view.state.sliceDoc(selection.from, selection.to);
      const dialogue = selectedText.split("\n").map(line =>
        line.length > 0 ? `<${safeSpeaker}:${line}>` : "",
      ).join("\n");
      view.dispatch(view.state.replaceSelection(dialogue));
      view.focus();
      return true;
    },
  };
}
