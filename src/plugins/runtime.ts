import { storage } from "../services/storage";
import type { EditorApi } from "../editor/features";
import type {
  NegarehPlugin,
  PluginContext,
  PluginPanelDefinition,
  PluginSettingsDefinition,
  PluginRuntimeEntry,
} from "./types";

interface RegisteredPlugin {
  definition: NegarehPlugin;
  context: PluginContext | null;
  cleanups: Array<() => void>;
  entry: PluginRuntimeEntry;
}

export class PluginRuntime {
  private readonly plugins = new Map<string, RegisteredPlugin>();
  private readonly commands = new Map<string, { owner: string; handler: () => void | Promise<void> }>();
  private readonly events = new Map<string, Set<(payload: unknown) => void>>();
  private readonly panels = new Map<string, PluginPanelDefinition & { pluginId: string }>();
  private readonly settings = new Map<string, PluginSettingsDefinition & { pluginId: string }>();
  private readonly services = new Map<string, { owner: string; value: unknown }>();
  private readonly serviceListeners = new Map<string, Set<(service: unknown | null) => void>>();
  private readonly listeners = new Set<() => void>();
  private editor: EditorApi | null = null;

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  private notify(): void {
    this.listeners.forEach(listener => {
      try { listener(); } catch (error) { console.error("Plugin runtime listener failed:", error); }
    });
  }

  private runCleanups(plugin: RegisteredPlugin): void {
    const cleanups = plugin.cleanups.splice(0).reverse();
    for (const cleanup of cleanups) {
      try { cleanup(); } catch (error) {
        console.error(`Plugin cleanup failed for ${plugin.definition.manifest.id}:`, error);
      }
    }
  }

  getEntries(): PluginRuntimeEntry[] {
    return [...this.plugins.values()].map(plugin => ({ ...plugin.entry }));
  }

  getPanels(): Array<PluginPanelDefinition & { pluginId: string }> {
    return [...this.panels.values()];
  }

  getSettingsPanels(): Array<PluginSettingsDefinition & { pluginId: string; context: PluginContext }> {
    return [...this.settings.values()].flatMap(settings => {
      const context = this.plugins.get(settings.pluginId)?.context;
      return context ? [{ ...settings, context }] : [];
    });
  }

  register(plugin: NegarehPlugin): void {
    const { id } = plugin.manifest;
    if (!/^[a-z0-9][a-z0-9._-]*$/u.test(id)) {
      throw new Error("Plugin ID must use lowercase letters, numbers, dots, underscores, or hyphens.");
    }
    if (this.plugins.has(id)) throw new Error(`Plugin already registered: ${id}`);
    this.plugins.set(id, {
      definition: plugin,
      context: null,
      cleanups: [],
      entry: { manifest: plugin.manifest, status: "disabled" },
    });
    this.notify();
  }

  setEditorApi(editor: EditorApi | null): void {
    this.editor = editor;
    for (const plugin of this.plugins.values()) {
      if (plugin.context) plugin.context.editor = editor;
    }
    this.events.get("editor-api-changed")?.forEach(listener => {
      try { listener(editor); } catch (error) { console.error("Editor API listener failed:", error); }
    });
  }

  async enable(id: string): Promise<void> {
    const plugin = this.plugins.get(id);
    if (!plugin) throw new Error(`Unknown plugin: ${id}`);
    if (plugin.entry.status === "enabled" || plugin.entry.status === "activating" || plugin.entry.status === "deactivating") return;
    plugin.entry = { manifest: plugin.definition.manifest, status: "activating" };
    this.notify();

    try {
      const context = this.createContext(id);
      plugin.context = context;
      await plugin.definition.activate(context);
      plugin.entry = { manifest: plugin.definition.manifest, status: "enabled" };
    } catch (error) {
      this.runCleanups(plugin);
      this.removePluginPanels(id);
      plugin.context = null;
      plugin.entry = {
        manifest: plugin.definition.manifest,
        status: "error",
        error: error instanceof Error ? error.message : String(error),
      };
    }
    this.notify();
  }

  async disable(id: string): Promise<void> {
    const plugin = this.plugins.get(id);
    if (!plugin || plugin.entry.status === "disabled" || plugin.entry.status === "activating" || plugin.entry.status === "deactivating") return;
    plugin.entry = { manifest: plugin.definition.manifest, status: "deactivating" };
    this.notify();

    let deactivationError: string | undefined;
    try {
      await plugin.definition.deactivate?.();
    } catch (error) {
      deactivationError = error instanceof Error ? error.message : String(error);
    } finally {
      this.runCleanups(plugin);
      this.removePluginPanels(id);
      for (const [commandId, command] of this.commands) {
        if (command.owner === id) this.commands.delete(commandId);
      }
      plugin.context = null;
      plugin.entry = deactivationError
        ? { manifest: plugin.definition.manifest, status: "error", error: deactivationError }
        : { manifest: plugin.definition.manifest, status: "disabled" };
      this.notify();
    }
    if (deactivationError) throw new Error(deactivationError);
  }

  private removePluginPanels(pluginId: string): void {
    for (const [panelId, panel] of this.panels) {
      if (panel.pluginId === pluginId) this.panels.delete(panelId);
    }
    for (const [settingsId, settings] of this.settings) {
      if (settings.pluginId === pluginId) this.settings.delete(settingsId);
    }
  }

