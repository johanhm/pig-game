import type { SceneId, Vector3Like, WorldBounds } from "../model";
import type {
  AssetManifestEntry,
  AuthoredWorldRegion,
  CoordinateTuple,
  WorldPlacement,
  WorldRegionId,
} from "./types";

export const WORLD_ROAD_SPACING = 26;
export const WORLD_CHUNK_SIZE = 52;
export const WORLD_RESERVE_MARGIN = 3;

export function translatePosition(local: Vector3Like, origin: Vector3Like): Vector3Like {
  return { x: local.x + origin.x, y: local.y + origin.y, z: local.z + origin.z };
}
export function regionBounds(region: AuthoredWorldRegion, margin = 0): WorldBounds {
  const legacy = region.localBounds;
  const extra = region.localExtensionBounds ?? legacy;
  return {
    minX: region.origin.x + Math.min(legacy.minX, extra.minX) - margin,
    maxX: region.origin.x + Math.max(legacy.maxX, extra.maxX) + margin,
    minZ: region.origin.z + Math.min(legacy.minZ, extra.minZ) - margin,
    maxZ: region.origin.z + Math.max(legacy.maxZ, extra.maxZ) + margin,
  };
}
export function boundsOverlap(a: WorldBounds, b: WorldBounds): boolean {
  return a.minX <= b.maxX && a.maxX >= b.minX && a.minZ <= b.maxZ && a.maxZ >= b.minZ;
}
export function boundsContains(bounds: WorldBounds, p: Vector3Like): boolean {
  return p.x >= bounds.minX && p.x <= bounds.maxX && p.z >= bounds.minZ && p.z <= bounds.maxZ;
}
/** Stable logical area when sampling a noisy boundary. Actual occupancy still
 * derives from the position; hysteresis only retains the previous site nearby. */
export function regionAtWorldPosition(
  regions: readonly AuthoredWorldRegion[],
  position: Vector3Like,
  previousRegionId: WorldRegionId | null = null,
  hysteresis = 1.5,
): WorldRegionId | null {
  const inside = regions.find((r) => boundsContains(regionBounds(r), position));
  if (inside) return inside.id;
  const previous = regions.find((r) => r.id === previousRegionId);
  return previous && boundsContains(regionBounds(previous, Math.max(0, hysteresis)), position)
    ? previous.id
    : null;
}

/** A v2 farm checkpoint is local. Toilet/reveal staging maps are deliberately
 * refused: a separate authored physical anchor is required for their geometry. */
export function legacyPositionToWorld(
  regions: readonly AuthoredWorldRegion[],
  sceneId: SceneId,
  position: Vector3Like,
): Vector3Like | undefined {
  if (!finitePosition(position)) return undefined;
  if (sceneId === "overworld") return { ...position };
  const site = regions.find((r) => r.legacySceneId === sceneId);
  if (!site) return undefined;
  return translatePosition(
    {
      x: Math.max(site.localBounds.minX, Math.min(site.localBounds.maxX, position.x)),
      y: position.y,
      z: Math.max(site.localBounds.minZ, Math.min(site.localBounds.maxZ, position.z)),
    },
    site.origin,
  );
}
/** Conservative footprint for an orthogonal road segment incl its width. */
export function roadBounds(a: Vector3Like, b: Vector3Like, halfWidth = 2): WorldBounds {
  return {
    minX: Math.min(a.x, b.x) - halfWidth,
    maxX: Math.max(a.x, b.x) + halfWidth,
    minZ: Math.min(a.z, b.z) - halfWidth,
    maxZ: Math.max(a.z, b.z) + halfWidth,
  };
}
export function finitePosition(p: Vector3Like): boolean {
  return Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);
}
export function finiteTuple(p: CoordinateTuple): boolean {
  return p.length === 3 && p.every(Number.isFinite);
}
export function worldChunkKey(position: Vector3Like): string {
  return `${Math.floor(position.x / WORLD_CHUNK_SIZE)}:${Math.floor(position.z / WORLD_CHUNK_SIZE)}`;
}
/** Conservative index: an object's unique owner remains worldChunkKey(p.position). */
export function chunksTouching(bounds: WorldBounds): string[] {
  if (
    ![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ].every(Number.isFinite) ||
    bounds.minX > bounds.maxX ||
    bounds.minZ > bounds.maxZ
  )
    throw new Error("Invalid spatial footprint");
  const minX = Math.floor(bounds.minX / WORLD_CHUNK_SIZE);
  const maxX = Math.floor(bounds.maxX / WORLD_CHUNK_SIZE);
  const minZ = Math.floor(bounds.minZ / WORLD_CHUNK_SIZE);
  const maxZ = Math.floor(bounds.maxZ / WORLD_CHUNK_SIZE);
  if ((maxX - minX + 1) * (maxZ - minZ + 1) > 1024)
    throw new Error("Spatial footprint exceeds chunk index budget");
  const keys: string[] = [];
  for (let x = minX; x <= maxX; x++) for (let z = minZ; z <= maxZ; z++) keys.push(`${x}:${z}`);
  return keys;
}
/** World AABB from four scaled native-local XZ corner samples and canonical authored yaw.
 * Account for the native-to-canonical model orientation here, not twice in the adapter. */
