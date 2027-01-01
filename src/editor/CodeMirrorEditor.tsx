import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";

interface CodeMirrorEditorProps {
  documentId: string;
  initialContent: string;
  onChange: (content: string) => void;
}

const editorTheme = EditorView.theme({
  "&": { height: "100%", color: "#d0d0d0", backgroundColor: "#191919", fontSize: "14px" },
  ".cm-scroller": { overflow: "auto", fontFamily: 'Vazirmatn, "Segoe UI", sans-serif', lineHeight: "1.85" },
  ".cm-content": { minHeight: "100%", padding: "20px 0", caretColor: "#e5e5e5" },
  ".cm-line": { padding: "0 2px" },
  ".cm-gutters": { display: "none" },
  "&.cm-focused": { outline: "none" },
  ".cm-cursor": { borderLeftColor: "#e5e5e5" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": { background: "#3b3b3b" },
});

export function CodeMirrorEditor({ initialContent, onChange }: CodeMirrorEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const changeHandler = useRef(onChange);
  changeHandler.current = onChange;

  useEffect(() => {
    if (!host.current) return;
    const state = EditorState.create({
      doc: initialContent,
      extensions: [
        basicSetup,
        markdown(),
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ dir: "auto" }),
        editorTheme,
        EditorView.updateListener.of(update => {
          if (update.docChanged) changeHandler.current(update.state.doc.toString());
        }),
      ],
    });
    const view = new EditorView({ state, parent: host.current });
    return () => view.destroy();
  }, [initialContent]);

  return <div className="codemirror-host" ref={host} />;
}
