import { EditorView } from "@codemirror/view";

export const editorTheme = EditorView.theme({
  "&": { height: "100%", color: "#d0d0d0", backgroundColor: "#191919", fontSize: "14px" },
  ".cm-scroller": {
    overflow: "auto",
    fontFamily: 'Vazirmatn, Inter, "Segoe UI", sans-serif',
    lineHeight: "1.85",
  },
  ".cm-content": { minHeight: "100%", padding: "20px 0", caretColor: "#e5e5e5" },
  ".cm-line": { padding: "0 2px" },
  ".cm-gutters": { display: "none" },
  "&.cm-focused": { outline: "none" },
  ".cm-cursor": { borderLeftColor: "#e5e5e5" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { background: "#3b3b3b" },
});
