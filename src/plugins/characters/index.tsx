import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import type { EditorApi } from "../../editor/features";
import {
  CHARACTER_DATA_SERVICE_ID,
  CHARACTER_RELATIONSHIPS_CHANGED_EVENT,
} from "../types";
import type {
  CharacterDataService,
  CharacterRelationshipChange,
  NegarehPlugin,
  PluginContext,
} from "../types";
import {
  CharacterRepository,
  CharacterRelationshipRepository,
  createCharacter,
  createCharacterRelationship,
  findCharacterNameConflict,
  findRelationshipConflict,
  normalizeCharacterName,
  removeCharacter,
  removeCharacterRelationships,
  searchCharacters,
  updateCharacter,
  type Character,
  type CharacterRelationship,
  type CharacterSettings,
} from "./model";

const SETTINGS_KEY = "preferences";
function createCharacterDataService(context: PluginContext): CharacterDataService {
  const characters = new CharacterRepository(context.storage);
  const relationships = new CharacterRelationshipRepository(context.storage);
  let queue: Promise<void> = Promise.resolve();

  const runExclusive = <T,>(operation: () => Promise<T>): Promise<T> => {
    const result = queue.then(operation);
    queue = result.then(() => undefined, () => undefined);
    return result;
  };

  const load = async () => {
    const records = await characters.load();
    const links = await relationships.load(records);
    return { characters: records, relationships: links };
  };

  const save = async (records: Character[], links: CharacterRelationship[]) => {
    await characters.save(records);
    await relationships.save(links, records);
  };

  const publish = (action: CharacterRelationshipChange["action"], relationship: CharacterRelationship) => {
    context.events.emit<CharacterRelationshipChange>(CHARACTER_RELATIONSHIPS_CHANGED_EVENT, {
      action,
      relationship,
    });
  };

  return {
    listCharacters: () => characters.load(),
    getCharacter: async id => (await characters.load()).find(character => character.id === id) ?? null,
    searchCharacters: async query => searchCharacters(await characters.load(), query),
    removeCharacter: id => runExclusive(async () => {
      const state = await load();
      if (!state.characters.some(character => character.id === id)) return false;
      const nextCharacters = removeCharacter(state.characters, id);
      const nextRelationships = removeCharacterRelationships(state.relationships, id);
      const removedRelationships = state.relationships.filter(item =>
        item.sourceCharacterId === id || item.targetCharacterId === id,
      );
      await save(nextCharacters, nextRelationships);
      removedRelationships.forEach(relationship => publish("deleted", relationship));
      return true;
    }),
    listRelationships: async () => (await load()).relationships,
    getRelationshipsForCharacter: async characterId =>
      (await load()).relationships.filter(item =>
        item.sourceCharacterId === characterId || item.targetCharacterId === characterId,
      ),
    createRelationship: input => runExclusive(async () => {
      const state = await load();
      const relationship = createCharacterRelationship(
        state.characters,
        input.sourceCharacterId,
        input.targetCharacterId,
        input.type,
        input.description ?? "",
      );
      if (findRelationshipConflict(state.relationships, relationship)) {
        throw new Error("This relationship already exists.");
      }
      const next = [...state.relationships, relationship];
      await relationships.save(next, state.characters);
      publish("created", relationship);
      return relationship;
    }),
    updateRelationship: (id, changes) => runExclusive(async () => {
      const state = await load();
      const current = state.relationships.find(item => item.id === id);
      if (!current) throw new Error("Character relationship was not found.");
      const candidate = createCharacterRelationship(
        state.characters,
        changes.sourceCharacterId ?? current.sourceCharacterId,
        changes.targetCharacterId ?? current.targetCharacterId,
        changes.type ?? current.type,
        changes.description ?? current.description,
      );
      if (findRelationshipConflict(state.relationships, candidate, id)) {
        throw new Error("This relationship already exists.");
      }
      const updated = { ...candidate, id };
      const next = state.relationships.map(item => item.id === id ? updated : item);
      await relationships.save(next, state.characters);
      publish("updated", updated);
      return updated;
    }),
    deleteRelationship: id => runExclusive(async () => {
      const state = await load();
      const relationship = state.relationships.find(item => item.id === id);
      if (!relationship) return false;
      await relationships.save(state.relationships.filter(item => item.id !== id), state.characters);
      publish("deleted", relationship);
      return true;
    }),
  };
}


