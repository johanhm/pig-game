import type { NavigationNode, WorldInteractable, WorldBounds, Vector3Like } from "../domain/model";
import type {
  OpenWorldRenderView,
  WorldFootpath,
  WorldInteractionBinding,
} from "../domain/world/types";
import {
  addNavigationNode,
  linkNavigationNodes,
  worldGridNodeId,
} from "../domain/world/navigation";
import {
  farmBoardStandoff,
  type FarmVehicleSession,
  type FarmVehicleSite,
} from "../domain/farmActivity/worldSession";
import { farmVehicleSite, farmVehicleReservation } from "../content/world/farmVehicleSite";
import { farmVehicleAssets } from "../content/world/farmVehicleAssets";

export const availableFarmVehicleAssets = farmVehicleAssets;
export const availableFarmVehicleSite = farmVehicleSite;
export { farmVehicleReservation };
/** Composer supplies reciprocal links separately so the canonical world selector
 * can add nodes and links without mutating its existing road/farm/evidence graph. */
export interface GeneratedFarmVehicleLayout {
  readonly site: FarmVehicleSite;
  readonly reservation: WorldBounds;
  readonly walkway: readonly {
    readonly id: string;
    readonly position: Vector3Like;
    readonly anchorId: string;
    readonly anchorPosition?: Vector3Like;
  }[];
}
export const authoredFarmVehicleLayout: GeneratedFarmVehicleLayout = {
  site: farmVehicleSite,
  reservation: farmVehicleReservation,
  walkway: [
    {
      id: "sol-field.entry",
      position: { x: 30, y: 0, z: -73.5 },
      anchorId: worldGridNodeId(1, -3),
      anchorPosition: { x: 26, y: 0, z: -78 },
    },
  ],
};
function buildData(session: FarmVehicleSession | null, layout: GeneratedFarmVehicleLayout) {
  const { site } = layout;
  const entry = "sol-field.entry",
    board = "sol-field.board";
  const standoff = session ? farmBoardStandoff(site, session) : null;
  const nodes: NavigationNode[] = layout.walkway.map((n) => ({
    id: n.id,
    position: n.position,
    links: [],
  }));
  const links: [string, string][] = layout.walkway.map((n) => [n.anchorId, n.id]);
  const footpaths: WorldFootpath[] = layout.walkway.map((n) => {
    const from = n.anchorPosition ?? layout.walkway.find((a) => a.id === n.anchorId)?.position;
    if (!from) throw Error(`Missing farm vehicle approach position ${n.anchorId}`);
    return {
      id: n.id === "sol-field.entry" ? "sol-field.path" : `sol-field.path.${n.id}`,
      start: from,
      end: n.position,
      width: 1.6,
      surface: "gravel",
    };
  });
  const interactions: WorldInteractable[] = [];
  const bindings: WorldInteractionBinding[] = [];
  if (standoff && session && !session.occupied) {
    nodes.push({ id: board, position: standoff, links: [] });
    links.push([entry, board]);
    interactions.push({
      id: site.boardId,
      label: "Gårdstraktorn",
      prompt: "Kör traktorn",
      description: "Koppla släpet, leverera hö eller prova en liten tidtagningsbana.",
      position: session.tractor.position,
      navigationNodeId: board,
      radius: 3.5,
      interactionType: "vehicle",
      sceneId: "overworld",
    });
    bindings.push({ interactableId: site.boardId, regionId: null, legacySceneId: "overworld" });
  }
  return {
    site,
    reservation: layout.reservation,
    nodes,
    links,
    footpaths,
    interactions,
    bindings,
    assets: availableFarmVehicleAssets,
  };
}

const occupiedWorldData = buildData(null, authoredFarmVehicleLayout);
export function buildFarmVehicleWorldData(
  session: FarmVehicleSession,
  layout: GeneratedFarmVehicleLayout = authoredFarmVehicleLayout,
) {
  if (session.occupied && layout === authoredFarmVehicleLayout) return occupiedWorldData;
  return buildData(session.occupied ? null : session, layout);
}
/** Optional complete composition helper: existing car, detective bindings, region
 * and scene identity remain byte-for-byte unchanged. Reservation must also be
 * known before procedural scatter/teaser generation when future layouts change. */
export function composeFarmVehicleWorld(
  base: OpenWorldRenderView,
  session: FarmVehicleSession,
  layout: GeneratedFarmVehicleLayout = authoredFarmVehicleLayout,
): OpenWorldRenderView {
  return composeFarmVehicleWorldData(base, buildFarmVehicleWorldData(session, layout));
}
export function composeFarmVehicleWorldData(
  base: OpenWorldRenderView,
  data: ReturnType<typeof buildFarmVehicleWorldData>,
): OpenWorldRenderView {
  if (base.plannedTerrain && !data.site.terrainBacked)
    throw Error("Generated farm vehicle layout required");
  const navigation = new Map(
    base.worldScene.navigationNodes.map((node) => [
      node.id,
      { ...node, position: { ...node.position }, links: [...node.links] },
    ]),
  );
  for (const node of data.nodes) addNavigationNode(navigation, node);
  for (const [a, b] of data.links) linkNavigationNodes(navigation, a, b);
  const ids = new Set(base.worldScene.interactables.map((item) => item.id));
  if (data.interactions.some((item) => ids.has(item.id)))
    throw new Error("Duplicate farm vehicle interaction");
  const reserveAlreadyPresent = base.placementReservedBounds.some(
    (bounds) =>
      bounds.minX === data.reservation.minX &&
      bounds.maxX === data.reservation.maxX &&
      bounds.minZ === data.reservation.minZ &&
      bounds.maxZ === data.reservation.maxZ,
  );
  return {
    ...base,
    worldScene: {
      ...base.worldScene,
      navigationNodes: [...navigation.values()],
      interactables: [...base.worldScene.interactables, ...data.interactions],
    },
    interactionBindings: [...base.interactionBindings, ...data.bindings],
    footpaths: [...base.footpaths, ...data.footpaths],
    placementReservedBounds: reserveAlreadyPresent
      ? base.placementReservedBounds
      : [...base.placementReservedBounds, data.reservation],
  };
}
