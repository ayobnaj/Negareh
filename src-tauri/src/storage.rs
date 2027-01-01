//! Local storage implementation.
//!
//! SQLite stores metadata and plugin-owned structured data. Document bodies
//! stay in individual Markdown files under the application data directory.

use std::{
    collections::{HashMap, HashSet},
    fs,
    path::PathBuf,
    io::Write,
    sync::Mutex,
    time::{SystemTime, UNIX_EPOCH},
};

use rusqlite::{params, Connection, OptionalExtension};
use serde::Serialize;
use uuid::Uuid;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DocumentRecord {
    pub id: String,
    pub title: String,
    pub folder_id: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ReferenceStatus {
    Unresolved,
    Resolved,
    Ambiguous,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ReferenceResolution {
    pub query: String,
    pub status: ReferenceStatus,
    pub matches: Vec<DocumentRecord>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FolderRecord {
    pub id: String,
    pub name: String,
    pub parent_id: Option<String>,
    pub created_at: i64,
}

pub struct Storage {
    connection: Mutex<Connection>,
    documents_dir: PathBuf,
}

impl Storage {
    pub fn initialize(app_data_dir: PathBuf) -> Result<Self, String> {
        let documents_dir = app_data_dir.join("documents");
        let plugins_dir = app_data_dir.join("plugins");

        fs::create_dir_all(&documents_dir).map_err(storage_error)?;
        fs::create_dir_all(&plugins_dir).map_err(storage_error)?;

        let database_path = app_data_dir.join("negareh.sqlite3");
        let connection = Connection::open(database_path).map_err(storage_error)?;

        connection
            .execute_batch(
                "
                PRAGMA foreign_keys = ON;
                PRAGMA journal_mode = WAL;

                CREATE TABLE IF NOT EXISTS folders (
                    id          TEXT PRIMARY KEY NOT NULL,
                    name        TEXT NOT NULL,
                    parent_id   TEXT REFERENCES folders(id) ON DELETE RESTRICT,
                    created_at  INTEGER NOT NULL
                );

                CREATE TABLE IF NOT EXISTS documents (
                    id          TEXT PRIMARY KEY NOT NULL,
                    title       TEXT NOT NULL,
                    folder_id   TEXT REFERENCES folders(id) ON DELETE SET NULL,
                    file_name   TEXT NOT NULL UNIQUE,
                    created_at  INTEGER NOT NULL,
                    updated_at  INTEGER NOT NULL
                );

                CREATE INDEX IF NOT EXISTS idx_documents_folder
                    ON documents(folder_id);

                CREATE TABLE IF NOT EXISTS plugin_data (
                    plugin_id   TEXT NOT NULL,
                    data_key    TEXT NOT NULL,
                    data_value  TEXT NOT NULL,
                    updated_at  INTEGER NOT NULL,
                    PRIMARY KEY (plugin_id, data_key)
                );

                PRAGMA user_version = 1;
                ",
            )
            .map_err(storage_error)?;

        Ok(Self {
            connection: Mutex::new(connection),
            documents_dir,
        })
    }

    pub fn create_document(
        &self,
        title: String,
        folder_id: Option<String>,
    ) -> Result<DocumentRecord, String> {
        let title = validate_name(title)?;
        let id = Uuid::new_v4().to_string();
        let file_name = format!("{id}.md");
        let path = self.documents_dir.join(&file_name);
        let now = timestamp();

        fs::write(&path, "").map_err(storage_error)?;

        let result = (|| {
            let connection = self.connection.lock().map_err(storage_error)?;
            connection
                .execute(
                    "INSERT INTO documents (id, title, folder_id, file_name, created_at, updated_at)
                     VALUES (?1, ?2, ?3, ?4, ?5, ?5)",
                    params![id, title, folder_id, file_name, now],
                )
                .map_err(storage_error)?;
            Ok(DocumentRecord {
                id,
                title,
                folder_id,
                created_at: now,
                updated_at: now,
            })
        })();

        if result.is_err() {
            let _ = fs::remove_file(path);
        }
        result
    }

    /// Resolve exact document-title references in one batch.
    ///
    /// Matching is case-insensitive and ignores repeated whitespace. It does
    /// not use fuzzy matching, so unrelated documents are never suggested.
    pub fn resolve_references(
        &self,
        names: Vec<String>,
    ) -> Result<Vec<ReferenceResolution>, String> {
        let documents = self.list_documents()?;
        let mut index: HashMap<String, Vec<DocumentRecord>> = HashMap::new();

        for document in documents {
            index
                .entry(normalize_reference_name(&document.title))
                .or_default()
                .push(document);
        }

        let mut seen = HashSet::new();
        let mut resolutions = Vec::new();

        for name in names {
            let normalized = normalize_reference_name(&name);
            if normalized.is_empty() || !seen.insert(normalized.clone()) {
                continue;
            }

            let matches = index.get(&normalized).cloned().unwrap_or_default();
            let status = match matches.len() {
                0 => ReferenceStatus::Unresolved,
                1 => ReferenceStatus::Resolved,
                _ => ReferenceStatus::Ambiguous,
            };

            resolutions.push(ReferenceResolution {
                query: name.trim().to_string(),
                status,
                matches,
            });
        }

        Ok(resolutions)
    }

    pub fn get_document(&self, id: String) -> Result<DocumentRecord, String> {
        let connection = self.connection.lock().map_err(storage_error)?;
        connection
            .query_row(
                "SELECT id, title, folder_id, created_at, updated_at FROM documents WHERE id = ?1",
                params![id],
                |row| Ok(DocumentRecord {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    folder_id: row.get(2)?,
                    created_at: row.get(3)?,
                    updated_at: row.get(4)?,
                }),
            )
            .optional()
            .map_err(storage_error)?
            .ok_or_else(|| "Document not found".to_string())
    }

    pub fn list_documents(&self) -> Result<Vec<DocumentRecord>, String> {
        let connection = self.connection.lock().map_err(storage_error)?;
        let mut statement = connection
            .prepare(
                "SELECT id, title, folder_id, created_at, updated_at
                 FROM documents ORDER BY updated_at DESC, title COLLATE NOCASE",
            )
            .map_err(storage_error)?;

        let rows = statement
            .query_map([], |row| {
                Ok(DocumentRecord {
                    id: row.get(0)?,
                    title: row.get(1)?,
                    folder_id: row.get(2)?,
                    created_at: row.get(3)?,
                    updated_at: row.get(4)?,
                })
            })
            .map_err(storage_error)?;

        rows.collect::<Result<Vec<_>, _>>().map_err(storage_error)
    }

    pub fn read_document(&self, id: String) -> Result<String, String> {
        let file_name = self.document_file_name(&id)?;
        fs::read_to_string(self.documents_dir.join(file_name)).map_err(storage_error)
    }

    pub fn write_document(&self, id: String, content: String) -> Result<i64, String> {
        // Keep the database lock while resolving and replacing the file. This
        // prevents a concurrent delete from removing the document mid-write.
        let connection = self.connection.lock().map_err(storage_error)?;
        let file_name: String = connection
            .query_row(
                "SELECT file_name FROM documents WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage_error)?
            .ok_or_else(|| "Document not found".to_string())?;

        let destination = self.documents_dir.join(file_name);
        let mut temporary = tempfile::NamedTempFile::new_in(&self.documents_dir)
            .map_err(storage_error)?;
        temporary.write_all(content.as_bytes()).map_err(storage_error)?;

        // NamedTempFile::persist replaces an existing destination on Windows
        // and avoids relying on std::fs::rename replacement semantics.
        temporary
            .persist(&destination)
            .map_err(|error| storage_error(error.error))?;

        let now = timestamp();
        let changed = connection
            .execute(
                "UPDATE documents SET updated_at = ?1 WHERE id = ?2",
                params![now, id],
            )
            .map_err(storage_error)?;
        ensure_found(changed, "Document")?;
        Ok(now)
    }

    pub fn rename_document(&self, id: String, title: String) -> Result<(), String> {
        let title = validate_name(title)?;
        let connection = self.connection.lock().map_err(storage_error)?;
        let changed = connection
            .execute(
                "UPDATE documents SET title = ?1, updated_at = ?2 WHERE id = ?3",
                params![title, timestamp(), id],
            )
            .map_err(storage_error)?;
        ensure_found(changed, "Document")
    }

    pub fn delete_document(&self, id: String) -> Result<(), String> {
        let file_name = self.document_file_name(&id)?;
        let path = self.documents_dir.join(file_name);

        fs::remove_file(&path).map_err(storage_error)?;

        let connection = self.connection.lock().map_err(storage_error)?;
        connection
            .execute("DELETE FROM documents WHERE id = ?1", params![id])
            .map_err(storage_error)?;
        Ok(())
    }

    pub fn move_document(&self, id: String, folder_id: Option<String>) -> Result<(), String> {
        let connection = self.connection.lock().map_err(storage_error)?;
        let changed = connection
            .execute(
                "UPDATE documents SET folder_id = ?1, updated_at = ?2 WHERE id = ?3",
                params![folder_id, timestamp(), id],
            )
            .map_err(storage_error)?;
        ensure_found(changed, "Document")
    }

    pub fn get_plugin_data(&self, plugin_id: String, data_key: String) -> Result<Option<String>, String> {
        let connection = self.connection.lock().map_err(storage_error)?;
        connection
            .query_row(
                "SELECT data_value FROM plugin_data WHERE plugin_id = ?1 AND data_key = ?2",
                params![plugin_id, data_key],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage_error)
    }

    pub fn set_plugin_data(&self, plugin_id: String, data_key: String, data_value: String) -> Result<(), String> {
        let connection = self.connection.lock().map_err(storage_error)?;
        connection
            .execute(
                "INSERT INTO plugin_data (plugin_id, data_key, data_value, updated_at)
                 VALUES (?1, ?2, ?3, ?4)
                 ON CONFLICT(plugin_id, data_key) DO UPDATE SET
                    data_value = excluded.data_value,
                    updated_at = excluded.updated_at",
                params![plugin_id, data_key, data_value, timestamp()],
            )
            .map_err(storage_error)?;
        Ok(())
    }

    pub fn delete_plugin_data(&self, plugin_id: String, data_key: String) -> Result<(), String> {
        let connection = self.connection.lock().map_err(storage_error)?;
        connection
            .execute(
                "DELETE FROM plugin_data WHERE plugin_id = ?1 AND data_key = ?2",
                params![plugin_id, data_key],
            )
            .map_err(storage_error)?;
        Ok(())
    }

    pub fn create_folder(
        &self,
        name: String,
        parent_id: Option<String>,
    ) -> Result<FolderRecord, String> {
        let name = validate_name(name)?;
        let id = Uuid::new_v4().to_string();
        let now = timestamp();
        let connection = self.connection.lock().map_err(storage_error)?;

        connection
            .execute(
                "INSERT INTO folders (id, name, parent_id, created_at)
                 VALUES (?1, ?2, ?3, ?4)",
                params![id, name, parent_id, now],
            )
            .map_err(storage_error)?;

        Ok(FolderRecord {
            id,
            name,
            parent_id,
            created_at: now,
        })
    }

    pub fn list_folders(&self) -> Result<Vec<FolderRecord>, String> {
        let connection = self.connection.lock().map_err(storage_error)?;
        let mut statement = connection
            .prepare(
                "SELECT id, name, parent_id, created_at
                 FROM folders ORDER BY name COLLATE NOCASE",
            )
            .map_err(storage_error)?;

        let rows = statement
            .query_map([], |row| {
                Ok(FolderRecord {
                    id: row.get(0)?,
                    name: row.get(1)?,
                    parent_id: row.get(2)?,
                    created_at: row.get(3)?,
                })
            })
            .map_err(storage_error)?;

        rows.collect::<Result<Vec<_>, _>>().map_err(storage_error)
    }

    pub fn rename_folder(&self, id: String, name: String) -> Result<(), String> {
        let name = validate_name(name)?;
        let connection = self.connection.lock().map_err(storage_error)?;
        let changed = connection
            .execute("UPDATE folders SET name = ?1 WHERE id = ?2", params![name, id])
            .map_err(storage_error)?;
        ensure_found(changed, "Folder")
    }

    pub fn move_folder(&self, id: String, parent_id: Option<String>) -> Result<(), String> {
        if parent_id.as_deref() == Some(id.as_str()) {
            return Err("A folder cannot be moved into itself".to_string());
        }
        let connection = self.connection.lock().map_err(storage_error)?;
        let exists: bool = connection
            .query_row("SELECT EXISTS(SELECT 1 FROM folders WHERE id = ?1)", params![id], |row| row.get(0))
            .map_err(storage_error)?;
        if !exists {
            return Err("Folder not found".to_string());
        }
        if let Some(parent) = parent_id.as_deref() {
            let creates_cycle: bool = connection
                .query_row(
                    "WITH RECURSIVE descendants(id) AS (
                        SELECT id FROM folders WHERE parent_id = ?1
                        UNION ALL
                        SELECT folders.id FROM folders
                        JOIN descendants ON folders.parent_id = descendants.id
                    )
                    SELECT EXISTS(SELECT 1 FROM descendants WHERE id = ?2)",
                    params![id, parent],
                    |row| row.get(0),
                )
                .map_err(storage_error)?;
            if creates_cycle {
                return Err("A folder cannot be moved into one of its descendants".to_string());
            }
        }
        let changed = connection
            .execute("UPDATE folders SET parent_id = ?1 WHERE id = ?2", params![parent_id, id])
            .map_err(storage_error)?;
        ensure_found(changed, "Folder")
    }

    pub fn delete_folder(&self, id: String) -> Result<(), String> {
        let connection = self.connection.lock().map_err(storage_error)?;
        let has_documents: bool = connection
            .query_row("SELECT EXISTS(SELECT 1 FROM documents WHERE folder_id = ?1)", params![id], |row| row.get(0))
            .map_err(storage_error)?;
        let has_children: bool = connection
            .query_row("SELECT EXISTS(SELECT 1 FROM folders WHERE parent_id = ?1)", params![id], |row| row.get(0))
            .map_err(storage_error)?;
        if has_documents || has_children {
            return Err("Folder must be empty before it can be deleted".to_string());
        }
        let changed = connection
            .execute("DELETE FROM folders WHERE id = ?1", params![id])
            .map_err(storage_error)?;
        ensure_found(changed, "Folder")
    }

    fn document_file_name(&self, id: &str) -> Result<String, String> {
        let connection = self.connection.lock().map_err(storage_error)?;
        connection
            .query_row(
                "SELECT file_name FROM documents WHERE id = ?1",
                params![id],
                |row| row.get(0),
            )
            .optional()
            .map_err(storage_error)?
            .ok_or_else(|| "Document not found".to_string())
    }
}

fn normalize_reference_name(value: &str) -> String {
    value
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
        .to_lowercase()
}

fn validate_name(value: String) -> Result<String, String> {
    let value = value.trim().to_string();
    if value.is_empty() {
        return Err("Name cannot be empty".to_string());
    }
    Ok(value)
}

fn ensure_found(changed: usize, entity: &str) -> Result<(), String> {
    if changed == 0 {
        Err(format!("{entity} not found"))
    } else {
        Ok(())
    }
}

fn timestamp() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs() as i64
}

fn storage_error(error: impl std::fmt::Display) -> String {
    error.to_string()
}
