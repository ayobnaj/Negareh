import { useEffect, useState } from "react";
import { pluginRuntime } from "./runtime";

export function PluginHost() {
  const [, setRevision] = useState(0);

  useEffect(() => pluginRuntime.subscribe(() => setRevision(value => value + 1)), []);

  const panels = pluginRuntime.getPanels();
  if (panels.length === 0) {
    return <div className="empty-state">No active plugin panels.</div>;
  }

  return (
    <div className="plugin-panel-list">
      {panels.map(panel => {
        const Panel = panel.component;
        return (
          <section className="plugin-panel" key={panel.id} aria-label={panel.title}>
            <div className="plugin-panel-heading">{panel.title}</div>
            <div className="plugin-panel-content"><Panel /></div>
          </section>
        );
      })}
    </div>
  );
}
