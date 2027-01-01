import { useEffect, useState } from "react";
import { AlertCircle, Power, Settings2, X } from "lucide-react";
import { pluginRuntime } from "./runtime";
import type { PluginRuntimeEntry } from "./types";

export function PluginManager() {
  const [entries, setEntries] = useState<PluginRuntimeEntry[]>(() => pluginRuntime.getEntries());
  const [actionErrors, setActionErrors] = useState<Record<string, string>>({});
  const [openSettings, setOpenSettings] = useState<string | null>(null);

  useEffect(() => {
    const refresh = () => setEntries(pluginRuntime.getEntries());
    refresh();
    return pluginRuntime.subscribe(refresh);
  }, []);

  const togglePlugin = async (entry: PluginRuntimeEntry) => {
    const id = entry.manifest.id;
    setActionErrors(current => {
      const next = { ...current };
      delete next[id];
      return next;
    });

    try {
      if (entry.status === "enabled") {
        await pluginRuntime.disable(id);
      } else {
        await pluginRuntime.enable(id);
      }
    } catch (reason) {
      setActionErrors(current => ({
        ...current,
        [id]: reason instanceof Error ? reason.message : String(reason),
      }));
    } finally {
      setEntries(pluginRuntime.getEntries());
    }
  };

  const settingsPanels = pluginRuntime.getSettingsPanels();

  if (entries.length === 0) {
    return (
      <section className="plugin-manager" aria-label="Plugin manager">
        <div className="plugin-manager-heading">Plugin manager</div>
        <div className="plugin-manager-empty">
          No internal plugins are registered yet.
        </div>
      </section>
    );
  }

  return (
    <section className="plugin-manager" aria-label="Plugin manager">
      <div className="plugin-manager-heading">
        <span>Plugin manager</span>
        <span className="plugin-manager-count">{entries.length}</span>
      </div>
      <div className="plugin-manager-list">
        {entries.map(entry => {
          const { manifest, status, error } = entry;
          const busy = status === "activating" || status === "deactivating";
          const enabled = status === "enabled";
          const message = actionErrors[manifest.id] ?? error;

          return (
            <article className="plugin-manager-item" key={manifest.id}>
              <div className="plugin-manager-info">
                <div className="plugin-manager-name">{manifest.name}</div>
                <div className="plugin-manager-meta">
                  <span>v{manifest.version}</span>
                  <span className={`plugin-status status-${status}`}>{status}</span>
                </div>
                {manifest.description && (
                  <p className="plugin-manager-description">{manifest.description}</p>
                )}
                {message && (
                  <div className="plugin-manager-error" role="alert">
                    <AlertCircle size={13} />
                    <span>{message}</span>
                  </div>
                )}
              </div>
              <div className="plugin-manager-actions">
              {enabled && settingsPanels.some(panel => panel.pluginId === manifest.id) && (
                <button
                  className="plugin-settings-toggle"
                  type="button"
                  aria-expanded={openSettings === manifest.id}
                  onClick={() => setOpenSettings(current => current === manifest.id ? null : manifest.id)}
                  title="Plugin settings"
                ><Settings2 size={13} /></button>
              )}
              <button
                className={`plugin-toggle ${enabled ? "is-enabled" : ""}`}
                type="button"
                disabled={busy}
                aria-pressed={enabled}
                onClick={() => void togglePlugin(entry)}
                title={enabled ? "Disable plugin" : "Enable plugin"}
              >
                <Power size={13} />
                {status === "activating" ? "Starting…" : status === "deactivating" ? "Stopping…" : enabled ? "Disable" : status === "error" ? "Retry" : "Enable"}
              </button>
              </div>
              {openSettings === manifest.id && settingsPanels.filter(panel => panel.pluginId === manifest.id).map(panel => {
                const Settings = panel.component;
                return (
                  <section className="plugin-settings-panel" key={panel.pluginId}>
                    <div className="plugin-settings-heading">
                      <span>{panel.title}</span>
                      <button type="button" className="plugin-settings-close" onClick={() => setOpenSettings(null)} aria-label="Close plugin settings"><X size={13} /></button>
                    </div>
                    <div className="plugin-settings-content"><Settings context={panel.context} /></div>
                  </section>
                );
              })}
            </article>
          );
        })}
      </div>
    </section>
  );
}
