import { expect, test } from "vitest";
import { rootCellarGeometry } from "./preservesGeometry";
import { activityStationGeometry } from "./activityStationGeometry";
import { emptyPantry } from "../../../domain/activities/pantry";
import { preserveTargets } from "../../../content/activities/preserveLocations";
import { buildStarterSitePlan } from "../../../domain/world/sitePlanning";
import { mountainStarterSiteTemplates } from "../../../content/world/mountainSiteTemplates";
import { materializePlannedFacilities } from "../../../application/plannedWorldFacilities";
import { flatTerrainFootprintSupported } from "../../../domain/world/facilitySurface";
import { TerrainMaterial, type CellCoord } from "../../../domain/terrain";
import { boundsOverlap } from "../../../domain/world/spatial";

test("the stone cellar fits the existing route and grade without changing the saved site plan", () => {
  const geometry = rootCellarGeometry();
  const bounds = geometry.boundingBox!;
  expect(bounds.min.y).toBeGreaterThanOrEqual(-0.02);
  expect(bounds.max.z).toBeLessThan(1.2);
  expect(bounds.min.z).toBeGreaterThan(-1.05);
  expect(bounds.max.x).toBeLessThan(1.3);
  expect(bounds.min.x).toBeGreaterThan(-1.3);
  expect(geometry.getAttribute("position").array.every(Number.isFinite)).toBe(true);
  for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
    const plan = buildStarterSitePlan({ seed, generatorVersion: 3 }, mountainStarterSiteTemplates);
    const layout = materializePlannedFacilities(plan);
    const target = preserveTargets(layout.activities.targets).find((t) => t.id === "root-cellar")!;
    expect(target.reserved).toBeNull();
    const corners = [bounds.min.x, bounds.max.x].flatMap((x) =>
      [bounds.min.z, bounds.max.z].map((z) => ({
        x: target.position.x + Math.cos(target.yaw!) * x + Math.sin(target.yaw!) * z,
        z: target.position.z - Math.sin(target.yaw!) * x + Math.cos(target.yaw!) * z,
      })),
    );
    const region = {
      minX: Math.min(...corners.map((p) => p.x)),
      maxX: Math.max(...corners.map((p) => p.x)),
      minZ: Math.min(...corners.map((p) => p.z)),
      maxZ: Math.max(...corners.map((p) => p.z)),
    };
    const grades = new Map(plan.gradeColumns.map((c) => [`${c.x},${c.z}`, c.targetY]));
    const read = (cell: CellCoord) => {
      const y = grades.get(`${cell[0]},${cell[2]}`);
      return y === undefined
        ? ("unready" as const)
        : cell[1] < y
          ? TerrainMaterial.Grass
          : TerrainMaterial.Air;
    };
    expect(flatTerrainFootprintSupported(read, region, target.position.y)).toBe(true);
    expect(layout.activities.reservations.every((r) => !boundsOverlap(r, region))).toBe(true);
    const a = target.approach;
    expect(a.x < region.minX || a.x > region.maxX || a.z < region.minZ || a.z > region.maxZ).toBe(
      true,
    );
  }
  geometry.dispose();
}, 120000);

test("stored crop and preserve counts modify cellar visuals without adding unbounded meshes", () => {
  const empty = emptyPantry();
  const stocked = {
    ...empty,
    storedProduce: empty.storedProduce.map((_, i) => (i === 0 ? 1 : 0)),
    storedPreserves: empty.storedPreserves.map((_, i) => (i === 1 ? 1 : 0)),
  };
  const first = activityStationGeometry("root-cellar", empty)!;
  const second = activityStationGeometry("root-cellar", stocked)!;
  const many = activityStationGeometry("root-cellar", {
    ...stocked,
    storedProduce: stocked.storedProduce.map((n) => (n ? 9999 : 0)),
    storedPreserves: stocked.storedPreserves.map((n) => (n ? 9999 : 0)),
  })!;
  expect(second.getAttribute("position").count).toBeGreaterThan(
    first.getAttribute("position").count,
  );
  expect(second.getAttribute("position").count).toEqual(many.getAttribute("position").count);
  expect(second.getAttribute("color").array).toEqual(many.getAttribute("color").array);
  expect(second.getAttribute("position").count / 3).toBeLessThan(10_000);
  expect(activityStationGeometry("preserve-kitchen", empty)).toBeNull();
  first.dispose();
  second.dispose();
  many.dispose();
});
