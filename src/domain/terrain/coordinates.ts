export const CHUNK_SIZE = 16;
export const CHUNK_VOLUME = CHUNK_SIZE ** 3;
export const VOXEL_SIZE = 1;
// The signed integral lattice is enormous, but finite. Keeping complete chunks
// inside this range also avoids overflow in the frozen 32-bit spatial hash.
export const MIN_CELL = -(2 ** 30);
export const MAX_CELL = 2 ** 30 - 1;
export const MIN_CHUNK = MIN_CELL / CHUNK_SIZE;
export const MAX_CHUNK = Math.floor(MAX_CELL / CHUNK_SIZE);
export type CellCoord = readonly [number, number, number];
export type ChunkCoord = CellCoord;

function isIntegerTriple(value: unknown, min: number, max: number): value is CellCoord {
  return (
    Array.isArray(value) &&
    value.length === 3 &&
    [value[0], value[1], value[2]].every(
      (component: unknown) =>
        typeof component === "number" &&
        Number.isSafeInteger(component) &&
        component >= min &&
        component <= max,
    )
  );
}

export function isCellCoord(value: unknown): value is CellCoord {
  return isIntegerTriple(value, MIN_CELL, MAX_CELL);
}

export function isChunkCoord(value: unknown): value is ChunkCoord {
  return isIntegerTriple(value, MIN_CHUNK, MAX_CHUNK);
}

export function chunkKey(coord: ChunkCoord): string {
  if (!isChunkCoord(coord)) throw new RangeError("Chunk address outside terrain lattice");
  return coord.join(",");
}

export function parseChunkKey(key: string): ChunkCoord | null {
  const parts = key.split(",");
  if (parts.length !== 3 || !parts.every((part) => /^-?(0|[1-9]\d*)$/.test(part))) return null;
  const coordinate: ChunkCoord = [Number(parts[0]), Number(parts[1]), Number(parts[2])];
  return isChunkCoord(coordinate) && chunkKey(coordinate) === key ? coordinate : null;
}

/** X is contiguous, then Y, then Z. */
export function cellIndex(x: number, y: number, z: number): number {
  if (!isIntegerTriple([x, y, z], 0, CHUNK_SIZE - 1))
    throw new RangeError("Invalid local voxel coordinates");
  return x + CHUNK_SIZE * (y + CHUNK_SIZE * z);
}

export function indexToLocal(index: number): CellCoord {
  if (!Number.isInteger(index) || index < 0 || index >= CHUNK_VOLUME)
    throw new RangeError("Invalid voxel index");
  return [
    index % CHUNK_SIZE,
    Math.floor(index / CHUNK_SIZE) % CHUNK_SIZE,
    Math.floor(index / CHUNK_SIZE ** 2),
  ];
}

export function chunkOrigin(coord: ChunkCoord): CellCoord {
  if (!isChunkCoord(coord)) throw new RangeError("Chunk address outside terrain lattice");
  return [coord[0] * CHUNK_SIZE, coord[1] * CHUNK_SIZE, coord[2] * CHUNK_SIZE];
}

export function splitCell(cell: CellCoord): { chunk: ChunkCoord; local: CellCoord; index: number } {
  if (!isCellCoord(cell)) throw new RangeError("Cell address outside terrain lattice");
  const chunk: ChunkCoord = [
    Math.floor(cell[0] / CHUNK_SIZE),
    Math.floor(cell[1] / CHUNK_SIZE),
    Math.floor(cell[2] / CHUNK_SIZE),
  ];
  const origin = chunkOrigin(chunk);
  const local: CellCoord = [cell[0] - origin[0], cell[1] - origin[1], cell[2] - origin[2]];
  return { chunk, local, index: cellIndex(...local) };
}

export function globalCell(coord: ChunkCoord, index: number): CellCoord {
  const origin = chunkOrigin(coord);
  const local = indexToLocal(index);
  return [origin[0] + local[0], origin[1] + local[1], origin[2] + local[2]];
}
