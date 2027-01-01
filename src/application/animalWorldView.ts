import type { BoundTerrain } from "../domain/world/terrainAuthority";
import { selectPlannedOpenWorldView } from "./plannedOpenWorldView";
import { composeActivityWorld } from "./activityWorldView";
import { composeFarmVehicleWorld, availableFarmVehicleSite } from "./farmVehicleWorld";
import { initialFarmVehicleSession } from "../domain/farmActivity/worldSession";
import { selectOpenWorldView } from "./openWorldView";
import { defaultGameState } from "./progression";
import type { Vector3Like, WorldBounds } from "../domain/model";
import type { AssetManifestEntry, OpenWorldRenderView } from "../domain/world/types";
import {
  buildAnimalPopulationPlan,
  makeSeededWildlifeHabitat,
  type AnimalHabitat,
  type AnimalPopulationPlan,
  type WildlifeCellPatch,
} from "../domain/world/animals";
import {
  boundsOverlap,
  placementColliderFootprints,
  roadBounds,
  WORLD_CHUNK_SIZE,
} from "../domain/world/spatial";
import { chickenYardHabitats } from "../content/world/chickenYard";
import { starterAnimalHabitats } from "../content/world/animalHabitats";
import { buildInfiniteOverworldScene } from "../content/infiniteOverworld";
import { buildWorldRoadGrid } from "../domain/world/navigation";
import { getWorldLevelById } from "./selectors";

// 98m retained animal radius plus up to 37m movement inside a 52m owner chunk,
// so a runtime can rebuild this plan on chunk/layout changes, not every frame.
const planRadius = 150;
const teaserReserve = 8;
const maxNearbyHabitats = 32;

/** Canonical chunk centre: a plan is stable throughout its entire owner cell. */
export function animalPopulationPlanFocus(position: Vector3Like): Vector3Like {
  return {
    x: (Math.floor(position.x / WORLD_CHUNK_SIZE) + 0.5) * WORLD_CHUNK_SIZE,
    y: 0,
    z: (Math.floor(position.z / WORLD_CHUNK_SIZE) + 0.5) * WORLD_CHUNK_SIZE,
  };
}
function distanceToBounds(focus: Vector3Like, bounds: WorldBounds): number {
  return Math.hypot(
    Math.max(bounds.minX - focus.x, 0, focus.x - bounds.maxX),
    Math.max(bounds.minZ - focus.z, 0, focus.z - bounds.maxZ),
  );
}
function overlapsArea(a: WorldBounds, b: WorldBounds): boolean {
  return a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
}

/** Compose real known world obstacles. The old scenic farm bridge is reserved
 * in full; registry collision declarations are data-only and respected here.
 * Roads and walk paths use published widths, not guessed mesh collisions. */
export function animalWorldObstacles(
  view: OpenWorldRenderView,
  assets: readonly AssetManifestEntry[],
): readonly WorldBounds[] {
  const obstacles: WorldBounds[] = [...view.reservedBounds, ...view.placementReservedBounds];
  const roads = new Map(view.roadNavigationNodes.map((n) => [n.id, n]));
  for (const node of view.roadNavigationNodes)
    for (const id of node.links) {
      const other = roads.get(id);
      if (other && node.id < other.id)
        obstacles.push(roadBounds(node.position, other.position, 2.4));
    }
  for (const path of view.footpaths)
    obstacles.push(roadBounds(path.start, path.end, path.width / 2 + 0.1));
  const catalog = new Map(assets.map((a) => [a.assetId, a]));
  for (const placement of view.placements) {
    const asset = catalog.get(placement.assetId);
    if (asset) obstacles.push(...placementColliderFootprints(asset, placement));
  }
  // Procedural farm teaser geometry is an original scenic, local-only model.
  // Reserve its visible compound conservatively, without changing its nav or ID.
  for (const item of view.worldScene.interactables)
    if (item.interactionType === "teaser")
      obstacles.push(roadBounds(item.position, item.position, teaserReserve));
  return obstacles;
}

/** Sample the canonical procedural farm source and road grid near each habitat,
 * independently of the player's current render window. Reserve possible teaser
 * compounds and their spurs conservatively, even if a future scene suppresses
 * one. This makes stable home choices independent of load/visit order. */
