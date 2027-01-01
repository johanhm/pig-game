import { createChickenYardGeometry } from "./chickenYardGeometry";
import {
  chickenYardAsset,
  chickenYardPlacement,
  chickenYardHabitats,
} from "../../content/world/chickenYard";
import { starterAnimalHabitats } from "../../content/world/animalHabitats";
import { placementFootprint, boundsOverlap, roadBounds } from "../../domain/world/spatial";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import { buildStarterSitePlan } from "../../domain/world/sitePlanning";
import { materializePlannedFacilities } from "../../application/plannedWorldFacilities";

test("yard uses actual original colored geometry within its manifest bounds", () => {
  const mesh = createChickenYardGeometry();
  const b = mesh.boundingBox!;
  for (let i = 0; i < 3; i++) {
    expect(b.min.getComponent(i)).toBeGreaterThanOrEqual(
      chickenYardAsset.localBounds.min[i]! - 0.002,
    );
    expect(b.max.getComponent(i)).toBeLessThanOrEqual(chickenYardAsset.localBounds.max[i]! + 0.002);
  }
  expect(mesh.getAttribute("position").count / 3).toBeLessThanOrEqual(
    chickenYardAsset.lods[0]!.triangleBudget,
  );
  expect(mesh.getAttribute("color").count).toEqual(mesh.getAttribute("position").count);
  mesh.dispose();
});
test("run stays inside the frozen graded habitat after generated site rotations, with disjoint domestic flock and outer animals", () => {
  for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
    const plan = buildStarterSitePlan({ seed, generatorVersion: 3 }, mountainStarterSiteTemplates);
    const layout = materializePlannedFacilities(plan);
    const habitat = layout.habitats.find((h) => h.id === "kva.south-fowl")!;
    const placement = chickenYardPlacement(layout.habitats)[0]!;
    const b = placementFootprint(chickenYardAsset, placement);
    expect(b.minX).toBeGreaterThan(habitat.bounds.minX);
    expect(b.maxX).toBeLessThan(habitat.bounds.maxX);
    expect(b.minZ).toBeGreaterThan(habitat.bounds.minZ);
    expect(b.maxZ).toBeLessThan(habitat.bounds.maxZ);
    expect(
      plan.roads.edges.some((e) => boundsOverlap(roadBounds(e.start, e.end, e.halfWidth), b)),
    ).toBe(false);
    const [chickens, others] = chickenYardHabitats(habitat);
    expect(chickens.groups.map((g) => g.species)).toEqual(["hen", "rooster"]);
    expect(boundsOverlap(chickens.bounds, others.bounds)).toBe(false);
    expect(others.groups.some((g) => g.species === "pig")).toBe(true);
  }
  // New life is a runtime addition rather than part of the save identity.
  expect(
    starterAnimalHabitats
      .find((h) => h.id === "kva.south-fowl")
      ?.groups.some((g) => g.species === "rooster"),
  ).toBe(false);
}, 120000);
