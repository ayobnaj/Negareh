import type { EditorApi, EditorReference } from "../editor/features";
import { storage } from "./storage";
import type { ReferenceResolution } from "../types/storage";

export interface EditorReferenceResolution {
  reference: EditorReference;
  resolution: ReferenceResolution;
}

function normalizeReferenceName(value: string): string {
  return value.trim().replace(/\s+/gu, " ").toLowerCase();
}

/**
 * Resolve every reference occurrence in the current editor document.
 *
 * The editor remains independent from storage. This service coordinates the
 * editor API and Rust-backed storage, and returns one result per occurrence.
 */
export async function resolveEditorReferences(
  editor: Pick<EditorApi, "getReferences">,
): Promise<EditorReferenceResolution[]> {
  const references = editor.getReferences();
  if (references.length === 0) return [];

  const names = [...new Set(references.map(reference => reference.name))];
  const resolutions = await storage.resolveReferences(names);
  const byName = new Map(
    resolutions.map(resolution => [
      normalizeReferenceName(resolution.query),
      resolution,
    ]),
  );

  return references.flatMap(reference => {
    const resolution = byName.get(normalizeReferenceName(reference.name));
    return resolution ? [{ reference, resolution }] : [];
  });
}
