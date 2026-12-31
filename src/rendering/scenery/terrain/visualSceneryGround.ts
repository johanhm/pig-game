import { CHUNK_SIZE } from "../../../domain/terrain";
import type { Vector3Like, WorldBounds } from "../../../domain/model";
import type {
  CoordinateTuple,
  OpenWorldRenderView,
  WorldLandmark,
  WorldPlacement,
  WorldRegionRenderData,
} from "../../../domain/world/types";
import type { AssetManifestEntry } from "../../../domain/world/types";
import type { TerrainVisualCoverage } from "./visualTerrainCoverage";

export const noCoverageSubscription = () => () => undefined;
export const noCoverageSnapshot = () => 0;

export function toWorldPoint(
  local: CoordinateTuple,
  origin: Vector3Like,
  yaw = 0,
): CoordinateTuple {
  const [x, y, z] = local,
    c = Math.cos(yaw),
    s = Math.sin(yaw);
  return [origin.x + c * x + s * z, origin.y + y, origin.z - s * x + c * z];
}
function footprint(
  coverage: TerrainVisualCoverage,
  center: CoordinateTuple,
  hx: number,
  hz: number,
  yaw = 0,
  expectedSnapshot?: number,
) {
  const [x, y, z] = center;
  if (!coverage.supports(center, expectedSnapshot)) return false;
  // Every corner of a wide grounded asset must have the same visible surface.
  for (const dx of [-hx, hx])
    for (const dz of [-hz, hz]) {
      if (!coverage.supports(toWorldPoint([dx, 0, dz], { x, y, z }, yaw), expectedSnapshot))
        return false;
    }
  return true;
}
/** A flat road/footpath quad must agree across the actual visible cell,
 * not merely intersect a sloping coarse triangle at its center. */
export function surfaceCellGrounded(
  coverage: TerrainVisualCoverage,
  x: number,
  y: number,
  z: number,
  expectedSnapshot?: number,
) {
  return footprint(coverage, [x + 0.5, y, z + 0.5], 0.475, 0.475, 0, expectedSnapshot);
}
export function landmarkGrounded(
  coverage: TerrainVisualCoverage,
  region: WorldRegionRenderData,
  landmark: WorldLandmark,
  expectedSnapshot?: number,
) {
  const center = toWorldPoint(landmark.position, region.origin, region.yaw);
  if (landmark.kind === "spruce") return coverage.supports(center, expectedSnapshot);
  const halfX = (landmark.kind === "barn" ? 1.4 : 2.95) * landmark.scale;
  const halfZ = (landmark.kind === "barn" ? 1.1 : 1.6) * landmark.scale;
  return footprint(coverage, center, halfX, halfZ, region.yaw, expectedSnapshot);
}

/** Detailed template contains authored flat-pad structures, fences, trails and
 * vegetation across its full bounds. Test corners and each covered column;
 * if a piece of the pad is still pending, retain only individually supported
 * far landmarks until the entire detailed view can be presented coherently. */
export function regionGrounded(
  coverage: TerrainVisualCoverage,
  region: WorldRegionRenderData,
  expectedSnapshot?: number,
) {
  const { minX, maxX, minZ, maxZ } = region.bounds,
    y = region.origin.y;
  if (!coverage.supports([region.origin.x, y, region.origin.z], expectedSnapshot)) return false;
  const test = (bounds: WorldBounds) => {
    if (
      ![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ, y].every(Number.isFinite) ||
      bounds.minX >= bounds.maxX ||
      bounds.minZ >= bounds.maxZ
    )
      return false;
    for (const x of [bounds.minX + 0.05, bounds.maxX - 0.05])
      for (const z of [bounds.minZ + 0.05, bounds.maxZ - 0.05])
        if (!coverage.supports([x, y, z], expectedSnapshot)) return false;
    for (
      let x = Math.floor(bounds.minX / CHUNK_SIZE);
      x <= Math.floor((bounds.maxX - 1e-4) / CHUNK_SIZE);
      x++
    )
      for (
        let z = Math.floor(bounds.minZ / CHUNK_SIZE);
        z <= Math.floor((bounds.maxZ - 1e-4) / CHUNK_SIZE);
        z++
      ) {
        const a = Math.max(bounds.minX, x * CHUNK_SIZE),
          b = Math.min(bounds.maxX, (x + 1) * CHUNK_SIZE),
          c = Math.max(bounds.minZ, z * CHUNK_SIZE),
          d = Math.min(bounds.maxZ, (z + 1) * CHUNK_SIZE);
        if (!coverage.supports([(a + b) / 2, y, (c + d) / 2], expectedSnapshot)) return false;
      }
    return true;
  };
  return test({ minX, maxX, minZ, maxZ });
}
export function placementGrounded(
  coverage: TerrainVisualCoverage,
  world: OpenWorldRenderView,
  placement: WorldPlacement,
  asset: AssetManifestEntry,
  expectedSnapshot?: number,
) {
  const [x, y, z] = placement.pose.position;
  // Evidence documents may rest at 1.2m on a board. Their authored inspection
  // standoff explicitly declares the correct pad ground, not the paper height.
  const evidence = world.evidenceTargets.find((t) => t.placementId === placement.entityId);
  const region = world.regions.find((r) => r.id === placement.regionId);
  const ground = evidence?.standoff[1] ?? region?.origin.y ?? Math.floor(y + 1e-4);
  const center: CoordinateTuple = [x, ground, z];
  if (
    asset.origin.pivot !== "ground-center" ||
    Math.abs(y - ground) > 1e-4 ||
    placement.entityId.startsWith("marker.")
  )
    return coverage.supports(center, expectedSnapshot);
  const [sx, , sz] = placement.pose.scale;
  const hx = Math.max(Math.abs(asset.localBounds.min[0]), Math.abs(asset.localBounds.max[0])) * sx;
  const hz = Math.max(Math.abs(asset.localBounds.min[2]), Math.abs(asset.localBounds.max[2])) * sz;
  return footprint(coverage, center, hx, hz, placement.pose.yaw, expectedSnapshot);
}
