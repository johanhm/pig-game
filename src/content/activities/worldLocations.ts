import type { ActivityId } from "../../domain/activities";
import type { Vector3Like, WorldBounds } from "../../domain/model";
import {
  giantPlaygroundId,
  playgroundToWorld,
  type WorldActivityTarget,
  type WorldPlayground,
} from "../../domain/activities/world";
import { starterPlayground } from "../playground/starterPlayground";
import { activityText } from "./index";
const at = (x: number, z: number): Vector3Like => ({ x, y: 0, z });
export const villagePlayground: WorldPlayground = {
  origin: at(-13, -13),
  yaw: Math.PI / 2,
  definition: starterPlayground,
  bounds: { minX: -22.15, maxX: -3.85, minZ: -22.15, maxZ: -3.85 },
};
export const activityWalkway = [
  { id: "activity-path.playground-road", position: at(0, -13), anchorId: "ow-grid-0-0" },
  { id: "activity-path.north", position: at(17, 10.8), anchorId: "hub.east-walkway" },
  { id: "activity-path.middle", position: at(17, 15.2), anchorId: "activity-path.north" },
  { id: "activity-path.south", position: at(17, 19.5), anchorId: "activity-path.middle" },
] as const;
function station(
  id: ActivityId,
  x: number,
  z: number,
  ax: number,
  az: number,
  anchorId: string,
  existingProp = false,
): WorldActivityTarget {
  return {
    id,
    label: activityText[id].title,
    position: at(x, z),
    approach: at(ax, az),
    nodeId: `activity-nav.${id}`,
    anchorId,
    radius: 1.05,
    reserved: existingProp ? null : { minX: x - 1.6, maxX: x + 1.6, minZ: z - 1.6, maxZ: z + 1.6 },
    existingProp,
  };
}
/** Explicit placements in the existing village clearing. None occupy detective evidence, road lanes or farm interiors. */
export const villageActivityTargets: readonly WorldActivityTarget[] = [
  {
    id: giantPlaygroundId,
    label: "Leksaksrally",
    position: playgroundToWorld(villagePlayground, [0, 9]),
    approach: playgroundToWorld(villagePlayground, starterPlayground.entry),
    nodeId: "activity-nav.giant-collection-ball",
    anchorId: "activity-path.playground-road",
    radius: 1.6,
    reserved: { minX: -23.5, maxX: -2.5, minZ: -23.5, maxZ: -2.5 },
  },
  station("rest", 8.6, 10.8, 7.3, 10.8, "hub.walkway", true),
  station("fika", 14.5, 11, 15.9, 11, "activity-path.north"),
  station("squeaky-drawer", 19.5, 11, 18.1, 11, "activity-path.north"),
  station("toy-ball-target", 14.5, 15.2, 15.9, 15.2, "activity-path.middle"),
  station("balance-scale", 19.5, 15.2, 18.1, 15.2, "activity-path.middle"),
  station("toy-gate", 14.5, 19.5, 15.9, 19.5, "activity-path.south"),
];

/** Inject before procedural farm/vegetation selection; composeActivityWorld deduplicates these. */
export const activityReservations: readonly WorldBounds[] = villageActivityTargets.flatMap(
  (target) => (target.reserved ? [target.reserved] : []),
);
