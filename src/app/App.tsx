import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bold, BookOpen, Code, FilePlus2, Files, Folder, FolderInput, FolderPlus, Heading1, Italic, List, MessageSquareText, PanelRight, Pencil, Quote, Settings, Trash2, Link2,
} from "lucide-react";
import { CodeMirrorEditor } from "../editor/CodeMirrorEditor";
import type { EditorApi, EditorMode, EditorReferenceEvent } from "../editor/features";
import { storage } from "../services/storage";
import type { DocumentRecord, FolderRecord, ReferenceResolution } from "../types/storage";
import { PluginHost, PluginManager, pluginRuntime } from "../plugins";

type SaveState = "idle" | "saving" | "saved" | "error";

interface ReferencePopupState {
  reference: EditorReferenceEvent["reference"];
  resolution: ReferenceResolution | null;
  x: number;
  y: number;
  loading: boolean;
}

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
  const [referencePopup, setReferencePopup] = useState<ReferencePopupState | null>(null);
  const editorApi = useRef<EditorApi | null>(null);
  const referenceSubscriptions = useRef<Array<() => void>>([]);
  const referenceRequest = useRef(0);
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
    referenceRequest.current += 1;
    setReferencePopup(null);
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

  const showReference = async (event: EditorReferenceEvent | null) => {
    const request = ++referenceRequest.current;
    if (!event) {
      setReferencePopup(null);
      return;
    }

    setReferencePopup({
      reference: event.reference,
      resolution: null,
      x: event.clientX,
      y: event.clientY,
      loading: true,
    });

    try {
      const [resolution] = await storage.resolveReferences([event.reference.name]);
      if (request !== referenceRequest.current) return;
      setReferencePopup({
        reference: event.reference,
        resolution: resolution ?? null,
        x: event.clientX,
        y: event.clientY,
        loading: false,
      });
    } catch (reason) {
      if (request !== referenceRequest.current) return;
      setReferencePopup({
        reference: event.reference,
        resolution: null,
        x: event.clientX,
        y: event.clientY,
        loading: false,
      });
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const createStableReferenceLink = (document: DocumentRecord) => {
    const reference = referencePopup?.reference;
    if (!reference || !editorApi.current) return;
    if (editorApi.current.linkReference(reference, document.id)) {
      setReferencePopup(null);
      referenceRequest.current += 1;
    }
  };

  const handleDocumentLinkClick = async (documentId: string) => {
    try {
      const document = await storage.getDocument(documentId);
      await openDocument(document);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const handleReferenceClick = async (event: EditorReferenceEvent) => {
    const request = ++referenceRequest.current;
    try {
      const [resolution] = await storage.resolveReferences([event.reference.name]);
      if (request !== referenceRequest.current || !resolution) return;
      if (resolution.status === "resolved" && resolution.matches[0]) {
        await openDocument(resolution.matches[0]);
        return;
      }
      setReferencePopup({
        reference: event.reference,
        resolution,
        x: event.clientX,
        y: event.clientY,
        loading: false,
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const attachEditorApi = (api: EditorApi | null) => {
    referenceRequest.current += 1;
    referenceSubscriptions.current.forEach(unsubscribe => unsubscribe());
    referenceSubscriptions.current = [];
    editorApi.current = api;
    pluginRuntime.setEditorApi(api);
    if (!api) {
      setReferencePopup(null);
      return;
    }
    referenceSubscriptions.current = [
      api.onReferenceHover(event => { void showReference(event); }),
      api.onReferenceClick(event => { void handleReferenceClick(event); }),
      api.onDocumentLinkClick(event => { void handleDocumentLinkClick(event.link.documentId); }),
    ];
  };

  useEffect(() => () => {
    referenceSubscriptions.current.forEach(unsubscribe => unsubscribe());
    referenceSubscriptions.current = [];
    referenceRequest.current += 1;
    pluginRuntime.setEditorApi(null);
  }, []);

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

  const findFolderByName = (name: string) =>
    folders.find(folder => folder.name.trim().toLocaleLowerCase() === name.trim().toLocaleLowerCase());

  const renameFolder = async (folder: FolderRecord) => {
    const name = window.prompt("New folder name", folder.name);
    if (!name?.trim() || name.trim() === folder.name) return;
    try { await storage.renameFolder(folder.id, name); await refreshLibrary(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };

  const moveFolder = async (folder: FolderRecord) => {
    const name = window.prompt("Parent folder name (leave empty for library root)");
    if (name === null) return;
    const parent = name.trim() ? findFolderByName(name) : null;
    if (name.trim() && !parent) { setError("Folder not found"); return; }
    try { await storage.moveFolder(folder.id, parent?.id ?? null); await refreshLibrary(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };

  const deleteFolder = async (folder: FolderRecord) => {
    if (!window.confirm(`Delete folder "${folder.name}"? Only empty folders can be deleted.`)) return;
    try { await storage.deleteFolder(folder.id); await refreshLibrary(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };

  const moveDocument = async (document: DocumentRecord) => {
    const name = window.prompt("Target folder name (leave empty for library root)");
    if (name === null) return;
    const folder = name.trim() ? findFolderByName(name) : null;
    if (name.trim() && !folder) { setError("Folder not found"); return; }
    try { await storage.moveDocument(document.id, folder?.id ?? null); await refreshLibrary(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };

  const renameDocument = async (document: DocumentRecord) => {
    const title = window.prompt("Document title", document.title);
    if (!title?.trim() || title.trim() === document.title) return;
    try {
      await storage.renameDocument(document.id, title);
      if (activeDocument?.id === document.id) setActiveDocument({ ...document, title: title.trim() });
      await refreshLibrary();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };

  const deleteDocument = async (document: DocumentRecord) => {
    if (!window.confirm(`Delete document "${document.title}"? This cannot be undone.`)) return;
    try {
      await storage.deleteDocument(document.id);
      if (activeDocument?.id === document.id) {
        openRequest.current += 1;
        setActiveDocument(null);
        setDocumentContent("");
        setEditorInitialContent("");
        savedContent.current = "";
        setReferencePopup(null);
      }
      await refreshLibrary();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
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
              {folders.map(folder => (
                <div className="file-row folder-row" key={folder.id}>
                  <Folder size={15} /><span>{folder.name}</span>
                  <div className="file-row-actions">
                    <button className="file-row-action" type="button" title="Rename folder" aria-label={`Rename ${folder.name}`} onClick={() => void renameFolder(folder)}><Pencil size={12} /></button>
                    <button className="file-row-action" type="button" title="Move folder" aria-label={`Move ${folder.name}`} onClick={() => void moveFolder(folder)}><FolderInput size={12} /></button>
                    <button className="file-row-action" type="button" title="Delete folder" aria-label={`Delete ${folder.name}`} onClick={() => void deleteFolder(folder)}><Trash2 size={12} /></button>
                  </div>
                </div>
              ))}
              {documents.map(document => (
                <div className={`file-row document-row ${activeDocument?.id === document.id ? "is-active" : ""}`} key={document.id}>
                  <button className="document-row-open" type="button" onClick={() => void openDocument(document)} title={document.title}>
                    <Files size={15} /><span>{document.title}</span>
                  </button>
                  <div className="file-row-actions">
                    <button className="file-row-action" type="button" title="Rename document" aria-label={`Rename ${document.title}`} onClick={() => void renameDocument(document)}><Pencil size={12} /></button>
                    <button className="file-row-action" type="button" title="Move document" aria-label={`Move ${document.title}`} onClick={() => void moveDocument(document)}><FolderInput size={12} /></button>
                    <button className="file-row-action" type="button" title="Delete document" aria-label={`Delete ${document.title}`} onClick={() => void deleteDocument(document)}><Trash2 size={12} /></button>
                  </div>
                </div>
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
                onEditorReady={attachEditorApi}
              />
            </div>
          ) : (
            <div className="welcome"><BookOpen size={30} strokeWidth={1.4} /><h1>Negareh</h1><p>Select a document or create a new one.</p></div>
          )}
        </section>
        <aside className="sidebar sidebar-right" aria-label="Plugin panels">
          <div className="sidebar-heading"><span>Plugins</span><PanelRight size={16} /></div>
          <PluginManager />
          <div className="plugin-panels-heading">Active panels</div>
          <PluginHost />
        </aside>
      </div>
      {referencePopup && (
        <div
          className="reference-popup"
          data-reference-popup
          role="dialog"
          aria-label={`Reference: ${referencePopup.reference.name}`}
          style={{ left: referencePopup.x + 12, top: referencePopup.y + 18 }}
          onMouseLeave={() => setReferencePopup(null)}
        >
          <div className="reference-popup-title">@{referencePopup.reference.name}</div>
          {referencePopup.loading ? (
            <div className="reference-popup-message">Checking documents…</div>
          ) : referencePopup.resolution?.status === "resolved" ? (
            <div className="reference-popup-options">
              <button
                className="reference-popup-result"
                type="button"
                onClick={() => void openDocument(referencePopup.resolution!.matches[0])}
              >
                <Files size={14} />
                <span>{referencePopup.resolution.matches[0]?.title}</span>
                <small>Open</small>
              </button>
              <button
                className="reference-popup-result"
                type="button"
                onClick={() => createStableReferenceLink(referencePopup.resolution!.matches[0])}
              >
                <Link2 size={14} />
                <span>Create permanent link</span>
              </button>
            </div>
          ) : referencePopup.resolution?.status === "ambiguous" ? (
            <div className="reference-popup-options">
              <div className="reference-popup-message">Several documents match. Choose one:</div>
              {referencePopup.resolution.matches.map(document => (
                <div className="reference-popup-choice" key={document.id}>
                  <button
                    className="reference-popup-result"
                    type="button"
                    onClick={() => void openDocument(document)}
                  >
                    <Files size={14} />
                    <span>{document.title}</span>
                    <small>Open</small>
                  </button>
                  <button
                    className="reference-popup-link"
                    type="button"
                    title={`Create permanent link to ${document.title}`}
                    aria-label={`Create permanent link to ${document.title}`}
                    onClick={() => createStableReferenceLink(document)}
                  ><Link2 size={13} /></button>
                </div>
              ))}
            </div>
          ) : (
            <div className="reference-popup-message">No document matches this reference.</div>
          )}
        </div>
      )}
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
