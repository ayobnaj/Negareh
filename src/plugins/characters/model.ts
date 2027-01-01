export interface Character {
  id: string;
  name: string;
  role: string;
  description: string;
}

export interface CharacterSettings {
  showDescriptions: boolean;
}

export interface CharacterStorage {
  get<T>(key: string): Promise<T | null>;
  set<T>(key: string, value: T): Promise<void>;
}

const DATA_KEY = "characters";

export function normalizeCharacterName(value: string): string {
  return value
    .normalize("NFKC")
    .replace(/[يى]/gu, "ی")
    .replace(/ك/gu, "ک")
    .trim()
    .replace(/\s+/gu, " ")
    .toLocaleLowerCase();
}

export function findCharacterNameConflict(
  characters: Character[],
  name: string,
  excludedId?: string,
): Character | undefined {
  const normalized = normalizeCharacterName(name);
  if (!normalized) return undefined;
  return characters.find(character =>
    character.id !== excludedId &&
    normalizeCharacterName(character.name) === normalized,
  );
}

export function searchCharacters(characters: Character[], query: string): Character[] {
  const normalizedQuery = normalizeCharacterName(query);
  if (!normalizedQuery) return characters;
  return characters.filter(character =>
    normalizeCharacterName([character.name, character.role, character.description].join(" "))
      .includes(normalizedQuery),
  );
}

export function createCharacter(name: string, role: string): Character {
  const cleanName = name.trim().replace(/\s+/gu, " ");
  if (!cleanName) throw new Error("Character name cannot be empty.");
  return {
    id: crypto.randomUUID(),
    name: cleanName,
    role: role.trim(),
    description: "",
  };
}

export function updateCharacter(
  characters: Character[],
  id: string,
  changes: Partial<Pick<Character, "name" | "role" | "description">>,
): Character[] {
  return characters.map(character =>
    character.id === id ? { ...character, ...changes } : character,
  );
}

export function removeCharacter(characters: Character[], id: string): Character[] {
  return characters.filter(character => character.id !== id);
}

function isCharacter(value: unknown): value is Character {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.name === "string" &&
    typeof record.role === "string" &&
    typeof record.description === "string";
}

export class CharacterRepository {
  private pendingWrite: Promise<void> = Promise.resolve();

  constructor(private readonly storage: CharacterStorage) {}

  async load(): Promise<Character[]> {
    const saved = await this.storage.get<unknown>(DATA_KEY);
    if (!Array.isArray(saved)) return [];

    return saved.filter(isCharacter).map(character => ({
      id: character.id || crypto.randomUUID(),
      name: character.name,
      role: character.role,
      description: character.description,
    }));
  }

  save(characters: Character[]): Promise<void> {
    const snapshot = characters.map(character => ({ ...character }));
    const write = this.pendingWrite.then(() => this.storage.set(DATA_KEY, snapshot));
    this.pendingWrite = write.catch(() => undefined);
    return write;
  }
}
