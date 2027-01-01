import { TerrainMaterial, isCellCoord, type CellCoord } from "../terrain";
import type { Vector3Like, WorldBounds } from "../model";
import type { TerrainReader } from "./terrainCollision";
import { avatarStandStatus } from "./terrainCollision";

/** Measured from the original Volvo model (including bumpers and mirrors).
 * These are game dimensions, not a physical vehicle engineering model. */
export const VOLVO_HALF_WIDTH = 1.6,
  VOLVO_HALF_LENGTH = 2.75,
  VOLVO_CLEARANCE_HEIGHT = 1.9;
const WHEEL_BASE = 3.34,
  WHEEL_TRACK = 2.36;
export interface VolvoGroundPose {
  readonly position: Vector3Like;
  readonly yaw: number;
  readonly pitch: number;
  readonly roll: number;
}
export interface VolvoGroundObstacle {
  readonly bounds: WorldBounds;
  readonly groundY: number;
}
const transform = (pose: { position: Vector3Like; yaw: number }, x: number, z: number) => ({
  x: pose.position.x + Math.cos(pose.yaw) * x + Math.sin(pose.yaw) * z,
  z: pose.position.z - Math.sin(pose.yaw) * x + Math.cos(pose.yaw) * z,
});
function surface(read: TerrainReader, x: number, z: number, referenceY: number): number | null {
  const cx = Math.floor(x),
    cz = Math.floor(z);
  for (let y = Math.floor(referenceY + 1.5); y >= Math.ceil(referenceY - 1.5); y--) {
    const floor = [cx, y - 1, cz],
      ceiling = [cx, y + 1, cz];
    if (!isCellCoord(floor) || !isCellCoord(ceiling)) return null;
    const a = read(floor),
      b = read([cx, y, cz]),
      c = read(ceiling);
    if (typeof a !== "number" || typeof b !== "number" || typeof c !== "number") return null;
    if (a !== TerrainMaterial.Air && b === TerrainMaterial.Air && c === TerrainMaterial.Air)
      return y;
  }
  return null;
}
function cellIntersectsVehicle(
  cx: number,
  cz: number,
  pose: { position: Vector3Like; yaw: number },
  footprintScale: number,
) {
  const x = cx + 0.5 - pose.position.x,
    z = cz + 0.5 - pose.position.z,
    c = Math.cos(pose.yaw),
    s = Math.sin(pose.yaw),
    r = 0.5 * (Math.abs(c) + Math.abs(s));
  return (
    Math.abs(x * c - z * s) <= VOLVO_HALF_WIDTH * footprintScale + r &&
    Math.abs(x * s + z * c) <= VOLVO_HALF_LENGTH * footprintScale + r &&
    Math.abs(x) <=
      (VOLVO_HALF_WIDTH * Math.abs(c) + VOLVO_HALF_LENGTH * Math.abs(s)) * footprintScale + 0.5 &&
    Math.abs(z) <=
      (VOLVO_HALF_WIDTH * Math.abs(s) + VOLVO_HALF_LENGTH * Math.abs(c)) * footprintScale + 0.5
  );
}
/** Conservative full chassis sweep. Unknown columns, excavated gaps deeper
 * than one metre, overhangs, steep steps and registered obstacles all refuse.
 * One-voxel grades are arcade steps with a bounded pitch/roll from actual
 * support across the entire front/rear footprint, never arbitrary Y=0. */
