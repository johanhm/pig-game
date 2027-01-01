import { expect, test } from "vitest";
import {
  farmhouseForTarget,
  farmhouseBed,
  farmhouseBedApproach,
  farmhouseBlocksStep,
  farmhouseZone,
  farmhouseReady,
  farmhouseWorld,
} from "./farmhouse";
import { createNewComposedTerrain } from "./terrainAuthority";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import { materializePlannedFacilities } from "../../application/plannedWorldFacilities";
import { resolvePlayerOutfit } from "../wardrobe";
import { TerrainMaterial } from "../terrain";

test("the actual graded drawer pad contains walkable kitchen and indoor zones, no trigger outside", () => {
  const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates);
  const target = materializePlannedFacilities(bound.plan!).activities.targets.find(
    (t) => t.id === "squeaky-drawer",
  )!;
  const house = farmhouseForTarget(target)!;
  expect(house).toBeDefined();
  expect(farmhouseReady(house, bound.authority.sampleBase)).toBe(true);
  const p = (x: number, z: number) => farmhouseWorld(house, { x, y: 0, z });
  const door = p(0, 1.7),
    entry = p(0, 1),
    kitchen = p(0, -0.3);
  expect(farmhouseZone(house, door)).toBeUndefined();
  expect(farmhouseZone(house, entry)).toBe("indoor");
  expect(farmhouseZone(house, kitchen)).toBe("kitchen");
  expect(farmhouseZone(house, kitchen, true)).toBeUndefined();
  expect(farmhouseBlocksStep(house, door, entry)).toBe(false);
  expect(farmhouseBlocksStep(house, entry, kitchen)).toBe(false);
  expect(farmhouseBlocksStep(house, kitchen, p(0, -0.9))).toBe(true);
  expect(farmhouseBlocksStep(house, entry, p(1.38, 1.42))).toBe(true);
  // A formerly standing saved pose overlapping new furniture can escape.
  expect(farmhouseBlocksStep(house, p(0, -0.9), kitchen)).toBe(false);
  expect(
    resolvePlayerOutfit("jennie", "auto", "overworld", null, true, farmhouseZone(house, entry)),
  ).toBe("pajamas");
  expect(
    resolvePlayerOutfit("johan", "auto", "overworld", null, true, farmhouseZone(house, kitchen)),
  ).toBe("kitchen");
  expect(
    resolvePlayerOutfit("johan", "auto", "overworld", null, true, farmhouseZone(house, door)),
  ).toBe("work");
  const badRead = (cell: Parameters<typeof bound.authority.sampleBase>[0]) =>
    cell[1] === house.origin.y - 1 ? TerrainMaterial.Air : bound.authority.sampleBase(cell);
  expect(farmhouseReady(house, badRead)).toBe(false);
}, 15000);

test("90-degree rotated village placement preserves threshold, kitchen and collision landmarks", () => {
  const house = farmhouseForTarget({
    id: "squeaky-drawer",
    label: "Kök",
    position: { x: -20, y: 12, z: 50 },
    approach: { x: -18.6, y: 12, z: 50 },
    yaw: Math.PI / 2,
    nodeId: "drawer",
    anchorId: "walk",
    radius: 1,
    reserved: { minX: -21.6, maxX: -18.4, minZ: 48.4, maxZ: 51.6 },
  })!;
  const door = farmhouseWorld(house, { x: 0, y: 0, z: 1.55 });
  const lounge = farmhouseWorld(house, { x: 0, y: 0, z: 0.6 });
  const kitchen = farmhouseWorld(house, { x: 0, y: 0, z: -0.4 });
  expect(farmhouseZone(house, door)).toBeUndefined();
  expect(farmhouseZone(house, lounge)).toBe("indoor");
  expect(farmhouseZone(house, kitchen)).toBe("kitchen");
  expect(farmhouseBlocksStep(house, door, lounge)).toBe(false);
  expect(farmhouseBlocksStep(house, kitchen, farmhouseWorld(house, { x: 0, y: 0, z: -1.1 }))).toBe(
    true,
  );
});

test("the wider home is supported by existing grade across seeds, preserves kitchen and bed approach", async () => {
  const [{ buildStarterSitePlan }, { flatTerrainFootprintSupported }, { boundsOverlap }] =
    await Promise.all([import("./sitePlanning"), import("./facilitySurface"), import("./spatial")]);
  for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
    const plan = buildStarterSitePlan({ seed, generatorVersion: 3 }, mountainStarterSiteTemplates);
    const layout = materializePlannedFacilities(plan);
    const drawer = layout.activities.targets.find((t) => t.id === "squeaky-drawer")!;
    const house = farmhouseForTarget(drawer)!;
    const grades = new Map(plan.gradeColumns.map((c) => [`${c.x},${c.z}`, c.targetY]));
    const read = (cell: import("../terrain").CellCoord) => {
      const y = grades.get(`${cell[0]},${cell[2]}`);
      return y === undefined
        ? ("unready" as const)
        : cell[1] < y
          ? TerrainMaterial.Grass
          : TerrainMaterial.Air;
    };
    expect(flatTerrainFootprintSupported(read, house.bounds, house.origin.y, 3)).toBe(true);
    for (const t of layout.activities.targets)
      if (t.id !== drawer.id && t.reserved)
        expect(boundsOverlap(t.reserved, house.bounds)).toBe(false);
    const p = (x: number, z: number) => farmhouseWorld(house, { x, y: 0, z });
    const route = [
      p(0, 1.7),
      p(0, 1),
      p(0, 0.2),
      p(0, -0.16),
      farmhouseWorld(house, farmhouseBedApproach),
    ];
    for (let i = 1; i < route.length; i++) {
      const a = route[i - 1],
        b = route[i];
      for (let step = 1; step <= 20; step++) {
        const point = (t: number) => ({
          x: a.x + (b.x - a.x) * t,
          y: a.y,
          z: a.z + (b.z - a.z) * t,
        });
        expect(farmhouseBlocksStep(house, point((step - 1) / 20), point(step / 20))).toBe(false);
      }
    }
    const approach = route[route.length - 1]!;
    expect(farmhouseZone(house, approach)).toBe("indoor");
    expect(farmhouseBlocksStep(house, approach, p(farmhouseBed.x, farmhouseBed.z))).toBe(true);
  }
}, 120000);
