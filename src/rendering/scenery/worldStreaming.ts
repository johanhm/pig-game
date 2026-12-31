import type {
  NavigationNode,
  Vector3Like,
  WorldBounds,
  WorldInteractable,
  WorldLevelConfig,
} from "../../domain/model";
import type { WorldRegionRenderData } from "../../domain/world/types";

export type RegionLod = "detail" | "silhouette" | "unloaded";
export type RegionStreamBounds = { id: string; bounds: WorldBounds };
export type RegionLevels = Readonly<Record<string, RegionLod>>;

const detailEnter = 36;
const detailExit = 44;
const silhouetteEnter = 110;
const silhouetteExit = 125;

export function distanceToRegion(position: Vector3Like, bounds: WorldBounds) {
  const dx = Math.max(bounds.minX - position.x, 0, position.x - bounds.maxX);
  const dz = Math.max(bounds.minZ - position.z, 0, position.z - bounds.maxZ);
  return Math.hypot(dx, dz);
}

export function nextRegionLod(previous: RegionLod, distance: number): RegionLod {
  if (!Number.isFinite(distance) || distance < 0) return "unloaded";
  if (previous === "detail" && distance <= detailExit) return "detail";
  if (distance <= detailEnter) return "detail";
  if ((previous === "silhouette" || previous === "detail") && distance <= silhouetteExit)
    return "silhouette";
  if (distance <= silhouetteEnter) return "silhouette";
  return "unloaded";
}

/** A stable record avoids re-rendering static region geometry while driving inside one LOD. */
export function updateRegionLevels(
  regions: readonly RegionStreamBounds[],
  position: Vector3Like,
  previous: RegionLevels = {},
): RegionLevels {
  const entries = regions.map(
    (region) =>
      [
        region.id,
        nextRegionLod(previous[region.id] ?? "unloaded", distanceToRegion(position, region.bounds)),
      ] as const,
  );
  if (
    entries.length === Object.keys(previous).length &&
    entries.every(([id, lod]) => previous[id] === lod)
  )
    return previous;
  return Object.fromEntries(entries);
}

export function intersectsSiteReserve(
  position: Vector3Like,
  radius: number,
  regions: readonly WorldBounds[],
): boolean {
  return regions.some((bounds) => distanceToRegion(position, bounds) <= radius);
}

export function worldToLocal(position: Vector3Like, origin: Vector3Like, yaw = 0): Vector3Like {
  const x = position.x - origin.x,
    z = position.z - origin.z,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  return { x: c * x - s * z || 0, y: position.y - origin.y, z: s * x + c * z || 0 };
}

/** Geometry can emit local author records; the command boundary always receives the canonical global one. */
export function canonicalInteraction(
  local: WorldInteractable,
  globalById: ReadonlyMap<string, WorldInteractable>,
): WorldInteractable | undefined {
  return globalById.get(local.id);
}

/** The visual road layer never draws a far farm's internal path graph or miniature duplicate. */
export function buildWorldRoadScenery(
  worldScene: WorldLevelConfig,
  roadNodes: readonly NavigationNode[],
  regions: readonly WorldRegionRenderData[],
): WorldLevelConfig {
  const siteInteractionIds = new Set(
    regions.flatMap((region) => region.localScene.interactables.map((item) => item.id)),
  );
  const authoredSceneIds = new Set(regions.map((region) => region.localScene.sceneId));
  return {
    ...worldScene,
    kind: "overworld",
    navigationNodes: [...roadNodes],
    interactables: worldScene.interactables.filter(
      (item) =>
        !siteInteractionIds.has(item.id) &&
        !(
          item.interactionType === "travel" &&
          item.destinationSceneId &&
          authoredSceneIds.has(item.destinationSceneId)
        ),
    ),
  };
}
