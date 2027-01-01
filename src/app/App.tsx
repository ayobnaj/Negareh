import { Files, PanelRight, Settings, BookOpen } from "lucide-react";

export default function App() {
  return (
    <main className="app-shell">
      <header className="top-bar">
        <div className="brand">
          <BookOpen size={18} strokeWidth={1.8} />
          <span>Negareh</span>
        </div>
        <div className="top-bar-actions">
          <button className="icon-button" type="button" aria-label="Settings">
            <Settings size={17} />
          </button>
        </div>
      </header>

      <div className="workspace">
        <aside className="sidebar sidebar-left" aria-label="Files">
          <div className="sidebar-heading">
            <span>Files</span>
            <Files size={16} />
          </div>
          <div className="empty-state">Your documents will appear here.</div>
        </aside>

        <section className="editor-workspace" aria-label="Editor workspace">
          <div className="welcome">
            <BookOpen size={30} strokeWidth={1.4} />
            <h1>Negareh</h1>
            <p>Your local writing workspace.</p>
          </div>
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
        <span>Ready</span>
        <span>Negareh · Local</span>
      </footer>
    </main>
  );
}
