import { cellarId, kitchenId } from "../../domain/activities/pantry";
import type { WorldActivityTarget } from "../../domain/activities/world";
import { farmhouseForTarget, farmhouseWorld } from "../../domain/world/farmhouse";
import { activityText } from "./index";
/** Reuse the frozen village grade pad; no new world-plan or save identity. */
export function preserveTargets(targets: readonly WorldActivityTarget[]): WorldActivityTarget[] {
  const result: WorldActivityTarget[] = [];
  const drawer = targets.find((t) => t.id === "squeaky-drawer");
  const house = farmhouseForTarget(drawer);
  if (house && drawer)
    result.push({
      id: kitchenId,
      label: activityText[kitchenId].title,
      position: farmhouseWorld(house, { x: 0, y: 0, z: -0.8 }),
      approach: farmhouseWorld(house, { x: 0, y: 0, z: -0.16 }),
      yaw: house.yaw,
      nodeId: `activity-nav.${kitchenId}`,
      anchorId: drawer.nodeId,
      radius: 0.75,
      reserved: null,
      existingProp: true,
    });
  const gate = targets.find((t) => t.id === "toy-gate");
  if (gate) {
    const dx = gate.approach.x - gate.position.x,
      dz = gate.approach.z - gate.position.z,
      length = Math.hypot(dx, dz);
    if (length > 0) {
      const x = dx / length,
        z = dz / length,
        position = { x: gate.position.x + x * 5, y: gate.position.y, z: gate.position.z + z * 5 };
      result.push({
        id: cellarId,
        label: activityText[cellarId].title,
        position,
        approach: { x: position.x - x * 1.65, y: position.y, z: position.z - z * 1.65 },
        yaw: Math.atan2(-x, -z),
        nodeId: `activity-nav.${cellarId}`,
        anchorId: "activity-path.south",
        radius: 0.95,
        reserved: null,
        existingProp: false,
      });
    }
  }
  return result;
}
