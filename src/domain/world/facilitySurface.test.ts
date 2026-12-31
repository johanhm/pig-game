import { describe, expect, it } from "vitest";
import { flatTerrainFootprintSupported, readyStandingSurface } from "./facilitySurface";
import { TerrainMaterial } from "../terrain";
import type { TerrainReader } from "./terrainCollision";
describe("actual facility occupancy", () => {
  const bounds = { minX: -1.25, maxX: 1.25, minZ: -1.25, maxZ: 1.25 };
  const read: TerrainReader = ([, y]) => (y < 14 ? TerrainMaterial.Grass : TerrainMaterial.Air);
  it("accepts verified elevated support and rejects unsupported, stale and obstructed cells", () => {
    expect(flatTerrainFootprintSupported(read, bounds, 14, 3)).toBe(true);
    expect(flatTerrainFootprintSupported(read, bounds, 0, 3)).toBe(false);
    expect(
      flatTerrainFootprintSupported(
        ([x, y, z]) => (x === 0 && z === 0 && y === 13 ? "unready" : read([x, y, z])),
        bounds,
        14,
      ),
    ).toBe(false);
    expect(
      flatTerrainFootprintSupported(
        ([x, y, z]) => (x === 0 && z === 0 && y === 13 ? TerrainMaterial.Air : read([x, y, z])),
        bounds,
        14,
      ),
    ).toBe(false);
    expect(
      flatTerrainFootprintSupported(
        ([x, y, z]) => (x === 0 && z === 0 && y === 14 ? TerrainMaterial.Stone : read([x, y, z])),
        bounds,
        14,
      ),
    ).toBe(false);
    expect(readyStandingSurface(read, { x: 0, y: 14.001, z: 0 })).toBe(true);
    expect(readyStandingSurface(read, { x: 0, y: 12, z: 0 })).toBe(false);
  });
});