function CharacterItem({
  character, showDescriptions, onCommit, onDelete,
}: {
  character: Character;
  showDescriptions: boolean;
  onCommit: (id: string, changes: Partial<Pick<Character, "name" | "role" | "description">>) => boolean;
  onDelete: (id: string) => void;
}) {
  const [name, setName] = useState(character.name);
  const [role, setRole] = useState(character.role);
  const [description, setDescription] = useState(character.description);
  useEffect(() => {
    setName(character.name);
    setRole(character.role);
    setDescription(character.description);
  }, [character.name, character.role, character.description]);
  return (
    <article className="character-item">
      <input value={name} aria-label="Character name" onChange={event => setName(event.target.value)}
        onBlur={() => {
          const cleanName = name.trim().replace(/\s+/gu, " ");
          if (cleanName && onCommit(character.id, { name: cleanName })) setName(cleanName);
        }} />
      <input value={role} aria-label="Character role" placeholder="Role"
        onChange={event => setRole(event.target.value)}
        onBlur={() => onCommit(character.id, { role: role.trim() })} />
      {showDescriptions && (
        <textarea value={description} aria-label="Character description" placeholder="Description" rows={2}
          onChange={event => setDescription(event.target.value)}
          onBlur={() => onCommit(character.id, { description })} />
      )}
      <button type="button" className="character-delete" onClick={() => onDelete(character.id)}>Delete</button>
    </article>
  );
}

