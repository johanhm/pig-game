import { activityReservations } from "../content/activities/worldLocations";
import { farmVehicleReservation } from "./farmVehicleWorld";
import {
  rocketDock,
  rocketInteractionId,
  rocketBoardNodeId,
  rocketDockYaw,
} from "../content/world/rocketAsset";
import { legacyAnimalHomesPlacement } from "../content/world/animalHomes";
import { chickenYardPlacement } from "../content/world/chickenYard";
import { starterAnimalHabitats } from "../content/world/animalHabitats";
import type {
  GameState,
  NavigationNode,
  OnkiActorConfig,
  SceneId,
  Vector3Like,
  WorldInteractable,
} from "../domain/model";
import { clampPositionToBounds, findNearestNodeId } from "../domain/navigation";
import {
  addNavigationNode,
  buildWorldRoadGrid,
  linkNavigationNodes,
  worldGridNodeId,
  validateWorldNavigation,
} from "../domain/world/navigation";
import {
  boundsOverlap,
  finitePosition,
  legacyPositionToWorld,
  regionAtWorldPosition,
  regionBounds,
  roadBounds,
  translatePosition,
  WORLD_RESERVE_MARGIN,
  WORLD_ROAD_SPACING,
} from "../domain/world/spatial";
import type {
  OpenWorldRenderView,
  WorldInteractionBinding,
  WorldRegionId,
  WorldRegionRenderData,
} from "../domain/world/types";
import { buildInfiniteOverworldScene, infiniteOverworldBounds } from "../content/infiniteOverworld";
import { authoredRegions } from "../content/world/regionLayout";
import {
  authoredFootpathNodes,
  evidenceInteractionId,
  evidenceNavigationId,
  placementsForStage,
  staticWorldPlacements,
  worldEvidenceTargets,
} from "../content/world/placements";
import { getWorldLevelById } from "./selectors";

/** Existing authored farms are full-size placements; their known local positions
 * and stable IDs are translated here, not in every renderer or game rule. */
function translatedOnkiActor(
  actor: OnkiActorConfig | undefined,
  origin: Vector3Like,
): OnkiActorConfig | undefined {
  if (!actor) return undefined;
  return {
    ...actor,
    sightings: actor.sightings?.map((s) => ({
      ...s,
      triggerPosition: translatePosition(s.triggerPosition, origin),
      beats: s.beats.map((b) => ({ ...b, position: translatePosition(b.position, origin) })),
    })),
    reveal: actor.reveal
      ? {
          ...actor.reveal,
          beats: actor.reveal.beats.map((b) => ({
            ...b,
            position: translatePosition(b.position, origin),
          })),
        }
      : undefined,
  };
}

/** Ignore misleading old travel proxy interactions and duplicate player car spawns.
 * Local scenic return gate and original parked car positions remain in localScene
 * as temporary graphics/reference data; only global mapped records can interact. */
function worldInteractable(
  item: WorldInteractable,
  origin: Vector3Like,
  state: GameState,
): WorldInteractable | null {
  if (item.interactionType === "travel" || item.interactionType === "vehicle") return null;
  return {
    ...item,
    position: translatePosition(item.position, origin),
    sceneId: "overworld",
    locked: item.locked || (!!item.caseId && !state.unlockedCaseIds.includes(item.caseId)),
  };
}

function copyRoads(nodes: Map<string, NavigationNode>): NavigationNode[] {
  return [...nodes.values()].map((n) => ({
    ...n,
    position: { ...n.position },
    links: n.links.filter((target) => nodes.has(target)),
  }));
}

/** Independent selector until App/renderer and versioned save migration are
 * coordinated. Existing selectGameView remains unchanged. */
