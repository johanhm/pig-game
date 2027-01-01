import type { GameState, SceneId, Vector3Like, WorldBounds } from "../domain/model";
import type { OpenWorldRenderView } from "../domain/world/types";
import { getActiveStage } from "../domain/detective";
import { campaign } from "../content/story/campaign";
import type { GeneratedPlannedWorld } from "./plannedOpenWorldView";
import {
  homeFarmMapId,
  homeFarmLocationName,
  homeFarmMapSites,
  homePastureMapId,
  homeOrchardMapId,
} from "./homeFarm";
import {
  type MapDiscovery,
  type MapPoint,
  type MapPublicSite,
  type MapRoadSegment,
  type MapVisitObservation,
  type SurfaceMapCell,
  mapCellAt,
  mapCellKey,
  mapLayerAt,
  knownRoadSegments,
} from "../domain/world/mapDiscovery";

import {
  cardinalLabel,
  yawToMapBearing,
  mapBearingTo,
  type WorldMapMarker,
  type WorldMapView,
} from "../domain/world/mapView";
export {
  cardinalLabel,
  yawToMapBearing,
  mapBearingTo,
  normalizeBearing,
  type WorldMapMarker,
  type WorldMapView,
} from "../domain/world/mapView";

export { worldMapKey, decodeMapCheckpoint, type MapCheckpoint } from "../domain/world/mapDiscovery";
const siteLabels: Readonly<Record<string, string>> = {
  hub: "Önkis landsväg",
  solglantan: "Solgläntan",
  kvallsviken: "Kvällsviken",
  granbacka: "Granbacka",
  tulpanfarmen: "Tulpanfarmen",
};
const roleScene: Readonly<Record<string, SceneId>> = {
  hub: "overworld",
  solglantan: "solglantan-farm",
  kvallsviken: "kvallsviken-farm",
  granbacka: "granbacka-farm",
  tulpanfarmen: "tulpanfarmen-farm",
};
export function actualMapRoads(view: OpenWorldRenderView): MapRoadSegment[] {
  if (!view.plannedTerrain) return [];
  const nodes = new Map(view.roadNavigationNodes.map((n) => [n.id, n]));
  const roads: MapRoadSegment[] = [];
  for (const node of nodes.values())
    for (const id of node.links) {
      const other = nodes.get(id);
      if (!other || node.id >= id || !other.links.includes(node.id)) continue;
      roads.push({
        id: `${node.id}|${id}`,
        from: { x: node.position.x, z: node.position.z },
        to: { x: other.position.x, z: other.position.z },
      });
    }
  return roads;
}
/** Candidate sites for the visit recorder only, not a public rendering list.
 * Actual first-hand visit/quest visibility determines publication below. */
export function actualMapSites(world: GeneratedPlannedWorld): MapPublicSite[] {
  const starter: MapPublicSite[] = world.sitePlan.sites.map((s) => ({
    id: `map.site.${s.record.roleId}`,
    label: siteLabels[s.record.roleId] ?? "Gård",
    kind: s.record.roleId === "hub" ? "hub" : "farm",
    position: s.entry,
    ...(s.record.roleId !== "hub" ? { regionId: s.record.roleId } : {}),
  }));
  const regional: MapPublicSite[] = (world.view.plannedTerrain?.regionalFarms ?? []).map((r) => ({
    id: `map.site.${r.id}`,
    label: "Gård längs vägen",
    kind: "farm",
    position: r.position,
  }));
  return [...starter, ...homeFarmMapSites(world), ...regional];
}
export interface WorldMapInput {
  readonly world: GeneratedPlannedWorld;
  readonly state: GameState;
  readonly worldKey: string;
  readonly discovery: MapDiscovery;
  readonly position: Vector3Like;
  readonly surfaceY: number | null;
  readonly movingMode: MapVisitObservation["movingMode"];
  readonly yaw: number | null;
  readonly selectedId?: string | null;
}
function inVisitedCell(discovery: MapDiscovery, p: MapPoint) {
  const [x, z] = mapCellAt(p);
  return Object.prototype.hasOwnProperty.call(discovery.surfaceCells, mapCellKey(x, z));
}
function visibleSites(
  input: WorldMapInput,
  active: ReturnType<typeof getActiveStage>,
): WorldMapMarker[] {
  const { world, state, discovery } = input;
  const seenScenes = new Set<SceneId>();
  for (const stage of campaign.stages) {
    if (stage === active || state.detective.completedStageIds.includes(stage.id))
      for (const scene of stage.sceneIds) seenScenes.add(scene);
  }
  for (const [scene, ids] of Object.entries(state.discoveredInteractablesByScene))
    if (ids.length) seenScenes.add(scene as SceneId);
  const discovered = new Map(discovery.sites.map((s) => [s.id, s]));
  const visible = new Map<string, WorldMapMarker>();
  for (const site of actualMapSites(world)) {
    const role = site.regionId ?? (site.kind === "hub" ? "hub" : null);
    const visited =
      discovered.has(site.id) ||
      inVisitedCell(discovery, site.position) ||
      (!!role &&
        role !== "hub" &&
        world.view.currentRegionId === role &&
        mapLayerAt(input.position, input.surfaceY, input.movingMode) === "surface");
    const publicQuest = role !== null && seenScenes.has(roleScene[role]);
    if (
      site.kind === "hub" ||
      site.id === homeFarmMapId ||
      site.id === homePastureMapId ||
      site.id === homeOrchardMapId ||
      visited ||
      publicQuest
    )
      visible.set(site.id, { ...site, visited });
  }
  // Retain previously visited genuine regional sites after their streaming
  // window is gone. Starter markers always come from the authoritative plan,
  // never from stale checkpoint coordinates.
  for (const site of discovery.sites) {
    if (
      visible.has(site.id) ||
      site.regionId ||
      site.kind !== "farm" ||
      !site.id.startsWith("map.site.region.v3.")
    )
      continue;
    visible.set(site.id, { ...site, label: "Gård längs vägen", visited: true });
  }
  return [...visible.values()].sort((a, b) =>
    a.kind === b.kind
      ? a.label.localeCompare(b.label, "sv") || a.id.localeCompare(b.id)
      : a.kind === "hub"
        ? -1
        : 1,
  );
}
function boundsForMap(
  position: MapPoint,
  cells: readonly SurfaceMapCell[],
  markers: readonly WorldMapMarker[],
): WorldBounds {
  let minX = position.x - 24,
    maxX = position.x + 24,
    minZ = position.z - 24,
    maxZ = position.z + 24;
  for (const cell of cells) {
    minX = Math.min(minX, cell.x * 8);
    maxX = Math.max(maxX, (cell.x + 1) * 8);
    minZ = Math.min(minZ, cell.z * 8);
    maxZ = Math.max(maxZ, (cell.z + 1) * 8);
  }
  for (const site of markers) {
    minX = Math.min(minX, site.position.x - 8);
    maxX = Math.max(maxX, site.position.x + 8);
    minZ = Math.min(minZ, site.position.z - 8);
    maxZ = Math.max(maxZ, site.position.z + 8);
  }
  return { minX: minX - 8, maxX: maxX + 8, minZ: minZ - 8, maxZ: maxZ + 8 };
}
/** A genuine read model. No evidenceTargets, NPC coordinates, terrain feature
 * descriptors or future hidden locations enter the map publication path. */
