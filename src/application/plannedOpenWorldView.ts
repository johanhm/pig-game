import {
  airplaneInteractionId,
  airplaneLabel,
  airplaneNodeId,
  airplaneStandoff,
} from "../domain/airplane/flight";
import { homeFarmStart } from "../content/world/homeFarm";
import { scenicRailway } from "../domain/world/scenicRailway";
import type {
  GameState,
  RoadFleetId,
  VehicleActorConfig,
  NavigationNode,
  SceneId,
  Vector3Like,
  WorldBounds,
  WorldInteractable,
  WorldLevelConfig,
  WorldRegionId,
} from "../domain/model";
import type { BoundTerrain } from "../domain/world/terrainAuthority";
import type { TerrainReader } from "../domain/world/terrainCollision";
import type {
  PlannedRoadGraph,
  StarterSitePlan,
  RegionalSitePlan,
  GradeColumn,
} from "../domain/world/sitePlanGeometry";
import {
  localToSite,
  positionTuple,
  REGIONAL_SITE_SIZE,
  siteHash,
  transformSiteBounds,
  tuplePosition,
} from "../domain/world/sitePlanGeometry";
import { TerrainMaterial, isCellCoord } from "../domain/terrain";
import {
  boundsContains,
  boundsOverlap,
  finitePosition,
  roadBounds,
  WORLD_RESERVE_MARGIN,
} from "../domain/world/spatial";
import {
  addNavigationNode,
  linkNavigationNodes,
  validateWorldNavigation,
} from "../domain/world/navigation";
import type {
  OpenWorldRenderView,
  PlannedTerrainScenery,
  ScenicRailway,
  WorldFootpath,
  WorldInteractionBinding,
  WorldRegionRenderData,
} from "../domain/world/types";
import { clampPositionToBounds, findNearestNodeId } from "../domain/navigation";
import { infiniteOverworldBounds, buildInfiniteOverworldScene } from "../content/infiniteOverworld";
import { roadFleet } from "../content/world/roadFleet";
import { findVolvoExit, solveVolvoGround } from "../domain/world/volvoSurface";
import { animalHomesPlacement } from "../content/world/animalHomes";
import { chickenYardPlacement } from "../content/world/chickenYard";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { evidenceInteractionId, evidenceNavigationId } from "../content/world/placements";
import { rocketBoardNodeId } from "../content/world/rocketAsset";
import { discoverRegionalSites } from "../domain/world/sitePlanning";
import { materializeStarterLayout, plannedPlacementsForStage } from "./siteWorldPlan";
import {
  materializePlannedFacilities,
  plannedSite,
  relocateAuthoredPosition,
  type PlannedWorldFacilities,
} from "./plannedWorldFacilities";
import { getWorldLevelById } from "./selectors";

