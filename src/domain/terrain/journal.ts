import {
  CHUNK_SIZE,
  CHUNK_VOLUME,
  chunkKey,
  globalCell,
  isCellCoord,
  isChunkCoord,
  parseChunkKey,
  splitCell,
  type CellCoord,
  type ChunkCoord,
} from "./coordinates";
import {
  decodeTerrainSpec,
  generateBaseMaterials,
  isTerrainMaterial,
  sampleBaseCell,
  TerrainMaterial,
  type TerrainSpec,
} from "./generator";

export const MAX_EDIT_CELLS = 256;
export interface ChunkDelta {
  readonly revision: number;
  readonly cells: Readonly<Record<string, TerrainMaterial>>;
}
export interface TerrainJournal {
  readonly revision: number;
  readonly chunks: Readonly<Record<string, ChunkDelta>>;
}
export interface TerrainChunk {
  readonly coord: ChunkCoord;
  readonly size: typeof CHUNK_SIZE;
  /** Global journal revision, including boundary neighbor changes. */
  readonly revision: number;
  readonly materials: Uint8Array;
}
export interface TerrainEdit {
  readonly cell: CellCoord;
  readonly material: TerrainMaterial;
}
export interface TerrainEditResult {
  readonly journal: TerrainJournal;
  /** Canonical chunk keys, including direct boundary neighbors. */
  readonly dirtyChunks: readonly string[];
  readonly changedCells: readonly CellCoord[];
}