export function solveVolvoGround(
  read: TerrainReader,
  pose: { position: Vector3Like; yaw: number },
  referenceY: number,
  obstacles: readonly VolvoGroundObstacle[] = [],
  blockedCell?: (cell: CellCoord) => boolean,
  clearanceHeight = VOLVO_CLEARANCE_HEIGHT,
  footprintScale = 1,
): VolvoGroundPose | null {
  if (
    ![pose.position.x, pose.position.y, pose.position.z, pose.yaw, referenceY].every(
      Number.isFinite,
    )
  )
    return null;
  if (!Number.isFinite(footprintScale) || footprintScale < 0.4 || footprintScale > 1) return null;
  const c = Math.cos(pose.yaw),
    s = Math.sin(pose.yaw),
    halfX = (VOLVO_HALF_WIDTH * Math.abs(c) + VOLVO_HALF_LENGTH * Math.abs(s)) * footprintScale,
    halfZ = (VOLVO_HALF_WIDTH * Math.abs(s) + VOLVO_HALF_LENGTH * Math.abs(c)) * footprintScale;
  const points: { x: number; z: number; y: number }[] = [];
  for (let x = Math.floor(pose.position.x - halfX); x <= Math.floor(pose.position.x + halfX); x++)
    for (
      let z = Math.floor(pose.position.z - halfZ);
      z <= Math.floor(pose.position.z + halfZ);
      z++
    ) {
      if (!cellIntersectsVehicle(x, z, pose, footprintScale)) continue;
      const y = surface(read, x + 0.5, z + 0.5, referenceY);
      if (y === null) return null;
      if (
        obstacles.some(
          (o) =>
            Math.abs(o.groundY - y) < 2 &&
            x + 1 > o.bounds.minX &&
            x < o.bounds.maxX &&
            z + 1 > o.bounds.minZ &&
            z < o.bounds.maxZ,
        )
      )
        return null;
      const dx = x + 0.5 - pose.position.x,
        dz = z + 0.5 - pose.position.z;
      points.push({ x: dx * c - dz * s, z: dx * s + dz * c, y });
    }
  if (!points.length) return null;
  const low = Math.min(...points.map((p) => p.y)),
    high = Math.max(...points.map((p) => p.y));
  if (high - low > 1) return null;
  const front = Math.max(...points.filter((p) => p.z >= 0).map((p) => p.y)),
    rear = Math.max(...points.filter((p) => p.z < 0).map((p) => p.y)),
    left = Math.max(...points.filter((p) => p.x < 0).map((p) => p.y)),
    right = Math.max(...points.filter((p) => p.x >= 0).map((p) => p.y));
  const pitch = -Math.atan2(front - rear, WHEEL_BASE * footprintScale) || 0,
    roll = Math.atan2(right - left, WHEEL_TRACK * footprintScale);
  if (![pitch, roll].every(Number.isFinite) || Math.abs(roll) > 0.44 || Math.abs(pitch) > 0.34)
    return null;
  let y = (front + rear) / 2;
  // Raise the center only to clear an actual supported step under the hull.
  // No cliff bridging: every sampling column is positively supported and its
  // surface range has already passed the one-voxel bound.
  y = Math.max(y, ...points.map((p) => p.y - Math.tan(-pitch) * p.z - Math.tan(roll) * p.x - 0.22));
  if (Math.abs(y - referenceY) > 1.1 || y > high + 0.45) return null;
  // Check conservative cabin/headroom at every footprint against real voxels.
  for (const p of points) {
    const actual = transform(pose, p.x, p.z);
    const roof = Math.ceil(y + Math.tan(-pitch) * p.z + Math.tan(roll) * p.x + clearanceHeight);
    const x = Math.floor(actual.x),
      z = Math.floor(actual.z);
    for (let h = p.y; h < roof; h++) {
      if (read([x, h, z]) !== TerrainMaterial.Air || blockedCell?.([x, h, z])) return null;
    }
  }
  return { position: { ...pose.position, y }, yaw: pose.yaw, pitch, roll };
}
/** Test the entire movement/steering arc, not just its end, in bounded substeps. */
export function sweepVolvoGround(
  read: TerrainReader,
  from: VolvoGroundPose,
  to: { position: Vector3Like; yaw: number },
  obstacles: readonly VolvoGroundObstacle[] = [],
  blockedCell?: (cell: CellCoord) => boolean,
  clearanceHeight = VOLVO_CLEARANCE_HEIGHT,
  footprintScale = 1,
): VolvoGroundPose | null {
  const dx = to.position.x - from.position.x,
    dz = to.position.z - from.position.z,
    dyaw = Math.atan2(Math.sin(to.yaw - from.yaw), Math.cos(to.yaw - from.yaw));
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.3), Math.ceil(Math.abs(dyaw) / 0.12));
  if (steps > 16 || !Number.isFinite(steps)) return null;
  let result = from;
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const accepted = solveVolvoGround(
      read,
      {
        position: {
          x: from.position.x + dx * t,
          y: result.position.y,
          z: from.position.z + dz * t,
        },
        yaw: from.yaw + dyaw * t,
      },
      result.position.y,
      obstacles,
      blockedCell,
      clearanceHeight,
      footprintScale,
    );
    if (!accepted) return null;
    result = accepted;
  }
  return result;
}
/** Exit only at a real nearby safe standing surface, never into tire/rock/air. */
export function findVolvoExit(
  read: TerrainReader,
  pose: VolvoGroundPose,
  offset: Vector3Like,
  blockedCell?: (cell: CellCoord) => boolean,
  footprintScale = 1,
): Vector3Like | null {
  const side =
    Math.sign(offset.x || -1) *
    Math.max(Math.abs(offset.x), VOLVO_HALF_WIDTH * footprintScale + 0.42);
  // Raw terrain determines support. Nonterrain volumes determine clearance,
  // including the very car being exited; never mistake its roof for ground.
  const clearanceRead: TerrainReader = (cell) => {
    const raw = read(cell);
    return raw === TerrainMaterial.Air && blockedCell?.(cell) ? TerrainMaterial.Stone : raw;
  };
  const candidates: [number, number][] = [];
  for (const extra of [0, 0.25, 0.5, 0.75, 1]) {
    const distance = Math.sign(side) * (Math.abs(side) + extra);
    candidates.push([distance, offset.z], [-distance, offset.z]);
  }
  candidates.push(
    [0, VOLVO_HALF_LENGTH * footprintScale + 0.55],
    [0, -VOLVO_HALF_LENGTH * footprintScale - 0.55],
  );
  for (const p of candidates) {
    const v = transform(pose, p[0], p[1]),
      y = surface(read, v.x, v.z, pose.position.y);
    if (
      y !== null &&
      avatarStandStatus(read, [v.x, y, v.z]) === "safe" &&
      avatarStandStatus(clearanceRead, [v.x, y, v.z]) === "safe"
    )
      return { x: v.x, y, z: v.z };
  }
  return null;
}
