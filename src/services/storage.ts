import { invoke } from "@tauri-apps/api/core";
import type { DocumentRecord, FolderRecord, ReferenceResolution } from "../types/storage";

export const storage = {
  listDocuments: () => invoke<DocumentRecord[]>("list_documents"),
  getDocument: (id: string) => invoke<DocumentRecord>("get_document", { id }),
  listFolders: () => invoke<FolderRecord[]>("list_folders"),
  resolveReferences: (names: string[]) =>
    invoke<ReferenceResolution[]>("resolve_references", { names }),
  createDocument: (title: string, folderId: string | null = null) =>
    invoke<DocumentRecord>("create_document", { title, folderId }),
  getPluginData: (pluginId: string, dataKey: string) =>
    invoke<string | null>("get_plugin_data", { pluginId, dataKey }),
  setPluginData: (pluginId: string, dataKey: string, dataValue: string) =>
    invoke<void>("set_plugin_data", { pluginId, dataKey, dataValue }),
  deletePluginData: (pluginId: string, dataKey: string) =>
    invoke<void>("delete_plugin_data", { pluginId, dataKey }),
  createFolder: (name: string, parentId: string | null = null) =>
    invoke<FolderRecord>("create_folder", { name, parentId }),
  renameFolder: (id: string, name: string) =>
    invoke<void>("rename_folder", { id, name }),
  moveFolder: (id: string, parentId: string | null) =>
    invoke<void>("move_folder", { id, parentId }),
  deleteFolder: (id: string) => invoke<void>("delete_folder", { id }),
  moveDocument: (id: string, folderId: string | null) =>
    invoke<void>("move_document", { id, folderId }),
  renameDocument: (id: string, title: string) =>
    invoke<void>("rename_document", { id, title }),
  deleteDocument: (id: string) => invoke<void>("delete_document", { id }),
  readDocument: (id: string) => invoke<string>("read_document", { id }),
  writeDocument: (id: string, content: string) =>
    invoke<number>("write_document", { id, content }),
};
