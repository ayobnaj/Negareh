use tauri::Manager;

mod commands;
mod storage;

#[tauri::command]
fn app_name() -> &'static str {
    "Negareh"
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_data_dir = app.path().app_data_dir()?;
            let storage = storage::Storage::initialize(app_data_dir)
                .map_err(std::io::Error::other)?;
            app.manage(storage);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            app_name,
            commands::create_document,
            commands::list_documents,
            commands::get_document,
            commands::resolve_references,
            commands::read_document,
            commands::write_document,
            commands::rename_document,
            commands::delete_document,
            commands::get_plugin_data,
            commands::set_plugin_data,
            commands::delete_plugin_data,
            commands::create_folder,
            commands::list_folders,
            commands::rename_folder,
            commands::move_folder,
            commands::delete_folder,
            commands::move_document
        ])
        .run(tauri::generate_context!())
        .expect("error while running Negareh");
}
