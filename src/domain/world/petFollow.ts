import type { Vector3Like } from "../model";
import type { PetSpecies } from "../petCompanion";
import { TerrainMaterial, type CellCoord } from "../terrain";
import type { TerrainReader } from "./terrainCollision";

export interface PetFollowPose {
  readonly position: Vector3Like;
  readonly yaw: number;
  readonly walking: boolean;
}
export interface PetGroundQuery {
  /** Returns a positively supported, clear standing surface; unavailable is null. */
  ground(x: number, z: number, referenceY: number): number | null;
  canStep?(from: Vector3Like, to: Vector3Like): boolean;
}
const distance = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.z - b.z);
export const petRadius = (species: PetSpecies) => (species === "dog" ? 0.43 : 0.31);

/** Test every occupied horizontal voxel and both necessary body heights. Unknown
 * terrain is not walkable, so a pet never crosses unloaded ground or a dug hole. */
export function petTerrainGround(
  read: TerrainReader,
  blocked: (cell: CellCoord) => boolean,
  species: PetSpecies,
  x: number,
  z: number,
  referenceY: number,
): number | null {
  if (![x, z, referenceY].every(Number.isFinite)) return null;
  const r = petRadius(species);
  const offsets = [0, -1, 1];
  for (const offset of offsets) {
    const y = Math.round(referenceY) + offset;
    let clear = true;
    for (let cx = Math.floor(x - r); cx <= Math.floor(x + r); cx++)
      for (let cz = Math.floor(z - r); cz <= Math.floor(z + r); cz++) {
        const floor = read([cx, y - 1, cz]);
        if (typeof floor !== "number" || floor === TerrainMaterial.Air) clear = false;
        for (let h = 0; h < (species === "dog" ? 2 : 1); h++) {
          const cell: CellCoord = [cx, y + h, cz];
          if (read(cell) !== TerrainMaterial.Air || blocked(cell)) clear = false;
        }
      }
    if (clear) return y;
  }
  return null;
}
function anchor(player: Vector3Like, yaw: number, query: PetGroundQuery): Vector3Like | null {
  // Prefer one shoulder behind the player. Alternate sides around furniture,
  // narrow lanes and other animals without creating collision obstacles.
  for (const [side, back] of [
    [1.28, -1.7],
    [-1.28, -1.7],
    [1.75, -1.0],
    [-1.75, -1.0],
    [0, -2.5],
    [1.8, 0],
    [-1.8, 0],
  ]) {
    const x = player.x + Math.cos(yaw) * side + Math.sin(yaw) * back;
    const z = player.z - Math.sin(yaw) * side + Math.cos(yaw) * back;
    const y = query.ground(x, z, player.y);
    if (y === null || Math.abs(y - player.y) > 1.1) continue;
    const point = { x, y, z };
    if (!query.canStep || query.canStep(player, point)) return point;
  }
  return null;
}

/** Ephemeral visual follower only. Walking speed is bounded and candidates are
 * checked every substep. Teleport/recovery can quietly reacquire a safe spot
 * beside the player if the pet has been left far away, never blocking gameplay. */
export function stepPetFollow(
  previous: PetFollowPose | null,
  player: Vector3Like,
  yaw: number,
  dt: number,
  query: PetGroundQuery,
): PetFollowPose | null {
  if (![player.x, player.y, player.z, yaw, dt].every(Number.isFinite)) return previous;
  if (
    !previous ||
    distance(previous.position, player) > 12 ||
    query.ground(previous.position.x, previous.position.z, previous.position.y) === null
  ) {
    const target = anchor(player, yaw, query);
    return target ? { position: target, yaw, walking: false } : null;
  }
  const d = distance(previous.position, player);
  if (d >= 1.25 && d <= 2.65) return { ...previous, walking: false };
  const target = anchor(player, yaw, query);
  if (!target) return { ...previous, walking: false };
  const toward = Math.atan2(target.x - previous.position.x, target.z - previous.position.z);
  const step = Math.min(
    distance(previous.position, target),
    Math.min(5.2, 2.1 + d * 0.55) * Math.max(0, Math.min(dt, 0.06)),
  );
  if (step < 0.015) return { ...previous, walking: false };
  for (const angle of [
    0,
    Math.PI / 6,
    -Math.PI / 6,
    Math.PI / 3,
    -Math.PI / 3,
    Math.PI / 2,
    -Math.PI / 2,
  ]) {
    const heading = toward + angle;
    const x = previous.position.x + Math.sin(heading) * step,
      z = previous.position.z + Math.cos(heading) * step;
    const y = query.ground(x, z, previous.position.y);
    if (y === null || Math.abs(y - previous.position.y) > 1.05) continue;
    const next = { x, y, z };
    if (distance(next, player) < 1.07 && distance(next, player) <= d) continue;
    if (query.canStep && !query.canStep(previous.position, next)) continue;
    return { position: next, yaw: heading, walking: true };
  }
  return { ...previous, walking: false };
}
