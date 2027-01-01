import { expect, test } from "vitest";
import { orchardGeometry } from "./orchardGeometry";
import { orchardTarget } from "../../../content/activities/orchardLocation";
import { buildStarterSitePlan } from "../../../domain/world/sitePlanning";
import { mountainStarterSiteTemplates } from "../../../content/world/mountainSiteTemplates";
import { materializePlannedFacilities } from "../../../application/plannedWorldFacilities";
import {
  flatTerrainFootprintSupported,
  readyStandingSurface,
} from "../../../domain/world/facilitySurface";
import { boundsOverlap } from "../../../domain/world/spatial";
import { TerrainMaterial, type CellCoord } from "../../../domain/terrain";
import {
  orchardBlocksStep,
  orchardEnvelope,
  orchardTreeX,
  orchardWorld,
  orchardApproachZ,
} from "../../../domain/activities/orchard";
import { openGarden, tendGarden } from "../../../domain/activities/garden";

test("mature trees stand nearly twice human height with overhanging crowns above safe ground footprint", () => {
  const geometry = orchardGeometry(openGarden("autumn")),
    b = geometry.boundingBox!;
  expect(b.max.y).toBeGreaterThan(5.8);
  expect(b.max.y).toBeLessThan(6.6);
  // Keep the original reserved footing and all collision-level geometry.
  // Canopy overhang is deliberately above the head of the 2.96m human model.
  const positions = geometry.getAttribute("position");
  for (let i = 0; i < positions.count; i++) {
    if (positions.getY(i) >= 1.9) continue;
    expect(positions.getX(i)).toBeGreaterThanOrEqual(orchardEnvelope.minX);
    expect(positions.getX(i)).toBeLessThanOrEqual(orchardEnvelope.maxX);
    expect(positions.getZ(i)).toBeGreaterThanOrEqual(orchardEnvelope.minZ);
    expect(positions.getZ(i)).toBeLessThanOrEqual(orchardEnvelope.maxZ);
  }
  expect(b.max.z).toBeGreaterThan(orchardEnvelope.maxZ);
  // All three trees must be mature, not just the tallest specimen.
  for (const x of orchardTreeX) {
    let top = 0;
    for (let i = 0; i < positions.count; i++)
      if (Math.abs(positions.getX(i) - x) < 0.9) top = Math.max(top, positions.getY(i));
    const limits = x === 0 ? [5.9, 6.5] : x === 3.2 ? [4.9, 5.7] : [3.9, 4.7];
    expect(top).toBeGreaterThan(limits[0]);
    expect(top).toBeLessThan(limits[1]);
  }
  expect(geometry.getAttribute("position").count / 3).toBeLessThan(16_000);
  expect(geometry.getAttribute("position").array.every(Number.isFinite)).toBe(true);
  for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
    const plan = buildStarterSitePlan({ seed, generatorVersion: 3 }, mountainStarterSiteTemplates);
    const layout = materializePlannedFacilities(plan);
    const target = orchardTarget(layout.activities.targets)!;
    const grades = new Map(plan.gradeColumns.map((c) => [`${c.x},${c.z}`, c.targetY]));
    const read = (cell: CellCoord) => {
      const y = grades.get(`${cell[0]},${cell[2]}`);
      return y === undefined
        ? ("unready" as const)
        : cell[1] < y
          ? TerrainMaterial.Grass
          : TerrainMaterial.Air;
    };
    expect(flatTerrainFootprintSupported(read, target.reserved!, target.position.y)).toBe(true);
    expect(readyStandingSurface(read, target.approach)).toBe(true);
    for (const h of layout.habitats)
      if (h.id === "hub.apple-pasture" || h.id === "hub.north-meadow")
        expect(boundsOverlap(h.bounds, target.reserved!)).toBe(false);
    expect(layout.activities.reservations.every((r) => !boundsOverlap(r, target.reserved!))).toBe(
      true,
    );
    expect(
      orchardBlocksStep(target, target.approach, orchardWorld(target, { x: 0, y: 0, z: 0.85 })),
    ).toBe(false);
    for (const x of orchardTreeX) {
      const standing = orchardWorld(target, { x, y: 0, z: orchardApproachZ });
      const trunk = orchardWorld(target, { x, y: 0, z: 0 });
      expect(orchardBlocksStep(target, standing, trunk)).toBe(true);
      expect(orchardBlocksStep(target, trunk, standing)).toBe(false);
    }
  }
  geometry.dispose();
}, 120000);

test("only ripe fruit changes at physical pluck, then harvest removes the tree's fruit and preserves canopy", () => {
  const autumn = openGarden("autumn"),
    before = orchardGeometry(autumn),
    pluck = orchardGeometry(autumn, true),
    lowPluck = orchardGeometry(autumn, "low"),
    picked = orchardGeometry(tendGarden(autumn, 0));
  const size = (g: typeof before) => g.getAttribute("position").count;
  expect(size(pluck)).toBeLessThan(size(before));
  expect(size(picked)).toBeLessThan(size(pluck));
  expect(size(lowPluck)).toEqual(size(pluck));
  expect(picked.boundingBox!.max.y).toEqual(before.boundingBox!.max.y);
  const summer = openGarden("summer"),
    cherries = orchardGeometry(summer),
    harvest = orchardGeometry(tendGarden(tendGarden(summer, 2), 2));
  expect(size(harvest)).toBeLessThan(size(cherries));
  for (const g of [before, pluck, lowPluck, picked, cherries, harvest]) g.dispose();
});

test("shared planting grows a new sapling and heart plaque without expanding orchard footprint", () => {
  const garden = openGarden("autumn"),
    before = orchardGeometry(garden),
    after = orchardGeometry(garden, false, true);
  expect(after.getAttribute("position").count).toBeGreaterThan(
    before.getAttribute("position").count,
  );
  expect(after.boundingBox!.min.toArray()).toEqual(before.boundingBox!.min.toArray());
  expect(after.boundingBox!.max.toArray()).toEqual(before.boundingBox!.max.toArray());
  before.dispose();
  after.dispose();
});
