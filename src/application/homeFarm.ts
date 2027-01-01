import type { Vector3Like } from "../domain/model";
import type { MapPublicSite } from "../domain/world/mapDiscovery";
import type { GeneratedPlannedWorld } from "./plannedOpenWorldView";
import { boundsContains } from "../domain/world/spatial";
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
/** Separate named map locations within the hub; the other farms retain their
 * identities and story locations. Home and pasture are known to the player. */
export function homeFarmMapSites(world: GeneratedPlannedWorld): MapPublicSite[] {
  const house = world.activities.targets.find((target) => target.id === "squeaky-drawer");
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
  ];
}
export function homeFarmLocationName(world: GeneratedPlannedWorld, p: Vector3Like): string | null {
  const hub = plannedSite(world.sitePlan, "hub");
  if (Math.abs(p.y - hub.record.position[1]) > 1.5) return null;
  if (boundsContains(relocateAuthoredBounds(hub, homeFarmBounds), p)) return homeFarmName;
  if (boundsContains(relocateAuthoredBounds(hub, homePastureHabitat.bounds), p))
    return homePastureName;
  return null;
}
