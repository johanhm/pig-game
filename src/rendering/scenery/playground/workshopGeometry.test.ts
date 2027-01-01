import { expect, test } from "vitest";
import { workshopGeometry } from "./workshopGeometry";
import { workshopTarget } from "../../../content/activities/workshopLocation";
import { buildStarterSitePlan } from "../../../domain/world/sitePlanning";
import { mountainStarterSiteTemplates } from "../../../content/world/mountainSiteTemplates";
import { materializePlannedFacilities } from "../../../application/plannedWorldFacilities";
import { flatTerrainFootprintSupported } from "../../../domain/world/facilitySurface";
import { boundsOverlap } from "../../../domain/world/spatial";
import { TerrainMaterial, type CellCoord } from "../../../domain/terrain";
test("woodshop fits the existing pad and avoids adjacent reservations, with open access", () => {
  const geometry = workshopGeometry(),
    bounds = geometry.boundingBox!;
  expect(bounds.min.x).toBeGreaterThanOrEqual(-0.58);
  expect(bounds.max.x).toBeLessThanOrEqual(0.58);
  expect(bounds.min.z).toBeGreaterThanOrEqual(-0.78);
  expect(bounds.max.z).toBeLessThanOrEqual(0.78);
  expect(geometry.getAttribute("position").count / 3).toBeLessThan(3500);
  for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
    const plan = buildStarterSitePlan({ seed, generatorVersion: 3 }, mountainStarterSiteTemplates);
    const layout = materializePlannedFacilities(plan);
    const target = workshopTarget(layout.activities.targets)!;
    const b = target.reserved!;
    const grades = new Map(plan.gradeColumns.map((c) => [`${c.x},${c.z}`, c.targetY]));
    const read = (cell: CellCoord) => {
      const y = grades.get(`${cell[0]},${cell[2]}`);
      return y === undefined
        ? ("unready" as const)
        : cell[1] < y
          ? TerrainMaterial.Grass
          : TerrainMaterial.Air;
    };
    expect(flatTerrainFootprintSupported(read, b, target.position.y)).toBe(true);
    expect(layout.activities.reservations.every((r) => !boundsOverlap(r, b))).toBe(true);
    const a = target.approach;
    expect(a.x < b.minX || a.x > b.maxX || a.z < b.minZ || a.z > b.maxZ).toBe(true);
  }
  geometry.dispose();
}, 120000);
