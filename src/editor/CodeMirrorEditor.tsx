import { useEffect, useRef } from "react";
import { basicSetup } from "codemirror";
import { markdown } from "@codemirror/lang-markdown";
import { Compartment, EditorState } from "@codemirror/state";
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

function textDirection(content: string): "rtl" | "ltr" {
  const firstStrong = content.match(/[\u0590-\u08ff]|[A-Za-z]/);
  return firstStrong && /[\u0590-\u08ff]/.test(firstStrong[0]) ? "rtl" : "ltr";
}

export function CodeMirrorEditor({ documentId, initialContent, onChange }: CodeMirrorEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const direction = useRef(new Compartment());

  useEffect(() => {
    if (!host.current) return;
    const state = EditorState.create({
      doc: initialContent,
      extensions: [
        basicSetup,
        markdown(),
        EditorView.lineWrapping,
        editorTheme,
        direction.current.of(EditorView.contentAttributes.of({ dir: textDirection(initialContent) })),
        EditorView.updateListener.of(update => {
          if (update.docChanged) {
            const content = update.state.doc.toString();
            onChange(content);
            const nextDirection = textDirection(content);
            update.view.dispatch({
              effects: direction.current.reconfigure(EditorView.contentAttributes.of({ dir: nextDirection })),
            });
          }
        }),
      ],
    });
    view.current = new EditorView({ state, parent: host.current });
    return () => {
      view.current?.destroy();
      view.current = null;
    };
  }, [documentId, initialContent, onChange]);

  return <div className="codemirror-host" ref={host} />;
}