export function legacyFarmPositionToWorld(
  sceneId: SceneId,
  position: Vector3Like,
): Vector3Like | undefined {
  return legacyPositionToWorld(authoredRegions, sceneId, position);
}
export function getLogicalRegionSceneId(regionId: WorldRegionId | null): SceneId {
  return authoredRegions.find((r) => r.id === regionId)?.legacySceneId ?? "overworld";
}
export function selectOpenWorldView(
  state: GameState,
  requestedPosition: Vector3Like,
  previousRegionId: WorldRegionId | null = null,
  activeStageId?: string | null,
): OpenWorldRenderView {
  const base = getWorldLevelById("overworld");
  if (!base) throw new Error("Missing authored overworld");
  const worldPosition = clampPositionToBounds(
    finitePosition(requestedPosition) ? requestedPosition : base.spawnPosition,
    infiniteOverworldBounds,
  );
  const regions: WorldRegionRenderData[] = authoredRegions.map((region) => {
    const localScene = getWorldLevelById(region.legacySceneId);
    if (!localScene || localScene.kind !== "farm") throw new Error(`Missing farm ${region.id}`);
    if (
      Object.entries(region.localBounds).some(
        ([k, v]) => localScene.bounds[k as keyof typeof localScene.bounds] !== v,
      )
    )
      throw new Error(`Farm bounds changed; review world region ${region.id}`);
    return {
      id: region.id,
      origin: { ...region.origin },
      bounds: regionBounds(region),
      reservedBounds: regionBounds(region, WORLD_RESERVE_MARGIN),
      localScene,
      landmarks: region.landmarks,
      worldOnkiActor: translatedOnkiActor(localScene.onkiActor, region.origin),
    };
  });
  const reservedBounds = regions.map((r) => r.reservedBounds);
  const placementReservedBounds = staticWorldPlacements
    .filter((p) => p.renderOwnership !== "legacy-bridge" && !p.regionId)
    .map((p) => {
      const [x, y, z] = p.pose.position;
      const center = { x, y, z };
      return roadBounds(center, center, 2);
    });
  placementReservedBounds.push(
    roadBounds(rocketDock.position, rocketDock.position, 2.1),
    ...activityReservations,
    farmVehicleReservation,
  );
  const proceduralExclusions = [...reservedBounds, ...placementReservedBounds];
  const currentRegionId = regionAtWorldPosition(authoredRegions, worldPosition, previousRegionId);
  const oldWindow = buildInfiniteOverworldScene(base, worldPosition, state.unlockedCaseIds);
  const roads = buildWorldRoadGrid(worldPosition, reservedBounds);
  const oldNodes = new Map(oldWindow.navigationNodes.map((n) => [n.id, n]));
  const interactables: WorldInteractable[] = [];
  const interactionBindings: WorldInteractionBinding[] = [];
  for (const id of ["ow-start", "ow-volvo"]) {
    const old = oldNodes.get(id);
    if (!old) throw new Error(`Missing overworld anchor ${id}`);
    addNavigationNode(roads, { ...old, links: [] });
  }
  linkNavigationNodes(roads, "ow-start", worldGridNodeId(0, 0));
  linkNavigationNodes(roads, "ow-volvo", "ow-start");
  linkNavigationNodes(roads, "ow-volvo", worldGridNodeId(0, 0));
  for (const old of oldWindow.interactables) {
    if (old.interactionType === "vehicle") {
      interactables.push(
        state.worldVehicle && !state.worldVehicle.vehicleId
          ? { ...old, position: state.worldVehicle.position }
          : old,
      );
      interactionBindings.push({
        interactableId: old.id,
        regionId: null,
        legacySceneId: "overworld",
      });
      continue;
    }
    if (old.interactionType !== "teaser") continue;
    const node = oldNodes.get(old.navigationNodeId),
      grid = node?.links[0];
    const road = grid ? roads.get(grid) : undefined;
    // Existing teaser contains a field, barn and outer trees. 8 game metres is a
    // conservative footprint, not just its interaction radius.
    if (
      !node ||
      !road ||
      proceduralExclusions.some(
        (r) =>
          boundsOverlap(r, roadBounds(old.position, old.position, 8)) ||
          boundsOverlap(r, roadBounds(road.position, node.position)),
      )
    )
      continue;
    addNavigationNode(roads, { ...node, links: [] });
    linkNavigationNodes(roads, road.id, node.id);
    interactables.push(old);
    interactionBindings.push({
      interactableId: old.id,
      regionId: null,
      legacySceneId: "overworld",
    });
  }
  // Connect each actual gate to its south perimeter road. Never restore the
  // regular lattice through farm center. Keep interior links out of road geometry.
  for (const region of authoredRegions) {
    const site = regions.find((r) => r.id === region.id)!;
    const gate = site.localScene.interactables.find((i) => i.id === region.gateInteractableId);
    if (!gate || gate.interactionType !== "travel" || gate.navigationNodeId !== region.entryNodeId)
      throw new Error(`Invalid authored gate ${region.id}`);
    const gateNodeId = `${region.id}.gate`;
    addNavigationNode(roads, {
      id: gateNodeId,
      position: translatePosition(gate.position, region.origin),
      links: [],
    });
    linkNavigationNodes(
      roads,
      gateNodeId,
      worldGridNodeId(
        region.origin.x / WORLD_ROAD_SPACING,
        region.origin.z / WORLD_ROAD_SPACING + 1,
      ),
    );
  }
  const roadNavigationNodes = copyRoads(roads);
  const navigation = new Map(roadNavigationNodes.map((n) => [n.id, { ...n, links: [...n.links] }]));
  for (const region of authoredRegions) {
    const site = regions.find((r) => r.id === region.id)!;
    for (const node of site.localScene.navigationNodes)
      addNavigationNode(navigation, {
        ...node,
        position: translatePosition(node.position, region.origin),
      });
    linkNavigationNodes(navigation, `${region.id}.gate`, region.entryNodeId);
    for (const old of site.localScene.interactables) {
      const item = worldInteractable(old, region.origin, state);
      if (!item) continue;
      interactables.push(item);
      interactionBindings.push({
        interactableId: item.id,
        regionId: region.id,
        legacySceneId: site.localScene.sceneId,
        caseId: item.caseId,
      });
    }
  }
  addNavigationNode(navigation, {
    id: rocketBoardNodeId,
    position: rocketDock.exitPosition,
    links: [],
  });
  linkNavigationNodes(navigation, rocketBoardNodeId, "ow-start");
  interactables.push({
    id: rocketInteractionId,
    label: "Stjärnbärsraketen",
    prompt: "Stig ombord på Stjärnbärsraketen",
    description: "En färgglad leksaksraket som tar dig bland stjärnorna och alltid hittar hem.",
    position: rocketDock.position,
    navigationNodeId: rocketBoardNodeId,
    radius: 4.2,
    interactionType: "rocket",
    sceneId: "overworld",
  });
  interactionBindings.push({
    interactableId: rocketInteractionId,
    regionId: null,
    legacySceneId: "overworld",
  });
  // Hub paths and stage evidence walking nodes are not roads and never render as
  // vehicle lanes. Explicit walk-up points keep solid asset centers unwalkable.
  for (const node of authoredFootpathNodes) {
    const [x, y, z] = node.position;
    addNavigationNode(navigation, { id: node.id, position: { x, y, z }, links: [] });
  }
  for (const node of authoredFootpathNodes)
    for (const target of node.links) linkNavigationNodes(navigation, node.id, target);
  const footpaths = authoredFootpathNodes.flatMap((node) =>
    node.surface
      ? node.links.map((target) => ({
          id: `${node.id}:${target}`,
          start: navigation.get(node.id)!.position,
          end: navigation.get(target)!.position,
          width: 1.4,
          surface: node.surface!,
        }))
      : [],
  );
  for (const target of worldEvidenceTargets.filter((target) => target.stageId === activeStageId)) {
    const [x, y, z] = target.standoff;
    const navigationNodeId = evidenceNavigationId(target.targetId);
    addNavigationNode(navigation, { id: navigationNodeId, position: { x, y, z }, links: [] });
    linkNavigationNodes(navigation, navigationNodeId, target.anchorNodeId);
    const [px, py, pz] = target.position;
    const id = evidenceInteractionId(target.targetId);
    interactables.push({
      id,
      label: target.label,
      prompt: `Undersök ${target.label.toLowerCase()}`,
      description: "En plats att undersöka närmare.",
      position: { x: px, y: py, z: pz },
      navigationNodeId,
      radius: 2.2,
      interactionType: "clue",
      sceneId: "overworld",
      clueId: target.targetId,
    });
    interactionBindings.push({
      interactableId: id,
      regionId: target.regionId,
      legacySceneId: target.legacySceneId,
    });
  }
  // Guard against authored-content drift. In the future move heavy authoring
  // validation to the offline catalog compiler, leaving only lightweight guards.
  if (state.worldVehicle && !state.worldVehicle.vehicleId) {
    const car = navigation.get("ow-volvo");
    if (car) {
      // Relink the parked vehicle to the nearest actual node; no stale spawn target.
      for (const node of navigation.values()) node.links = node.links.filter((id) => id !== car.id);
      car.position = state.worldVehicle.position;
      car.links = [];
      const closest = findNearestNodeId(
        [...navigation.values()].filter((node) => node.id !== car.id),
        car.position,
      );
      if (closest) linkNavigationNodes(navigation, car.id, closest);
    }
  }
  const navigationNodes = [...navigation.values()];
  const errors = validateWorldNavigation(navigationNodes);
  const uniqueInteractions = new Set<string>();
  for (const item of interactables) {
    if (
      uniqueInteractions.has(item.id) ||
      !navigation.has(item.navigationNodeId) ||
      !finitePosition(item.position)
    )
      errors.push(`Invalid aggregate interaction ${item.id}`);
    uniqueInteractions.add(item.id);
  }
  if (errors.length) throw new Error(errors.join("; "));
  const activeSite = regions.find((r) => r.id === currentRegionId);
  const worldScene = {
    ...base,
    title: "Önkis landsväg",
    subtitle: "En sammanhängande värld",
    objective: "Utforska gårdarna till fots eller med Volvon.",
    bounds: infiniteOverworldBounds,
    navigationNodes,
    interactables,
    npcActors: regions.flatMap((r) =>
      r.localScene.npcActors.map((n) => ({
        ...n,
        position: translatePosition(n.position, r.origin),
      })),
    ),
    vehicleActors: oldWindow.vehicleActors?.map((vehicle) =>
      state.worldVehicle && !state.worldVehicle.vehicleId
        ? {
            ...vehicle,
            position: state.worldVehicle.position,
            rotationY: state.worldVehicle.rotationY,
          }
        : vehicle,
    ),
    onkiActor: activeSite?.worldOnkiActor,
  };
  return {
    worldScene,
    rocketDock: { dock: rocketDock, yaw: rocketDockYaw, interactionId: rocketInteractionId },
    roadNavigationNodes,
    footpaths,
    regions,
    reservedBounds,
    placementReservedBounds,
    interactionBindings,
    placements: [
      ...placementsForStage(activeStageId),
      ...chickenYardPlacement(starterAnimalHabitats),
      ...legacyAnimalHomesPlacement(starterAnimalHabitats),
    ],
    evidenceTargets: worldEvidenceTargets,
    worldPosition,
    currentRegionId,
  };
}
