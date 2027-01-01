import type { ComponentType } from "react";
import type { EditorApi } from "../editor/features";
import type { DocumentRecord } from "../types/storage";

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  description?: string;
}

export interface PluginPanelDefinition {
  id: string;
  title: string;
  component: ComponentType;
}

export interface PluginSettingsDefinition {
  title: string;
  component: ComponentType<{ context: PluginContext }>;
}

export interface PluginCharacterRecord {
  id: string;
  name: string;
  role: string;
  description: string;
}

export interface PluginCharacterRelationship {
  id: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  type: string;
  description: string;
}

export const CHARACTER_DATA_SERVICE_ID = "negareh.characters.data";
export const CHARACTER_RELATIONSHIPS_CHANGED_EVENT = "characters:relationships-changed";

export interface CharacterRelationshipChange {
  action: "created" | "updated" | "deleted";
  relationship: PluginCharacterRelationship;
}

export interface CharacterDataService {
  listCharacters(): Promise<PluginCharacterRecord[]>;
  getCharacter(id: string): Promise<PluginCharacterRecord | null>;
  searchCharacters(query: string): Promise<PluginCharacterRecord[]>;
  removeCharacter(id: string): Promise<boolean>;
  listRelationships(): Promise<PluginCharacterRelationship[]>;
  getRelationshipsForCharacter(characterId: string): Promise<PluginCharacterRelationship[]>;
  createRelationship(input: Omit<PluginCharacterRelationship, "id" | "description"> & { description?: string }): Promise<PluginCharacterRelationship>;
  updateRelationship(id: string, changes: Partial<Pick<PluginCharacterRelationship, "sourceCharacterId" | "targetCharacterId" | "type" | "description">>): Promise<PluginCharacterRelationship>;
  deleteRelationship(id: string): Promise<boolean>;
}

export interface PluginContext {
  readonly pluginId: string;
  editor: EditorApi | null;
  documents: {
    list(): Promise<DocumentRecord[]>;
    get(id: string): Promise<DocumentRecord>;
    read(id: string): Promise<string>;
    write(id: string, content: string): Promise<number>;
  };
  storage: {
    get<T>(key: string): Promise<T | null>;
    set<T>(key: string, value: T): Promise<void>;
    remove(key: string): Promise<void>;
  };
  settings: {
    get<T>(key: string): Promise<T | null>;
    set<T>(key: string, value: T): Promise<void>;
    remove(key: string): Promise<void>;
  };
  commands: {
    register(id: string, handler: () => void | Promise<void>): () => void;
    execute(id: string): Promise<boolean>;
  };
  events: {
    on<T>(name: string, listener: (payload: T) => void): () => void;
    emit<T>(name: string, payload: T): void;
  };
  services: {
    register<T>(id: string, service: T): () => void;
    get<T>(id: string): T | null;
    onChange<T>(id: string, listener: (service: T | null) => void): () => void;
  };
  ui: {
    registerPanel(panel: PluginPanelDefinition): () => void;
    registerSettings(settings: PluginSettingsDefinition): () => void;
  };
}

export interface NegarehPlugin {
  manifest: PluginManifest;
  activate(context: PluginContext): void | Promise<void>;
  deactivate?(): void | Promise<void>;
}

export type PluginStatus = "disabled" | "activating" | "enabled" | "deactivating" | "error";

export interface PluginRuntimeEntry {
  manifest: PluginManifest;
  status: PluginStatus;
  error?: string;
}
