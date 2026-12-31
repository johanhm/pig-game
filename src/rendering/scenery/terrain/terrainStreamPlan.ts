import {
  chunkKey,
  CHUNK_SIZE,
  isChunkCoord,
  parseChunkKey,
  splitCell,
  VOXEL_SIZE,
  type ChunkCoord,
} from "../../../domain/terrain";
import type { MeshDetail } from "./voxelMesher";
export interface TerrainStreamTarget {
  readonly key: string;
  readonly coord: ChunkCoord;
  readonly detail: MeshDetail;
}
export const TERRAIN_MAX_RESIDENT = 96;
function measure(coord: ChunkCoord, center: ChunkCoord) {
  const dx = Math.abs(coord[0] - center[0]),
    dy = Math.abs(coord[1] - center[1]),
    dz = Math.abs(coord[2] - center[2]);
  return { horizontal: Math.max(dx, dz), vertical: dy, distance: dx * dx + dy * dy + dz * dz };
}
/** Local chunk windows use global coordinates. Newly reached chunks enter within
 * 2 horizontal / 1 vertical, retained chunks survive an extra cell when capacity permits.
 * Lod is exact surface geometry either way: distant coplanar faces are merged. */
export function planTerrainStream(
  focus: readonly [number, number, number],
  previous: ReadonlyMap<string, MeshDetail>,
  capacity = TERRAIN_MAX_RESIDENT,
  surfaceHeight?: (x: number, z: number) => number,
): TerrainStreamTarget[] {
  if (!Number.isInteger(capacity) || capacity < 1 || capacity > TERRAIN_MAX_RESIDENT)
    throw new RangeError("Invalid terrain stream capacity");
  const cell: [number, number, number] = [
    Math.floor(focus[0] / VOXEL_SIZE),
    Math.floor(focus[1] / VOXEL_SIZE),
    Math.floor(focus[2] / VOXEL_SIZE),
  ];
  const { chunk: center } = splitCell(cell);
  const coords = new Map<string, ChunkCoord>();
  const surfaces = new Set<string>();
  for (let x = -2; x <= 2; x++)
    for (let y = -1; y <= 1; y++)
      for (let z = -2; z <= 2; z++) {
        const c: ChunkCoord = [center[0] + x, center[1] + y, center[2] + z];
        if (isChunkCoord(c)) coords.set(chunkKey(c), c);
      }
  if (surfaceHeight) {
    // Actual mountain surface may be above the player's local vertical window.
    // Keep near body occupancy first, then visible top chunks on the hill.
    for (let dx = -2; dx <= 2; dx++)
      for (let dz = -2; dz <= 2; dz++) {
        const cx = center[0] + dx,
          cz = center[2] + dz;
        if (!isChunkCoord([cx, center[1], cz])) continue;
        const heights: number[] = [];
        for (const x of [0, 7, 15])
          for (const z of [0, 7, 15])
            heights.push(surfaceHeight(cx * CHUNK_SIZE + x, cz * CHUNK_SIZE + z));
        if (!heights.every(Number.isFinite)) continue;
        // Small conservative band around actual samples; bounded at three chunks
        // since V3 cardinal height change is at most one cell.
        const low = Math.floor((Math.min(...heights) - 4) / CHUNK_SIZE),
          high = Math.floor((Math.max(...heights) + 3) / CHUNK_SIZE);
        const middle = Math.floor(heights[4] / CHUNK_SIZE);
        for (let y = Math.max(low, middle - 2); y <= Math.min(high, middle + 2); y++) {
          const c: ChunkCoord = [cx, y, cz];
          if (!isChunkCoord(c)) continue;
          const key = chunkKey(c);
          coords.set(key, c);
          surfaces.add(key);
        }
      }
  }
  for (const key of previous.keys()) {
    const c = parseChunkKey(key);
    if (!c) continue;
    const d = measure(c, center);
    if (d.horizontal <= 3 && d.vertical <= 2) coords.set(key, c);
  }
  const candidates = Array.from(coords, ([key, coord]) => ({
    key,
    coord,
    ...measure(coord, center),
  })).sort((a, b) => {
    if (surfaceHeight) {
      const priority = (item: typeof a) =>
        item.horizontal <= 1 && item.vertical <= 1 ? 0 : surfaces.has(item.key) ? 1 : 2;
      const rank = priority(a) - priority(b);
      if (rank) return rank;
    }
    return a.distance - b.distance || a.key.localeCompare(b.key);
  });
  // Storage subset at most 256 keys, including all six face halos. Never
  // schedule a surface chunk if its complete halo cannot fit the read budget.
  const readKeys = new Set<string>(),
    selected: TerrainStreamTarget[] = [];
  for (const candidate of candidates) {
    if (selected.length >= capacity) break;
    const required = [candidate.key];
    for (const axis of [0, 1, 2] as const)
      for (const step of [-1, 1]) {
        const neighbor: [number, number, number] = [...candidate.coord];
        neighbor[axis] += step;
        if (isChunkCoord(neighbor)) required.push(chunkKey(neighbor));
      }
    const additional = required.filter((key) => !readKeys.has(key));
    if (readKeys.size + additional.length > 256) continue;
    for (const key of additional) readKeys.add(key);
    const { key, coord, horizontal, vertical } = candidate;
    selected.push({
      key,
      coord,
      detail:
        (horizontal <= 1 && vertical === 0) ||
        (previous.get(key) === "detailed" && horizontal <= 2 && vertical <= 1)
          ? "detailed"
          : "merged",
    });
  }
  return selected;
}
