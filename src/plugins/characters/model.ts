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
    .toLowerCase();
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
  return (record.id === undefined || typeof record.id === "string") &&
    typeof record.name === "string" &&
    typeof record.role === "string" &&
    typeof record.description === "string";
}

export class CharacterRepository {
  private pendingWrite: Promise<void> = Promise.resolve();
  private pendingLoad: Promise<Character[]> | null = null;

  constructor(private readonly storage: CharacterStorage) {}

  async load(): Promise<Character[]> {
    if (this.pendingLoad) return this.pendingLoad;

    const loading = (async () => {
      const saved = await this.storage.get<unknown>(DATA_KEY);
      if (!Array.isArray(saved)) return [];

      const normalized = saved.filter(isCharacter).map(character => ({
        id: typeof character.id === "string" && character.id.trim() ? character.id : crypto.randomUUID(),
        name: character.name,
        role: character.role,
        description: character.description,
      }));
      const needsMigration = normalized.length !== saved.length ||
        normalized.some((character, index) => {
          const original = saved[index] as Record<string, unknown>;
          return character.id !== original.id;
        });

      if (needsMigration) await this.save(normalized);
      return normalized;
    })();

    this.pendingLoad = loading;
    try {
      return await loading;
    } finally {
      if (this.pendingLoad === loading) this.pendingLoad = null;
    }
  }

  save(characters: Character[]): Promise<void> {
    const snapshot = characters.map(character => ({ ...character }));
    const write = this.pendingWrite.then(() => this.storage.set(DATA_KEY, snapshot));
    this.pendingWrite = write.catch(() => undefined);
    return write;
  }
}


export interface CharacterRelationship {
  id: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  type: string;
  description: string;
}

const RELATIONSHIPS_KEY = "relationships";

export function normalizeRelationshipType(value: string): string {
  return value.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
}

export function createCharacterRelationship(
  characters: Character[],
  sourceCharacterId: string,
  targetCharacterId: string,
  type: string,
  description = "",
): CharacterRelationship {
  if (sourceCharacterId === targetCharacterId) {
    throw new Error("A character cannot have a relationship with itself.");
  }
  const sourceExists = characters.some(character => character.id === sourceCharacterId);
  const targetExists = characters.some(character => character.id === targetCharacterId);
  if (!sourceExists || !targetExists) {
    throw new Error("Both characters must exist before creating a relationship.");
  }
  const cleanType = type.trim().replace(/\s+/gu, " ");
  if (!cleanType) throw new Error("Relationship type cannot be empty.");
  return {
    id: crypto.randomUUID(),
    sourceCharacterId,
    targetCharacterId,
    type: cleanType,
    description: description.trim(),
  };
}

export function findRelationshipConflict(
  relationships: CharacterRelationship[],
  candidate: Pick<CharacterRelationship, "sourceCharacterId" | "targetCharacterId" | "type">,
  excludedId?: string,
): CharacterRelationship | undefined {
  const normalizedType = normalizeRelationshipType(candidate.type);
  return relationships.find(relationship =>
    relationship.id !== excludedId &&
    relationship.sourceCharacterId === candidate.sourceCharacterId &&
    relationship.targetCharacterId === candidate.targetCharacterId &&
    normalizeRelationshipType(relationship.type) === normalizedType,
  );
}

export function removeCharacterRelationships(
  relationships: CharacterRelationship[],
  characterId: string,
): CharacterRelationship[] {
  return relationships.filter(relationship =>
    relationship.sourceCharacterId !== characterId &&
    relationship.targetCharacterId !== characterId,
  );
}

function isCharacterRelationship(value: unknown): value is CharacterRelationship {
  if (!value || typeof value !== "object") return false;
  const record = value as Record<string, unknown>;
  return typeof record.id === "string" &&
    typeof record.sourceCharacterId === "string" &&
    typeof record.targetCharacterId === "string" &&
    typeof record.type === "string" &&
    typeof record.description === "string";
}

function validUniqueRelationships(
  values: unknown[],
  characterIds: Set<string>,
): CharacterRelationship[] {
  const result: CharacterRelationship[] = [];
  const seen = new Set<string>();

  for (const value of values) {
    if (!isCharacterRelationship(value)) continue;
    if (value.sourceCharacterId === value.targetCharacterId) continue;
    if (!characterIds.has(value.sourceCharacterId) || !characterIds.has(value.targetCharacterId)) continue;

    const normalizedType = normalizeRelationshipType(value.type);
    if (!normalizedType) continue;
    const key = JSON.stringify([value.sourceCharacterId, value.targetCharacterId, normalizedType]);
    if (seen.has(key)) continue;

    seen.add(key);
    result.push({ ...value, type: value.type.trim().replace(/\s+/gu, " ") });
  }

  return result;
}

export class CharacterRelationshipRepository {
  private pendingWrite: Promise<void> = Promise.resolve();

  constructor(private readonly storage: CharacterStorage) {}

  async load(characters: Character[]): Promise<CharacterRelationship[]> {
    const saved = await this.storage.get<unknown>(RELATIONSHIPS_KEY);
    if (!Array.isArray(saved)) return [];
    const characterIds = new Set(characters.map(character => character.id));
    return validUniqueRelationships(saved, characterIds);
  }

  save(relationships: CharacterRelationship[], characters: Character[]): Promise<void> {
    const characterIds = new Set(characters.map(character => character.id));
    const snapshot = validUniqueRelationships(relationships, characterIds);
    const write = this.pendingWrite.then(() => this.storage.set(RELATIONSHIPS_KEY, snapshot));
    this.pendingWrite = write.catch(() => undefined);
    return write;
  }
}
