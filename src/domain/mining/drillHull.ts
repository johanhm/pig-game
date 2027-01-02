import type { CellCoord } from "../terrain";
import {
  checkOccupancy,
  DRILL_BODY_RADIUS,
  MOVEMENT_STEP,
  normalizeDirection,
  offset,
  sweptCells,
  validPosition,
  type VoxelRead,
} from "./occupancy";
import type { MiningPosition } from "./types";

/** Shared nominal toy-art/game envelope. Bounds are measured original model
 * geometry, including the small chassis animation, not real engineering. */
export const DRILL_MODEL_SCALE = 0.6;
export const DRILL_MODEL_CENTER = [0, 2.043, 1.12] as const;
/** Horizontal contact height; original tracks are within 0.04 nominal m of
 * ground. 1.25 includes the declared 2.043 centre and ±0.025 art animation
 * margin scaled by 0.6, even using the conservative manifest minimum Y=0. */
export const DRILL_SUPPORT_HEIGHT = 1.25;
export const DRILL_FORWARD_HALF = 2.22;
const EPS = 1e-9;

function pitch(heading: MiningPosition): number {
  const d = normalizeDirection(heading);
  if (!d) throw new RangeError("Invalid game toy orientation.");
  return Math.atan2(d[1], Math.hypot(d[0], d[2]));
}
function halfHeight(theta: number): number {
  return DRILL_SUPPORT_HEIGHT * Math.cos(theta) + DRILL_FORWARD_HALF * Math.abs(Math.sin(theta));
}
export function drillHalfHeight(heading: MiningPosition): number {
  return halfHeight(pitch(heading));
}
/** The accepted visual pose uses yaw then pitch without roll. All intermediate
 * pitch angles on the direct arc are enclosed. Yaw has no vertical projection.
 * A bounding sphere remains the conservative radial limit. */
export function drillArcHalfHeight(fromHeading: MiningPosition, toHeading: MiningPosition): number {
  const a = pitch(fromHeading),
    b = pitch(toHeading);
  const lo = Math.min(a, b),
    hi = Math.max(a, b);
  const critical = Math.atan2(DRILL_FORWARD_HALF, DRILL_SUPPORT_HEIGHT);
  let extent = Math.max(halfHeight(a), halfHeight(b));
  for (const theta of [-critical, critical, 0])
    if (theta >= lo && theta <= hi) extent = Math.max(extent, halfHeight(theta));
  return Math.min(DRILL_BODY_RADIUS, extent);
}
/** Conservative intersection of the exact swept radius-3 radial envelope and
 * the swept vertical slab encompassing the original art at the accepted
 * orientation arc. Floor contact is allowed, penetration is not. Any actual
 * visual point lies inside both envelopes at every bounded motion instant. */
export function drillSweptCells(
  from: MiningPosition,
  to: MiningPosition,
  fromHeading: MiningPosition,
  toHeading: MiningPosition = fromHeading,
): readonly CellCoord[] {
  const extent = drillArcHalfHeight(fromHeading, toHeading);
  const bottom = Math.min(from[1], to[1]) - extent,
    top = Math.max(from[1], to[1]) + extent;
  return sweptCells(from, to, DRILL_BODY_RADIUS).filter(
    (cell) => cell[1] + 1 > bottom + EPS && cell[1] < top - EPS,
  );
}
export function drillGroundStatus(
  read: (cell: CellCoord) => VoxelRead,
  position: MiningPosition,
  heading: MiningPosition,
): "supported" | "unsupported" | "unready" {
  const below = offset(position, [0, -1, 0], MOVEMENT_STEP);
  if (!validPosition(below)) return "unsupported";
  const occupancy = checkOccupancy(read, drillSweptCells(position, below, heading));
  if (occupancy.unready) return "unready";
  return occupancy.solids.length ? "supported" : "unsupported";
}
/** When a falling grounded toy lands, approach actual terrain contact within
 * the one-tick lower sweep, never teleport into a solid or unknown voxel. */
export function settleDrillOnGround(
  read: (cell: CellCoord) => VoxelRead,
  position: MiningPosition,
  heading: MiningPosition,
): MiningPosition | null {
  let lo = 0,
    hi = MOVEMENT_STEP;
  for (let i = 0; i < 12; i++) {
    const next = (lo + hi) / 2,
      target = offset(position, [0, -1, 0], next);
    if (!validPosition(target)) {
      hi = next;
      continue;
    }
    const occupancy = checkOccupancy(read, drillSweptCells(position, target, heading));
    if (occupancy.unready) return null;
    if (occupancy.solids.length || occupancy.outside) hi = next;
    else lo = next;
  }
  return offset(position, [0, -1, 0], lo);
}

/** Crawl over an ordinary voxel step like a ground vehicle. Check each local
 * vertical and horizontal sweep independently; only accept a supported pose,
 * never an airborne shortcut, a building collider, or unknown terrain. */
export function stepDrillOverBump(
  read: (cell: CellCoord) => VoxelRead,
  from: MiningPosition,
  to: MiningPosition,
  heading: MiningPosition,
  direction: MiningPosition,
): { status: "moved"; position: MiningPosition } | { status: "blocked" | "waiting-chunks" } {
  let raised = from;
  for (let height = MOVEMENT_STEP; height <= 1; height += MOVEMENT_STEP) {
    const next = offset(from, [0, 1, 0], height);
    if (!validPosition(next)) break;
    const lift = checkOccupancy(read, drillSweptCells(raised, next, heading));
    if (lift.unready) return { status: "waiting-chunks" };
    if (lift.outside || lift.solids.length) break;
    raised = next;
    const target = offset(to, [0, 1, 0], height);
    if (!validPosition(target)) break;
    const across = checkOccupancy(read, drillSweptCells(raised, target, heading, direction));
    if (across.unready) return { status: "waiting-chunks" };
    if (across.outside) break;
    if (across.solids.length) continue;
    const support = drillGroundStatus(read, target, direction);
    if (support === "unready") return { status: "waiting-chunks" };
    if (support === "supported") return { status: "moved", position: target };
  }
  return { status: "blocked" };
}
