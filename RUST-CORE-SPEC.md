# Negareh — Rust Core Specification

## 1. Project Definition

**Application:** Negareh  
**Description:** Local-first Writing & Worldbuilding Application  
**Platform:** Windows 10 / Windows 11  
**Application Type:** Desktop

### Technology Stack

| Component | Technology |
| --- | --- |
| Core | Rust |
| Desktop Framework | Tauri 2 |
| UI Framework | React |
| Type System | TypeScript |
| Editor | CodeMirror 6 |
| Storage | Rust + SQLite |
| Styling | CSS |
| Document Format | Markdown |
| Plugin UI | React + TypeScript |
| Plugin Processing | Rust |
| Encoding | UTF-8 |

## 2. Project Objectives

Build Negareh as a local-first desktop application for writing, document management, and fictional worldbuilding.

The application must:
- Operate locally and independently.
- Store user data on the local device.
- Be simple, fast, and extensible.
- Be designed for personal use.
- Require no user account or online service.
- Support additional features through plugins.
- Maintain a clear and maintainable codebase.

Do not turn the application into a collection of unrelated tools. Keep the core small. Only essential functionality belongs in the core.

## 3. Technology Responsibilities

### Rust
Responsible for core application logic, data processing, storage operations, SQLite integration, backend commands, plugin processing, and the Plugin API.

### React
Responsible for the user interface, UI component lifecycle, and application interface management.

### TypeScript
Responsible for type definitions, API contracts, data structures, and structural error prevention.

### CodeMirror 6
Responsible for text editing, Markdown editing, and editor-specific functionality. Keep the editor as an independent subsystem.

### Tauri 2
Responsible for communication between the application and the operating system.

## 4. Application Architecture

Organize the application into these subsystems:

- **Application Shell:** application window, main interface, menus, and page management.
- **Storage:** documents, files, folders, and application data.
- **Editor:** text editing, Markdown, writing functionality, text references, and dialogue syntax.
- **Shared Services:** application settings, commands, and shared services.
- **Plugin System:** plugin management, lifecycle, integration, and execution.
- **Rust Backend:** Core, Storage, Commands, and Plugin API.

## 5. User Interface Structure

The main interface consists of five areas:

1. **Top Bar:** document title, tabs, and window controls.
2. **Left Sidebar:** files and documents.
3. **Central Workspace:** text editor.
4. **Right Sidebar:** plugin panels and tools.
5. **Bottom Status Bar:** document status, word count, and editor information.

The left sidebar includes files, folders, documents, templates, and document search. The right sidebar includes plugin panels, document information, related tools, and customizable panels. Both sidebars must support open/close and resizing.

## 6. Editor Subsystem

Use CodeMirror 6 as the editor engine. Keep the editor independent from the rest of the application.

| Mode | Purpose |
| --- | --- |
| Live | Simultaneous text and formatting display |
| Write | Focus on writing |
| Reading | Document reading |

Default mode: **Live**.

Core editor features:
- Markdown, headings, and text formatting.
- `@name` references and hashtags.
- Story dialogue syntax.
- RTL and LTR support.
- Line movement shortcuts.
- Convert selected text into dialogue.
- Focus Mode, word count, and keyboard shortcuts.

### Dialogue System

Recognize dialogue such as:

```text
<علی:سلام. حالت چطور است؟>
```

Support dialogue editing. Pressing Enter must allow the user to exit dialogue mode.

### Stable Document Links

Persistent document links use Markdown link syntax with an internal URI:
`[Visible title](negareh://document/{document-id})`.
The target must use the stable document ID, not the mutable title. The editor API must expose link lookup, insertion, and conversion from an existing `@reference`.

### Reference System

Support references such as:

```text
@علی محمد
@شهر تاریک
@قلعه شمالی
```

When the cursor is placed on a reference or the reference is selected, display related information. Plugins may use this system, but the editor remains its primary owner.

