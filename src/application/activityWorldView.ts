import { mushroomId } from "../domain/activities/mushrooms";
import { farmShopTarget } from "../content/activities/shopLocation";
import type { Season } from "../domain/season";
import { preserveTargets } from "../content/activities/preserveLocations";
import { orchardTarget } from "../content/activities/orchardLocation";
import { workshopTarget } from "../content/activities/workshopLocation";
import { gardenTarget } from "../content/activities/gardenLocation";
import type {
  WorldLevelConfig,
  WorldVehiclePose,
  NavigationNode,
  WorldBounds,
} from "../domain/model";
import type { OpenWorldRenderView, WorldFootpath } from "../domain/world/types";
import { addNavigationNode, linkNavigationNodes } from "../domain/world/navigation";
import { boundsOverlap } from "../domain/world/spatial";
import {
  giantPlaygroundId,
  type ActivityWorldView,
  type WorldActivityTarget,
  type WorldPlayground,
} from "../domain/activities/world";
import {
  activityReservations,
  activityWalkway,
  villageActivityTargets,
  villagePlayground,
} from "../content/activities/worldLocations";
export interface GeneratedActivityLayout {
  readonly targets: readonly WorldActivityTarget[];
  readonly walkway: readonly {
    readonly id: string;
    readonly position: NavigationNode["position"];
    readonly anchorId: string;
  }[];
  readonly playground: WorldPlayground;
  readonly reservations: readonly WorldBounds[];
}
export const authoredActivityLayout: GeneratedActivityLayout = {
  targets: villageActivityTargets,
  walkway: activityWalkway,
  playground: villagePlayground,
  reservations: activityReservations,
};
export interface ComposedActivityWorld {
  readonly worldView: OpenWorldRenderView;
  readonly scene: WorldLevelConfig;
  readonly activities: ActivityWorldView;
}
/** Add only walking nodes, trails and scatter exclusions. Story interactions and roads are unchanged. */
export function composeActivityWorld(
  worldView: OpenWorldRenderView,
  scene: WorldLevelConfig,
  vehicle: WorldVehiclePose | null,
  layout: GeneratedActivityLayout = authoredActivityLayout,
  season?: Season,
): ComposedActivityWorld {
  if (worldView.plannedTerrain && layout === authoredActivityLayout)
    throw Error("Generated activity layout required");
  const nodes = new Map<string, NavigationNode>(
    worldView.worldScene.navigationNodes.map((node) => [
      node.id,
      { ...node, links: [...node.links] },
    ]),
  );
  const paths = [...worldView.footpaths];
  const same = (a: WorldBounds, b: WorldBounds) =>
    a.minX === b.minX && a.maxX === b.maxX && a.minZ === b.minZ && a.maxZ === b.maxZ;
  // The upstream selector may already reserve these exact activity footprints
  // before procedural generation. An unrelated overlapping authored reserve
  // disables only the optional activity; it must never interrupt the story.
  const garden = season ? gardenTarget(layout.targets, season) : null;
  const baseTargets = [
    ...layout.targets.filter((target) => target.id !== mushroomId || season === "autumn"),
    ...(garden ? [garden] : []),
  ].filter(
    (target) =>
      !target.reserved ||
      (!worldView.reservedBounds.some((b) => boundsOverlap(b, target.reserved!)) &&
        !worldView.placementReservedBounds.some(
          (b) => !same(b, target.reserved!) && boundsOverlap(b, target.reserved!),
        )),
  );
  const shop = farmShopTarget(baseTargets);
  const requestedWorkshop = workshopTarget(baseTargets);
  const workshop =
    requestedWorkshop?.reserved &&
    !worldView.reservedBounds.some((b) => boundsOverlap(b, requestedWorkshop.reserved!)) &&
    !worldView.placementReservedBounds.some(
      (b) => !same(b, requestedWorkshop.reserved!) && boundsOverlap(b, requestedWorkshop.reserved!),
    )
      ? requestedWorkshop
      : null;
  const requestedOrchard = season ? orchardTarget(baseTargets) : null;
  const orchard =
    requestedOrchard?.reserved &&
    !worldView.reservedBounds.some((b) => boundsOverlap(b, requestedOrchard.reserved!)) &&
    !worldView.placementReservedBounds.some(
      (b) => !same(b, requestedOrchard.reserved!) && boundsOverlap(b, requestedOrchard.reserved!),
    )
      ? requestedOrchard
      : null;
  const targets = [
    ...baseTargets,
    ...preserveTargets(baseTargets),
    ...(shop ? [shop] : []),
    ...(workshop ? [workshop] : []),
    ...(orchard ? [orchard] : []),
  ];
  const additions = [
    ...layout.walkway.filter(
      (node) =>
        node.id !== "activity-path.playground-road" ||
        targets.some((t) => t.id === giantPlaygroundId),
    ),
    ...targets.map((target) => ({
      id: target.nodeId,
      position: target.approach,
      anchorId: target.anchorId,
    })),
  ];
  for (const a of additions) {
    if (nodes.has(a.id)) throw Error(`Duplicate activity navigation node ${a.id}`);
    addNavigationNode(nodes, { id: a.id, position: a.position, links: [] });
  }
  for (const a of additions) {
    const anchor = nodes.get(a.anchorId);
    if (!anchor) throw Error(`Missing activity approach ${a.anchorId}`);
    linkNavigationNodes(nodes, a.id, a.anchorId);
    const path: WorldFootpath = {
      id: `${a.id}:${a.anchorId}`,
      start: a.position,
      end: anchor.position,
      width: 1.25,
      surface: "gravel",
    };
    // The road-side walking node follows an existing vehicle road; do not paint another road over it.
    if (
      a.id !== "activity-nav.preserve-kitchen" &&
      a.id !== "activity-nav.animal-care" &&
      a.id !== `activity-nav.${mushroomId}` &&
      (a.id !== "activity-path.playground-road" || worldView.plannedTerrain)
    )
      paths.push(path);
  }
  const navigationNodes = [...nodes.values()];
  const exclusions = targets.flatMap((target) =>
    target.reserved && !worldView.placementReservedBounds.some((b) => same(b, target.reserved!))
      ? [target.reserved]
      : [],
  );
  const composed = {
    ...worldView,
    worldScene: { ...worldView.worldScene, navigationNodes },
    footpaths: paths,
    placementReservedBounds: [...worldView.placementReservedBounds, ...exclusions],
  };
  return {
    worldView: composed,
    scene: { ...scene, navigationNodes },
    activities: {
      targets,
      playground: layout.playground,
      playerPosition: worldView.worldPosition,
      vehicle,
    },
  };
}
