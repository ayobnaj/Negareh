import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { CHARACTER_DATA_SERVICE_ID, CHARACTER_RELATIONSHIPS_CHANGED_EVENT } from "../types";
import type { CharacterDataService, CharacterRelationshipChange, NegarehPlugin, PluginCharacterRecord, PluginCharacterRelationship, PluginContext } from "../types";

interface GraphPoint { x: number; y: number }
interface ActiveDrag { characterId: string; pointerId: number; startX: number; startY: number; origin: GraphPoint }

function getNodePoints(characters: PluginCharacterRecord[]): Record<string, GraphPoint> {
  const columns = 5, horizontalGap = 136, verticalGap = 126, left = 78, top = 62;
  return Object.fromEntries(characters.map((character, index) => [character.id, {
    x: left + (index % columns) * horizontalGap,
    y: top + Math.floor(index / columns) * verticalGap,
  }]));
}

function RelationshipGraphPanel({ context }: { context: PluginContext }) {
  const [service, setService] = useState<CharacterDataService | null>(() => context.services.get<CharacterDataService>(CHARACTER_DATA_SERVICE_ID));
  const [characters, setCharacters] = useState<PluginCharacterRecord[]>([]);
  const [relationships, setRelationships] = useState<PluginCharacterRelationship[]>([]);
  const [nodePoints, setNodePoints] = useState<Record<string, GraphPoint>>({});
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [selectedRelationshipId, setSelectedRelationshipId] = useState<string | null>(null);
  const [sourceCharacterId, setSourceCharacterId] = useState("");
  const [targetCharacterId, setTargetCharacterId] = useState("");
  const [relationshipType, setRelationshipType] = useState("");
  const [description, setDescription] = useState("");
  const [editType, setEditType] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [zoom, setZoom] = useState(1);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dragRef = useRef<ActiveDrag | null>(null);

  useEffect(() => context.services.onChange<CharacterDataService>(CHARACTER_DATA_SERVICE_ID, setService), [context]);

  useEffect(() => {
    if (!service) {
      setCharacters([]); setRelationships([]); setLoaded(true); return;
    }
    let active = true;
    const refresh = async () => {
      try {
        const [nextCharacters, nextRelationships] = await Promise.all([service.listCharacters(), service.listRelationships()]);
        if (!active) return;
        setCharacters(nextCharacters); setRelationships(nextRelationships); setError(null); setLoaded(true);
      } catch (reason) {
        if (active) { setError(reason instanceof Error ? reason.message : String(reason)); setLoaded(true); }
      }
    };
    const unsubscribe = context.events.on<CharacterRelationshipChange>(CHARACTER_RELATIONSHIPS_CHANGED_EVENT, () => { void refresh(); });
    void refresh();
    return () => { active = false; unsubscribe(); };
  }, [context, service]);

  useEffect(() => {
    setNodePoints(previous => {
      const defaults = getNodePoints(characters);
      return Object.fromEntries(characters.map(character => [character.id, previous[character.id] ?? defaults[character.id]]));
    });
    if (characters.length === 0) {
      setSelectedCharacterId(null); setSelectedRelationshipId(null); setSourceCharacterId(""); setTargetCharacterId(""); return;
    }
    if (!characters.some(character => character.id === selectedCharacterId)) setSelectedCharacterId(characters[0].id);
    if (!characters.some(character => character.id === sourceCharacterId)) setSourceCharacterId(characters[0].id);
    if (!characters.some(character => character.id === targetCharacterId) || targetCharacterId === sourceCharacterId) {
      setTargetCharacterId(characters.find(character => character.id !== sourceCharacterId)?.id ?? "");
    }
  }, [characters, selectedCharacterId, sourceCharacterId, targetCharacterId]);

  useEffect(() => {
    if (selectedRelationshipId && !relationships.some(item => item.id === selectedRelationshipId)) setSelectedRelationshipId(null);
  }, [relationships, selectedRelationshipId]);

  const characterById = useMemo(() => new Map(characters.map(character => [character.id, character])), [characters]);
  const selectedCharacter = characterById.get(selectedCharacterId ?? "") ?? null;
  const selectedRelationship = relationships.find(item => item.id === selectedRelationshipId) ?? null;
  const visibleRelationships = selectedCharacterId
    ? relationships.filter(item => item.sourceCharacterId === selectedCharacterId || item.targetCharacterId === selectedCharacterId)
    : relationships;
  const columns = Math.min(5, Math.max(1, characters.length));
  const graphWidth = Math.max(720, (columns - 1) * 136 + 156);
  const graphHeight = Math.max(190, Math.ceil(characters.length / 5) * 126 + 30);

  useEffect(() => {
    setEditType(selectedRelationship?.type ?? "");
    setEditDescription(selectedRelationship?.description ?? "");
  }, [selectedRelationshipId, selectedRelationship?.type, selectedRelationship?.description]);

  const arrangeNodes = () => setNodePoints(getNodePoints(characters));
  const startDrag = (event: PointerEvent<SVGGElement>, character: PluginCharacterRecord) => {
    const point = nodePoints[character.id];
    if (!point || event.button !== 0) return;
    event.preventDefault(); event.stopPropagation(); setSelectedCharacterId(character.id);
    dragRef.current = { characterId: character.id, pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, origin: point };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveNode = (event: PointerEvent<SVGGElement>) => {
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const svg = event.currentTarget.ownerSVGElement;
    const bounds = svg?.getBoundingClientRect();
    const renderScale = bounds && bounds.width > 0 ? (bounds.width / graphWidth) * zoom : zoom;
    const dx = (event.clientX - drag.startX) / renderScale;
    const dy = (event.clientY - drag.startY) / renderScale;
    setNodePoints(previous => ({ ...previous, [drag.characterId]: {
      x: Math.max(38, Math.min(graphWidth - 38, drag.origin.x + dx)),
      y: Math.max(38, Math.min(graphHeight - 38, drag.origin.y + dy)),
    }}));
  };
  const endDrag = (event: PointerEvent<SVGGElement>) => {
    if (dragRef.current?.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const addRelationship = async (event: FormEvent) => {
    event.preventDefault(); if (!service || !sourceCharacterId || !targetCharacterId) return;
    setSaving(true); setError(null);
    try {
      await service.createRelationship({ sourceCharacterId, targetCharacterId, type: relationshipType, description });
      setRelationshipType(""); setDescription("");
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setSaving(false); }
  };
  const saveRelationship = async (event: FormEvent) => {
    event.preventDefault(); if (!service || !selectedRelationship) return;
    setSaving(true); setError(null);
    try { await service.updateRelationship(selectedRelationship.id, { type: editType, description: editDescription }); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setSaving(false); }
  };
  const deleteRelationship = async (relationship: PluginCharacterRelationship) => {
    if (!service) return;
    setError(null);
    try { await service.deleteRelationship(relationship.id); setSelectedRelationshipId(null); }
    catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
  };

  if (!service) return <div className="relationship-graph-empty">Enable Character Manager to load characters and relationships.</div>;
  if (!loaded) return <div className="relationship-graph-empty">Loading relationship data…</div>;

  return (
    <div className="relationship-graph">
      <div className="relationship-graph-toolbar">
        <span>{characters.length} characters · {relationships.length} relationships</span>
        <div className="relationship-graph-actions">
          <button type="button" onClick={arrangeNodes} disabled={characters.length === 0}>Arrange</button>
          <button type="button" onClick={() => setZoom(value => Math.max(0.6, Number((value - 0.1).toFixed(2))))} disabled={zoom <= 0.6}>−</button>
          <span>{Math.round(zoom * 100)}%</span>
          <button type="button" onClick={() => setZoom(value => Math.min(1.8, Number((value + 0.1).toFixed(2))))} disabled={zoom >= 1.8}>+</button>
          <button type="button" onClick={() => setSelectedCharacterId(null)}>Show all</button>
        </div>
      </div>
      {error && <p className="relationship-graph-error" role="alert">{error}</p>}
      {characters.length === 0 ? <div className="relationship-graph-empty">Create characters in Character Manager first.</div> : (
        <div className="relationship-graph-canvas">
          <svg viewBox={`0 0 ${graphWidth} ${graphHeight}`} role="img" aria-label="Directed character relationship graph">
            <defs><marker id="relationship-graph-arrow" markerWidth="7" markerHeight="7" refX="6" refY="3" orient="auto"><path d="M0,0 L6,3 L0,6" fill="none" stroke="currentColor" strokeWidth="1" /></marker></defs>
            <g transform={`translate(${graphWidth / 2} ${graphHeight / 2}) scale(${zoom}) translate(${-graphWidth / 2} ${-graphHeight / 2})`}>
              {visibleRelationships.map(relationship => {
                const source = nodePoints[relationship.sourceCharacterId], target = nodePoints[relationship.targetCharacterId];
                if (!source || !target) return null;
                const sourceCharacter = characterById.get(relationship.sourceCharacterId), targetCharacter = characterById.get(relationship.targetCharacterId);
                const dx = target.x - source.x, dy = target.y - source.y, distance = Math.hypot(dx, dy) || 1;
                const x1 = source.x + dx / distance * 34, y1 = source.y + dy / distance * 34;
                const x2 = target.x - dx / distance * 38, y2 = target.y - dy / distance * 38;
                const selected = relationship.id === selectedRelationshipId;
                return (
                  <g key={relationship.id} className={`relationship-edge-group ${selected ? "is-selected" : ""}`}
                    role="button" tabIndex={0} aria-label={`${sourceCharacter?.name} to ${targetCharacter?.name}: ${relationship.type}`}
                    onClick={() => setSelectedRelationshipId(relationship.id)}
                    onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedRelationshipId(relationship.id); } }}>
                    <line className="relationship-edge-hit" x1={x1} y1={y1} x2={x2} y2={y2} />
                    <line className="relationship-edge" x1={x1} y1={y1} x2={x2} y2={y2} markerEnd="url(#relationship-graph-arrow)" />
                    <text className="relationship-edge-label" x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 8}>{relationship.type}</text>
                    <title>{sourceCharacter?.name} → {targetCharacter?.name}: {relationship.type}</title>
                  </g>
                );
              })}
              {characters.map(character => {
                const point = nodePoints[character.id]; if (!point) return null;
                return (
                  <g key={character.id} className={`relationship-node ${character.id === selectedCharacterId ? "is-selected" : ""}`}
                    role="button" tabIndex={0} aria-label={`Select or move ${character.name}`}
                    onPointerDown={event => startDrag(event, character)} onPointerMove={moveNode}
                    onPointerUp={endDrag} onPointerCancel={endDrag}
                    onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedCharacterId(character.id); } }}>
                    <circle cx={point.x} cy={point.y} r="32" />
                    <text x={point.x} y={point.y + 3}>{character.name.length > 13 ? `${character.name.slice(0, 12)}…` : character.name}</text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
      )}
      {characters.length > 1 && (
        <form className="relationship-graph-form" onSubmit={addRelationship}>
          <select aria-label="Source character" value={sourceCharacterId} onChange={event => setSourceCharacterId(event.target.value)}>
            {characters.map(character => <option key={character.id} value={character.id}>{character.name}</option>)}
          </select>
          <select aria-label="Target character" value={targetCharacterId} onChange={event => setTargetCharacterId(event.target.value)}>
            {characters.map(character => <option key={character.id} value={character.id}>{character.name}</option>)}
          </select>
          <input aria-label="Relationship type" value={relationshipType} onChange={event => setRelationshipType(event.target.value)} placeholder="Relationship type" />
          <textarea aria-label="Relationship description" rows={2} value={description} onChange={event => setDescription(event.target.value)} placeholder="Description (optional)" />
          <button type="submit" disabled={saving || !relationshipType.trim() || !sourceCharacterId || !targetCharacterId || sourceCharacterId === targetCharacterId}>{saving ? "Adding…" : "Add relationship"}</button>
        </form>
      )}
      {selectedRelationship && (
        <form className="relationship-graph-details" onSubmit={saveRelationship}>
          <div className="relationship-graph-toolbar">
            <strong>Relationship details</strong>
            <span>{characterById.get(selectedRelationship.sourceCharacterId)?.name} → {characterById.get(selectedRelationship.targetCharacterId)?.name}</span>
          </div>
          <input aria-label="Edit relationship type" value={editType} onChange={event => setEditType(event.target.value)} placeholder="Relationship type" />
          <textarea aria-label="Edit relationship description" rows={2} value={editDescription} onChange={event => setEditDescription(event.target.value)} placeholder="Description" />
          <div className="relationship-graph-detail-actions">
            <button type="submit" disabled={saving || !editType.trim()}>Save changes</button>
            <button type="button" onClick={() => void deleteRelationship(selectedRelationship)}>Delete relationship</button>
            <button type="button" onClick={() => setSelectedRelationshipId(null)}>Close</button>
          </div>
        </form>
      )}
      {selectedCharacter && (
        <section className="relationship-graph-list">
          <div className="relationship-graph-toolbar"><strong>{selectedCharacter.name}</strong><span>{visibleRelationships.length} linked</span></div>
          {visibleRelationships.length === 0 ? <p className="relationship-graph-empty">No relationships for this character.</p> : visibleRelationships.map(relationship => {
            const source = characterById.get(relationship.sourceCharacterId), target = characterById.get(relationship.targetCharacterId);
            return (
              <button className={`relationship-graph-item ${relationship.id === selectedRelationshipId ? "is-selected" : ""}`}
                type="button" key={relationship.id} onClick={() => setSelectedRelationshipId(relationship.id)}>
                <span><strong>{source?.name} → {target?.name}</strong><span>{relationship.type}{relationship.description ? ` · ${relationship.description}` : ""}</span></span>
                <span className="relationship-graph-item-hint">Details</span>
              </button>
            );
          })}
        </section>
      )}
    </div>
  );
}

export const characterGraphPlugin: NegarehPlugin = {
  manifest: { id: "negareh.character-relationship-graph", name: "Character Relationship Graph", version: "1.1.0", description: "Visualize and manage directed relationships between characters." },
  activate(context) {
    context.ui.registerPanel({ id: "character-relationship-graph", title: "Relationship Graph", component: () => <RelationshipGraphPanel context={context} /> });
  },
};