function samePosition(a: Vector3Like, b: Vector3Like) {
  return a.x === b.x && a.y === b.y && a.z === b.z;
}
function localBounds(
  region: ReturnType<typeof materializeStarterLayout>["regions"][number],
  margin = 0,
): WorldBounds {
  const a = region.localBounds,
    b = region.localExtensionBounds ?? a;
  return {
    minX: Math.min(a.minX, b.minX) - margin,
    maxX: Math.max(a.maxX, b.maxX) + margin,
    minZ: Math.min(a.minZ, b.minZ) - margin,
    maxZ: Math.max(a.maxZ, b.maxZ) + margin,
  };
}
function requireMountainPlan(plan: StarterSitePlan | null): StarterSitePlan {
  if (
    !plan ||
    plan.spec.generatorVersion !== 3 ||
    mountainStarterSiteTemplates.some(
      (t) =>
        !plan.sites.some(
          (s) =>
            s.template.templateId === t.templateId &&
            s.template.contentRevision === t.contentRevision,
        ),
    )
  )
    throw Error("Generated world requires the pinned mountain facility catalogue");
  return plan;
}
function makeStaticLayout(plan: StarterSitePlan) {
  const semantic = materializeStarterLayout(plan),
    facilities = materializePlannedFacilities(plan);
  const old = getWorldLevelById("overworld");
  if (!old) throw Error("Missing world template");
  const source = buildInfiniteOverworldScene(old, old.spawnPosition, []);
  const car = source.vehicleActors?.[0],
    item = source.interactables.find((i) => i.id === car?.interactableId);
  if (!car || !item) throw Error("Missing Volvo template");
  const starterVolvo = {
    ...car,
    position: relocateAuthoredPosition(semantic.hub, car.position),
    rotationY: car.rotationY + semantic.hub.record.yaw,
  };
  const regions: WorldRegionRenderData[] = semantic.regions.map((r) => {
    const site = plannedSite(plan, r.id);
    return {
      id: r.id,
      origin: r.origin,
      yaw: r.yaw,
      localScene: r.localScene,
      landmarks: r.landmarks,
      bounds: transformSiteBounds(site.record, localBounds(r)),
      reservedBounds: transformSiteBounds(site.record, localBounds(r, WORLD_RESERVE_MARGIN)),
      worldOnkiActor: r.globalScene.onkiActor,
    };
  });
  const reserves = regions.map((r) => r.reservedBounds);
  const placementReserves = [
    facilities.mining.drill.bounds,
    facilities.mining.construction.bounds,
    ...facilities.activities.reservations,
    facilities.farmVehicle.reservation,
    roadBounds(facilities.rocketDock.dock.position, facilities.rocketDock.dock.position, 2.1),
    ...semantic.placements
      .filter((p) => !p.regionId && p.renderOwnership !== "legacy-bridge")
      .map((p) => roadBounds(tuplePosition(p.pose.position), tuplePosition(p.pose.position), 2)),
  ];
  // Exact same semantic footprint data drives terrain, placement and scenery.
  const sceneryReserves = plan.sites.flatMap((s) => s.footprints);
  return {
    semantic,
    facilities,
    old,
    starterVolvo,
    carItem: item,
    regions,
    reserves,
    placementReserves,
    sceneryReserves,
    regional: new Map<string, RegionalSitePlan>(),
  };
}
const cache = new WeakMap<StarterSitePlan, ReturnType<typeof makeStaticLayout>>();
function staticLayout(plan: StarterSitePlan) {
  const old = cache.get(plan);
  if (old) return old;
  const data = makeStaticLayout(plan);
  cache.set(plan, data);
  return data;
}
export function resolvePlannedInitialPose(plan: StarterSitePlan) {
  const data = staticLayout(requireMountainPlan(plan));
  return {
    position: relocateAuthoredPosition(data.semantic.hub, homeFarmStart),
    volvo: {
      position: data.starterVolvo.position,
      rotationY: data.starterVolvo.rotationY,
      occupied: false,
    },
  };
}
/** Fresh-world rule/catalog spawn and local-scene return anchor. The caller
 * never treats a persisted absolute world pose as a legacy coordinate. */
export function resolvePlannedTemplatePosition(
  plan: StarterSitePlan,
  sceneId: SceneId,
  position?: Vector3Like,
): Vector3Like {
  const d = staticLayout(requireMountainPlan(plan));
  if (sceneId === "overworld")
    return position ? relocateAuthoredPosition(d.semantic.hub, position) : d.semantic.hub.entry;
  const region = d.semantic.regions.find((r) => r.legacySceneId === sceneId);
  if (!region) return d.semantic.hub.entry;
  const site = plannedSite(plan, region.id);
  return tuplePosition(
    localToSite(site.record, positionTuple(position ?? region.localScene.spawnPosition)),
  );
}
/** Y is actual physics pose, not replaced by zero or by the terrain's nominal surface.
 * Underground beneath a farm does not enter its story interaction area. */
