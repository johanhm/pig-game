import {
  orchardAppleId,
  orchardApproachZ,
  orchardEnvelope,
  orchardWorld,
} from "../../domain/activities/orchard";
import type { WorldActivityTarget } from "../../domain/activities/world";

/** On the west strip of the already graded north meadow beside Äppelgläntan's
 * owned animal pasture; a runtime-only orchard, not a frozen site addition. */
export function orchardTarget(targets: readonly WorldActivityTarget[]): WorldActivityTarget | null {
  const gate = targets.find((t) => t.id === "toy-gate");
  if (!gate) return null;
  const dx = gate.approach.x - gate.position.x,
    dz = gate.approach.z - gate.position.z,
    length = Math.hypot(dx, dz);
  if (!length) return null;
  const x = dx / length,
    z = dz / length;
  // Transform legacy-relative positions by the actual seeded site's yaw.
  // Apple trunk at (5.4,-13.35), relative to toy gate (14.5,19.5).
  const position = {
    x: gate.position.x + x * -9.1 - z * -32.85,
    y: gate.position.y,
    z: gate.position.z + z * -9.1 + x * -32.85,
  };
  const yaw = Math.atan2(-x, -z),
    frame = { position, yaw };
  const corners = [orchardEnvelope.minX, orchardEnvelope.maxX].flatMap((a) =>
    [orchardEnvelope.minZ, orchardEnvelope.maxZ].map((b) =>
      orchardWorld(frame, { x: a, y: 0, z: b }),
    ),
  );
  return {
    id: orchardAppleId,
    label: "Äppelgläntans fruktträdgård",
    position,
    yaw,
    approach: orchardWorld(frame, { x: 0, y: 0, z: orchardApproachZ }),
    nodeId: "activity-nav.orchard-apple",
    anchorId: "ow-start",
    radius: 1.0,
    existingProp: false,
    reserved: {
      minX: Math.min(...corners.map((p) => p.x)),
      maxX: Math.max(...corners.map((p) => p.x)),
      minZ: Math.min(...corners.map((p) => p.z)),
      maxZ: Math.max(...corners.map((p) => p.z)),
    },
  };
}
