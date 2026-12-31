import { groundedFootpathCells } from "./groundedFootpaths";
import { TerrainMaterial } from "../../domain/terrain";
import type { TerrainReader } from "../../domain/world/terrainCollision";
const path = {
  id: "path",
  start: { x: 0.5, y: 2, z: 0.5 },
  end: { x: 4.5, y: 3, z: 0.5 },
  width: 1,
  surface: "gravel" as const,
};
describe("actual grounded footpath surfaces", () => {
  it("follows supported one-metre steps, never unknown cells or duplicate road overlay", () => {
    const read: TerrainReader = ([x, y]) =>
      x === 3
        ? "unready"
        : x === 2
          ? TerrainMaterial.Air
          : y < (x >= 4 ? 3 : 2)
            ? TerrainMaterial.Soil
            : TerrainMaterial.Air;
    expect(groundedFootpathCells([path], read, [{ x: 1, z: 0 }])).toEqual([
      { x: 0, y: 2, z: 0, surface: "gravel" },
      { x: 4, y: 3, z: 0, surface: "gravel" },
    ]);
  });
});
