import type { Season } from "../../domain/season";
import type { WorldActivityTarget } from "../../domain/activities/world";
import { gardenId } from "../../domain/activities/garden";
import { gardenText } from "./index";
export function gardenTarget(
  targets: readonly WorldActivityTarget[],
  season: Season,
): WorldActivityTarget | null {
  const gate = targets.find((t) => t.id === "toy-gate");
  if (!gate) return null;
  // Transform using the existing site-aligned station's authored approach, so
  // the garden always remains in the same frozen east-village grade pad.
  const dx = gate.approach.x - gate.position.x,
    dz = gate.approach.z - gate.position.z;
  const length = Math.hypot(dx, dz);
  if (!length) return null;
  const x = dx / length,
    z = dz / length;
  const position = {
    x: gate.position.x - x * 1.75,
    y: gate.position.y,
    z: gate.position.z - z * 1.75,
  };
  const approach = { x: position.x + z * 1.35, y: position.y, z: position.z - x * 1.35 };
  return {
    id: gardenId,
    label: gardenText[season].title,
    position,
    approach,
    yaw: Math.atan2(x, z),
    nodeId: "activity-nav.seasonal-garden",
    anchorId: "activity-path.middle",
    radius: 1.15,
    reserved: null,
  };
}
