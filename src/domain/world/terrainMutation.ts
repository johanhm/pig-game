import {
  MAX_EDIT_CELLS,
  chunkKey,
  splitCell,
  parseChunkKey,
  TerrainMaterial,
  type TerrainEdit,
  type TerrainJournal,
} from "../terrain";
import type { WorldCommit, WorldSaveHeader } from "./persistence";
import {
  isKnownTerrainCell,
  sameTerrainIdentity,
  type ResourceMaterial,
  type TerrainAuthority,
  type TerrainIdentity,
} from "./terrainAuthority";

export interface LoadedTerrainSubset {
  /** Exact header returned with this set of known rows. Missing requested rows
   * are untouched base; absent unrequested rows are unknown. */
  readonly header: WorldSaveHeader<TerrainIdentity>;
  readonly journal: TerrainJournal;
  readonly knownKeys: ReadonlySet<string>;
}
export interface TerrainResourceGrant {
  readonly id: string;
  readonly material: ResourceMaterial;
}
export type TerrainMutationResult =
  | { readonly ok: false; readonly reason: "identity-mismatch" | "unready" | "invalid" }
  | {
      readonly ok: true;
      readonly kind: "unchanged";
      readonly journal: TerrainJournal;
      readonly grants: readonly [];
    }
  | {
      readonly ok: true;
      readonly kind: "commit";
      readonly journal: TerrainJournal;
      readonly commit: WorldCommit<TerrainMaterial>;
      readonly dirtyChunks: readonly string[];
      readonly grants: readonly TerrainResourceGrant[];
    };

/** Pure proposal after a caller validates actual tool reach, protected cells,
 * collision and current ready revision. Only changed *queried* rows are written;
 * never diff a partially loaded journal against a full world. Materials are
 * awarded only for the final removal of an original composed-base cell. */
export function planTerrainMutation(
  authority: TerrainAuthority,
  subset: LoadedTerrainSubset,
  existingClaims: ReadonlySet<string>,
  edits: readonly TerrainEdit[],
): TerrainMutationResult {
  const { header, journal, knownKeys } = subset;
  if (
    edits.length > MAX_EDIT_CELLS ||
    knownKeys.size > 256 ||
    [...knownKeys].some((key) => parseChunkKey(key) === null)
  )
    return { ok: false, reason: "invalid" };
  if (
    !sameTerrainIdentity(authority.identity, header.spec) ||
    header.terrainRevision !== journal.revision
  )
    return { ok: false, reason: "identity-mismatch" };
  if (edits.some((edit) => !isKnownTerrainCell(edit.cell, knownKeys)))
    return { ok: false, reason: "unready" };
  if (Object.keys(journal.chunks).some((key) => !knownKeys.has(key)))
    return { ok: false, reason: "invalid" };
  // Authority requires a verified sparse subset. The storage reader already
  // checked codec on load; repeat here for independently imported proposals.
  if (!authority.codec.validateJournal(header.spec, journal))
    return { ok: false, reason: "invalid" };
  try {
    const result = authority.applyEdits(journal, edits);
    if (!result.changedCells.length) return { ok: true, kind: "unchanged", journal, grants: [] };
    const keys = new Set(result.changedCells.map((cell) => chunkKey(splitCell(cell).chunk)));
    const grants: TerrainResourceGrant[] = [];
    for (const cell of result.changedCells) {
      const previous = authority.sample(cell, journal),
        after = authority.sample(cell, result.journal);
      if (
        previous === TerrainMaterial.Air ||
        after !== TerrainMaterial.Air ||
        previous !== authority.sampleBase(cell)
      )
        continue;
      const id = authority.claimId(cell),
        material = authority.classifyClaim(id);
      if (material && !existingClaims.has(id)) grants.push({ id, material });
    }
    const commit: WorldCommit<TerrainMaterial> = {
      worldId: header.worldId,
      expectedRevision: header.revision,
      terrainRevision: result.journal.revision,
      chunks: [...keys]
        .sort()
        .map((key) => ({ chunkKey: key, value: result.journal.chunks[key] ?? null })),
      objects: [],
      resourceClaims: grants.map((grant) => grant.id).sort(),
    };
    return {
      ok: true,
      kind: "commit",
      journal: result.journal,
      commit,
      dirtyChunks: result.dirtyChunks,
      grants,
    };
  } catch {
    return { ok: false, reason: "invalid" };
  }
}
