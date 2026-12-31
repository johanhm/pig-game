import { isCellCoord, TerrainMaterial, type CellCoord } from "../terrain";
import { validPosition, voxelReader, miningAuthority } from "./occupancy";
import type { MiningAccess, MiningPosition, MiningWorld } from "./types";
export const SCAN_RADIUS = 8;
export const SCAN_STRIDE = 2;
export interface ScannerSample {
  readonly offset: CellCoord;
  readonly kind: "cavity" | "gem" | "unknown";
}
export interface ScannerField {
  readonly origin: CellCoord;
  readonly radius: number;
  readonly stride: number;
  readonly samples: readonly ScannerSample[];
}
/** Abstract fictional dashboard scanner, quantized to local 2-cell bins. No chunk
 * outside its radius is queried, no exact gem coordinate is returned, and a bin
 * with any unready cell remains unknown. Ordinary outside air isn't a cavern. */
export function scanNearby(
  world: MiningWorld,
  access: MiningAccess,
  position: MiningPosition,
): ScannerField {
  if (!validPosition(position)) throw new RangeError("Invalid scanner origin");
  const origin: CellCoord = [
    Math.floor(position[0]),
    Math.floor(position[1]),
    Math.floor(position[2]),
  ];
  if (!isCellCoord(origin)) throw new RangeError("Scanner outside terrain lattice");
  const authority = miningAuthority(world);
  const read = voxelReader(world, access),
    claims = new Set(world.resourceClaims),
    samples: ScannerSample[] = [];
  for (let x = -SCAN_RADIUS; x <= SCAN_RADIUS; x += SCAN_STRIDE)
    for (let y = -SCAN_RADIUS; y <= SCAN_RADIUS; y += SCAN_STRIDE)
      for (let z = -SCAN_RADIUS; z <= SCAN_RADIUS; z += SCAN_STRIDE) {
        if (x * x + y * y + z * z > SCAN_RADIUS ** 2) continue;
        let unknown = false,
          cavity = false,
          gem = false;
        for (let dx = 0; dx < SCAN_STRIDE; dx++)
          for (let dy = 0; dy < SCAN_STRIDE; dy++)
            for (let dz = 0; dz < SCAN_STRIDE; dz++) {
              const rx = x + dx,
                ry = y + dy,
                rz = z + dz;
              if (rx * rx + ry * ry + rz * rz > SCAN_RADIUS ** 2) continue;
              const cell: CellCoord = [origin[0] + rx, origin[1] + ry, origin[2] + rz],
                material = read(cell);
              if (material === "unready" || material === "outside") {
                unknown = true;
                continue;
              }
              if (
                material === TerrainMaterial.Air &&
                cell[1] < authority.surfaceHeight(cell[0], cell[2]) - 4
              )
                cavity = true;
              if (material === TerrainMaterial.Gem && !claims.has(authority.claimId(cell)))
                gem = true;
            }
        const kind = unknown ? "unknown" : gem ? "gem" : cavity ? "cavity" : null;
        if (kind) samples.push({ offset: [x, y, z], kind });
      }
  return { origin, radius: SCAN_RADIUS, stride: SCAN_STRIDE, samples };
}
