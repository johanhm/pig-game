import {
  CHUNK_SIZE,
  VOXEL_SIZE,
  chunkKey,
  chunkOrigin,
  isChunkCoord,
  type ChunkCoord,
  type TerrainJournal,
} from "../../../domain/terrain";
import {
  createRawTerrainAuthority,
  isRawTerrainIdentity,
  sameTerrainIdentity,
  type TerrainAuthority,
  type TerrainIdentity,
} from "../../../domain/world/terrainAuthority";
import {
  meshVoxelChunk,
  paddedIndex,
  type MeshDetail,
  type PaddedVoxelChunk,
  type VoxelMeshBuffers,
} from "./voxelMesher";
import type { MeshTicket } from "./meshQueue";
export interface TerrainMeshJob {
  readonly key: string;
  readonly revision: number;
  readonly detail: MeshDetail;
  readonly spec: TerrainIdentity;
  readonly coord: ChunkCoord;
  readonly journal: TerrainJournal;
}
export interface TerrainMeshResult {
  readonly token: number;
  readonly identity: TerrainIdentity;
  readonly key: string;
  readonly revision: number;
  readonly detail: MeshDetail;
  readonly origin: readonly [number, number, number];
  readonly buffers: VoxelMeshBuffers;
}
export type TerrainMeshReply =
  | { readonly ok: true; readonly result: TerrainMeshResult }
  | { readonly ok: false; readonly token: number; readonly message: string };
export function terrainMeshNeighbors(coord: ChunkCoord): readonly ChunkCoord[] {
  const result: ChunkCoord[] = [coord];
  for (const axis of [0, 1, 2] as const)
    for (const step of [-1, 1]) {
      const p: [number, number, number] = [...coord];
      p[axis] += step;
      if (isChunkCoord(p)) result.push(p);
    }
  return result;
}
/** Only this chunk and its six face-neighbor deltas can affect exposed faces.
 * Retain the global journal revision but do not clone unrelated explored history. */
export function terrainMeshJob(
  spec: TerrainIdentity,
  coord: ChunkCoord,
  journal: TerrainJournal,
  detail: MeshDetail,
): TerrainMeshJob {
  const chunks: Record<string, TerrainJournal["chunks"][string]> = {};
  for (const p of terrainMeshNeighbors(coord)) {
    const key = chunkKey(p),
      delta = journal.chunks[key];
    if (delta) chunks[key] = delta;
  }
  return {
    key: chunkKey(coord),
    revision: journal.revision,
    detail,
    spec,
    coord,
    journal: { revision: journal.revision, chunks },
  };
}
const localIndex = (x: number, y: number, z: number) => x + CHUNK_SIZE * (y + CHUNK_SIZE * z);
/** Generates one core and six neighbor arrays rather than many independent point probes.
 * This amortizes the domain's cave/height metadata computation and fits a fixed 28KiB
 * of material arrays even before garbage collection. Diagonal halo cells aren't sampled. */
export function paddedChunk(job: TerrainMeshJob, authority?: TerrainAuthority): PaddedVoxelChunk {
  const { spec, coord, journal } = job,
    size = CHUNK_SIZE;
  if (job.revision !== journal.revision || job.key !== chunkKey(coord))
    throw new Error("Terrain request identity mismatch");
  const bound = authority ?? (isRawTerrainIdentity(spec) ? createRawTerrainAuthority(spec) : null);
  if (!bound || !sameTerrainIdentity(bound.identity, spec))
    throw Error("Terrain mesh requires exact bound authority");
  const core = bound.generateChunk(coord, journal).materials,
    materials = new Uint8Array((size + 2) ** 3);
  for (let z = 0; z < size; z++)
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++)
        materials[paddedIndex(size, x, y, z)] = core[localIndex(x, y, z)];
  for (const axis of [0, 1, 2] as const)
    for (const step of [-1, 1]) {
      const neighbor: [number, number, number] = [...coord];
      neighbor[axis] += step;
      if (!isChunkCoord(neighbor)) continue;
      const adjacent = bound.generateChunk(neighbor, journal).materials;
      const u = (axis + 1) % 3,
        v = (axis + 2) % 3;
      for (let i = 0; i < size; i++)
        for (let j = 0; j < size; j++) {
          const src: [number, number, number] = [0, 0, 0];
          src[axis] = step === -1 ? size - 1 : 0;
          src[u] = i;
          src[v] = j;
          const dst: [number, number, number] = [...src];
          dst[axis] = step === -1 ? -1 : size;
          materials[paddedIndex(size, ...dst)] = adjacent[localIndex(...src)];
        }
    }
  return { size, materials };
}
export function executeTerrainMesh(
  ticket: MeshTicket<TerrainMeshJob>,
  authority?: TerrainAuthority,
): TerrainMeshResult {
  const { job, token } = ticket;
  const origin = chunkOrigin(job.coord).map((n) => n * VOXEL_SIZE) as [number, number, number];
  return {
    token,
    identity: job.spec,
    key: job.key,
    revision: job.revision,
    detail: job.detail,
    origin,
    buffers: meshVoxelChunk(paddedChunk(job, authority), job.detail),
  };
}
export function transferMeshBuffers(result: TerrainMeshResult): Transferable[] {
  const b = result.buffers;
  return [b.position.buffer, b.normal.buffer, b.color.buffer, b.index.buffer];
}