  private createContext(pluginId: string): PluginContext {
    const scopedKey = (key: string) => {
      if (!key.trim()) throw new Error("Plugin data key cannot be empty.");
      return key;
    };
    return {
      pluginId,
      editor: this.editor,
      documents: {
        list: () => storage.listDocuments(),
        get: (id: string) => storage.getDocument(id),
        read: (id: string) => storage.readDocument(id),
        write: (id: string, content: string) => storage.writeDocument(id, content),
      },
      storage: {
        get: async <T,>(key: string) => {
          const raw = await storage.getPluginData(pluginId, scopedKey(key));
          return raw === null ? null : JSON.parse(raw) as T;
        },
        set: async <T,>(key: string, value: T) => {
          await storage.setPluginData(pluginId, scopedKey(key), JSON.stringify(value));
        },
        remove: (key: string) => storage.deletePluginData(pluginId, scopedKey(key)),
      },
      settings: {
        get: async <T,>(key: string) => {
          const raw = await storage.getPluginData(pluginId, `settings:${scopedKey(key)}`);
          return raw === null ? null : JSON.parse(raw) as T;
        },
        set: async <T,>(key: string, value: T) => {
          await storage.setPluginData(pluginId, `settings:${scopedKey(key)}`, JSON.stringify(value));
        },
        remove: (key: string) => storage.deletePluginData(pluginId, `settings:${scopedKey(key)}`),
      },
      commands: {
        register: (commandId, handler) => {
          const localId = commandId.trim();
          if (!localId || localId.includes(":")) throw new Error("Plugin command IDs must be non-empty local IDs.");
          const fullId = `${pluginId}:${localId}`;
          if (this.commands.has(fullId)) throw new Error(`Command already registered: ${fullId}`);
          this.commands.set(fullId, { owner: pluginId, handler });
          const cleanup = () => this.commands.delete(fullId);
          this.plugins.get(pluginId)?.cleanups.push(cleanup);
          return cleanup;
        },
        execute: async commandId => {
          if (!commandId.trim() || commandId.includes(":")) return false;
          const command = this.commands.get(`${pluginId}:${commandId}`);
          if (!command || command.owner !== pluginId) return false;
          await command.handler();
          return true;
        },
      },
      services: {
        register: <T,>(serviceId: string, service: T) => {
          if (!serviceId.trim()) throw new Error("Service ID cannot be empty.");
          if (this.services.has(serviceId)) throw new Error(`Service already registered: ${serviceId}`);
          const registration = { owner: pluginId, value: service as unknown };
          this.services.set(serviceId, registration);
          this.serviceListeners.get(serviceId)?.forEach(listener => {
            try { listener(service); } catch (error) { console.error(`Service listener failed for ${serviceId}:`, error); }
          });
          const cleanup = () => {
            if (this.services.get(serviceId) !== registration) return;
            this.services.delete(serviceId);
            this.serviceListeners.get(serviceId)?.forEach(listener => {
              try { listener(null); } catch (error) { console.error(`Service listener failed for ${serviceId}:`, error); }
            });
          };
          this.plugins.get(pluginId)?.cleanups.push(cleanup);
          return cleanup;
        },
        get: <T,>(serviceId: string) => (this.services.get(serviceId)?.value as T | undefined) ?? null,
        onChange: <T,>(serviceId: string, listener: (service: T | null) => void) => {
          const listeners = this.serviceListeners.get(serviceId) ?? new Set<(service: unknown | null) => void>();
          listeners.add(listener as (service: unknown | null) => void);
          this.serviceListeners.set(serviceId, listeners);
          try { listener((this.services.get(serviceId)?.value as T | undefined) ?? null); }
          catch (error) { console.error(`Service listener failed for ${serviceId}:`, error); }
          const cleanup = () => {
            listeners.delete(listener as (service: unknown | null) => void);
            if (listeners.size === 0) this.serviceListeners.delete(serviceId);
          };
          this.plugins.get(pluginId)?.cleanups.push(cleanup);
          return cleanup;
        },
      },
      events: {
        on: <T,>(name: string, listener: (payload: T) => void) => {
          const listeners = this.events.get(name) ?? new Set<(payload: unknown) => void>();
          listeners.add(listener as (payload: unknown) => void);
          this.events.set(name, listeners);
          const cleanup = () => {
            listeners.delete(listener as (payload: unknown) => void);
            if (listeners.size === 0) this.events.delete(name);
          };
          this.plugins.get(pluginId)?.cleanups.push(cleanup);
          return cleanup;
        },
        emit: <T,>(name: string, payload: T) => {
          this.events.get(name)?.forEach(listener => {
            try { listener(payload); } catch (error) { console.error(`Plugin event listener failed for ${name}:`, error); }
          });
        },
      },
      ui: {
        registerSettings: settings => {
          const fullId = `${pluginId}:settings`;
          if (this.settings.has(fullId)) throw new Error(`Settings UI already registered: ${fullId}`);
          this.settings.set(fullId, { ...settings, pluginId });
          const cleanup = () => {
            this.settings.delete(fullId);
            this.notify();
          };
          this.plugins.get(pluginId)?.cleanups.push(cleanup);
          this.notify();
          return cleanup;
        },
        registerPanel: panel => {
          const fullId = `${pluginId}:${panel.id}`;
          if (this.panels.has(fullId)) throw new Error(`Panel already registered: ${fullId}`);
          this.panels.set(fullId, { ...panel, id: fullId, pluginId });
          const cleanup = () => {
            this.panels.delete(fullId);
            this.notify();
          };
          this.plugins.get(pluginId)?.cleanups.push(cleanup);
          this.notify();
          return cleanup;
        },
      },
    };
  }
}

export const pluginRuntime = new PluginRuntime();