export function resolvePlannedWorldLocation(
  plan: StarterSitePlan,
  position: Vector3Like,
  previousRegionId: WorldRegionId | null = null,
) {
  const data = staticLayout(requireMountainPlan(plan));
  const safe = clampPositionToBounds(
    finitePosition(position) ? position : data.semantic.hub.entry,
    infiniteOverworldBounds,
  );
  const inside = (r: WorldRegionRenderData, margin = 0) =>
    Math.abs(safe.y - r.origin.y) <= 3.5 &&
    boundsContains(
      {
        minX: r.bounds.minX - margin,
        maxX: r.bounds.maxX + margin,
        minZ: r.bounds.minZ - margin,
        maxZ: r.bounds.maxZ + margin,
      },
      safe,
    );
  const region =
    data.regions.find((r) => inside(r)) ??
    data.regions.find((r) => r.id === previousRegionId && inside(r, 1.5));
  return {
    position: safe,
    regionId: region?.id ?? null,
    sceneId: region?.localScene.sceneId ?? ("overworld" as SceneId),
  };
}
export function resolvePlannedInteractionTarget(
  plan: StarterSitePlan,
  sceneId: SceneId,
  targetId: string,
  interactableId?: string,
) {
  const data = staticLayout(requireMountainPlan(plan));
  const evidence = data.semantic.evidenceTargets.find(
    (t) =>
      t.legacySceneId === sceneId &&
      t.targetId === targetId &&
      (!interactableId || evidenceInteractionId(targetId) === interactableId),
  );
  if (evidence)
    return { position: tuplePosition(evidence.position), radius: 2.2, requiresMagnifier: false };
  const scene = data.semantic.regions.find((r) => r.legacySceneId === sceneId)?.globalScene;
  const item = scene?.interactables.find(
    (i) =>
      (i.clueId === targetId || i.npcId === targetId) &&
      (!interactableId || i.id === interactableId),
  );
  return item
    ? { position: item.position, radius: item.radius, requiresMagnifier: item.requiresMagnifier }
    : undefined;
}
/** Real three-dimensional short-range clearance. Unknown terrain never grants
 * interaction, nor may a player use the old XZ-only radius from below ground. */
