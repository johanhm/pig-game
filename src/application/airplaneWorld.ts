import type { CellCoord } from "../domain/terrain";
import {
  airplaneFootprint,
  airplaneStandoff,
  type AirplaneTerrain,
} from "../domain/airplane/flight";
import type { Vector3Like } from "../domain/model";
import {
  flatTerrainFootprintSupported,
  readyStandingSurface,
} from "../domain/world/facilitySurface";
import { boundsOverlap, placementColliderFootprints } from "../domain/world/spatial";
import type { TerrainAuthority } from "../domain/world/terrainAuthority";
import type { TerrainReader } from "../domain/world/terrainCollision";
import type { AssetManifestEntry, OpenWorldRenderView } from "../domain/world/types";

export function airplaneTerrain(
  authority: TerrainAuthority,
  read: TerrainReader | null,
  view: OpenWorldRenderView,
  assets: readonly AssetManifestEntry[],
  blockedCell?: (cell: CellCoord) => boolean,
): AirplaneTerrain {
  const assetById = new Map(assets.map((a) => [a.assetId, a]));
  const props = view.placements.flatMap((p) => {
    const asset = assetById.get(p.assetId);
    return asset ? placementColliderFootprints(asset, p) : [];
  });
  const trees = (view.plannedTerrain?.trees ?? []).map(({ position: [x, , z] }) => ({
    minX: x - 1,
    maxX: x + 1,
    minZ: z - 1,
    maxZ: z + 1,
  }));
  const cars = (view.worldScene.vehicleActors ?? []).map(({ position: { x, z } }) => ({
    minX: x - 2.7,
    maxX: x + 2.7,
    minZ: z - 2.7,
    maxZ: z + 2.7,
  }));
  const obstacles = [
    ...props,
    ...trees,
    ...cars,
    ...view.reservedBounds,
    ...view.placementReservedBounds,
  ];
  const bounds = view.worldScene.bounds;
  return {
    bounds,
    surfaceY: (x, z) => authority.surfaceHeight(Math.floor(x), Math.floor(z)),
    groundAt(position: Vector3Like, yaw: number) {
      if (!read) return null;
      const ground = authority.surfaceHeight(Math.floor(position.x), Math.floor(position.z));
      const footprint = airplaneFootprint(position, yaw);
      if (
        footprint.minX < bounds.minX ||
        footprint.maxX > bounds.maxX ||
        footprint.minZ < bounds.minZ ||
        footprint.maxZ > bounds.maxZ
      )
        return null;
      // Reject occupied terrain/props before checking loaded collision cells. The
      // starter grass strip is intentionally outside all authored reservations.
      if (obstacles.some((o) => boundsOverlap(o, footprint))) return null;
      if (!flatTerrainFootprintSupported(read, footprint, ground, 3)) return null;
      const exit = airplaneStandoff({ ...position, y: ground }, yaw);
      if (!readyStandingSurface(read, exit)) return null;
      if (blockedCell) {
        for (let x = Math.floor(footprint.minX); x < Math.ceil(footprint.maxX); x++)
          for (let z = Math.floor(footprint.minZ); z < Math.ceil(footprint.maxZ); z++)
            for (let y = ground; y < ground + 3; y++) if (blockedCell([x, y, z])) return null;
        // The exit must also be clear of constructed/dynamic volumes across
        // the same standing footprint and headroom that terrain attests.
        for (let x = Math.floor(exit.x - 0.25); x < Math.ceil(exit.x + 0.25); x++)
          for (let z = Math.floor(exit.z - 0.25); z < Math.ceil(exit.z + 0.25); z++)
            for (let y = ground; y < ground + 2; y++) if (blockedCell([x, y, z])) return null;
      }
      return ground;
    },
  };
}
