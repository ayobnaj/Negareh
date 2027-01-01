import { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { createEditorExtensions } from "./extensions";
import { createEditorApi } from "./api";
import type { EditorApi } from "./features";

interface CodeMirrorEditorProps {
  initialContent: string;
  onChange: (content: string) => void;
  onEditorReady?: (api: EditorApi | null) => void;
}

export function CodeMirrorEditor({
  initialContent,
  onChange,
  onEditorReady,
}: CodeMirrorEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const changeHandler = useRef(onChange);
  const readyHandler = useRef(onEditorReady);
  changeHandler.current = onChange;
  readyHandler.current = onEditorReady;

  useEffect(() => {
    if (!host.current) return;

    const state = EditorState.create({
      doc: initialContent,
      extensions: [
        createEditorExtensions(content => changeHandler.current(content)),
        EditorView.lineWrapping,
      ],
    });
    const view = new EditorView({ state, parent: host.current });
    readyHandler.current?.(createEditorApi(view));

    return () => {
      readyHandler.current?.(null);
      view.destroy();
    };
  }, [initialContent]);

  return <div className="codemirror-host" ref={host} />;
}
