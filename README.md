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

The React storage service in `src/services/storage.ts` is the frontend boundary for Tauri storage commands. UI components do not access SQLite or the document file system directly. The CodeMirror editor is composed from dedicated modules under `src/editor/extensions/`; core editor commands are defined in `src/editor/commands.ts`.

## Local Storage

Negareh initializes its data inside the operating system's application data directory:

- `negareh.sqlite3`: document and folder metadata, plus the isolated plugin-data table.
- `documents/`: Markdown document bodies. Each document uses an internal identifier as its file name.
- `plugins/`: reserved for plugin-owned files.

The Rust storage layer exposes Tauri commands for document and folder creation, listing, reading, writing, renaming, moving, and deletion. Folder operations include rename, move within the folder tree, and deletion of empty folders only. Folder moves reject self-parenting and descendant cycles. Documents can be moved between folders or to the library root. The current Files panel can list documents and folders, create documents and folders, and open Markdown files in CodeMirror 6. The Files panel now provides basic rename, move, and delete actions for documents and folders. These actions use simple name prompts; folder selection is not yet a dedicated tree picker, and the list is still displayed as a flat list. Editor changes are saved automatically after a short debounce. Markdown parsing, text direction, editor theme, keyboard commands, and editor state remain inside the editor subsystem. The editor supports moving lines with Alt+Up/Down, toggling Markdown comments with Mod+/, bold with Mod+B, italic with Mod+I, headings with Mod+Shift+1, bullet lists with Mod+Shift+8, and quotes with Mod+Shift+9. Toolbar and keyboard formatting use the same editor command functions. Inline formatting toggles existing wrappers off when the selected text is already wrapped and preserves the selection direction. Dialogue conversion requires a non-empty text selection and validates the speaker label before inserting the dialogue syntax.

The editor owns inline references (`@name`, including multi-word names), hashtags, and dialogue syntax (`<speaker:text>`). References stop at punctuation or the end of the line; trailing spaces are excluded. Reference and hashtag scanning uses one shared parser for visual decorations and API results. Both token types support cursor-position lookup through `getReferenceAt(position)` and `getHashtagAt(position)`. Reference interactions also expose `onReferenceHover(listener)` and `onReferenceClick(listener)`; both return cleanup functions, and hover listeners receive `null` when the pointer leaves a reference. Position lookup scans only the active line. Hashtags are recognized after whitespace or punctuation, but not inside words. Pressing Enter on a dialogue line starts a normal line after that dialogue. The editor exposes a typed `EditorApi` for reading references, hashtags, and dialogue blocks, focusing the editor, inserting text, applying Markdown wrappers or prefixes to the current selection, and converting the current selection to a dialogue. The editor toolbar provides bold, italic, heading, bullet-list, quote, inline-code, and dialogue-conversion actions. Plugins can consume this API; they do not own or implement these text features.

The implementation scope and architectural boundaries are defined in [RUST-CORE-SPEC.md](./RUST-CORE-SPEC.md).


### Editor modes

The editor provides three core modes. Live is the default mode and shows the document title with the editable Markdown surface. Write removes the document heading and gives the writing area more space. Reading switches the editor to a read-only state and uses a wider reading layout with larger text. Focus Mode hides the application top bar and both sidebars while keeping the editor controls and status bar available. The status bar displays a live word count for the active document. These controls are part of the editor/application core and do not require plugins.


### Reference resolution

The Rust storage layer exposes a batch `resolve_references(names)` command through the frontend storage service. The orchestration helper in `src/services/references.ts` combines the editor's reference occurrences with those results, while keeping the editor independent from storage. It matches reference names to document titles by exact normalized title: matching ignores letter case and repeated whitespace, but does not use fuzzy or partial matching. Each unique query returns one of three states:

- `resolved`: exactly one document matches.
- `ambiguous`: more than one document has the same normalized title. All matching document records are returned so the caller can let the user choose.
- `unresolved`: no document matches.

Results include stable document IDs. The reference popup supports opening a resolved document or converting the reference into a persistent Markdown link. Ambiguous matches require the user to select the intended document before creating the link.


### Stable document links

