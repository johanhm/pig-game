import {
  chunkKey,
  isCellCoord,
  MAX_CELL,
  MIN_CELL,
  splitCell,
  TerrainMaterial,
  type CellCoord,
} from "../terrain";
import type { MiningAccess, MiningPosition, MiningWorld } from "./types";
import {
  createRawTerrainAuthority,
  isRawTerrainIdentity,
  sameTerrainIdentity,
  type TerrainAuthority,
} from "../world/terrainAuthority";

export const DRILL_BODY_RADIUS = 3;
export const AVATAR_BODY_RADIUS = 0.8;
export const MOVEMENT_STEP = 0.25;
export const MAX_PROBED_CELLS = 1024;
export type VoxelRead = TerrainMaterial | "unready" | "outside";
export function validPosition(value: MiningPosition): boolean {
  return (
    value.length === 3 &&
    [value[0], value[1], value[2]].every(
      (v) => Number.isFinite(v) && v >= MIN_CELL && v <= MAX_CELL + 1,
    )
  );
}
export function distanceSquared(a: MiningPosition, b: MiningPosition): number {
  return (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
}
export function offset(a: MiningPosition, b: MiningPosition, scale = 1): MiningPosition {
  return [a[0] + b[0] * scale, a[1] + b[1] * scale, a[2] + b[2] * scale];
}
export function normalizeDirection(direction: MiningPosition): MiningPosition | null {
  if (direction.length !== 3 || ![direction[0], direction[1], direction[2]].every(Number.isFinite))
    return null;
  const length = Math.hypot(...direction);
  return length > 0.00001 && Number.isFinite(length)
    ? [direction[0] / length, direction[1] / length, direction[2] / length]
    : null;
}
export function miningAuthority(world: MiningWorld): TerrainAuthority {
  if (world.authority) {
    if (!sameTerrainIdentity(world.spec, world.authority.identity))
      throw Error("Mining terrain identity mismatch");
    return world.authority;
  }
  if (isRawTerrainIdentity(world.spec)) return createRawTerrainAuthority(world.spec);
  throw Error("Composed mining requires exact bound terrain authority");
}
/** Local ephemeral chunk cache, bounded by the current command's queried cells. */
export function voxelReader(
  world: MiningWorld,
  access: MiningAccess,
): (cell: CellCoord) => VoxelRead {
  const materials = new Map<string, Uint8Array>();
  const authority = miningAuthority(world);
  return (cell) => {
    if (!isCellCoord(cell)) return "outside";
    const { chunk, index } = splitCell(cell),
      key = chunkKey(chunk);
    if (access.readyRevisions[key] !== world.journal.revision) return "unready";
    if (access.blockedCell?.(cell)) return "outside";
    let data = materials.get(key);
    if (!data) {
      data = authority.generateChunk(chunk, world.journal).materials;
      materials.set(key, data);
    }
    return data[index] as TerrainMaterial;
  };
}
function pointBoxDistanceSquared(p: MiningPosition, cell: CellCoord): number {
  let value = 0;
  for (let axis = 0; axis < 3; axis++) {
    const delta = Math.max(cell[axis] - p[axis], p[axis] - cell[axis] - 1, 0);
    value += delta * delta;
  }
  return value;
}
/** Exact minimum segment-to-unit-box squared distance. The distance function is
 * quadratic between axis boundary crossings; evaluate endpoints and stationary
 * points on each interval. This avoids corner tunnelling or overcutting floor
 * cells merely because a spherical toy moved horizontally. */
function segmentBoxDistanceSquared(a: MiningPosition, b: MiningPosition, cell: CellCoord): number {
  const delta: MiningPosition = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
  const breaks = [0, 1];
  for (let axis = 0; axis < 3; axis++)
    if (delta[axis] !== 0) {
      for (const boundary of [cell[axis], cell[axis] + 1]) {
        const t = (boundary - a[axis]) / delta[axis];
        if (t > 0 && t < 1) breaks.push(t);
      }
    }
  breaks.sort((x, y) => x - y);
  let minimum = Infinity;
  for (let i = 1; i < breaks.length; i++) {
    const low = breaks[i - 1],
      high = breaks[i],
      mid = (low + high) / 2;
    minimum = Math.min(
      minimum,
      pointBoxDistanceSquared(offset(a, delta, low), cell),
      pointBoxDistanceSquared(offset(a, delta, high), cell),
    );
    let numerator = 0,
      denominator = 0;
    for (let axis = 0; axis < 3; axis++) {
      const p = a[axis] + mid * delta[axis];
      const boundary = p < cell[axis] ? cell[axis] : p > cell[axis] + 1 ? cell[axis] + 1 : null;
      if (boundary !== null) {
        numerator += delta[axis] * (a[axis] - boundary);
        denominator += delta[axis] ** 2;
      }
    }
    if (denominator > 0) {
      const t = -numerator / denominator;
      if (t > low && t < high)
        minimum = Math.min(minimum, pointBoxDistanceSquared(offset(a, delta, t), cell));
    }
  }
  return minimum;
}
export function sweptCells(
  from: MiningPosition,
  to: MiningPosition,
  radius: number,
): readonly CellCoord[] {
  if (
    !validPosition(from) ||
    !validPosition(to) ||
    !Number.isFinite(radius) ||
    radius <= 0 ||
    radius > DRILL_BODY_RADIUS ||
    distanceSquared(from, to) > MOVEMENT_STEP ** 2 + 1e-6
  )
    throw new RangeError("Invalid bounded game sweep");
  const lower = from.map((v, axis) => Math.floor(Math.min(v, to[axis]) - radius));
  const upper = from.map((v, axis) => Math.ceil(Math.max(v, to[axis]) + radius) - 1);
  if (upper.reduce((volume, v, axis) => volume * (v - lower[axis] + 1), 1) > MAX_PROBED_CELLS)
    throw new RangeError("Game sweep exceeds probe budget");
  const result: CellCoord[] = [];
  const stationary = distanceSquared(from, to) === 0;
  for (let x = lower[0]; x <= upper[0]; x++)
    for (let y = lower[1]; y <= upper[1]; y++)
      for (let z = lower[2]; z <= upper[2]; z++) {
        const cell: CellCoord = [x, y, z];
        const distance = stationary
          ? pointBoxDistanceSquared(from, cell)
          : segmentBoxDistanceSquared(from, to, cell);
        // Contact is allowed, penetration is not. EPS only compensates FP edge rounding.
        if (distance < radius * radius - 1e-10) result.push(cell);
      }
  return result;
}
export interface Occupancy {
  readonly unready: boolean;
  readonly outside: boolean;
  readonly solids: readonly {
    cell: CellCoord;
    material: Exclude<TerrainMaterial, typeof TerrainMaterial.Air>;
  }[];
}
export function checkOccupancy(
  read: (cell: CellCoord) => VoxelRead,
  cells: readonly CellCoord[],
): Occupancy {
  const solids: {
    cell: CellCoord;
    material: Exclude<TerrainMaterial, typeof TerrainMaterial.Air>;
  }[] = [];
  let unready = false,
    outside = false;
  for (const cell of cells) {
    const value = read(cell);
    if (value === "unready") unready = true;
    else if (value === "outside") outside = true;
    else if (value !== TerrainMaterial.Air) solids.push({ cell, material: value });
  }
  return { unready, outside, solids };
}
export function clear(occupancy: Occupancy): boolean {
  return !occupancy.unready && !occupancy.outside && occupancy.solids.length === 0;
}
export function groundStatus(
  read: (cell: CellCoord) => VoxelRead,
  position: MiningPosition,
  radius: number,
): "supported" | "unsupported" | "unready" {
  const lower = offset(position, [0, -1, 0], MOVEMENT_STEP);
  if (!validPosition(lower)) return "unsupported";
  const occupancy = checkOccupancy(read, sweptCells(position, lower, radius));
  if (occupancy.solids.length > 0) return "supported";
  return occupancy.unready ? "unready" : "unsupported";
}
