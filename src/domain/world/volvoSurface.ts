import { TerrainMaterial, isCellCoord, type CellCoord } from "../terrain";
import type { Vector3Like, WorldBounds } from "../model";
import type { TerrainReader } from "./terrainCollision";
import { avatarStandStatus } from "./terrainCollision";

/** Measured from the original Volvo model (including bumpers and mirrors).
 * These are game dimensions, not a physical vehicle engineering model. */
export const VOLVO_HALF_WIDTH = 1.6,
  VOLVO_HALF_LENGTH = 2.75,
  VOLVO_CLEARANCE_HEIGHT = 1.9;
// Arcade off-road grades are stepped voxels, not a physical suspension rig.
// A full-size chassis may straddle several adjacent one-metre rises, but
// never a single two-metre cliff, unsupported gap, or excessively tilted plane.
const VEHICLE_SURFACE_RANGE = 3,
  MAX_SURFACE_SPREAD = 3,
  MAX_GRADE = 0.8,
  MAX_SIDE_GRADE = 0.64,
  MAX_PLANE_RELIEF = 1.8;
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
/** Find the attached ground surface from the current vertical neighborhood.
 * Do not select the top of a ceiling simply because it is inside a taller
 * search window: start at the expected height and follow the current air/solid
 * column to its adjacent surface. Unknown cells always stop the search. */
function vehicleSurface(read: TerrainReader, x: number, z: number, referenceY: number) {
  const lower = Math.ceil(referenceY - VEHICLE_SURFACE_RANGE),
    upper = Math.floor(referenceY + VEHICLE_SURFACE_RANGE);
  const sample = (atY: number) => {
    const cell: CellCoord = [x, atY, z];
    return isCellCoord(cell) ? read(cell) : "outside";
  };
  let y = Math.floor(referenceY);
  let material = sample(y);
  if (typeof material !== "number") return null;
  if (material === TerrainMaterial.Air) {
    while (y >= lower) {
      material = sample(y - 1);
      if (typeof material !== "number") return null;
      if (material !== TerrainMaterial.Air) return sample(y + 1) === TerrainMaterial.Air ? y : null;
      y--;
    }
  } else {
    while (++y <= upper) {
      material = sample(y);
      if (typeof material !== "number") return null;
      if (material === TerrainMaterial.Air) return sample(y + 1) === TerrainMaterial.Air ? y : null;
    }
  }
  return null;
}
interface GroundPoint {
  readonly x: number;
  readonly z: number;
  readonly y: number;
  readonly cellX: number;
  readonly cellZ: number;
}

/** A bounded suspension plane over every actual supported footprint column.
 * This distinguishes ordinary consecutive steps from the old max-minus-min
 * cliff rule, which refused even two individually traversable stairs. */
function fitVehicleSupport(points: readonly GroundPoint[]) {
  let sx = 0,
    sz = 0,
    sy = 0,
    low = Infinity,
    high = -Infinity;
  for (const p of points) {
    sx += p.x;
    sz += p.z;
    sy += p.y;
    low = Math.min(low, p.y);
    high = Math.max(high, p.y);
  }
  if (high - low > MAX_SURFACE_SPREAD) return null;
  if (high - low > 1) {
    const heights = new Map(points.map((p) => [`${p.cellX},${p.cellZ}`, p.y]));
    for (const p of points) {
      const nextX = heights.get(`${p.cellX + 1},${p.cellZ}`),
        nextZ = heights.get(`${p.cellX},${p.cellZ + 1}`);
      if (
        (nextX !== undefined && Math.abs(nextX - p.y) > 1) ||
        (nextZ !== undefined && Math.abs(nextZ - p.y) > 1)
      )
        return null;
    }
  }
  const mx = sx / points.length,
    mz = sz / points.length,
    my = sy / points.length;
  let xx = 0,
    zz = 0,
    xz = 0,
    xy = 0,
    zy = 0;
  for (const p of points) {
    const x = p.x - mx,
      z = p.z - mz,
      y = p.y - my;
    xx += x * x;
    zz += z * z;
    xz += x * z;
    xy += x * y;
    zy += z * y;
  }
  const determinant = xx * zz - xz * xz;
  if (determinant < 1e-8) return null;
  const gx = (xy * zz - zy * xz) / determinant,
    gz = (zy * xx - xy * xz) / determinant;
  if (Math.hypot(gx, gz) > MAX_GRADE || Math.abs(gx) > MAX_SIDE_GRADE) return null;
  let y = my - gx * mx - gz * mz,
    minResidual = Infinity,
    maxResidual = -Infinity;
  for (const p of points) {
    const residual = p.y - (gx * p.x + gz * p.z);
    minResidual = Math.min(minResidual, residual);
    maxResidual = Math.max(maxResidual, residual);
  }
  // Avoid bridging a sharp ridge or depression with a levitating hull.
  if (maxResidual - minResidual > MAX_PLANE_RELIEF) return null;
  y = Math.max(y, maxResidual - 0.22);
  return { y, pitch: -Math.atan(gz) || 0, roll: Math.atan(gx) || 0, high };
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
/** Conservative full chassis sweep. Unknown columns, abrupt cliffs or deep
 * excavated gaps, overhangs and registered obstacles all refuse. Consecutive
 * individually traversable voxel steps can support a bounded off-road grade. */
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
  const points: GroundPoint[] = [];
  for (let x = Math.floor(pose.position.x - halfX); x <= Math.floor(pose.position.x + halfX); x++)
    for (
      let z = Math.floor(pose.position.z - halfZ);
      z <= Math.floor(pose.position.z + halfZ);
      z++
    ) {
      if (!cellIntersectsVehicle(x, z, pose, footprintScale)) continue;
      const y = vehicleSurface(read, x, z, referenceY);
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
      points.push({ x: dx * c - dz * s, z: dx * s + dz * c, y, cellX: x, cellZ: z });
    }
  if (!points.length) return null;
  const support = fitVehicleSupport(points);
  if (!support) return null;
  const { y, pitch, roll, high } = support;
  if (Math.abs(y - referenceY) > 1.1 || y > high + 0.45) return null;
  // Check conservative cabin/headroom at every footprint against real voxels.
  const forwardGrade = Math.tan(-pitch),
    sideGrade = Math.tan(roll);
  for (const p of points) {
    const roof = Math.ceil(y + forwardGrade * p.z + sideGrade * p.x + clearanceHeight);
    for (let h = p.y; h < roof; h++) {
      const cell: CellCoord = [p.cellX, h, p.cellZ];
      if (!isCellCoord(cell) || read(cell) !== TerrainMaterial.Air || blockedCell?.(cell))
        return null;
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
