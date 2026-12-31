import type { Vector3Like, WorldBounds } from "../model";
import type { TerrainReader } from "./terrainCollision";
import { TerrainMaterial, isCellCoord } from "../terrain";
import { farmFootprint, type FarmVehicleSite } from "../farmActivity/worldSession";
import type { FarmVehiclePose, DeliveryState } from "../farmActivity/tow";

/** Exact stable support at the prepared facility's first-Air Y. For live use,
 * unknown/unloaded voxels fail closed. No inferred support from decorative planes. */
export function flatTerrainFootprintSupported(
  read: TerrainReader,
  bounds: WorldBounds,
  groundY: number,
  headroom = 2,
): boolean {
  if (
    ![bounds.minX, bounds.maxX, bounds.minZ, bounds.maxZ, groundY, headroom].every(
      Number.isFinite,
    ) ||
    !Number.isInteger(groundY) ||
    !Number.isInteger(headroom) ||
    headroom < 1 ||
    headroom > 8 ||
    bounds.maxX <= bounds.minX ||
    bounds.maxZ <= bounds.minZ ||
    (Math.ceil(bounds.maxX) - Math.floor(bounds.minX)) *
      (Math.ceil(bounds.maxZ) - Math.floor(bounds.minZ)) >
      4096
  )
    return false;
  for (let x = Math.floor(bounds.minX); x < Math.ceil(bounds.maxX); x++)
    for (let z = Math.floor(bounds.minZ); z < Math.ceil(bounds.maxZ); z++) {
      const floor = [x, groundY - 1, z];
      if (!isCellCoord(floor)) return false;
      const support = read(floor);
      if (typeof support !== "number" || support === TerrainMaterial.Air) return false;
      for (let y = groundY; y < groundY + headroom; y++)
        if (read([x, y, z]) !== TerrainMaterial.Air) return false;
    }
  return true;
}
export function readyFarmVehicleSurface(
  read: TerrainReader,
  site: FarmVehicleSite,
  tractor: FarmVehiclePose,
  delivery: DeliveryState,
): boolean {
  const y = site.home.position.y;
  return (
    flatTerrainFootprintSupported(read, farmFootprint(tractor, "tractor"), y, 3) &&
    flatTerrainFootprintSupported(read, farmFootprint(delivery.trailer.pose, "trailer"), y, 3)
  );
}
/** Local single-voxel-column clearance for a standing/walking interaction target. */
export function readyStandingSurface(
  read: TerrainReader,
  position: Vector3Like,
  radius = 0.25,
): boolean {
  return (
    flatTerrainFootprintSupported(
      read,
      {
        minX: position.x - radius,
        maxX: position.x + radius,
        minZ: position.z - radius,
        maxZ: position.z + radius,
      },
      Math.round(position.y),
      2,
    ) && Math.abs(position.y - Math.round(position.y)) < 0.08
  );
}