A resolved `@reference` can be converted from the reference popup into a standard Markdown link with an internal stable target: `[Visible title](negareh://document/{document-id})`. The target uses the document UUID, not its title, so renaming the document does not change the stored target. Clicking an internal link retrieves the document by ID and opens it. The editor API can enumerate these links, find a link at a document position, handle link clicks, convert a reference into a stable link, and insert a stable link. The Rust storage service can retrieve a document by ID. Existing plain-text references remain title-resolved until the user creates a stable link.

### Plugin API and runtime

The internal plugin API is defined under `src/plugins/`. The runtime isolates failures in event and service listeners, performs best-effort reverse-order cleanup, and exposes explicit activating and deactivating states. Plugin commands can execute only commands registered by the calling plugin. The API provides:
- Document list, lookup, read, and write operations.
- Plugin-scoped persistent storage and settings, backed by the SQLite `plugin_data` table.
- Plugin command registration and execution.
- Application event subscriptions and publishing.
- Plugin panel registration with automatic cleanup.
- Plugin activation, deactivation, lifecycle status, and error isolation.
- A live reference to the active CodeMirror `EditorApi`.
- A lifecycle-managed service registry. Plugins can register typed services, retrieve available services, and subscribe to provider availability changes. Registrations are removed when the owning plugin is disabled.

The Plugin Host renders panels registered by enabled plugins in the right sidebar. Plugins are trusted internal code and are registered by the application; external plugin discovery or marketplace execution is not implemented.


### Plugin Manager

The right sidebar includes the internal Plugin Manager. It lists plugins registered by the application, shows their runtime state and activation errors, and allows each plugin to be enabled, disabled, or retried after an activation error. The manager does not load external plugins. The first registered feature plugin is Character Manager. It provides character creation, inline editing of names, roles and descriptions, deletion, and a plugin-specific setting to show or hide descriptions. The Character Relationship Graph is a separate plugin. It consumes the Character Data service, displays characters as graph nodes and directed relationships as labeled edges, and provides controls to add, edit, and delete relationships. Users can drag nodes, restore a deterministic relationship-aware force layout, zoom the graph, and select an edge to inspect or edit its relationship details. Parallel and reciprocal relationships use separate curved paths and labels. Character records and settings use the plugin-scoped SQLite storage API. The panel can insert character `@name` references into the active editor and display matching character details when the user clicks a reference. The editor remains responsible for parsing and detecting references; the plugin consumes the Editor API. Its panel and settings view are registered through the Plugin UI API and are removed when the plugin is disabled.


### Character data model

Character Manager keeps its data model and persistence logic in `src/plugins/characters/model.ts`, separate from its React panel. Each character has a stable ID, name, role, and description. Name comparison uses Unicode normalization, Persian Yeh/Kaf normalization, whitespace folding, and case-insensitive matching. New characters and renamed characters cannot use a name that already belongs to another record. Search matches normalized text in the name, role, and description. Existing character records are loaded from the same plugin-scoped storage key, so this change does not require a data migration. Profile edits are committed when a field loses focus; queued writes preserve save order.


### Character relationships

The character data layer also defines directed relationships between character IDs. Relationship records have stable IDs, a source character, a target character, a required type, and an optional description. Relationship types are free-form labels so a project can use its own terminology. The model rejects self-links, missing character endpoints, and duplicate relationships with the same direction and normalized type. Relationships are stored under a separate plugin-scoped key and are filtered when loaded if either endpoint no longer exists. Removing a character through the Character Data API also removes every relationship connected to that character. Character Manager registers the `negareh.characters.data` service. Other plugins can use its typed API to list, retrieve, and search characters; list relationships; query relationships for a character; create, update, and delete relationships; and remove a character with its connected relationships. Relationship changes are published through the `characters:relationships-changed` event with an action and the affected relationship record. The service is available only while Character Manager is enabled. Consumers can use the Plugin Runtime service-availability subscription to handle enable and disable transitions. The relationship graph remains an independent plugin and does not own character or relationship persistence. Its panel subscribes to service availability and relationship-change events, so it can start before Character Manager is enabled and refresh when relationship data changes.
