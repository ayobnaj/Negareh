import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bold, BookOpen, Code, FilePlus2, Files, Folder, FolderPlus, Heading1, Italic, List, MessageSquareText, PanelRight, Quote, Settings,
} from "lucide-react";
import { CodeMirrorEditor } from "../editor/CodeMirrorEditor";
import type { EditorApi, EditorMode } from "../editor/features";
import { storage } from "../services/storage";
import type { DocumentRecord, FolderRecord } from "../types/storage";

type SaveState = "idle" | "saving" | "saved" | "error";

function countWords(content: string): number {
  const trimmed = content.trim();
  return trimmed ? trimmed.split(/\s+/u).length : 0;
}

export default function App() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [activeDocument, setActiveDocument] = useState<DocumentRecord | null>(null);
  const [documentContent, setDocumentContent] = useState("");
  const [editorInitialContent, setEditorInitialContent] = useState("");
  const [editorMode, setEditorMode] = useState<EditorMode>("live");
  const [focusMode, setFocusMode] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const editorApi = useRef<EditorApi | null>(null);
  const savedContent = useRef("");
  const openRequest = useRef(0);
  const activeDocumentId = useRef<string | null>(null);
  const currentContent = useRef("");
  activeDocumentId.current = activeDocument?.id ?? null;
  currentContent.current = documentContent;

  const refreshLibrary = useCallback(async () => {
    try {
      const [nextDocuments, nextFolders] = await Promise.all([
        storage.listDocuments(), storage.listFolders(),
      ]);
      setDocuments(nextDocuments);
      setFolders(nextFolders);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refreshLibrary(); }, [refreshLibrary]);

  const openDocument = async (document: DocumentRecord) => {
    const request = ++openRequest.current;
    setActiveDocument(document);
    setDocumentContent("");
    setEditorInitialContent("");
    savedContent.current = "";
    setSaveState("idle");
    try {
      const content = await storage.readDocument(document.id);
      if (request !== openRequest.current) return;
      savedContent.current = content;
      setEditorInitialContent(content);
      setDocumentContent(content);
      setError(null);
    } catch (reason) {
      if (request !== openRequest.current) return;
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  useEffect(() => {
    if (!activeDocument || documentContent === savedContent.current) return;
    const documentId = activeDocument.id;
    const content = documentContent;
    const timer = window.setTimeout(async () => {
      setSaveState("saving");
      try {
        await storage.writeDocument(documentId, content);
        if (activeDocumentId.current === documentId && currentContent.current === content) {
          savedContent.current = content;
          setSaveState("saved");
          setError(null);
          void refreshLibrary();
        }
      } catch (reason) {
        if (activeDocumentId.current === documentId && currentContent.current === content) {
          setSaveState("error");
          setError(reason instanceof Error ? reason.message : String(reason));
        }
      }
    }, 650);
    return () => window.clearTimeout(timer);
  }, [activeDocument, documentContent, refreshLibrary]);

  const createDocument = async () => {
    try {
      const document = await storage.createDocument("Untitled");
      await refreshLibrary();
      await openDocument(document);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const createFolder = async () => {
    const name = window.prompt("Folder name");
    if (!name?.trim()) return;
    try {
      await storage.createFolder(name.trim());
      await refreshLibrary();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const format = (before: string, after = before) => editorApi.current?.formatSelection(before, after);
  const togglePrefix = (prefix: string) => editorApi.current?.toggleLinePrefix(prefix);
  const convertSelectionToDialogue = () => {
    const selectedText = editorApi.current?.getSelectedText();
    if (!selectedText?.trim()) return;
    const speaker = window.prompt("Speaker name");
    if (speaker?.trim()) editorApi.current?.replaceSelectionWithDialogue(speaker);
  };

  const saveLabel = saveState === "saving" ? "Saving…" :
    saveState === "saved" ? "Saved" : saveState === "error" ? "Save failed" : "Ready";
  const wordCount = countWords(documentContent);

  return (
    <main className={`app-shell ${focusMode ? "is-focus-mode" : ""} mode-${editorMode}`}>
      <header className="top-bar">
        <div className="brand"><BookOpen size={18} strokeWidth={1.8} /><span>Negareh</span></div>
        <div className="top-bar-actions">
          <button className="icon-button" type="button" aria-label="Settings" title="Settings"><Settings size={17} /></button>
        </div>
      </header>
      <div className="workspace">
        <aside className="sidebar sidebar-left" aria-label="Files">
          <div className="sidebar-heading">
            <span>Files</span>
            <div className="sidebar-actions">
              <button className="icon-button" type="button" onClick={() => void createDocument()} aria-label="New document" title="New document"><FilePlus2 size={15} /></button>
              <button className="icon-button" type="button" onClick={() => void createFolder()} aria-label="New folder" title="New folder"><FolderPlus size={15} /></button>
            </div>
          </div>
          <div className="file-list">
            {loading ? <div className="empty-state">Loading library…</div> : <>
              {folders.map(folder => <div className="file-row folder-row" key={folder.id}><Folder size={15} /><span>{folder.name}</span></div>)}
              {documents.map(document => (
                <button className={`file-row document-row ${activeDocument?.id === document.id ? "is-active" : ""}`} key={document.id} type="button" onClick={() => void openDocument(document)} title={document.title}>
                  <Files size={15} /><span>{document.title}</span>
                </button>
              ))}
              {folders.length === 0 && documents.length === 0 && <div className="empty-state">No documents yet. Create one to start writing.</div>}
            </>}
          </div>
        </aside>
        <section className="editor-workspace" aria-label="Editor workspace">
          {activeDocument ? (
            <div className="document-editor">
              <div className="editor-toolbar" role="toolbar" aria-label="Editor toolbar">
                <div className="toolbar-main">
                  <div className="editor-mode-switch">
                  {(["live", "write", "reading"] as const).map(mode => (
                    <button
                      key={mode}
                      className={`mode-button ${editorMode === mode ? "is-active" : ""}`}
                      type="button"
                      aria-pressed={editorMode === mode}
                      onClick={() => setEditorMode(mode)}
                    >
                      {mode === "live" ? "Live" : mode === "write" ? "Write" : "Reading"}
                    </button>
                  ))}
                  </div>
                  <div className="format-tools" aria-label="Markdown formatting">
                    <button disabled={editorMode === "reading"} className="tool-button" type="button" title="Bold" aria-label="Bold" onClick={() => format("**")}><Bold size={15} /></button>
                    <button disabled={editorMode === "reading"} className="tool-button" type="button" title="Italic" aria-label="Italic" onClick={() => format("*")}><Italic size={15} /></button>
                    <button disabled={editorMode === "reading"} className="tool-button" type="button" title="Heading" aria-label="Heading" onClick={() => togglePrefix("# ")}><Heading1 size={16} /></button>
                    <button disabled={editorMode === "reading"} className="tool-button" type="button" title="Bullet list" aria-label="Bullet list" onClick={() => togglePrefix("- ")}><List size={15} /></button>
                    <button disabled={editorMode === "reading"} className="tool-button" type="button" title="Quote" aria-label="Quote" onClick={() => togglePrefix("> ")}><Quote size={15} /></button>
                    <button disabled={editorMode === "reading"} className="tool-button" type="button" title="Inline code" aria-label="Inline code" onClick={() => format("`")}><Code size={15} /></button>
                    <button disabled={editorMode === "reading"} className="tool-button" type="button" title="Convert selection to dialogue" aria-label="Convert selection to dialogue" onClick={convertSelectionToDialogue}><MessageSquareText size={15} /></button>
                  </div>
                </div>
                <button
                  className={`focus-button ${focusMode ? "is-active" : ""}`}
                  type="button"
                  aria-pressed={focusMode}
                  onClick={() => setFocusMode(value => !value)}
                >
                  {focusMode ? "Exit Focus" : "Focus"}
                </button>
              </div>
              {editorMode === "live" && !focusMode && (
                <div className="document-heading">
                  <h1>{activeDocument.title}</h1>
                  <span>Markdown · CodeMirror 6</span>
                </div>
              )}
              <CodeMirrorEditor
                key={activeDocument.id}
                initialContent={editorInitialContent}
                mode={editorMode}
                onChange={setDocumentContent}
                onEditorReady={api => { editorApi.current = api; }}
              />
            </div>
          ) : (
            <div className="welcome"><BookOpen size={30} strokeWidth={1.4} /><h1>Negareh</h1><p>Select a document or create a new one.</p></div>
          )}
        </section>
        <aside className="sidebar sidebar-right" aria-label="Plugin panels">
          <div className="sidebar-heading"><span>Panels</span><PanelRight size={16} /></div>
          <div className="empty-state">Plugin panels will appear here.</div>
        </aside>
      </div>
      <footer className="status-bar">
        <span>{error ? "Storage error" : saveLabel}</span>
        <span className="status-details">
          {error ?? (activeDocument ? activeDocument.title : "Negareh · Local")}
          {activeDocument && <span className="word-count">{wordCount} words</span>}
        </span>
      </footer>
    </main>
  );
}
