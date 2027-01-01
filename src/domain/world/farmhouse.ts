import type { Vector3Like, WorldBounds } from "../model";
import type { WorldActivityTarget } from "../activities/world";
import type { TerrainReader } from "./terrainCollision";
import { flatTerrainFootprintSupported } from "./facilitySurface";

export type FarmhouseZone = "indoor" | "kitchen";
export interface FarmhouseLayout {
  readonly origin: Vector3Like;
  readonly name?: string;
  readonly yaw: number;
  readonly bounds: WorldBounds;
}
export interface HouseObstacle {
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
}
/** This tiny roof-cutaway cottage replaces the original drawer station inside
 * its existing 3.2 m graded reservation; no new world-plan footprint. */
export const farmhouseObstacles: readonly HouseObstacle[] = [
  { x: 0, z: -1.42, width: 3, depth: 0.13, height: 2.45 },
  { x: -1.43, z: 0, width: 0.13, depth: 2.86, height: 1.05 },
  { x: 1.43, z: 0, width: 0.13, depth: 2.86, height: 1.05 },
  { x: -1.04, z: 1.42, width: 0.81, depth: 0.13, height: 1.05 },
  { x: 1.04, z: 1.42, width: 0.81, depth: 0.13, height: 1.05 },
  // Kitchen cabinet, left lounge bench and small side table; central route clear.
  { x: 0, z: -1.05, width: 2.52, depth: 0.52, height: 0.9 },
  { x: -1.08, z: 0.47, width: 0.42, depth: 1.05, height: 0.72 },
  { x: 1.08, z: 0.6, width: 0.39, depth: 0.47, height: 0.62 },
];
export function farmhouseLocal(layout: FarmhouseLayout, p: Vector3Like): Vector3Like {
  const x = p.x - layout.origin.x,
    z = p.z - layout.origin.z;
  const c = Math.cos(layout.yaw),
    s = Math.sin(layout.yaw);
  return { x: x * c - z * s, y: p.y - layout.origin.y, z: x * s + z * c };
}
export function farmhouseWorld(layout: FarmhouseLayout, p: Vector3Like): Vector3Like {
  const c = Math.cos(layout.yaw),
    s = Math.sin(layout.yaw);
  return {
    x: layout.origin.x + p.x * c + p.z * s,
    y: layout.origin.y + p.y,
    z: layout.origin.z - p.x * s + p.z * c,
  };
}
export function farmhouseForTarget(
  target: WorldActivityTarget | undefined,
  name?: string,
): FarmhouseLayout | undefined {
  if (target?.id !== "squeaky-drawer" || !target.reserved) return undefined;
  const yaw =
    target.yaw ??
    Math.atan2(target.approach.x - target.position.x, target.approach.z - target.position.z);
  const layout = {
    origin: target.position,
    yaw,
    bounds: target.reserved,
    ...(name ? { name } : {}),
  };
  // Every corner belongs to the existing protected pad after canonical rotation.
  if (
    ![-1.5, 1.5].every((x) =>
      [-1.5, 1.5].every((z) => {
        const p = farmhouseWorld(layout, { x, y: 0, z });
        return (
          p.x >= layout.bounds.minX - 1e-6 &&
          p.x <= layout.bounds.maxX + 1e-6 &&
          p.z >= layout.bounds.minZ - 1e-6 &&
          p.z <= layout.bounds.maxZ + 1e-6
        );
      }),
    )
  )
    return undefined;
  return layout;
}
export function farmhouseReady(
  layout: FarmhouseLayout | undefined,
  read: TerrainReader | null | undefined,
) {
  return (
    !!layout && !!read && flatTerrainFootprintSupported(read, layout.bounds, layout.origin.y, 3)
  );
}
/** Only the walkable enclosed floor counts; eaves/outside threshold do not. */
export function farmhouseZone(
  layout: FarmhouseLayout | undefined,
  p: Vector3Like,
  vehicleOccupied = false,
): FarmhouseZone | undefined {
  if (!layout || vehicleOccupied || ![p.x, p.y, p.z].every(Number.isFinite)) return undefined;
  const l = farmhouseLocal(layout, p);
  if (l.y < -0.12 || l.y > 1.3 || Math.abs(l.x) > 1.3 || l.z < -1.3 || l.z > 1.25) return undefined;
  return l.z < 0.08 ? "kitchen" : "indoor";
}
function penetration(o: HouseObstacle, p: Vector3Like) {
  const radius = 0.28;
  if (p.y >= o.height || p.y < -0.1) return 0;
  return Math.max(
    0,
    Math.min(
      o.width / 2 + radius - Math.abs(p.x - o.x),
      o.depth / 2 + radius - Math.abs(p.z - o.z),
    ),
  );
}
/** Continuous player movement is bounded by the actual wall/furniture geometry.
 * Existing save overlap is allowed to escape, never traps the character. */
export function farmhouseBlocksStep(
  layout: FarmhouseLayout | undefined,
  from: Vector3Like,
  to: Vector3Like,
) {
  if (!layout) return false;
  const a = farmhouseLocal(layout, from),
    b = farmhouseLocal(layout, to);
  return farmhouseObstacles.some((o) => {
    const before = penetration(o, a),
      after = penetration(o, b);
    return after > 0 && (before === 0 || after > before + 1e-6);
  });
}