function CharacterPanel({ context }: { context: PluginContext }) {
  const repository = useMemo(() => new CharacterRepository(context.storage), [context]);
  const [characters, setCharacters] = useState<Character[]>([]);
  const charactersRef = useRef<Character[]>([]);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [query, setQuery] = useState("");
  const [showDescriptions, setShowDescriptions] = useState(true);
  const [selectedCharacterId, setSelectedCharacterId] = useState<string | null>(null);
  const [editorApi, setEditorApi] = useState<EditorApi | null>(context.editor);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCharacter = characters.find(character => character.id === selectedCharacterId) ?? null;
  const visibleCharacters = searchCharacters(characters, query);

  useEffect(() => {
    let active = true;
    const unsubscribe = context.events.on<boolean>("character-settings-changed", value => setShowDescriptions(value));
    const unsubscribeEditor = context.events.on<EditorApi | null>("editor-api-changed", api => setEditorApi(api));
    void Promise.all([
      repository.load(),
      context.settings.get<CharacterSettings>(SETTINGS_KEY),
    ]).then(([saved, preferences]) => {
      if (!active) return;
      charactersRef.current = saved;
      setCharacters(saved);
      setShowDescriptions(preferences?.showDescriptions ?? true);
      setLoaded(true);
    }).catch(reason => {
      if (active) {
        setError(reason instanceof Error ? reason.message : String(reason));
        setLoaded(true);
      }
    });
    return () => { active = false; unsubscribe(); unsubscribeEditor(); };
  }, [context, repository]);

  useEffect(() => {
    if (!editorApi) {
      setSelectedCharacterId(null);
      return;
    }
    return editorApi.onReferenceClick(event => {
      const match = characters.find(character =>
        normalizeCharacterName(character.name) === normalizeCharacterName(event.reference.name),
      );
      setSelectedCharacterId(match?.id ?? null);
    });
  }, [editorApi, characters]);

  const persist = async (next: Character[]) => {
    charactersRef.current = next;
    setCharacters(next);
    try {
      await repository.save(next);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const addCharacter = (event: FormEvent) => {
    event.preventDefault();
    try {
      const character = createCharacter(name, role);
      if (findCharacterNameConflict(charactersRef.current, character.name)) {
        setError("A character with this name already exists.");
        return;
      }
      void persist([...characters, character]);
      setName("");
      setRole("");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const editCharacter = (id: string, changes: Partial<Pick<Character, "name" | "role" | "description">>): boolean => {
    if (changes.name !== undefined) {
      const cleanName = changes.name.trim().replace(/\s+/gu, " ");
      if (!cleanName) {
        setError("Character name cannot be empty.");
        return false;
      }
      if (findCharacterNameConflict(charactersRef.current, cleanName, id)) {
        setError("A character with this name already exists.");
        return false;
      }
      changes = { ...changes, name: cleanName };
    }
    setError(null);
    void persist(updateCharacter(charactersRef.current, id, changes));
    return true;
  };

  if (!loaded) return <div className="character-message">Loading characters…</div>;

  return (
    <div className="character-plugin">
      <form className="character-form" onSubmit={addCharacter}>
        <input value={name} onChange={event => setName(event.target.value)} placeholder="Character name" aria-label="Character name" />
        <input value={role} onChange={event => setRole(event.target.value)} placeholder="Role (optional)" aria-label="Character role" />
        <button type="submit" disabled={!name.trim()}>Add character</button>
      </form>
      {error && <p className="character-error" role="alert">{error}</p>}
      <input
        className="character-search"
        type="search"
        value={query}
        onChange={event => setQuery(event.target.value)}
        placeholder="Search characters"
        aria-label="Search characters"
      />
      {selectedCharacter && (
        <section className="character-selected-reference">
          <div className="character-reference-heading">Referenced character</div>
          <strong>{selectedCharacter.name}</strong>
          {selectedCharacter.role && <span>{selectedCharacter.role}</span>}
          {selectedCharacter.description && <p>{selectedCharacter.description}</p>}
        </section>
      )}
      <section className="character-reference-tools" aria-label="Insert character reference">
        <div className="character-reference-heading">Insert reference</div>
        {visibleCharacters.length === 0 ? (
          <p className="character-message">{characters.length === 0 ? "Add a character to insert a reference." : "No matching characters."}</p>
        ) : (
          <div className="character-reference-list">
            {visibleCharacters.map(character => (
              <button
                type="button"
                key={character.id}
                disabled={!editorApi}
                title={editorApi ? `Insert @${character.name} into the editor` : "Open a document to use references"}
                onClick={() => editorApi?.insertText(`@${character.name} `)}
              >
                @{character.name}
              </button>
            ))}
          </div>
        )}
      </section>
      {visibleCharacters.length === 0 ? (
        <p className="character-message">{characters.length === 0 ? "No characters yet." : "No matching characters."}</p>
      ) : (
        <div className="character-list">
          {visibleCharacters.map(character => (
            <CharacterItem
              key={character.id}
              character={character}
              showDescriptions={showDescriptions}
              onCommit={editCharacter}
              onDelete={id => {
              const service = context.services.get<CharacterDataService>(CHARACTER_DATA_SERVICE_ID);
              if (!service) {
                void persist(removeCharacter(charactersRef.current, id));
                return;
              }
              void service.removeCharacter(id).then(async () => {
                const next = await repository.load();
                charactersRef.current = next;
                setCharacters(next);
              }).catch(reason => setError(reason instanceof Error ? reason.message : String(reason)));
            }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function CharacterSettings({ context }: { context: PluginContext }) {
  const [showDescriptions, setShowDescriptions] = useState(true);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    void context.settings.get<CharacterSettings>(SETTINGS_KEY).then(value => {
      if (!active) return;
      setShowDescriptions(value?.showDescriptions ?? true);
      setLoaded(true);
    }).catch(() => setLoaded(true));
    return () => { active = false; };
  }, [context]);

  const update = (checked: boolean) => {
    setShowDescriptions(checked);
    void context.settings.set(SETTINGS_KEY, { showDescriptions: checked });
    context.events.emit("character-settings-changed", checked);
  };

  if (!loaded) return <p className="character-message">Loading settings…</p>;
  return (
    <label className="character-setting">
      <input type="checkbox" checked={showDescriptions} onChange={event => update(event.target.checked)} />
      Show character descriptions
    </label>
  );
}

export const characterPlugin: NegarehPlugin = {
  manifest: {
    id: "negareh.characters",
    name: "Character Manager",
    version: "1.2.0",
    description: "Create and manage character profiles for your writing projects.",
  },
  activate(context) {
    context.services.register<CharacterDataService>(
      CHARACTER_DATA_SERVICE_ID,
      createCharacterDataService(context),
    );
    context.ui.registerPanel({
      id: "characters",
      title: "Characters",
      component: () => <CharacterPanel context={context} />,
    });
    context.ui.registerSettings({
      title: "Character Manager Settings",
      component: CharacterSettings,
    });
  },
};
