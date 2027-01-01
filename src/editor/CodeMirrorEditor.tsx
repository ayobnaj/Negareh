import { useEffect, useRef } from "react";
import { EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { createEditorExtensions } from "./extensions";

interface CodeMirrorEditorProps {
  initialContent: string;
  onChange: (content: string) => void;
}

export function CodeMirrorEditor({
  initialContent,
  onChange,
}: CodeMirrorEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const changeHandler = useRef(onChange);
  changeHandler.current = onChange;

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

    return () => view.destroy();
  }, [initialContent]);

  return <div className="codemirror-host" ref={host} />;
}