export function canReachPlannedInteraction(
  read: TerrainReader,
  player: Vector3Like,
  target: { position: Vector3Like; radius: number },
): boolean {
  const p = target.position;
  if (
    !finitePosition(player) ||
    !finitePosition(p) ||
    !Number.isFinite(target.radius) ||
    target.radius < 0 ||
    target.radius > 8 ||
    Math.abs(p.y - player.y) > 1.4 ||
    Math.hypot(p.x - player.x, p.y - player.y, p.z - player.z) > target.radius + 0.8
  )
    return false;
  const start = [player.x, player.y + 0.85, player.z] as const,
    end = [p.x, p.y + 0.25, p.z] as const;
  const count = Math.max(
    1,
    Math.ceil(Math.hypot(end[0] - start[0], end[1] - start[1], end[2] - start[2]) / 0.2),
  );
  for (let i = 0; i <= count; i++) {
    const c = [0, 1, 2].map((axis) =>
      Math.floor(start[axis] + ((end[axis] - start[axis]) * i) / count),
    );
    if (!isCellCoord(c) || read(c) !== TerrainMaterial.Air) return false;
  }
  return true;
}
function graphNodes(graph: PlannedRoadGraph, onlyRoads = false): Map<string, NavigationNode> {
  const nodes = new Map<string, NavigationNode>();
  const edges = graph.edges.filter((e) => !onlyRoads || e.kind !== "entry");
  const used = new Set(edges.flatMap((e) => [e.from, e.to]));
  for (const n of graph.nodes)
    if (used.has(n.id)) addNavigationNode(nodes, { id: n.id, position: n.position, links: [] });
  for (const e of edges) linkNavigationNodes(nodes, e.from, e.to);
  return nodes;
}
function mergeGraph(target: Map<string, NavigationNode>, source: Map<string, NavigationNode>) {
  for (const n of source.values()) {
    const old = target.get(n.id);
    if (old) {
      if (!samePosition(old.position, n.position))
        throw Error(`Conflicting canonical node ${n.id}`);
    } else addNavigationNode(target, { ...n, links: [] });
  }
  for (const n of source.values()) for (const id of n.links) linkNavigationNodes(target, n.id, id);
}
function regionalPlans(plan: StarterSitePlan, focus: Vector3Like) {
  const data = staticLayout(plan),
    result: RegionalSitePlan[] = [];
  const rx = Math.floor(focus.x / REGIONAL_SITE_SIZE),
    rz = Math.floor(focus.z / REGIONAL_SITE_SIZE);
  // Only current and immediately touching region(s), bounded at four. Stable
  // cache by canonical region owner; no global growing procedural state.
  const xs = [rx],
    zs = [rz],
    lx = focus.x - rx * REGIONAL_SITE_SIZE,
    lz = focus.z - rz * REGIONAL_SITE_SIZE;
  if (lx < 80) xs.push(rx - 1);
  else if (lx > REGIONAL_SITE_SIZE - 80) xs.push(rx + 1);
  if (lz < 80) zs.push(rz - 1);
  else if (lz > REGIONAL_SITE_SIZE - 80) zs.push(rz + 1);
  for (const x of xs)
    for (const z of zs) {
      const key = `${x},${z}`;
      let region = data.regional.get(key);
      if (!region) {
        region = discoverRegionalSites(
          plan.spec,
          plan.sites.map((s) => s.template),
          plan,
          x,
          z,
        );
      }
      data.regional.delete(key);
      data.regional.set(key, region);
      while (data.regional.size > 8) data.regional.delete(data.regional.keys().next().value!);
      result.push(region);
    }
  return result;
}
function roadSurfaceCells(
  graph: PlannedRoadGraph,
  columns: readonly GradeColumn[],
  focus: Vector3Like,
  read: TerrainReader,
) {
  const ids = new Set(graph.edges.filter((e) => e.kind !== "entry").map((e) => e.id));
  return columns
    .filter(
      (c) =>
        c.owners.some((id) => ids.has(id)) &&
        Math.hypot(c.x + 0.5 - focus.x, c.z + 0.5 - focus.z) <= 80,
    )
    .filter((c) => {
      const base = read([c.x, c.targetY - 1, c.z]);
      return (
        typeof base === "number" &&
        base !== TerrainMaterial.Air &&
        read([c.x, c.targetY, c.z]) === TerrainMaterial.Air
      );
    })
    .map((c) => ({ x: c.x, z: c.z, y: c.targetY }));
}
function treeScenery(
  plan: StarterSitePlan,
  bound: BoundTerrain,
  focus: Vector3Like,
  reservations: readonly WorldBounds[],
  roads: readonly NavigationNode[],
  read: TerrainReader,
) {
  const trees: PlannedTerrainScenery["trees"][number][] = [];
  const roadMap = new Map(roads.map((n) => [n.id, n]));
  const roadReserves = roads.flatMap((n) =>
    n.links
      .filter((id) => n.id < id && roadMap.has(id))
      .map((id) => roadBounds(n.position, roadMap.get(id)!.position, 3)),
  );
  const blockers = [...reservations, ...roadReserves];
  const cx = Math.floor(focus.x / 26),
    cz = Math.floor(focus.z / 26);
  for (let x = cx - 3; x <= cx + 3; x++)
    for (let z = cz - 3; z <= cz + 3; z++) {
      // Persistent object IDs require the canonical colon separator. The
      // original comma seed string remains unchanged so visual tree placement
      // and scale do not shift when the persistence identity is corrected.
      const id = `tree.v3.${plan.spec.seed}.${x}:${z}`,
        h = siteHash(plan.spec.seed, `tree.v3.${plan.spec.seed}.${x},${z}`);
      if (h % 100 < 45) continue;
      const px = x * 26 + 6 + (h % 14),
        pz = z * 26 + 6 + (Math.floor(h / 256) % 14);
      if (Math.hypot(px - focus.x, pz - focus.z) > 75) continue;
      const footprint = { minX: px - 1.6, maxX: px + 1.6, minZ: pz - 1.6, maxZ: pz + 1.6 };
      if (blockers.some((b) => boundsOverlap(b, footprint))) continue;
      const y = bound.authority.surfaceHeight(px, pz);
      if (
        read([px, y - 1, pz]) !== TerrainMaterial.Grass ||
        read([px, y, pz]) !== TerrainMaterial.Air
      )
        continue;
      trees.push({ id, position: [px + 0.5, y, pz + 0.5], scale: 0.85 + (h % 40) / 100 });
    }
  return trees;
}
const railwayCache = new WeakMap<StarterSitePlan, ScenicRailway | null>();
function plannedRailway(plan: StarterSitePlan, bound: BoundTerrain): ScenicRailway | null {
  if (!railwayCache.has(plan))
    railwayCache.set(plan, scenicRailway(plan, bound.authority.surfaceHeight));
  return railwayCache.get(plan) ?? null;
}
export interface GeneratedPlannedWorld extends PlannedWorldFacilities {
  readonly view: OpenWorldRenderView;
  readonly scene: WorldLevelConfig;
  readonly sitePlan: StarterSitePlan;
  readonly initialVolvo: ReturnType<typeof resolvePlannedInitialPose>["volvo"];
}
/** App chooses this read model for a bound new mountain world. All authored
 * IDs, transforms, terrain grades and site facilities originate in the same plan.
 * The optional reader is the live collision/readiness authority; base-only is
 * useful only for static catalogue validation/initial composition. */
