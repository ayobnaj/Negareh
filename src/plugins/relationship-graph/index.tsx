import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  CHARACTER_DATA_SERVICE_ID,
  CHARACTER_RELATIONSHIPS_CHANGED_EVENT,
} from "../types";
import type {
  CharacterDataService,
  CharacterRelationshipChange,
  NegarehPlugin,
  PluginCharacterRecord,
  PluginCharacterRelationship,
  PluginContext,
} from "../types";

interface GraphPoint {
  x: number;
  y: number;
}

function getNodePoints(characters: PluginCharacterRecord[]): Map<string, GraphPoint> {
  const columns = 5;
  const horizontalGap = 136;
  const verticalGap = 126;
  const left = 78;
  const top = 62;
  return new Map(characters.map((character, index) => [
    character.id,
    {
      x: left + (index % columns) * horizontalGap,
      y: top + Math.floor(index / columns) * verticalGap,
    },
  ]));
}

function RelationshipGraphPanel({ context }: { context: PluginContext }) {
  const [service, setService] = useState<CharacterDataService | null>(() =>
    context.services.get<CharacterDataService>(CHARACTER_DATA_SERVICE_ID),
  );
  const [characters, setCharacters] = useState<PluginCharacterRecord[]>([]);
  const [relationships, setRelationships] = useState<PluginCharacterRelationship[]>([]);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [sourceCharacterId, setSourceCharacterId] = useState("");
  const [targetCharacterId, setTargetCharacterId] = useState("");
  const [relationshipType, setRelationshipType] = useState("");
  const [description, setDescription] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => context.services.onChange<CharacterDataService>(
    CHARACTER_DATA_SERVICE_ID,
    setService,
  ), [context]);

  useEffect(() => {
    if (!service) {
      setCharacters([]);
      setRelationships([]);
      setLoaded(true);
      return;
    }

    let active = true;
    const refresh = async () => {
      try {
        const [nextCharacters, nextRelationships] = await Promise.all([
          service.listCharacters(),
          service.listRelationships(),
        ]);
        if (!active) return;
        setCharacters(nextCharacters);
        setRelationships(nextRelationships);
        setError(null);
        setLoaded(true);
      } catch (reason) {
        if (active) {
          setError(reason instanceof Error ? reason.message : String(reason));
          setLoaded(true);
        }
      }
    };

    const unsubscribe = context.events.on<CharacterRelationshipChange>(
      CHARACTER_RELATIONSHIPS_CHANGED_EVENT,
      () => { void refresh(); },
    );
    void refresh();
    return () => {
      active = false;
      unsubscribe();
    };
  }, [context, service]);

  useEffect(() => {
    if (characters.length === 0) {
      setSelectedCharacterId(null);
      setSourceCharacterId("");
      setTargetCharacterId("");
      return;
    }

    if (!characters.some(character => character.id === selectedCharacterId)) {
      setSelectedCharacterId(characters[0].id);
    }
    if (!characters.some(character => character.id === sourceCharacterId)) {
      setSourceCharacterId(characters[0].id);
    }
    if (
      !characters.some(character => character.id === targetCharacterId) ||
      targetCharacterId === sourceCharacterId
    ) {
      setTargetCharacterId(characters.find(character => character.id !== sourceCharacterId)?.id ?? "");
    }
  }, [characters, selectedCharacterId, sourceCharacterId, targetCharacterId]);

  const characterById = useMemo(
    () => new Map(characters.map(character => [character.id, character])),
    [characters],
  );
  const points = useMemo(() => getNodePoints(characters), [characters]);
  const selectedCharacter = characterById.get(selectedCharacterId ?? "") ?? null;
  const visibleRelationships = selectedCharacterId
    ? relationships.filter(relationship =>
      relationship.sourceCharacterId === selectedCharacterId ||
      relationship.targetCharacterId === selectedCharacterId,
    )
    : relationships;
  const graphHeight = Math.max(190, Math.ceil(characters.length / 5) * 126 + 30);

  const addRelationship = async (event: FormEvent) => {
    event.preventDefault();
    if (!service || !sourceCharacterId || !targetCharacterId) return;
    setSaving(true);
    setError(null);
    try {
      await service.createRelationship({
        sourceCharacterId,
        targetCharacterId,
        type: relationshipType,
        description,
      });
      setRelationshipType("");
      setDescription("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  };

  const deleteRelationship = async (relationship: PluginCharacterRelationship) => {
    if (!service) return;
    setError(null);
    try {
      await service.deleteRelationship(relationship.id);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  if (!service) {
    return (
      <div className="relationship-graph-empty">
        Enable Character Manager to load characters and relationships.
      </div>
    );
  }

  if (!loaded) {
    return <div className="relationship-graph-empty">Loading relationship data…</div>;
  }

  return (
    <div className="relationship-graph">
      <div className="relationship-graph-toolbar">
        <span>{characters.length} characters · {relationships.length} relationships</span>
        <button type="button" onClick={() => setSelectedCharacterId(null)}>Show all</button>
      </div>

      {error && <p className="relationship-graph-error" role="alert">{error}</p>}

      {characters.length === 0 ? (
        <div className="relationship-graph-empty">Create characters in Character Manager first.</div>
      ) : (
        <div className="relationship-graph-canvas">
          <svg viewBox={`0 0 720 ${graphHeight}`} role="img" aria-label="Directed character relationship graph">
            <defs>
              <marker id="relationship-graph-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto">
                <path d="M0,0 L6,3 L0,6" fill="none" stroke="currentColor" strokeWidth="1" />
              </marker>
            </defs>
            {visibleRelationships.map(relationship => {
              const source = points.get(relationship.sourceCharacterId);
              const target = points.get(relationship.targetCharacterId);
              if (!source || !target) return null;
              const sourceCharacter = characterById.get(relationship.sourceCharacterId);
              const targetCharacter = characterById.get(relationship.targetCharacterId);
              const deltaX = target.x - source.x;
              const deltaY = target.y - source.y;
              const distance = Math.hypot(deltaX, deltaY) || 1;
              const sourceX = source.x + (deltaX / distance) * 34;
              const sourceY = source.y + (deltaY / distance) * 34;
              const targetX = target.x - (deltaX / distance) * 38;
              const targetY = target.y - (deltaY / distance) * 38;
              const middleX = (sourceX + targetX) / 2;
              const middleY = (sourceY + targetY) / 2 - 8;
              return (
                <g key={relationship.id}>
                  <line
                    className="relationship-edge"
                    x1={sourceX}
                    y1={sourceY}
                    x2={targetX}
                    y2={targetY}
                    markerEnd="url(#relationship-graph-arrow)"
                  />
                  <text className="relationship-edge-label" x={middleX} y={middleY}>
                    {relationship.type}
                  </text>
                  <title>{sourceCharacter?.name} → {targetCharacter?.name}: {relationship.type}</title>
                </g>
              );
            })}
            {characters.map(character => {
              const point = points.get(character.id);
              if (!point) return null;
              const selected = character.id === selectedCharacterId;
              return (
                <g
                  key={character.id}
                  className={`relationship-node ${selected ? "is-selected" : ""}`}
                  role="button"
                  tabIndex={0}
                  aria-label={`Select ${character.name}`}
                  onClick={() => setSelectedCharacterId(character.id)}
                  onKeyDown={event => {
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      setSelectedCharacterId(character.id);
                    }
                  }}
                >
                  <circle cx={point.x} cy={point.y} r="32" />
                  <text x={point.x} y={point.y + 3}>
                    {character.name.length > 13 ? `${character.name.slice(0, 12)}…` : character.name}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      {characters.length > 1 && (
        <form className="relationship-graph-form" onSubmit={addRelationship}>
          <select aria-label="Source character" value={sourceCharacterId}
            onChange={event => setSourceCharacterId(event.target.value)}>
            {characters.map(character => <option key={character.id} value={character.id}>{character.name}</option>)}
          </select>
          <select aria-label="Target character" value={targetCharacterId}
            onChange={event => setTargetCharacterId(event.target.value)}>
            {characters.map(character => <option key={character.id} value={character.id}>{character.name}</option>)}
          </select>
          <input aria-label="Relationship type" value={relationshipType}
            onChange={event => setRelationshipType(event.target.value)}
            placeholder="Relationship type" />
          <textarea aria-label="Relationship description" rows={2} value={description}
            onChange={event => setDescription(event.target.value)}
            placeholder="Description (optional)" />
          <button type="submit" disabled={saving || !relationshipType.trim() ||
            !sourceCharacterId || !targetCharacterId || sourceCharacterId === targetCharacterId}>
            {saving ? "Adding…" : "Add relationship"}
          </button>
        </form>
      )}

      {selectedCharacter && (
        <section className="relationship-graph-list">
          <div className="relationship-graph-toolbar">
            <strong>{selectedCharacter.name}</strong>
            <span>{visibleRelationships.length} linked</span>
          </div>
          {visibleRelationships.length === 0 ? (
            <p className="relationship-graph-empty">No relationships for this character.</p>
          ) : visibleRelationships.map(relationship => {
            const source = characterById.get(relationship.sourceCharacterId);
            const target = characterById.get(relationship.targetCharacterId);
            return (
              <article className="relationship-graph-item" key={relationship.id}>
                <div>
                  <strong>{source?.name} → {target?.name}</strong>
                  <p>{relationship.type}{relationship.description ? ` · ${relationship.description}` : ""}</p>
                </div>
                <button type="button" onClick={() => void deleteRelationship(relationship)}>Delete</button>
              </article>
            );
          })}
        </section>
      )}
    </div>
  );
}

export const characterGraphPlugin: NegarehPlugin = {
  manifest: {
    id: "negareh.character-relationship-graph",
    name: "Character Relationship Graph",
    version: "1.0.0",
    description: "Visualize and manage directed relationships between characters.",
  },
  activate(context) {
    context.ui.registerPanel({
      id: "character-relationship-graph",
      title: "Relationship Graph",
      component: () => <RelationshipGraphPanel context={context} />,
    });
  },
};
