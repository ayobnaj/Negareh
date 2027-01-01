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

export type ReferenceStatus = "unresolved" | "resolved" | "ambiguous";

export interface ReferenceResolution {
  query: string;
  status: ReferenceStatus;
  matches: DocumentRecord[];
}
