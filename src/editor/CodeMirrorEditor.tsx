import { useEffect, useRef } from "react";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { createEditorExtensions } from "./extensions";
import { createEditorApi } from "./api";
import type { EditorApi, EditorMode } from "./features";

interface CodeMirrorEditorProps {
  initialContent: string;
  mode: EditorMode;
  onChange: (content: string) => void;
  onEditorReady?: (api: EditorApi | null) => void;
}

export function CodeMirrorEditor({
  initialContent,
  mode,
  onChange,
  onEditorReady,
}: CodeMirrorEditorProps) {
  const host = useRef<HTMLDivElement>(null);
  const viewRef = useRef<EditorView | null>(null);
  const editableCompartment = useRef(new Compartment());
  const readOnlyCompartment = useRef(new Compartment());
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
        editableCompartment.current.of(EditorView.editable.of(mode !== "reading")),
        readOnlyCompartment.current.of(EditorState.readOnly.of(mode === "reading")),
      ],
    });
    const view = new EditorView({ state, parent: host.current });
    viewRef.current = view;
    readyHandler.current?.(createEditorApi(view));

    return () => {
      readyHandler.current?.(null);
      viewRef.current = null;
      view.destroy();
    };
  }, [initialContent]);

  useEffect(() => {
    viewRef.current?.dispatch({
      effects: [
        editableCompartment.current.reconfigure(EditorView.editable.of(mode !== "reading")),
        readOnlyCompartment.current.reconfigure(EditorState.readOnly.of(mode === "reading")),
      ],
    });
  }, [mode]);

  return <div className={`codemirror-host mode-${mode}`} ref={host} />;
}
