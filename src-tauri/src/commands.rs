//! Tauri commands exposed to the desktop UI.

use tauri::State;

use crate::storage::{DocumentRecord, FolderRecord, ReferenceResolution, Storage};

#[tauri::command]
pub fn create_document(
    storage: State<'_, Storage>,
    title: String,
    folder_id: Option<String>,
) -> Result<DocumentRecord, String> {
    storage.create_document(title, folder_id)
}

#[tauri::command]
pub fn list_documents(storage: State<'_, Storage>) -> Result<Vec<DocumentRecord>, String> {
    storage.list_documents()
}

#[tauri::command]
pub fn get_document(
    storage: State<'_, Storage>,
    id: String,
) -> Result<DocumentRecord, String> {
    storage.get_document(id)
}

#[tauri::command]
pub fn resolve_references(
    storage: State<'_, Storage>,
    names: Vec<String>,
) -> Result<Vec<ReferenceResolution>, String> {
    storage.resolve_references(names)
}

#[tauri::command]
pub fn read_document(storage: State<'_, Storage>, id: String) -> Result<String, String> {
    storage.read_document(id)
}

#[tauri::command]
pub fn write_document(
    storage: State<'_, Storage>,
    id: String,
    content: String,
) -> Result<i64, String> {
    storage.write_document(id, content)
}

#[tauri::command]
pub fn rename_document(
    storage: State<'_, Storage>,
    id: String,
    title: String,
) -> Result<(), String> {
    storage.rename_document(id, title)
}

#[tauri::command]
pub fn delete_document(storage: State<'_, Storage>, id: String) -> Result<(), String> {
    storage.delete_document(id)
}

#[tauri::command]
pub fn move_document(
    storage: State<'_, Storage>,
    id: String,
    folder_id: Option<String>,
) -> Result<(), String> {
    storage.move_document(id, folder_id)
}

#[tauri::command]
pub fn get_plugin_data(
    storage: State<'_, Storage>,
    plugin_id: String,
    data_key: String,
) -> Result<Option<String>, String> {
    storage.get_plugin_data(plugin_id, data_key)
}

#[tauri::command]
pub fn set_plugin_data(
    storage: State<'_, Storage>,
    plugin_id: String,
    data_key: String,
    data_value: String,
) -> Result<(), String> {
    storage.set_plugin_data(plugin_id, data_key, data_value)
}

#[tauri::command]
pub fn delete_plugin_data(
    storage: State<'_, Storage>,
    plugin_id: String,
    data_key: String,
) -> Result<(), String> {
    storage.delete_plugin_data(plugin_id, data_key)
}

#[tauri::command]
pub fn create_folder(
    storage: State<'_, Storage>,
    name: String,
    parent_id: Option<String>,
) -> Result<FolderRecord, String> {
    storage.create_folder(name, parent_id)
}

#[tauri::command]
pub fn list_folders(storage: State<'_, Storage>) -> Result<Vec<FolderRecord>, String> {
    storage.list_folders()
}

#[tauri::command]
pub fn rename_folder(
    storage: State<'_, Storage>,
    id: String,
    name: String,
) -> Result<(), String> {
    storage.rename_folder(id, name)
}

#[tauri::command]
pub fn move_folder(
    storage: State<'_, Storage>,
    id: String,
    parent_id: Option<String>,
) -> Result<(), String> {
    storage.move_folder(id, parent_id)
}

#[tauri::command]
pub fn delete_folder(storage: State<'_, Storage>, id: String) -> Result<(), String> {
    storage.delete_folder(id)
}
