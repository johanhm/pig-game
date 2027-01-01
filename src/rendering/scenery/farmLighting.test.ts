import { expect, test } from "vitest";
import { createNewComposedTerrain } from "../../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import { defaultGameState } from "../../application/progression";
import { selectPlannedOpenWorldView } from "../../application/plannedOpenWorldView";
import { materializePlannedFacilities } from "../../application/plannedWorldFacilities";
import { readyStandingSurface } from "../../domain/world/facilitySurface";
import { farmhouseForTarget } from "../../domain/world/farmhouse";
import { farmLightingPlan, MAX_ACTIVE_FARM_LIGHTS, nearestFarmLights } from "./farmLighting";
import { farmLampGeometry } from "./FarmLightingLayer";
import type { TerrainVisualCoverage } from "./terrain/visualTerrainCoverage";

test("lamps use existing grounded farm structures and road verges without changing the grade", () => {
  const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates);
  const target = materializePlannedFacilities(bound.plan!).activities.targets.find(
    (t) => t.id === "squeaky-drawer",
  )!;
  const house = farmhouseForTarget(target)!;
  const { view } = selectPlannedOpenWorldView(defaultGameState, bound, house.origin);
  const coverage: TerrainVisualCoverage = {
    supports: ([x, y, z]) => readyStandingSurface(bound.authority.sampleBase, { x, y, z }, 0.01),
    subscribe: () => () => {},
    getSnapshot: () => 1,
  };
  const lamps = farmLightingPlan(view, house, coverage);
  expect(lamps.filter((l) => l.id.startsWith("home-porch"))).toHaveLength(2);
  expect(lamps.some((l) => l.kind === "wall" && !l.id.startsWith("home-porch"))).toBe(true);
  const posts = lamps.filter((l) => l.kind === "post");
  expect(posts.length).toBeGreaterThan(0);
  const roads = new Set(view.plannedTerrain!.roadCells.map((c) => `${c.x},${c.z}`));
  for (const l of posts)
    expect(roads.has(`${Math.floor(l.ground[0])},${Math.floor(l.ground[2])}`)).toBe(false);
  expect(nearestFarmLights(lamps, house.origin).length).toBeLessThanOrEqual(MAX_ACTIVE_FARM_LIGHTS);
  expect(nearestFarmLights(lamps, { x: 1e6, y: 0, z: 1e6 })).toHaveLength(0);
  const hidden = farmLightingPlan(view, undefined, { ...coverage, supports: () => false });
  expect(hidden).toEqual([]);
  const g = farmLampGeometry(lamps)!;
  expect(g.metal.attributes.position.count).toBeGreaterThan(0);
  expect(g.glass.attributes.position.count).toBeGreaterThan(0);
  expect(g.metal.attributes.position.count + g.glass.attributes.position.count).toBeLessThan(
    150000,
  );
  g.metal.dispose();
  g.glass.dispose();
}, 30000);
