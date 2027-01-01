import { gardenGeometry } from "./gardenGeometry";
import { openGarden, tendGarden } from "../../../domain/activities/garden";
import type { Season } from "../../../domain/season";
test("seasonal gardens have distinct original colored 3D geometry, updated after tending", () => {
  const seasonKeys = new Set<string>();
  for (const season of ["spring", "summer", "autumn", "winter"] as Season[]) {
    const fresh = openGarden(season);
    const first = gardenGeometry(fresh),
      changed = gardenGeometry(tendGarden(fresh, 0));
    const key = (geometry: typeof first) =>
      Array.from(geometry.getAttribute("color").array).join(",");
    expect(key(first)).not.toEqual(key(changed));
    seasonKeys.add(key(first));
    first.dispose();
    changed.dispose();
  }
  expect(seasonKeys.size).toBe(4);
});

test("orchard and raised beds widen away from the access path only inside the existing grade pad", async () => {
  const [
    { gardenGlassGeometry },
    { gardenTarget },
    { buildStarterSitePlan },
    { mountainStarterSiteTemplates },
    { materializePlannedFacilities },
    { flatTerrainFootprintSupported },
    { TerrainMaterial },
  ] = await Promise.all([
    import("./gardenGeometry"),
    import("../../../content/activities/gardenLocation"),
    import("../../../domain/world/sitePlanning"),
    import("../../../content/world/mountainSiteTemplates"),
    import("../../../application/plannedWorldFacilities"),
    import("../../../domain/world/facilitySurface"),
    import("../../../domain/terrain"),
  ]);
  const geometry = gardenGeometry(openGarden("summer"));
  const glass = gardenGlassGeometry();
  const bounds = geometry.boundingBox!.clone().union(glass.boundingBox!);
  expect(bounds.max.x).toBeLessThan(1.0); // target approach local x=+1.35
  expect(bounds.min.x).toBeLessThan(-1.9);
  expect(bounds.min.z).toBeGreaterThanOrEqual(-0.66);
  expect(bounds.max.z).toBeLessThanOrEqual(0.66);
  expect(geometry.getAttribute("position").count / 3).toBeLessThan(30_000);
  for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
    const plan = buildStarterSitePlan({ seed, generatorVersion: 3 }, mountainStarterSiteTemplates);
    const layout = materializePlannedFacilities(plan);
    const target = gardenTarget(layout.activities.targets, "summer")!;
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
    const read = (cell: import("../../../domain/terrain").CellCoord) => {
      const y = grades.get(`${cell[0]},${cell[2]}`);
      return y === undefined
        ? ("unready" as const)
        : cell[1] < y
          ? TerrainMaterial.Grass
          : TerrainMaterial.Air;
    };
    expect(flatTerrainFootprintSupported(read, region, target.position.y)).toBe(true);
    expect(
      target.approach.x < region.minX ||
        target.approach.x > region.maxX ||
        target.approach.z < region.minZ ||
        target.approach.z > region.maxZ,
    ).toBe(true);
  }
  geometry.dispose();
  glass.dispose();
}, 120000);

test("harvesting cherries removes the fruit geometry while keeping its tree and entire station", () => {
  const fresh = openGarden("summer");
  const picked = tendGarden(tendGarden(fresh, 2), 2);
  const a = gardenGeometry(fresh),
    b = gardenGeometry(picked);
  // A harvested tree keeps the same canopy and roof footprint.
  expect(a.boundingBox!.min.toArray()).toEqual(b.boundingBox!.min.toArray());
  expect(a.boundingBox!.max.toArray()).toEqual(b.boundingBox!.max.toArray());
  expect(b.getAttribute("position").count).toBeLessThan(a.getAttribute("position").count);
  a.dispose();
  b.dispose();
});
