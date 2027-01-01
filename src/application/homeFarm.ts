import type { Vector3Like } from "../domain/model";
import type { MapPublicSite } from "../domain/world/mapDiscovery";
import type { GeneratedPlannedWorld } from "./plannedOpenWorldView";
import { orchardTarget } from "../content/activities/orchardLocation";
import { boundsContains, boundsOverlap } from "../domain/world/spatial";
import { plannedSite, relocateAuthoredBounds } from "./plannedWorldFacilities";
import {
  homeFarmName,
  homeFarmMapId,
  homeFarmBounds,
  homePastureName,
  homePastureMapId,
  homePastureHabitat,
} from "../content/world/homeFarm";
export { homeFarmName, homeFarmMapId, homePastureName, homePastureMapId };
export const homeOrchardMapId = "map.site.apple-orchard";
export const homeOrchardName = "Äppelgläntans fruktträdgård";
function availableOrchard(world: GeneratedPlannedWorld) {
  const target = orchardTarget(world.activities.targets);
  return target?.reserved &&
    !world.view.reservedBounds.some((b) => boundsOverlap(b, target.reserved!)) &&
    !world.view.placementReservedBounds.some((b) => boundsOverlap(b, target.reserved!))
    ? target
    : null;
}
/** Separate named map locations within the hub; the other farms retain their
 * identities and story locations. Home and pasture are known to the player. */
export function homeFarmMapSites(world: GeneratedPlannedWorld): MapPublicSite[] {
  const house = world.activities.targets.find((target) => target.id === "squeaky-drawer");
  const orchard = availableOrchard(world);
  const hub = plannedSite(world.sitePlan, "hub");
  const pasture = relocateAuthoredBounds(hub, homePastureHabitat.bounds);
  // Domestic shelters are aligned to world coordinates, so the existing
  // paddock's open gate always faces +Z, even in a rotated starter site.
  const pastureEntry = {
    x: (pasture.minX + pasture.maxX) / 2,
    y: hub.record.position[1],
    z: pasture.maxZ - 1.0,
  };
  return [
    ...(house
      ? [
          {
            id: homeFarmMapId,
            label: homeFarmName,
            kind: "farm" as const,
            position: house.approach,
          },
        ]
      : []),
    { id: homePastureMapId, label: homePastureName, kind: "farm", position: pastureEntry },
    ...(orchard
      ? [
          {
            id: homeOrchardMapId,
            label: homeOrchardName,
            kind: "farm" as const,
            position: orchard.approach,
          },
        ]
      : []),
  ];
}
export function homeFarmLocationName(world: GeneratedPlannedWorld, p: Vector3Like): string | null {
  const hub = plannedSite(world.sitePlan, "hub");
  if (Math.abs(p.y - hub.record.position[1]) > 1.5) return null;
  if (boundsContains(relocateAuthoredBounds(hub, homeFarmBounds), p)) return homeFarmName;
  if (boundsContains(relocateAuthoredBounds(hub, homePastureHabitat.bounds), p))
    return homePastureName;
  const orchard = availableOrchard(world);
  if (
    orchard?.reserved &&
    (boundsContains(orchard.reserved, p) ||
      Math.hypot(p.x - orchard.approach.x, p.z - orchard.approach.z) < 1)
  )
    return homeOrchardName;
  return null;
}