function canonicalHabitatObstacles(
  view: OpenWorldRenderView,
  habitats: readonly AnimalHabitat[],
): WorldBounds[] {
  const base = getWorldLevelById("overworld");
  if (!base) throw new Error("Missing authored overworld");
  const result: WorldBounds[] = [];
  for (const habitat of habitats) {
    const b = habitat.bounds;
    const center = { x: (b.minX + b.maxX) / 2, y: habitat.groundY, z: (b.minZ + b.maxZ) / 2 };
    const add = (bounds: WorldBounds) => {
      if (boundsOverlap(bounds, b)) result.push(bounds);
    };
    const roads = buildWorldRoadGrid(center, view.reservedBounds);
    for (const node of roads.values())
      for (const id of node.links) {
        const other = roads.get(id);
        if (other && node.id < other.id) add(roadBounds(node.position, other.position, 2.4));
      }
    const local = buildInfiniteOverworldScene(base, center, []);
    const localNodes = new Map(local.navigationNodes.map((node) => [node.id, node]));
    for (const item of local.interactables) {
      if (item.interactionType !== "teaser") continue;
      const node = localNodes.get(item.navigationNodeId);
      const road = node ? roads.get(node.links[0]) : undefined;
      if (!node || !road) continue;
      add(roadBounds(item.position, item.position, teaserReserve));
      add(roadBounds(road.position, node.position, 2.4));
    }
  }
  return result;
}

/** Local, bounded ecology plan around the current player/world focus. Future
 * truly streamed terrain can supply verified walkable habitat patches for only
 * its loaded cells. Without a real biome source the authored starter patches
 * are the only population; no pretend infinite forest/wetland is generated. */
export function buildAnimalWorldPlan(
  seed: string,
  view: OpenWorldRenderView,
  assets: readonly AssetManifestEntry[],
  wildlifePatches: readonly WildlifeCellPatch[] = [],
  authoredHabitats: readonly AnimalHabitat[] = starterAnimalHabitats,
): AnimalPopulationPlan {
  if (view.plannedTerrain && authoredHabitats === starterAnimalHabitats)
    throw Error("Generated habitat layout required");
  // Avoid accepting an unbounded generated catalog as a single active window.
  if (wildlifePatches.length > 128) throw new Error("Provide only local wildlife cell patches");
  const focus = animalPopulationPlanFocus(view.worldPosition);
  const nearby = (habitat: AnimalHabitat) => distanceToBounds(focus, habitat.bounds) <= planRadius;
  const withinWorld = (b: WorldBounds) => {
    const w = view.worldScene.bounds;
    return b.minX >= w.minX && b.maxX <= w.maxX && b.minZ >= w.minZ && b.maxZ <= w.maxZ;
  };
  const authored = authoredHabitats.filter(nearby).flatMap(chickenYardHabitats);
  const generated = wildlifePatches.flatMap((patch) => {
    const habitat = makeSeededWildlifeHabitat(seed, patch);
    if (
      !habitat ||
      !nearby(habitat) ||
      !withinWorld(habitat.bounds) ||
      authoredHabitats.some((h) => overlapsArea(h.bounds, habitat.bounds)) ||
      view.reservedBounds.some((b) => boundsOverlap(b, habitat.bounds))
    )
      return [];
    return [habitat];
  });
  const habitats = [...authored, ...generated]
    .sort(
      (a, b) =>
        distanceToBounds(focus, a.bounds) - distanceToBounds(focus, b.bounds) ||
        (a.id < b.id ? -1 : a.id > b.id ? 1 : 0),
    )
    .slice(0, maxNearbyHabitats);
  return buildAnimalPopulationPlan(seed, habitats, [
    ...animalWorldObstacles(view, assets),
    ...(view.plannedTerrain ? [] : canonicalHabitatObstacles(view, habitats)),
  ]);
}

/** Starter ecology is keyed by the canonical chunk, not the changing frame pose. */
export function animalPlanForChunk(
  position: Vector3Like,
  assets: readonly AssetManifestEntry[],
  stageId: string | null,
  unlockedCaseIds: string[],
) {
  const focus = animalPopulationPlanFocus(position);
  const view = selectOpenWorldView({ ...defaultGameState, unlockedCaseIds }, focus, null, stageId);
  const farmView = composeFarmVehicleWorld(
    view,
    initialFarmVehicleSession(availableFarmVehicleSite),
  );
  const composed = composeActivityWorld(farmView, farmView.worldScene, null).worldView;
  return buildAnimalWorldPlan("pig-game-starter-v1", composed, assets);
}

/** Cache-friendly canonical generated ecology per stable owner chunk. Native
 * terrain grade and facility transforms are actual, not live render overlays. */
export function plannedAnimalPlanForChunk(
  bound: BoundTerrain,
  position: Vector3Like,
  assets: readonly AssetManifestEntry[],
  stageId: string | null,
  unlockedCaseIds: string[],
) {
  const focus = animalPopulationPlanFocus(position);
  const generated = selectPlannedOpenWorldView(
    { ...defaultGameState, unlockedCaseIds },
    bound,
    focus,
    null,
    stageId,
  );
  const farmView = composeFarmVehicleWorld(
    generated.view,
    initialFarmVehicleSession(generated.farmVehicle.site),
    generated.farmVehicle,
  );
  const composed = composeActivityWorld(
    farmView,
    farmView.worldScene,
    null,
    generated.activities,
  ).worldView;
  return buildAnimalWorldPlan(
    String(bound.authority.identity.seed),
    composed,
    assets,
    [],
    generated.habitats,
  );
}
