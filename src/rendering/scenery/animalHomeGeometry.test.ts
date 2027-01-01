import { animalHomeKind, createAnimalHomeGeometry } from "./animalHomeGeometry";
import { animalHomeAssets, animalHomesPlacement } from "../../content/world/animalHomes";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import { buildStarterSitePlan } from "../../domain/world/sitePlanning";
import { materializePlannedFacilities } from "../../application/plannedWorldFacilities";
import { chickenYardHabitats } from "../../content/world/chickenYard";
import { placementFootprint, boundsOverlap, roadBounds } from "../../domain/world/spatial";
import { validateAssets } from "../../domain/world/assets";

it("all original home meshes fit their manifests and declared bounded triangle budgets", () => {
  expect(validateAssets(animalHomeAssets)).toEqual([]);
  for (const asset of animalHomeAssets) {
    const geometry = createAnimalHomeGeometry(animalHomeKind(asset.assetId)!);
    const b = geometry.boundingBox!;
    for (let i = 0; i < 3; i++) {
      expect(b.min.getComponent(i), asset.assetId).toBeGreaterThanOrEqual(
        asset.localBounds.min[i]! - 0.002,
      );
      expect(b.max.getComponent(i), asset.assetId).toBeLessThanOrEqual(
        asset.localBounds.max[i]! + 0.002,
      );
    }
    expect(geometry.getAttribute("position").count / 3, asset.assetId).toBeLessThanOrEqual(
      asset.lods[0]!.triangleBudget,
    );
    geometry.dispose();
  }
});
it("every domestic habitat receives suitable shelters inside its pregraded bounds, never a wildlife home or road overlap", () => {
  const keys = new Map(animalHomeAssets.map((asset) => [asset.assetId, asset]));
  for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
    const plan = buildStarterSitePlan({ seed, generatorVersion: 3 }, mountainStarterSiteTemplates);
    const layouts = materializePlannedFacilities(plan).habitats.flatMap(chickenYardHabitats);
    const placements = animalHomesPlacement(materializePlannedFacilities(plan).habitats);
    expect(new Set(placements.map((p) => p.entityId)).size).toBe(placements.length);
    for (const placement of placements) {
      const habitat = layouts.find((h) => placement.entityId.startsWith(h.id + ".home-"))!;
      expect(["farmyard", "pasture"]).toContain(habitat.kind);
      const b = placementFootprint(keys.get(placement.assetId)!, placement);
      // Width, depth and rotation remain within the original frozen graded patch.
      expect(b.minX, placement.entityId).toBeGreaterThanOrEqual(habitat.bounds.minX);
      expect(b.maxX, placement.entityId).toBeLessThanOrEqual(habitat.bounds.maxX);
      expect(b.minZ, placement.entityId).toBeGreaterThanOrEqual(habitat.bounds.minZ);
      expect(b.maxZ, placement.entityId).toBeLessThanOrEqual(habitat.bounds.maxZ);
      expect(
        plan.roads.edges.some((e) => boundsOverlap(roadBounds(e.start, e.end, e.halfWidth), b)),
        placement.entityId,
      ).toBe(false);
    }
    expect(new Set(placements.map((p) => p.assetId))).toEqual(
      new Set(animalHomeAssets.map((a) => a.assetId)),
    );
  }
}, 120000);
