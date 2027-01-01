import { describe, expect, it } from "vitest";
import { TerrainMaterial, type CellCoord } from "../../domain/terrain";
import { createRawTerrainAuthority } from "../../domain/world/terrainAuthority";
import { aimedCell, validDigTarget, TerrainAimCache } from "./terrainAiming";
import type { TerrainReader } from "../../domain/world/terrainCollision";

const authority = createRawTerrainAuthority({ seed: 1, generatorVersion: 1 });
const feet = [0.5, 1, 0.5] as const;
const forward = [0, 0, -1] as const;
const readCells =
  (...solids: [CellCoord, TerrainMaterial][]): TerrainReader =>
  (cell) =>
    solids.find(([target]) => target.every((n, i) => n === cell[i]))?.[1] ?? TerrainMaterial.Air;

describe("accessible terrain targeting", () => {
  it("finds lateral soil when the direct path is protected", () => {
    const front: CellCoord = [0, 0, -1];
    const side: CellCoord = [1, 0, 0];
    const read = readCells(
      [front, TerrainMaterial.Grass],
      [side, TerrainMaterial.Soil],
      [[0, 0, 0], TerrainMaterial.Grass],
    );
    expect(
      aimedCell(read, feet, forward, authority, new Set([authority.claimId(front)]), "shovel"),
    ).toEqual(side);
  });

  it("offers a reachable vertical wall even without air above it", () => {
    const read = readCells(
      [[0, 2, -1], TerrainMaterial.Stone],
      [[0, 3, -1], TerrainMaterial.Stone],
    );
    expect(aimedCell(read, feet, forward, authority, new Set(), "pickaxe")).toEqual([0, 2, -1]);
  });

  it("does not offer a target obscured by a wall or the wrong tool", () => {
    const target: CellCoord = [0, 2, -2];
    const read = readCells([[0, 2, -1], TerrainMaterial.Stone], [target, TerrainMaterial.Soil]);
    expect(validDigTarget(read, feet, target, authority, new Set(), "shovel")).toBe(false);
    expect(aimedCell(read, feet, forward, authority, new Set(), "shovel")).toBeNull();
    expect(validDigTarget(read, feet, [0, 2, -1], authority, new Set(), "shovel")).toBe(false);
  });

  it("does not automatically dig the cell supporting the avatar", () => {
    expect(
      aimedCell(
        readCells([[0, 0, 0], TerrainMaterial.Grass]),
        feet,
        forward,
        authority,
        new Set(),
        "shovel",
      ),
    ).toBeNull();
  });
});

it("filters ray blockers and protected support from the authoritative hand preview", () => {
  const target: CellCoord = [0, 2, -2],
    other: CellCoord = [1, 2, 0];
  const read = readCells([target, TerrainMaterial.Soil], [other, TerrainMaterial.Soil]);
  const access = {
    blockedCell: (cell: CellCoord) => cell.join(",") === "0,2,-1",
    protectedCell: (cell: CellCoord) => cell.join(",") === "1,2,0",
  };
  expect(validDigTarget(read, feet, target, authority, new Set(), "shovel", access)).toBe(false);
  expect(validDigTarget(read, feet, other, authority, new Set(), "shovel", access)).toBe(false);
  expect(aimedCell(read, feet, forward, authority, new Set(), "shovel", access)).toBeNull();
  expect(aimedCell(read, feet, forward, authority, new Set(), "shovel", null)).toBeNull();
});

it("refreshes the display scan at most 10Hz and forces fresh scans on interactions or tool changes", () => {
  const cache = new TerrainAimCache();
  let calls = 0;
  const compute = () => {
    calls++;
    return [0, 0, calls] as const;
  };
  cache.get(0, "shovel", compute);
  for (let i = 1; i < 6; i++) cache.get(i / 60, "shovel", compute);
  expect(calls).toBe(1);
  cache.get(0.1, "shovel", compute);
  expect(calls).toBe(2);
  cache.get(0.11, "pickaxe", compute);
  expect(calls).toBe(3);
  cache.get(0.12, "pickaxe", compute, true);
  expect(calls).toBe(4);
  expect(cache.clear()).toBeNull();
  cache.get(0.13, "pickaxe", compute);
  expect(calls).toBe(5);
});

it("does not reuse a visual aim from preceding terrain revision inside the throttle window", () => {
  const cache = new TerrainAimCache();
  expect(cache.get(0, "shovel", () => [0, 0, 0], false, 0)).toEqual([0, 0, 0]);
  expect(cache.get(0.01, "shovel", () => null, false, 1)).toBeNull();
});
