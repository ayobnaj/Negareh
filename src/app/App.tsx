import { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  FilePlus2,
  Files,
  Folder,
  FolderPlus,
  PanelRight,
  Settings,
} from "lucide-react";
import { storage } from "../services/storage";
import type { DocumentRecord, FolderRecord } from "../types/storage";

export default function App() {
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [folders, setFolders] = useState<FolderRecord[]>([]);
  const [activeDocument, setActiveDocument] = useState<DocumentRecord | null>(null);
  const [documentContent, setDocumentContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refreshLibrary = useCallback(async () => {
    try {
      const [nextDocuments, nextFolders] = await Promise.all([
        storage.listDocuments(),
        storage.listFolders(),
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

  useEffect(() => {
    void refreshLibrary();
  }, [refreshLibrary]);

  const openDocument = async (document: DocumentRecord) => {
    setActiveDocument(document);
    setDocumentContent("");
    try {
      const content = await storage.readDocument(document.id);
      setDocumentContent(content);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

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

  return (
    <main className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <BookOpen size={18} strokeWidth={1.8} />
          <span>Negareh</span>
        </div>
        <div className="top-bar-actions">
          <button className="icon-button" type="button" aria-label="Settings" title="Settings">
            <Settings size={17} />
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar sidebar-left" aria-label="Files">
          <div className="sidebar-heading">
            <span>Files</span>
            <div className="sidebar-actions">
              <button className="icon-button" type="button" onClick={() => void createDocument()} aria-label="New document" title="New document">
                <FilePlus2 size={15} />
              </button>
              <button className="icon-button" type="button" onClick={() => void createFolder()} aria-label="New folder" title="New folder">
                <FolderPlus size={15} />
              </button>
            </div>
          </div>

          <div className="file-list">
            {loading ? (
              <div className="empty-state">Loading library…</div>
            ) : (
              <>
                {folders.map((folder) => (
                  <div className="file-row folder-row" key={folder.id}>
                    <Folder size={15} />
                    <span>{folder.name}</span>
                  </div>
                ))}
                {documents.map((document) => (
                  <button
                    className={`file-row document-row ${activeDocument?.id === document.id ? "is-active" : ""}`}
                    key={document.id}
                    type="button"
                    onClick={() => void openDocument(document)}
                    title={document.title}
                  >
                    <Files size={15} />
                    <span>{document.title}</span>
                  </button>
                ))}
                {folders.length === 0 && documents.length === 0 && (
                  <div className="empty-state">No documents yet. Create one to start writing.</div>
                )}
              </>
            )}
          </div>
        </aside>

        <section className="editor-workspace" aria-label="Editor workspace">
          {activeDocument ? (
            <div className="document-preview">
              <div className="document-heading">
                <h1>{activeDocument.title}</h1>
                <span>Markdown document</span>
              </div>
              {documentContent ? (
                <pre className="markdown-preview">{documentContent}</pre>
              ) : (
                <p className="empty-document">This document is empty.</p>
              )}
            </div>
          ) : (
            <div className="welcome">
              <BookOpen size={30} strokeWidth={1.4} />
              <h1>Negareh</h1>
              <p>Select a document or create a new one.</p>
            </div>
          )}
        </section>

        <aside className="sidebar sidebar-right" aria-label="Plugin panels">
          <div className="sidebar-heading">
            <span>Panels</span>
            <PanelRight size={16} />
          </div>
          <div className="empty-state">Plugin panels will appear here.</div>
        </aside>
      </div>

      <footer className="status-bar">
        <span>{error ? "Storage error" : "Ready"}</span>
        <span>{error ?? (activeDocument ? activeDocument.title : "Negareh · Local")}</span>
      </footer>
    </main>
  );
}
