import { workshopId, type WorldActivityTarget } from "../../domain/activities/world";
/** Workshop occupies the existing narrow graded strip between balance scale
 * and cellar. Runtime-only target, does not alter frozen starter-site inputs. */
export function workshopTarget(
  targets: readonly WorldActivityTarget[],
): WorldActivityTarget | null {
  const scale = targets.find((t) => t.id === "balance-scale");
  if (!scale) return null;
  const dx = scale.approach.x - scale.position.x,
    dz = scale.approach.z - scale.position.z,
    length = Math.hypot(dx, dz);
  if (!length) return null;
  const x = dx / length,
    z = dz / length;
  // local +X of the south-facing workshop, 2.3m from balance scale.
  const position = {
    x: scale.position.x + z * 2.3,
    y: scale.position.y,
    z: scale.position.z - x * 2.3,
  };
  const yaw = Math.atan2(x, z);
  const corners = [-0.58, 0.58].flatMap((a) =>
    [-0.78, 0.78].map((b) => ({
      x: position.x + Math.cos(yaw) * a + Math.sin(yaw) * b,
      z: position.z - Math.sin(yaw) * a + Math.cos(yaw) * b,
    })),
  );
  return {
    id: workshopId,
    label: "Snickarboden",
    position,
    approach: { x: position.x + x * 1.65, y: position.y, z: position.z + z * 1.65 },
    yaw,
    nodeId: `activity-nav.${workshopId}`,
    anchorId: "activity-path.south",
    radius: 0.9,
    reserved: {
      minX: Math.min(...corners.map((p) => p.x)),
      maxX: Math.max(...corners.map((p) => p.x)),
      minZ: Math.min(...corners.map((p) => p.z)),
      maxZ: Math.max(...corners.map((p) => p.z)),
    },
    existingProp: false,
  };
}
