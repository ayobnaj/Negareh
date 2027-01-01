import { invoke } from "@tauri-apps/api/core";
import type { DocumentRecord, FolderRecord, ReferenceResolution } from "../types/storage";

export const storage = {
  listDocuments: () => invoke<DocumentRecord[]>("list_documents"),
  listFolders: () => invoke<FolderRecord[]>("list_folders"),
  resolveReferences: (names: string[]) =>
    invoke<ReferenceResolution[]>("resolve_references", { names }),
  createDocument: (title: string, folderId: string | null = null) =>
    invoke<DocumentRecord>("create_document", { title, folderId }),
  createFolder: (name: string, parentId: string | null = null) =>
    invoke<FolderRecord>("create_folder", { name, parentId }),
  readDocument: (id: string) => invoke<string>("read_document", { id }),
  writeDocument: (id: string, content: string) =>
    invoke<number>("write_document", { id, content }),
};
