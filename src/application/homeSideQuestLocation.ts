import type { Vector3Like } from "../domain/model";
import type { TerrainReader } from "../domain/world/terrainCollision";
import type { HomeQuestContext } from "../domain/activities/sideQuestHub";
import { readyStandingSurface } from "../domain/world/facilitySurface";
import { farmhouseForTarget, farmhouseReady, farmhouseZone } from "../domain/world/farmhouse";
import { homeFarmLocationName, homeFarmMapSites } from "./homeFarm";
import type { GeneratedPlannedWorld } from "./plannedOpenWorldView";

/** A volunteer quest can be opened only on actual, currently supported ground.
 * No generated hidden marker, relocation or story unlocking is introduced. */
export function homeSideQuestContext(
  world: GeneratedPlannedWorld | null | undefined,
  position: Vector3Like,
  read: TerrainReader | null | undefined,
): HomeQuestContext | null {
  if (!world || !read || !readyStandingSurface(read, position)) return null;
  const near = (p: Vector3Like, radius: number) =>
    Math.abs(p.y - position.y) < 0.7 && Math.hypot(p.x - position.x, p.z - position.z) <= radius;
  const orchard = homeFarmMapSites(world).find((site) => site.id === "map.site.apple-orchard");
  const atOrchard = !!orchard && near(orchard.position, 4.25);
  if (homeFarmLocationName(world, position) || atOrchard) {
    const house = farmhouseForTarget(
      world.activities.targets.find((t) => t.id === "squeaky-drawer"),
    );
    return {
      here: "home",
      atKitchen: farmhouseReady(house, read) && farmhouseZone(house, position) === "kitchen",
      atOrchard,
    };
  }
  if (
    world.scene.navigationNodes.some(
      (n) =>
        [
          "tulip-mid",
          "tulip-left",
          "tulip-right",
          "tulip-lower-left",
          "tulip-lower-right",
        ].includes(n.id) && near(n.position, 3.2),
    )
  )
    return { here: "tulip", atKitchen: false, atOrchard: false };
  return null;
}