## 7. Storage System

The storage subsystem must be independent of React.

Responsibilities:
- Create, delete, rename, and move documents.
- Manage folders.
- Read and write Markdown.
- Manage document metadata.
- Store application settings.
- Manage document history.
- Manage plugin data.

Documents must be local files. Main document content must use Markdown. SQLite must store structured information and internal application data. Plugin data must remain separate from main document data. Storage operations must not depend on React.

## 8. Plugin System

The Plugin System keeps the application core small and allows additional functionality through plugins.

### Plugin Manager
Responsible for plugin discovery, enabling/disabling, dependency and version management, plugin settings, runtime state, and error detection.

### Plugin Host
Responsible for mount, update, unmount, cleanup, panel/tool management, and preventing an individual plugin failure from crashing the application.

### Plugin API

| API | Responsibility |
| --- | --- |
| Documents API | Controlled document access |
| Editor API | Access to editor functionality |
| Storage API | Plugin-specific data storage |
| Settings API | Plugin-specific settings |
| Commands API | Command and shortcut registration |
| Events API | Application event access |
| UI API | Panel and tool creation |
| References API | Access to text references |
| Services API | Typed service registration, discovery, and availability notifications |
| Character Data API | Character and directed relationship data access |

Each plugin must have its own settings, accessible through the main application settings page. Supported categories are feature enable/disable, appearance, performance, and data-related settings.

### Plugin Runtime Integration

The Plugin API must expose document operations, plugin-scoped storage, plugin settings, commands, events, editor access, UI panel registration, plugin-specific settings UI registration, and a typed service registry. Plugins can register services, retrieve an available service, and subscribe to service availability changes. Service registrations must be removed when the owning plugin is disabled. Each enabled plugin may register one settings view. The Plugin Manager opens that view and provides its plugin context. Settings UI registrations must be removed when the plugin is disabled. The editor API must support persistent internal document links and link navigation by stable document ID. The Plugin Host owns panel lifecycle and cleanup. The runtime must activate and deactivate trusted internal plugins, expose activating and deactivating states, isolate plugin activation and callback failures from other plugins, execute only plugin-local commands, and run registered cleanup callbacks in reverse order even when an individual cleanup fails. Plugins may use the active Editor API, but the editor must remain functional without plugins.

### Plugin Structure

```text
plugins/
└── characters/
    ├── manifest.json
    ├── index.ts
    ├── commands.ts
    ├── settings.ts
    ├── panel.tsx
    └── styles.css
```

Internal plugins are trusted and may receive a broad application API. The first implemented feature plugin is Character Manager at `src/plugins/characters/`. The separate Character Relationship Graph plugin lives at `src/plugins/relationship-graph/` and consumes the Character Data service. It stores character records and plugin preferences through the scoped storage and settings APIs. Its panel supports creating, editing, and deleting character profiles. Character records contain a name, role, and description. The plugin settings control whether descriptions appear in the panel. The panel uses the Editor API to insert character `@name` references at the current cursor and listens for reference-click events to display matching character details. The Plugin Runtime publishes Editor API availability changes so enabled plugins can attach and clean up editor subscriptions when a document is opened or closed. Reference parsing and interaction detection remain editor-owned.

## 9. Core and Plugin Boundaries

| Feature | Location |
| --- | --- |
| Application Shell | Core UI |
| Text Editor | Editor |
| Markdown | Editor |
| @References | Editor |
| Hashtags | Editor |
| Dialogue Syntax | Editor |
| Document Management | Core / Storage |
| Main Settings | Core UI |
| Plugin Manager | Plugin System |
| Maps | Plugin |
| Character Relationship Graph | Plugin |
| D&D Tools | Plugin |
| Music | Plugin |
| Personal Dictionary | Plugin |
| Persian Text Correction | Plugin |
| Writing History | Plugin |
| Daily Goal | Plugin |
| Insights | Plugin |
| Corkboard | Plugin |