export function emptyJournal(): TerrainJournal {
  return Object.freeze({ revision: 0, chunks: Object.freeze({}) });
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)
  );
}
function validRevision(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
export function canChangeTerrainMaterial(base: TerrainMaterial, target: TerrainMaterial): boolean {
  return (
    base !== TerrainMaterial.Bedrock &&
    target !== TerrainMaterial.Bedrock &&
    (target !== TerrainMaterial.Gem || base === TerrainMaterial.Gem)
  );
}
/** Validate external save input once on load; generation assumes a verified journal. */
export function validateTerrainJournal(spec: TerrainSpec, value: unknown): value is TerrainJournal {
  return (
    !!decodeTerrainSpec(spec) &&
    validateJournalForBase((coord) => generateBaseMaterials(spec, coord), value)
  );
}
/** Validate against the exact versioned base materials, never a parallel raw sampler. */
export function validateJournalForBase(
  generateBase: (coord: ChunkCoord) => Uint8Array,
  value: unknown,
): value is TerrainJournal {
  if (!isRecord(value) || !validRevision(value.revision) || !isRecord(value.chunks)) return false;
  for (const [key, delta] of Object.entries(value.chunks)) {
    const coord = parseChunkKey(key);
    if (
      !coord ||
      !isRecord(delta) ||
      !validRevision(delta.revision) ||
      delta.revision === 0 ||
      delta.revision > value.revision ||
      !isRecord(delta.cells)
    )
      return false;
    const entries = Object.entries(delta.cells);
    if (entries.length === 0 || entries.length > CHUNK_VOLUME) return false;
    const materials = generateBase(coord);
    if (materials.length !== CHUNK_VOLUME) return false;
    for (const [indexKey, material] of entries) {
      if (!/^(0|[1-9]\d*)$/.test(indexKey)) return false;
      const index = Number(indexKey);
      if (
        !Number.isInteger(index) ||
        index < 0 ||
        index >= CHUNK_VOLUME ||
        !isTerrainMaterial(material)
      )
        return false;
      const base = materials[index] as TerrainMaterial;
      if (base === material || !canChangeTerrainMaterial(base, material)) return false;
    }
  }
  return true;
}
export function sampleCell(
  spec: TerrainSpec,
  cell: CellCoord,
  journal?: TerrainJournal,
): TerrainMaterial {
  if (!decodeTerrainSpec(spec)) throw new RangeError("Unknown terrain seed or generator version");
  const { chunk, index } = splitCell(cell);
  return journal?.chunks[chunkKey(chunk)]?.cells[index] ?? sampleBaseCell(spec, cell);
}
export function generateChunk(
  spec: TerrainSpec,
  coord: ChunkCoord,
  journal?: TerrainJournal,
): TerrainChunk {
  return generateChunkForBase((chunk) => generateBaseMaterials(spec, chunk), coord, journal);
}
/** Fill detached base data, then apply verified sparse deltas. */
export function generateChunkForBase(
  generateBase: (coord: ChunkCoord) => Uint8Array,
  coord: ChunkCoord,
  journal?: TerrainJournal,
): TerrainChunk {
  const materials = generateBase(coord);
  if (materials.length !== CHUNK_VOLUME)
    throw new RangeError("Invalid generated base material count");
  const delta = journal?.chunks[chunkKey(coord)];
  if (delta)
    for (const [index, material] of Object.entries(delta.cells))
      materials[Number(index)] = material;
  return { coord: [...coord], size: CHUNK_SIZE, revision: journal?.revision ?? 0, materials };
}
function addDirty(dirty: Set<string>, coord: ChunkCoord, local: CellCoord): void {
  dirty.add(chunkKey(coord));
  for (let axis = 0; axis < 3; axis++) {
    const direction = local[axis] === 0 ? -1 : local[axis] === CHUNK_SIZE - 1 ? 1 : 0;
    if (!direction) continue;
    const neighbor: [number, number, number] = [...coord];
    neighbor[axis] += direction;
    if (isChunkCoord(neighbor)) dirty.add(chunkKey(neighbor));
  }
}
/** A bounded pure atomic edit. Duplicate coordinates use last intention; no-op
 * and complete restoration leave no sparse records. Invalid/bedrock edits reject
 * the entire batch. One global revision invalidates stale mesher jobs. */
export function applyTerrainEdits(
  spec: TerrainSpec,
  journal: TerrainJournal,
  edits: readonly TerrainEdit[],
): TerrainEditResult {
  if (!decodeTerrainSpec(spec)) throw new RangeError("Unknown terrain seed or generator version");
  return applyEditsForBase(
    (cell) => sampleBaseCell(spec, cell),
    (coord) => generateBaseMaterials(spec, coord),
    journal,
    edits,
  );
}
/** Shared sparse normalization and dirty-seam algorithm for every terrain version.
 * The supplied scalar and chunk base readers must describe the same immutable base. */
export function applyEditsForBase(
  sampleBase: (cell: CellCoord) => TerrainMaterial,
  generateBase: (coord: ChunkCoord) => Uint8Array,
  journal: TerrainJournal,
  edits: readonly TerrainEdit[],
): TerrainEditResult {
  if (edits.length > MAX_EDIT_CELLS) throw new RangeError("Terrain edit batch exceeds budget");
  const pending = new Map<string, Map<number, TerrainEdit>>();
  for (const edit of edits) {
    if (!isCellCoord(edit.cell) || !isTerrainMaterial(edit.material))
      throw new RangeError("Invalid terrain edit");
    const { chunk, index } = splitCell(edit.cell);
    const key = chunkKey(chunk);
    const entries = pending.get(key) ?? new Map<number, TerrainEdit>();
    const base = sampleBase(edit.cell);
    if (!canChangeTerrainMaterial(base, edit.material))
      throw new RangeError("Immutable or unplaceable terrain material");
    entries.set(index, edit);
    pending.set(key, entries);
  }
  const chunks: Record<string, ChunkDelta> = { ...journal.chunks };
  const dirty = new Set<string>();
  const changed: CellCoord[] = [];
  const revision = journal.revision + 1;
  for (const [key, entries] of pending) {
    const coord = parseChunkKey(key);
    if (!coord) throw new RangeError("Invalid terrain chunk");
    const cells = { ...chunks[key]?.cells };
    const baseMaterials = generateBase(coord);
    if (baseMaterials.length !== CHUNK_VOLUME)
      throw new RangeError("Invalid generated base material count");
    let modified = false;
    for (const [index, edit] of entries) {
      const base = baseMaterials[index] as TerrainMaterial;
      const previous = cells[index] ?? base;
      if (previous === edit.material) continue;
      if (edit.material === base) delete cells[index];
      else cells[index] = edit.material;
      const cell = globalCell(coord, index);
      changed.push(cell);
      addDirty(dirty, coord, splitCell(cell).local);
      modified = true;
    }
    if (!modified) continue;
    if (Object.keys(cells).length)
      chunks[key] = Object.freeze({ revision, cells: Object.freeze(cells) });
    else delete chunks[key];
  }
  if (changed.length === 0) return { journal, dirtyChunks: [], changedCells: [] };
  if (!Number.isSafeInteger(revision)) throw new RangeError("Terrain revision exhausted");
  return {
    journal: Object.freeze({ revision, chunks: Object.freeze(chunks) }),
    dirtyChunks: [...dirty].sort(),
    changedCells: changed,
  };
}
/** Stable ID for one voxel's resource/collectible ledger, not its mesh. */
export function terrainCellId(spec: TerrainSpec, cell: CellCoord): string {
  if (!decodeTerrainSpec(spec) || !isCellCoord(cell))
    throw new RangeError("Invalid terrain cell identity");
  return `voxel.v${spec.generatorVersion}.${spec.seed}.${cell.join(",")}`;
}
