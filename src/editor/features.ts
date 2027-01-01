export type EditorMode = "live" | "write" | "reading";

export interface EditorReference {
  name: string;
  from: number;
  to: number;
}

export interface EditorHashtag {
  tag: string;
  from: number;
  to: number;
}

export interface EditorReferenceEvent {
  reference: EditorReference;
  position: number;
  clientX: number;
  clientY: number;
}

export interface EditorDialogue {
  speaker: string;
  text: string;
  from: number;
  to: number;
}

export interface EditorApi {
  getReferences(): EditorReference[];
  getReferenceAt(position: number): EditorReference | null;
  getDocumentLinks(): EditorDocumentLink[];
  getDocumentLinkAt(position: number): EditorDocumentLink | null;
  onDocumentLinkClick(listener: (event: EditorDocumentLinkEvent) => void): () => void;
  linkReference(reference: EditorReference, documentId: string): boolean;
  insertDocumentLink(documentId: string, label: string): void;
  onReferenceHover(listener: (event: EditorReferenceEvent | null) => void): () => void;
  onReferenceClick(listener: (event: EditorReferenceEvent) => void): () => void;
  getHashtags(): EditorHashtag[];
  getHashtagAt(position: number): EditorHashtag | null;
  getDialogues(): EditorDialogue[];
  focus(): void;
  insertText(text: string): void;
  getSelectedText(): string;
  formatSelection(before: string, after?: string): void;
  toggleLinePrefix(prefix: string): void;
  replaceSelectionWithDialogue(speaker: string): boolean;
}

export interface EditorDocumentLinkEvent {
  link: EditorDocumentLink;
  position: number;
  clientX: number;
  clientY: number;
}

export interface EditorDocumentLink {
  label: string;
  documentId: string;
  from: number;
  to: number;
}
