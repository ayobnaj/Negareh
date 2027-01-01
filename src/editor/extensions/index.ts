import { basicSetup } from "codemirror";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { editorKeymap } from "../commands";
import { markdownExtension } from "./markdown";
import { textDirectionExtension } from "./direction";
import { editorTheme } from "./theme";
import { referencesExtension } from "./references";
import { hashtagsExtension } from "./hashtags";
import { dialogueExtension } from "./dialogue";

export function createEditorExtensions(
  onDocumentChange: (content: string) => void,
): Extension[] {
  return [
    editorKeymap,
    basicSetup,
    markdownExtension,
    textDirectionExtension,
    editorTheme,
    referencesExtension,
    hashtagsExtension,
    dialogueExtension,
    EditorView.updateListener.of(update => {
      if (update.docChanged) onDocumentChange(update.state.doc.toString());
    }),
  ];
}
