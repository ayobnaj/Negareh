import { useEffect, useState, type FormEvent } from "react";
import type { EditorApi } from "../../editor/features";
import type { NegarehPlugin, PluginContext } from "../types";

interface Character {
  id: string;
  name: string;
  role: string;
  description: string;
}

interface CharacterSettings {
  showDescriptions: boolean;
}

const DATA_KEY = "characters";
const SETTINGS_KEY = "preferences";

function CharacterPanel({ context }: { context: PluginContext }) {
  const [characters, setCharacters] = useState<Character[]>([]);
  const [name, setName] = useState("");
  const [role, setRole] = useState("");
  const [showDescriptions, setShowDescriptions] = useState(true);
  const [selectedCharacter, setSelectedCharacter] = useState<Character | null>(null);
  const [editorApi, setEditorApi] = useState<EditorApi | null>(context.editor);
  const [loaded, setLoaded] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const unsubscribe = context.events.on<boolean>("character-settings-changed", value => setShowDescriptions(value));
    const unsubscribeEditor = context.events.on<EditorApi | null>("editor-api-changed", api => setEditorApi(api));
    void Promise.all([
      context.storage.get<Character[]>(DATA_KEY),
      context.settings.get<CharacterSettings>(SETTINGS_KEY),
    ]).then(([saved, preferences]) => {
      if (!active) return;
      setCharacters(Array.isArray(saved) ? saved : []);
      setShowDescriptions(preferences?.showDescriptions ?? true);
      setLoaded(true);
    }).catch(reason => {
      if (active) {
        setError(reason instanceof Error ? reason.message : String(reason));
        setLoaded(true);
      }
    });
    return () => { active = false; unsubscribe(); unsubscribeEditor(); };
  }, [context]);

  useEffect(() => {
    if (!editorApi) {
      setSelectedCharacter(null);
      return;
    }
    return editorApi.onReferenceClick(event => {
      const match = characters.find(character =>
        character.name.trim().toLocaleLowerCase() === event.reference.name.trim().toLocaleLowerCase(),
      );
      setSelectedCharacter(match ?? null);
    });
  }, [editorApi, characters]);

  const persist = async (next: Character[]) => {
    setCharacters(next);
    try {
      await context.storage.set(DATA_KEY, next);
      setError(null);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    }
  };

  const addCharacter = (event: FormEvent) => {
    event.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) return;
    void persist([...characters, {
      id: crypto.randomUUID(),
      name: cleanName,
      role: role.trim(),
      description: "",
    }]);
    setName("");
    setRole("");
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
        {characters.length === 0 ? (
          <p className="character-message">Add a character to insert a reference.</p>
        ) : (
          <div className="character-reference-list">
            {characters.map(character => (
              <button
                type="button"
                key={character.id}
                disabled={!context.editor}
                title={context.editor ? `Insert @${character.name} into the editor` : "Open a document to use references"}
                onClick={() => context.editor?.insertText(`@${character.name} `)}
              >
                @{character.name}
              </button>
            ))}
          </div>
        )}
      </section>
      {characters.length === 0 ? (
        <p className="character-message">No characters yet.</p>
      ) : (
        <div className="character-list">
          {characters.map(character => (
            <article className="character-item" key={character.id}>
              <input
                value={character.name}
                aria-label="Character name"
                onChange={event => void persist(characters.map(item => item.id === character.id ? { ...item, name: event.target.value } : item))}
              />
              <input
                value={character.role}
                aria-label="Character role"
                placeholder="Role"
                onChange={event => void persist(characters.map(item => item.id === character.id ? { ...item, role: event.target.value } : item))}
              />
              {showDescriptions && (
                <textarea
                  value={character.description}
                  aria-label="Character description"
                  placeholder="Description"
                  rows={2}
                  onChange={event => void persist(characters.map(item => item.id === character.id ? { ...item, description: event.target.value } : item))}
                />
              )}
              <button type="button" className="character-delete" onClick={() => void persist(characters.filter(item => item.id !== character.id))}>Delete</button>
            </article>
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
    version: "1.0.0",
    description: "Create and manage character profiles for your writing projects.",
  },
  activate(context) {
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
