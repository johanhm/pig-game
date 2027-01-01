import type { Vector3Like } from "../model";
export interface OrchardTargetPose {
  readonly id: string;
  readonly position: Vector3Like;
  readonly yaw?: number;
}

/** Orchard geometry and picking pose share one stable local frame. */
export const orchardAppleId = "orchard-apple" as const;
export const orchardTreeX = [0, 3.2, 6.4] as const;
export const orchardLadderBaseZ = 1.3;
export const orchardLadderTopZ = 0.48;
export const orchardLadderHeight = 2.45;
export const orchardApproachZ = 1.75;
export const orchardPickingHeight = 1.35;
export const orchardAppleFruit = { x: 0.58, y: 3.05, z: 0.2 } as const;
// Ground-level supports retain the original reservation; the mature canopy overhangs above walking height.
export const orchardLowAppleFruit = { x: -0.43, y: 2.08, z: 1.04 } as const;
export const orchardEnvelope = { minX: -1.5, maxX: 7.9, minZ: -1.4, maxZ: 1.42 } as const;
export function orchardWorld(
  target: Pick<OrchardTargetPose, "position" | "yaw">,
  local: Vector3Like,
): Vector3Like {
  const c = Math.cos(target.yaw ?? 0),
    s = Math.sin(target.yaw ?? 0);
  return {
    x: target.position.x + c * local.x + s * local.z,
    y: target.position.y + local.y,
    z: target.position.z - s * local.x + c * local.z,
  };
}
/** Solid tree trunks only; foliage is non-obstructing and old saved overlaps
 * can always step out. No frozen terrain or collider claim is modified. */
export function orchardBlocksStep(
  target: OrchardTargetPose | undefined,
  from: Vector3Like,
  to: Vector3Like,
) {
  if (!target || target.id !== orchardAppleId) return false;
  return orchardTreeX.some((x) => {
    const trunk = orchardWorld(target, { x, y: 0, z: 0 });
    const depth = (p: Vector3Like) =>
      p.y >= trunk.y + 1.9 || p.y < trunk.y - 0.1
        ? 0
        : Math.max(0, 0.5 - Math.hypot(p.x - trunk.x, p.z - trunk.z));
    const a = depth(from),
      b = depth(to);
    return b > 0 && (a === 0 || b > a + 1e-6);
  });
}
