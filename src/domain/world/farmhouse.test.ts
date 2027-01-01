import { expect, test } from "vitest";
import {
  farmhouseForTarget,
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
