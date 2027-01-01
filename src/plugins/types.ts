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

export type PluginStatus = "disabled" | "activating" | "enabled" | "error";

export interface PluginRuntimeEntry {
  manifest: PluginManifest;
  status: PluginStatus;
  error?: string;
}
