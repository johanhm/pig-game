import { farmhouseLocal, farmhouseBedApproach, type FarmhouseLayout } from "./farmhouse";
import type { Vector3Like } from "../model";
/** Bed access point on the right wing of the home. Furniture itself is solid;
 * interact from the clear aisle beside it, never from outside a wall. */
export const bedApproach = farmhouseBedApproach;
export function nearHomeBed(
  layout: FarmhouseLayout | undefined,
  player: Vector3Like,
  occupied: boolean,
): boolean {
  if (!layout || occupied || ![player.x, player.y, player.z].every(Number.isFinite)) return false;
  const p = farmhouseLocal(layout, player);
  return p.y >= -0.1 && p.y < 0.65 && Math.hypot(p.x - bedApproach.x, p.z - bedApproach.z) <= 0.62;
}
