import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from "react";
import { CHARACTER_DATA_SERVICE_ID, CHARACTER_RELATIONSHIPS_CHANGED_EVENT } from "../types";
import type { CharacterDataService, CharacterRelationshipChange, NegarehPlugin, PluginCharacterRecord, PluginCharacterRelationship, PluginContext } from "../types";

interface GraphPoint { x: number; y: number }
interface ActiveDrag { characterId: string; pointerId: number; startX: number; startY: number; origin: GraphPoint }

function getGraphSize(characterCount: number) {
  const columns = Math.max(1, Math.ceil(Math.sqrt(characterCount)));
  const rows = Math.max(1, Math.ceil(characterCount / columns));
  return {
    width: Math.max(720, columns * 170 + 100),
    height: Math.max(360, rows * 150 + 100),
  };
}

function getNodePoints(
  characters: PluginCharacterRecord[],
  relationships: PluginCharacterRelationship[],
  width: number,
  height: number,
): Record<string, GraphPoint> {
  if (characters.length === 0) return {};
  const center = { x: width / 2, y: height / 2 };
  const radius = Math.max(70, Math.min(width, height) * 0.34);
  const points = characters.map((character, index) => {
    const angle = (Math.PI * 2 * index) / characters.length - Math.PI / 2;
    return { id: character.id, x: center.x + Math.cos(angle) * radius, y: center.y + Math.sin(angle) * radius };
  });
  const indexById = new Map(points.map((point, index) => [point.id, index]));
  const edges = relationships.flatMap(relationship => {
    const source = indexById.get(relationship.sourceCharacterId);
    const target = indexById.get(relationship.targetCharacterId);
    return source === undefined || target === undefined ? [] : [{ source, target }];
  });
  const idealDistance = Math.sqrt((width * height) / characters.length) * 0.72;

  // A deterministic force layout groups connected characters and separates unrelated nodes.
  for (let iteration = 0; iteration < 100; iteration += 1) {
    const forces = points.map(() => ({ x: 0, y: 0 }));
    for (let a = 0; a < points.length; a += 1) {
      for (let b = a + 1; b < points.length; b += 1) {
        const dx = points[a].x - points[b].x;
        const dy = points[a].y - points[b].y;
        const distance = Math.max(1, Math.hypot(dx, dy));
        const force = (idealDistance * idealDistance) / distance;
        const fx = (dx / distance) * force;
        const fy = (dy / distance) * force;
        forces[a].x += fx; forces[a].y += fy;
        forces[b].x -= fx; forces[b].y -= fy;
      }
    }
    for (const edge of edges) {
      const dx = points[edge.target].x - points[edge.source].x;
      const dy = points[edge.target].y - points[edge.source].y;
      const distance = Math.max(1, Math.hypot(dx, dy));
      const force = ((distance - idealDistance) * 0.035);
      const fx = (dx / distance) * force;
      const fy = (dy / distance) * force;
      forces[edge.source].x += fx; forces[edge.source].y += fy;
      forces[edge.target].x -= fx; forces[edge.target].y -= fy;
    }
    const cooling = 1 - iteration / 100;
    points.forEach((point, index) => {
      forces[index].x += (center.x - point.x) * 0.012;
      forces[index].y += (center.y - point.y) * 0.012;
      const magnitude = Math.max(1, Math.hypot(forces[index].x, forces[index].y));
      const step = Math.min(18 * cooling, magnitude);
      point.x = Math.max(52, Math.min(width - 52, point.x + (forces[index].x / magnitude) * step));
      point.y = Math.max(52, Math.min(height - 52, point.y + (forces[index].y / magnitude) * step));
    });
  }
  return Object.fromEntries(points.map(({ id, x, y }) => [id, { x, y }]));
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

  const { width: graphWidth, height: graphHeight } = getGraphSize(characters.length);

  useEffect(() => {
    setNodePoints(previous => {
      const defaults = getNodePoints(characters, relationships, graphWidth, graphHeight);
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
  }, [characters, relationships, graphWidth, graphHeight, selectedCharacterId, sourceCharacterId, targetCharacterId]);

  useEffect(() => {
    if (selectedRelationshipId && !relationships.some(item => item.id === selectedRelationshipId)) setSelectedRelationshipId(null);
  }, [relationships, selectedRelationshipId]);

  const characterById = useMemo(() => new Map(characters.map(character => [character.id, character])), [characters]);
  const selectedCharacter = characterById.get(selectedCharacterId ?? "") ?? null;
  const selectedRelationship = relationships.find(item => item.id === selectedRelationshipId) ?? null;
  const visibleRelationships = selectedCharacterId
    ? relationships.filter(item => item.sourceCharacterId === selectedCharacterId || item.targetCharacterId === selectedCharacterId)
    : relationships;
  const edgeGroups = useMemo(() => {
    const groups = new Map<string, PluginCharacterRelationship[]>();
    relationships.forEach(relationship => {
      const pair = [relationship.sourceCharacterId, relationship.targetCharacterId].sort().join("::");
      groups.set(pair, [...(groups.get(pair) ?? []), relationship]);
    });
    return groups;
  }, [relationships]);

  useEffect(() => {
    setEditType(selectedRelationship?.type ?? "");
    setEditDescription(selectedRelationship?.description ?? "");
  }, [selectedRelationshipId, selectedRelationship?.type, selectedRelationship?.description]);

  const arrangeNodes = () => setNodePoints(getNodePoints(characters, relationships, graphWidth, graphHeight));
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
                const pairKey = [relationship.sourceCharacterId, relationship.targetCharacterId].sort().join("::");
                const parallel = edgeGroups.get(pairKey) ?? [relationship];
                const lane = parallel.findIndex(item => item.id === relationship.id);
                const offset = (lane - (parallel.length - 1) / 2) * 24;
                const normalX = -dy / distance, normalY = dx / distance;
                const controlX = (x1 + x2) / 2 + normalX * offset;
                const controlY = (y1 + y2) / 2 + normalY * offset;
                const labelX = (x1 + 2 * controlX + x2) / 4;
                const labelY = (y1 + 2 * controlY + y2) / 4 - 7;
                const path = `M ${x1} ${y1} Q ${controlX} ${controlY} ${x2} ${y2}`;
                const selected = relationship.id === selectedRelationshipId;
                return (
                  <g key={relationship.id} className={`relationship-edge-group ${selected ? "is-selected" : ""}`}
                    role="button" tabIndex={0} aria-label={`${sourceCharacter?.name} to ${targetCharacter?.name}: ${relationship.type}`}
                    onClick={() => setSelectedRelationshipId(relationship.id)}
                    onKeyDown={event => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); setSelectedRelationshipId(relationship.id); } }}>
                    <path className="relationship-edge-hit" d={path} />
                    <path className="relationship-edge" d={path} markerEnd="url(#relationship-graph-arrow)" />
                    <text className="relationship-edge-label" x={labelX} y={labelY}>{relationship.type}</text>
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
