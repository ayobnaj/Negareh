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

export interface EditorDialogue {
  speaker: string;
  text: string;
  from: number;
  to: number;
}

export interface EditorApi {
  getReferences(): EditorReference[];
  getHashtags(): EditorHashtag[];
  getDialogues(): EditorDialogue[];
  focus(): void;
  insertText(text: string): void;
  getSelectedText(): string;
  formatSelection(before: string, after?: string): void;
  toggleLinePrefix(prefix: string): void;
  replaceSelectionWithDialogue(speaker: string): boolean;
}
