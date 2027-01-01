import { EditorView } from "@codemirror/view";

// Let the browser resolve paragraph direction from its first strong character.
export const textDirectionExtension = EditorView.contentAttributes.of({ dir: "auto" });
