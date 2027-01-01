export type PetSpecies = "dog" | "cat";
export interface PetCompanion {
  readonly species: PetSpecies;
  readonly name: string;
}
export const MAX_PET_NAME_LENGTH = 24;

/** Optional, local-only player choice. Old or malformed saves simply have no pet. */
export function normalizePetCompanion(value: unknown): PetCompanion | undefined {
  if (!value || typeof value !== "object") return undefined;
  const { species, name } = value as { species?: unknown; name?: unknown };
  if ((species !== "dog" && species !== "cat") || typeof name !== "string") return undefined;
  const clean = name.trim().replace(/\s+/gu, " ");
  if (!clean || Array.from(clean).length > MAX_PET_NAME_LENGTH || /[\p{Cc}\p{Cf}]/u.test(clean))
    return undefined;
  return { species, name: clean };
}