export function selectPlannedOpenWorldView(
  state: GameState,
  bound: BoundTerrain,
  requestedPosition: Vector3Like,
  previousRegionId: WorldRegionId | null = null,
  activeStageId?: string | null,
  liveRead?: TerrainReader,
): GeneratedPlannedWorld {
  const plan = requireMountainPlan(bound.plan),
    d = staticLayout(plan);
  if (
    bound.authority.identity.generatorVersion !== 4 ||
    bound.authority.identity.seed !== plan.spec.seed
  )
    throw Error("Mismatched planned terrain seed");
  const read = liveRead ?? bound.authority.sampleBase;
  const location = resolvePlannedWorldLocation(plan, requestedPosition, previousRegionId);
  const road = graphNodes(plan.roads, true),
    navigation = graphNodes(plan.roads);
  const regional = regionalPlans(plan, location.position);
  for (const r of regional)
    if (r.roads) {
      mergeGraph(road, graphNodes(r.roads, true));
      mergeGraph(navigation, graphNodes(r.roads));
    }
  const interactables: WorldInteractable[] = [],
    bindings: WorldInteractionBinding[] = [];
  function append(item: WorldInteractable, regionId: WorldRegionId | null, legacySceneId: SceneId) {
    interactables.push({
      ...item,
      sceneId: "overworld",
      locked: item.locked || (!!item.caseId && !state.unlockedCaseIds.includes(item.caseId)),
    });
    bindings.push({ interactableId: item.id, regionId, legacySceneId, caseId: item.caseId });
  }
  for (const region of d.semantic.regions) {
    const global = region.globalScene;
    for (const n of global.navigationNodes) {
      const old = navigation.get(n.id);
      if (old) {
        if (!samePosition(old.position, n.position)) throw Error(`Conflicting site entry ${n.id}`);
      } else addNavigationNode(navigation, { ...n, links: [] });
    }
    for (const n of global.navigationNodes)
      for (const id of n.links) linkNavigationNodes(navigation, n.id, id);
    for (const item of global.interactables)
      if (item.interactionType !== "travel" && item.interactionType !== "vehicle")
        append(item, region.id, region.legacySceneId);
  }
  const savedPose = (id: RoadFleetId) =>
    (state.worldVehicle?.vehicleId ?? "ow-volvo") === id
      ? (state.worldVehicle ?? state.worldVehicles?.[id])
      : state.worldVehicles?.[id];
  const savedVolvo = savedPose("ow-volvo");
  const car = savedVolvo
    ? { ...d.starterVolvo, position: savedVolvo.position, rotationY: savedVolvo.rotationY }
    : d.starterVolvo;
  const cars: VehicleActorConfig[] = [car];
  for (const { site, parking, physics, ...definition } of roadFleet) {
    const planned = plannedSite(plan, site);
    const saved = savedPose(definition.id as RoadFleetId);
    // Dynamic optional actors reuse the existing graded road shoulder: no terrain
    // template revision, footprint, or saved world identity is changed.
    const candidates = parking.map((p) => ({
      position: tuplePosition(localToSite(planned.record, positionTuple(p))),
      yaw: planned.record.yaw,
    }));
    const spawn = candidates
      .map((pose) =>
        solveVolvoGround(
          bound.authority.sampleBase,
          pose,
          pose.position.y,
          [],
          undefined,
          definition.clearanceHeight,
        ),
      )
      .find((pose) => pose !== null);
    if (!spawn && !saved) continue;
    const position = saved?.position ?? spawn!.position;
    const rotationY = saved?.rotationY ?? spawn!.yaw;
    cars.push({
      ...definition,
      position,
      rotationY,
      physics: { ...d.starterVolvo.physics, ...physics },
      navigationNodeId: definition.id,
      interactableId: definition.id + ".board",
    });
  }
  for (const vehicle of cars) {
    addNavigationNode(navigation, {
      id: vehicle.navigationNodeId,
      position:
        vehicle.id === car.id
          ? vehicle.position
          : (findVolvoExit(
              bound.authority.sampleBase,
              { position: vehicle.position, yaw: vehicle.rotationY, pitch: 0, roll: 0 },
              vehicle.exitOffset,
            ) ?? vehicle.position),
      links: [],
    });
    const anchor =
      vehicle.id === car.id && !savedVolvo
        ? "ow-start"
        : findNearestNodeId(
            [...navigation.values()].filter((n) => n.id !== vehicle.navigationNodeId),
            vehicle.position,
          );
    if (anchor) linkNavigationNodes(navigation, vehicle.navigationNodeId, anchor);
    append(
      vehicle.id === car.id
        ? { ...d.carItem, position: vehicle.position }
        : {
            id: vehicle.interactableId,
            sceneId: "overworld",
            interactionType: "vehicle",
            label: vehicle.label,
            prompt: "Kör " + vehicle.label,
            description: "Hoppa in och utforska landsvägen.",
            position: vehicle.position,
            navigationNodeId: vehicle.navigationNodeId,
            radius: 4.1,
          },
      null,
      "overworld",
    );
  }
  const baseRocket = d.facilities.rocketDock;
  const rocketDock = state.worldRocket
    ? {
        ...baseRocket,
        yaw: state.worldRocket.yaw,
        dock: {
          ...baseRocket.dock,
          position: state.worldRocket.position,
          exitPosition: state.worldRocket.exitPosition,
        },
      }
    : baseRocket;
  addNavigationNode(navigation, {
    id: rocketBoardNodeId,
    position: rocketDock.dock.exitPosition,
    links: [],
  });
  linkNavigationNodes(navigation, rocketBoardNodeId, "ow-start");
  append(
    {
      id: rocketDock.interactionId,
      label: "Stjärnbärsraketen",
      prompt: "Stig ombord på Stjärnbärsraketen",
      description: "En färgglad leksaksraket som tar dig bland stjärnorna och alltid hittar hem.",
      position: rocketDock.dock.position,
      navigationNodeId: rocketBoardNodeId,
      radius: 4.2,
      interactionType: "rocket",
      sceneId: "overworld",
    },
    null,
    "overworld",
  );
  // Reuse a clear graded portion of the village's existing west grass pad.
  // Airplane placement is a runtime actor, not a change to the pinned V4 terrain.
  const stripPosition = relocateAuthoredPosition(d.semantic.hub, { x: -7.5, y: 0, z: 7 });
  const stripYaw = Math.PI + d.semantic.hub.record.yaw;
  const strip = {
    position: stripPosition,
    yaw: stripYaw,
    exitPosition: airplaneStandoff(stripPosition, stripYaw),
  };
  const parking = state.worldAirplane ?? strip;
  const airplane = { strip, parking, interactionId: airplaneInteractionId };
  addNavigationNode(navigation, { id: airplaneNodeId, position: parking.exitPosition, links: [] });
  const airplaneAnchor = findNearestNodeId(
    [...navigation.values()].filter((n) => n.id !== airplaneNodeId),
    parking.exitPosition,
  );
  if (airplaneAnchor) linkNavigationNodes(navigation, airplaneNodeId, airplaneAnchor);
  append(
    {
      id: airplane.interactionId,
      label: airplaneLabel,
      prompt: `Stig ombord på ${airplaneLabel}`,
      description: "Ett litet propellerplan för att utforska världen från luften.",
      position: parking.exitPosition,
      navigationNodeId: airplaneNodeId,
      radius: 2.2,
      interactionType: "airplane",
      sceneId: "overworld",
    },
    null,
    "overworld",
  );
  const footpaths: WorldFootpath[] = [];
  for (const n of d.facilities.mining.walkway)
    addNavigationNode(navigation, { id: n.id, position: n.position, links: [] });
  for (const n of d.facilities.mining.walkway) {
    linkNavigationNodes(navigation, n.id, n.anchorId);
    footpaths.push({
      id: `${n.id}:${n.anchorId}`,
      start: n.position,
      end: navigation.get(n.anchorId)!.position,
      width: 1.3,
      surface: "gravel",
    });
  }
  const mining = d.facilities.mining;
  append(
    {
      id: mining.drill.interactionId,
      label: "Gruvborren",
      prompt: "Kör gruvborren",
      description: "En stor leksaksborr för att upptäcka markens hemligheter.",
      position: mining.drill.ground,
      navigationNodeId: mining.drill.nodeId,
      radius: 5,
      interactionType: "vehicle",
      sceneId: "overworld",
    },
    null,
    "overworld",
  );
  append(
    {
      id: mining.construction.interactionId,
      label: "Byggplatsen",
      prompt: "Bygg något",
      description: "En plats för att prova att bygga.",
      position: mining.construction.position,
      navigationNodeId: mining.construction.nodeId,
      radius: 5,
      interactionType: "teaser",
      sceneId: "overworld",
    },
    null,
    "overworld",
  );
  for (const n of d.semantic.footpathNodes)
    addNavigationNode(navigation, { id: n.id, position: tuplePosition(n.position), links: [] });
  for (const n of d.semantic.footpathNodes)
    for (const target of n.links) {
      linkNavigationNodes(navigation, n.id, target);
      if (n.surface)
        footpaths.push({
          id: `${n.id}:${target}`,
          start: navigation.get(n.id)!.position,
          end: navigation.get(target)!.position,
          width: 1.4,
          surface: n.surface,
        });
    }
  for (const target of d.semantic.evidenceTargets.filter((t) => t.stageId === activeStageId)) {
    const navigationNodeId = evidenceNavigationId(target.targetId);
    addNavigationNode(navigation, {
      id: navigationNodeId,
      position: tuplePosition(target.standoff),
      links: [],
    });
    linkNavigationNodes(navigation, navigationNodeId, target.anchorNodeId);
    append(
      {
        id: evidenceInteractionId(target.targetId),
        label: target.label,
        prompt: `Undersök ${target.label.toLowerCase()}`,
        description: "En plats att undersöka närmare.",
        position: tuplePosition(target.position),
        navigationNodeId,
        radius: 2.2,
        interactionType: "clue",
        sceneId: "overworld",
        clueId: target.targetId,
      },
      target.regionId,
      target.legacySceneId,
    );
  }
  const regionalFarms: PlannedTerrainScenery["regionalFarms"][number][] = [];
  const regionalReserves: WorldBounds[] = [];
  for (const r of regional)
    if (r.site) {
      regionalReserves.push(...r.site.footprints);
      const id = `${r.regionId}.farm`;
      regionalFarms.push({
        id,
        position: tuplePosition(r.site.record.position),
        yaw: r.site.record.yaw,
      });
      append(
        {
          id,
          label: "En gård längs vägen",
          prompt: "Besök gården",
          description: "En liten gård i den kuperade bygden.",
          position: r.site.gate,
          navigationNodeId: r.site.entryNodeId,
          radius: 2.2,
          interactionType: "teaser",
          sceneId: "overworld",
        },
        null,
        "overworld",
      );
    }
  const navigationNodes = [...navigation.values()];
  const errors = validateWorldNavigation(navigationNodes);
  const ids = new Set<string>();
  for (const i of interactables) {
    if (ids.has(i.id) || !navigation.has(i.navigationNodeId))
      errors.push(`Invalid generated interaction ${i.id}`);
    ids.add(i.id);
  }
  if (errors.length) throw Error(errors.join("; "));
  const region = d.regions.find((r) => r.id === location.regionId);
  const worldScene: WorldLevelConfig = {
    ...d.old,
    title: "Önkis landsväg",
    subtitle: "Berg, dalar och gårdar i en sammanhängande värld",
    objective: "Utforska gårdarna till fots eller med Volvon.",
    bounds: infiniteOverworldBounds,
    spawnPosition: relocateAuthoredPosition(d.semantic.hub, homeFarmStart),
    navigationNodes,
    interactables,
    npcActors: d.semantic.regions.flatMap((r) => r.globalScene.npcActors),
    vehicleActors: cars,
    onkiActor: region?.worldOnkiActor,
  };
  const cellMap = new Map<string, PlannedTerrainScenery["roadCells"][number]>();
  for (const cell of [
    ...roadSurfaceCells(plan.roads, plan.gradeColumns, location.position, read),
    ...regional.flatMap((r) =>
      r.roads ? roadSurfaceCells(r.roads, r.gradeColumns, location.position, read) : [],
    ),
  ]) {
    const key = `${cell.x},${cell.z}`,
      old = cellMap.get(key);
    if (old && old.y !== cell.y) throw Error(`Conflicting road surfaces ${key}`);
    cellMap.set(key, cell);
  }
  const roads = [...road.values()];
  const railway = plannedRailway(plan, bound);
  const view: OpenWorldRenderView = {
    worldScene,
    rocketDock,
    airplane,
    roadNavigationNodes: roads,
    footpaths,
    regions: d.regions,
    reservedBounds: [...d.reserves, ...regionalReserves],
    placementReservedBounds: d.placementReserves,
    interactionBindings: bindings,
    placements: [
      ...plannedPlacementsForStage(plan, activeStageId),
      ...chickenYardPlacement(d.facilities.habitats),
      ...animalHomesPlacement(d.facilities.habitats),
    ],
    evidenceTargets: d.semantic.evidenceTargets,
    worldPosition: location.position,
    currentRegionId: location.regionId,
    plannedTerrain: {
      scenicRailway: railway ?? undefined,
      hubOrigin: tuplePosition(d.semantic.hub.record.position),
      hubYaw: d.semantic.hub.record.yaw,
      roadCells: [...cellMap.values()],
      trees: treeScenery(
        plan,
        bound,
        location.position,
        [...d.sceneryReserves, ...regionalReserves, ...(railway ? [railway.bounds] : [])],
        roads,
        read,
      ),
      regionalFarms,
    },
  };
  return {
    ...d.facilities,
    view,
    scene: worldScene,
    sitePlan: plan,
    initialVolvo: resolvePlannedInitialPose(plan).volvo,
  };
}
