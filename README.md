# Negareh

Negareh is a local-first desktop application for writing, document management, and fictional worldbuilding on Windows 10 and Windows 11.

## Technology

- Rust and Tauri 2 for the desktop backend.
- React and TypeScript for the user interface.
- CodeMirror 6 for the independent text editor subsystem.
- SQLite for structured local application data.
- Markdown files for document content.

## Development

Requirements:
- Node.js and npm
- Rust toolchain
- Tauri 2 prerequisites for Windows

Install dependencies:

```bash
npm install
```

Start the desktop application in development mode:

```bash
npm run tauri:dev
```

Build the application:

```bash
npm run tauri:build
```

## Architecture

The frontend is organized by subsystem under `src/`. The Tauri and Rust backend is under `src-tauri/`. The editor, storage, and plugin system remain separate subsystems.

## Local Storage

Negareh initializes its data inside the operating system's application data directory:

- `negareh.sqlite3`: document and folder metadata, plus the isolated plugin-data table.
- `documents/`: Markdown document bodies. Each document uses an internal identifier as its file name.
- `plugins/`: reserved for plugin-owned files.

The Rust storage layer exposes Tauri commands for document and folder creation, listing, reading, writing, renaming, and deletion. React does not access the database or document files directly.

The implementation scope and architectural boundaries are defined in [RUST-CORE-SPEC.md](./RUST-CORE-SPEC.md).