**Critical architectural rule:** Essential text editing functionality must never depend on plugins.

## 10. Project Structure

```text
Negareh/
├── src/
│   ├── app/
│   ├── shell/
│   ├── editor/
│   ├── plugins/
│   ├── services/
│   ├── components/
│   ├── hooks/
│   ├── styles/
│   └── types/
├── plugins/
└── README.md
```

## 11. Visual Design and User Experience

Design a clean, professional, and functional interface. Use Obsidian as a design reference without copying it directly. Maintain consistent spacing, clear functional buttons, Lucide icons, uncluttered toolbars, minimal borders, light/dark themes, and support for different screen sizes.

| Usage | Font |
| --- | --- |
| Persian UI | Vazirmatn |
| English UI | Inter |
| Persian Editor | Vazirmatn |
| English Editor | Lora or Inter |
| Headings | Estedad |

The application must include a font control system.

## 12. Development and Delivery Rules

- Store all application data locally.
- Do not introduce online services at this stage.
- Keep the application independent of user accounts.
- Maintain clear subsystem boundaries.
- Keep the codebase maintainable.
- Preserve the defined responsibilities of each technology.
- Record changes in an independent Pull Request.

## 13. Implementation Scope

Implementation must follow this specification. Do not introduce functionality outside its requirements. Do not move editor-owned functionality into plugins or plugin-specific functionality into the application core.

Keep Rust responsible for backend logic, storage, data processing, and plugin processing. Keep React and TypeScript responsible for the user interface and its contracts. Keep CodeMirror 6 as the independent text editor subsystem.

The application must remain local-first and designed for personal use.


## 14. Character Data Model

Character Manager owns its data model in `src/plugins/characters/model.ts`. Keep data operations separate from React components.

A character record contains:
- `id`: stable unique identifier.
- `name`: required display name.
- `role`: optional role.
- `description`: optional description.

Name matching must normalize Unicode, Persian Yeh and Kaf variants, repeated whitespace, and letter case. Prevent a new or renamed character from using a normalized name that belongs to another character. Search must match the normalized name, role, and description. Keep character records in the existing plugin-scoped storage key. Preserve existing records without requiring a migration for this model separation. Serialize writes so an older save cannot overwrite a newer edit.


## 15. Character Relationships

Character Manager defines relationship data independently from the relationship-graph UI plugin.

A relationship record contains:
- `id`: stable unique identifier.
- `sourceCharacterId`: ID of the character from which the relationship is defined.
- `targetCharacterId`: ID of the related character.
- `type`: required, project-defined relationship label.
- `description`: optional detail.

Relationships are directed. A reverse relationship is a separate record. The model must reject self-links, missing character endpoints, empty types, and duplicate records with the same source, target, and normalized type. Different relationship types between the same two characters are valid.

Store relationships in a separate plugin-scoped storage key. On load, ignore records with invalid endpoints or invalid structure. When a character is removed through the Character Data API, remove relationships that refer to that character. Character Manager registers the `negareh.characters.data` service. The service exposes character listing, lookup, search, and removal, plus relationship listing, per-character lookup, creation, update, and deletion. It publishes the `characters:relationships-changed` event with the change action and affected relationship. The service exists only while Character Manager is enabled; consumer plugins must handle provider availability changes. The relationship graph and its visual layout remain a separate plugin at `src/plugins/relationship-graph/`; the character data model must not depend on that UI. The graph renders character nodes and directed relationship edges. Its deterministic force layout groups connected characters and separates unrelated nodes. Parallel and reciprocal relationships use offset curved paths with separate labels. Users can select and drag nodes, restore the relationship-aware layout, zoom the graph, create relationships, and select edges to inspect, edit, or delete relationship records. Node positions and zoom remain presentation state. It must subscribe to Character Data service availability and relationship-change events. Node positions and zoom are presentation state and must not alter character or relationship records.