export function placementFootprint(
  asset: AssetManifestEntry,
  placement: WorldPlacement,
): WorldBounds {
  const { position, yaw, scale } = placement.pose;
  if (
    !finiteTuple(position) ||
    !finiteTuple(scale) ||
    scale.some((n) => n <= 0) ||
    !Number.isFinite(yaw)
  )
    throw new Error(`Invalid pose ${placement.entityId}`);
  const correction = { "+Z": 0, "+X": -Math.PI / 2, "-Z": Math.PI, "-X": Math.PI / 2 }[
    asset.origin.forward
  ];
  const nativeAngle = yaw + correction;
  const xs: number[] = [];
  const zs: number[] = [];
  for (const x of [asset.localBounds.min[0], asset.localBounds.max[0]])
    for (const z of [asset.localBounds.min[2], asset.localBounds.max[2]]) {
      const nx = x * scale[0],
        nz = z * scale[2];
      xs.push(position[0] + Math.cos(nativeAngle) * nx + Math.sin(nativeAngle) * nz);
      zs.push(position[2] - Math.sin(nativeAngle) * nx + Math.cos(nativeAngle) * nz);
    }
  return {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minZ: Math.min(...zs),
    maxZ: Math.max(...zs),
  };
}

/** Exact line segment versus expanded axis-aligned footprint (including diagonal paths). */
export function segmentIntersectsBounds(
  a: Vector3Like,
  b: Vector3Like,
  box: WorldBounds,
  clearance = 0,
): boolean {
  let first = 0,
    last = 1;
  for (const [start, delta, min, max] of [
    [a.x, b.x - a.x, box.minX - clearance, box.maxX + clearance],
    [a.z, b.z - a.z, box.minZ - clearance, box.maxZ + clearance],
  ]) {
    if (Math.abs(delta) < 1e-10) {
      if (start < min || start > max) return false;
      continue;
    }
    let t0 = (min - start) / delta,
      t1 = (max - start) / delta;
    if (t0 > t1) [t0, t1] = [t1, t0];
    first = Math.max(first, t0);
    last = Math.min(last, t1);
    if (first > last) return false;
  }
  return true;
}

/** Only world-owned colliders participate. Transform explicit local shape bounds;
 * visual extents are not colliders, and legacy bridge items never add duplicates. */
export function placementColliderFootprints(
  asset: AssetManifestEntry,
  placement: WorldPlacement,
): readonly WorldBounds[] {
  if (placement.renderOwnership === "legacy-bridge" || asset.colliderOwner !== "world") return [];
  return asset.colliders.map((c) => {
    const [cx, cy, cz] = c.center;
    const half = c.kind === "box" ? c.halfExtents : ([c.radius, c.height / 2, c.radius] as const);
    return placementFootprint(
      {
        ...asset,
        localBounds: {
          min: [cx - half[0], cy - half[1], cz - half[2]],
          max: [cx + half[0], cy + half[1], cz + half[2]],
        },
      },
      placement,
    );
  });
}
