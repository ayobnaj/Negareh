export interface DocumentRecord {
  id: string;
  title: string;
  folderId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface FolderRecord {
  id: string;
  name: string;
  parentId: string | null;
  createdAt: number;
}
