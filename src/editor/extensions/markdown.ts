import { markdown } from "@codemirror/lang-markdown";

// Markdown syntax support is part of the editor, not a plugin.
export const markdownExtension = markdown();