export function buildWorldMapView(input: WorldMapInput): WorldMapView {
  if (input.discovery.worldKey !== input.worldKey || !input.world.view.plannedTerrain)
    throw Error("Mismatched or unavailable generated-world map");
  const { state, discovery, position, world } = input;
  const active = getActiveStage(campaign, state.detective),
    markers = visibleSites(input, active);
  const selected = markers.find((m) => m.id === input.selectedId);
  const goalCandidates = markers.filter(
    (m) => m.regionId && active?.sceneIds.includes(roleScene[m.regionId]),
  );
  // A quest's public destination is only directional guidance to the farm
  // itself, never a marker for an undiscovered clue or an answer.
  const goal = selected ?? (goalCandidates.length === 1 ? goalCandidates[0] : null);
  const surfaceCells = discovery.surfaceOrder
    .map((key) => discovery.surfaceCells[key])
    .filter(Boolean);
  const roads = new Map(discovery.roadOrder.map((id) => [id, discovery.roads[id]]));
  for (const road of knownRoadSegments(actualMapRoads(world.view), discovery.surfaceCells))
    roads.set(road.id, road);
  const layer = mapLayerAt(position, input.surfaceY, input.movingMode),
    bearing = yawToMapBearing(input.yaw);
  const caveFocus =
    layer === "cave" ? position : (discovery.caves[discovery.caves.length - 1]?.position ?? null);
  const caveVisits = caveFocus
    ? discovery.caves.filter(
        (c) =>
          Math.hypot(c.position.x - caveFocus.x, c.position.z - caveFocus.z) <= 64 &&
          Math.abs(c.position.y - caveFocus.y) <= 2,
      )
    : [];
  // A trail connector is valid only between two actual displayed visits in the
  // same local depth band; don't reveal a route outside the visible slice.
  const caveKeys = new Set(
    caveVisits.map((c) => [c.position.x, c.position.y, c.position.z].join(",")),
  );
  const localCaves = caveVisits.map((c) => ({
    ...c,
    previous:
      c.previous && caveKeys.has([c.previous.x, c.previous.y, c.previous.z].join(","))
        ? c.previous
        : null,
  }));
  return {
    worldKey: input.worldKey,
    position,
    layer,
    bearing,
    headingLabel: cardinalLabel(bearing),
    location:
      layer === "cave"
        ? "Under marken"
        : (homeFarmLocationName(world, position) ??
          siteLabels[world.view.currentRegionId ?? "hub"] ??
          "Landsbygden"),
    objective: active?.objective ?? "Utforska landsbygden",
    markers,
    selectedId: selected?.id ?? null,
    goalId: goal?.id ?? null,
    goalBearing: layer === "surface" && goal ? mapBearingTo(position, goal.position) : null,
    surfaceCells,
    roads: [...roads.values()],
    tracks: discovery.tracks.filter((p) => inVisitedCell(discovery, p)),
    caveVisits: localCaves,
    caveFocus,
    depth:
      layer === "cave" && input.surfaceY !== null
        ? Math.max(0, Math.round(input.surfaceY - position.y))
        : null,
    bounds: boundsForMap(position, surfaceCells, markers),
    truncated: discovery.truncated,
  };
}
