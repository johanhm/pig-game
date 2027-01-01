import { readFileSync } from "node:fs";
import { selectOpenWorldView } from "./openWorldView";
import { defaultGameState } from "./progression";
import {
  buildAnimalWorldPlan,
  animalWorldObstacles,
  animalPopulationPlanFocus,
} from "./animalWorldView";
import { starterAnimalHabitats } from "../content/world/animalHabitats";
import { environmentAssets } from "../content/world/environmentAssets";
import { animalAssets } from "../content/world/animalAssets";
import {
  animalSpecies,
  animalSpeciesSpecs,
  createAnimalPopulation,
  stepAnimalPopulation,
} from "../domain/world/animals";
import type { AssetManifest } from "../domain/world/types";
import { segmentIntersectsBounds } from "../domain/world/spatial";

const props = JSON.parse(
  readFileSync("public/assets/models/props/manifest.json", "utf8"),
) as AssetManifest;
const assets = [...props.entries, ...environmentAssets, ...animalAssets.entries];
const seed = "pig-game-world-v1";

describe("starter animal ecology over the actual continuous world", () => {
  it("places every actual species on adjacent grazing/woodland patches outside real roads and authored compounds", () => {
    const seen = new Set<string>(),
      homes = new Map<string, string>();
    const homeSets = new Map<string, string[]>();
    for (const focus of [
      { x: 0, y: 0, z: 0 },
      { x: 0, y: 0, z: -78 },
      { x: -78, y: 0, z: 0 },
      { x: 78, y: 0, z: 0 },
      { x: 78, y: 0, z: -78 },
    ]) {
      const view = selectOpenWorldView(defaultGameState, focus, null, "gold");
      const obstacles = animalWorldObstacles(view, assets);
      const plan = buildAnimalWorldPlan(seed, view, assets);
      const planFocus = animalPopulationPlanFocus(focus);
      for (const habitat of starterAnimalHabitats) {
        const b = habitat.bounds,
          d = Math.hypot(
            Math.max(b.minX - planFocus.x, 0, planFocus.x - b.maxX),
            Math.max(b.minZ - planFocus.z, 0, planFocus.z - b.maxZ),
          );
        if (d > 150) continue;
        const ids = plan.homes.filter((h) => h.habitatId === habitat.id).map((h) => h.id);
        const prior = homeSets.get(habitat.id);
        if (prior) expect(ids).toEqual(prior);
        homeSets.set(habitat.id, ids);
      }
      for (const home of plan.homes) {
        seen.add(home.species);
        const prior = homes.get(home.id);
        if (prior) expect(JSON.stringify(home.position)).toBe(prior);
        homes.set(home.id, JSON.stringify(home.position));
        expect(
          starterAnimalHabitats.some((h) => h.id === home.habitatId) ||
            home.habitatId === "kva.fowl-outer",
        ).toBe(true);
        const radius = animalSpeciesSpecs[home.species].radius;
        expect(
          obstacles.some((b) => segmentIntersectsBounds(home.position, home.position, b, radius)),
        ).toBe(false);
      }
      const state = createAnimalPopulation(plan, focus);
      expect(state.animals.length).toBeGreaterThan(3);
    }
    expect([...seen].sort()).toEqual([...animalSpecies].sort());
  });

  it("keeps live starter herds clear of actual roads/props on every swept movement step", () => {
    const focus = { x: 38, y: 0, z: -91 };
    const view = selectOpenWorldView(defaultGameState, focus, null, "gold");
    const plan = buildAnimalWorldPlan(seed, view, assets);
    const obstacles = animalWorldObstacles(view, assets);
    let population = createAnimalPopulation(plan, focus, [{ position: focus, radius: 0.6 }]);
    const initial = new Map(population.animals.map((a) => [a.id, a.position]));
    const moved = new Set<string>();
    for (let i = 0; i < 100; i++) {
      const before = new Map(population.animals.map((a) => [a.id, a.position]));
      population = stepAnimalPopulation(population, plan, focus, [
        { position: { x: 26, y: 0, z: -104 + i * 0.22 }, radius: 2.7 },
        { position: focus, radius: 0.6 },
      ]).state;
      for (const a of population.animals) {
        const prev = before.get(a.id) ?? a.position;
        const radius = animalSpeciesSpecs[a.home.species].radius;
        expect(obstacles.some((b) => segmentIntersectsBounds(prev, a.position, b, radius))).toBe(
          false,
        );
        const first = initial.get(a.id);
        if (first && Math.hypot(first.x - a.position.x, first.z - a.position.z) > 0.25)
          moved.add(a.id);
      }
    }
    expect(moved.size).toBeGreaterThan(3);
  });

  it("uses a single owner chunk plan at both corners, independent of player load window", () => {
    const a = selectOpenWorldView(defaultGameState, { x: 1, y: 0, z: 1 });
    const b = selectOpenWorldView(defaultGameState, { x: 51, y: 0, z: 51 });
    expect(animalPopulationPlanFocus(a.worldPosition)).toEqual({ x: 26, y: 0, z: 26 });
    expect(animalPopulationPlanFocus(b.worldPosition)).toEqual({ x: 26, y: 0, z: 26 });
    expect(animalPopulationPlanFocus({ x: -1, y: 0, z: -53 })).toEqual({ x: -26, y: 0, z: -78 });
    expect(buildAnimalWorldPlan(seed, a, assets)).toEqual(buildAnimalWorldPlan(seed, b, assets));
  });

  it("has no false remote animals without terrain input, while supporting real verified distant cell patches", () => {
    const focus = { x: 468014, y: 0, z: -467985 };
    const world = selectOpenWorldView(defaultGameState, focus);
    expect(buildAnimalWorldPlan(seed, world, assets).homes).toEqual([]);
    const patches = [5, 31].flatMap((x) =>
      [5, 31].map((z) => ({
        cellX: 9000,
        cellZ: -9000,
        patchId: `meadow.${x}.${z}`,
        biome: "meadow" as const,
        bounds: {
          minX: 468000 + x,
          maxX: 468000 + x + 17,
          minZ: -468000 + z,
          maxZ: -468000 + z + 17,
        },
        groundY: 0,
      })),
    );
    const plan = buildAnimalWorldPlan(seed, world, assets, patches);
    expect(plan.homes.length).toBeGreaterThan(0);
    expect(plan).toEqual(buildAnimalWorldPlan(seed, world, assets, [...patches].reverse()));
    expect(plan.homes.every((h) => h.habitatId.startsWith("wild.9000.-9000.meadow."))).toBe(true);
    const obstacles = animalWorldObstacles(world, assets);
    for (const home of plan.homes)
      expect(
        obstacles.some((b) =>
          segmentIntersectsBounds(
            home.position,
            home.position,
            b,
            animalSpeciesSpecs[home.species].radius,
          ),
        ),
      ).toBe(false);
  });
});

it("provides domestic hens at multiple authored farm patches rather than wild habitats", () => {
  const habitats = starterAnimalHabitats.filter((habitat) =>
    habitat.groups.some((group) => group.species === "hen"),
  );
  expect(habitats.length).toBeGreaterThanOrEqual(2);
  expect(habitats.every((habitat) => ["farmyard", "pasture"].includes(habitat.kind))).toBe(true);
  for (const habitat of habitats) {
    const focus = {
      x: (habitat.bounds.minX + habitat.bounds.maxX) / 2,
      y: habitat.groundY,
      z: (habitat.bounds.minZ + habitat.bounds.maxZ) / 2,
    };
    const plan = buildAnimalWorldPlan(seed, selectOpenWorldView(defaultGameState, focus), assets);
    const flock = plan.homes.filter(
      (home) => home.habitatId === habitat.id && home.species === "hen",
    );
    expect(flock.length).toBeGreaterThan(1);
    expect(new Set(flock.map((home) => home.id)).size).toBe(flock.length);
  }
});

it("places Highland cattle and domestic pigs in temperate farm groups with stable identities", () => {
  for (const [species, minimum] of [
    ["highland-cow", 4],
    ["pig", 6],
    ["rabbit", 5],
  ] as const) {
    const habitats = starterAnimalHabitats.filter((habitat) =>
      habitat.groups.some((group) => group.species === species),
    );
    expect(habitats.length).toBeGreaterThanOrEqual(2);
    const ids = new Set<string>();
    for (const habitat of habitats) {
      expect(["farmyard", "pasture"]).toContain(habitat.kind);
      const focus = {
        x: (habitat.bounds.minX + habitat.bounds.maxX) / 2,
        y: habitat.groundY,
        z: (habitat.bounds.minZ + habitat.bounds.maxZ) / 2,
      };
      const plan = buildAnimalWorldPlan(seed, selectOpenWorldView(defaultGameState, focus), assets);
      for (const home of plan.homes.filter(
        (home) =>
          (home.habitatId === habitat.id ||
            (habitat.id === "kva.south-fowl" && home.habitatId === "kva.fowl-outer")) &&
          home.species === species,
      ))
        ids.add(home.id);
    }
    expect(ids.size).toBeGreaterThanOrEqual(minimum);
  }
});

it("places the rooster and hens inside the real fenced chicken run", () => {
  const focus = { x: -69, y: 0, z: 39 };
  const view = selectOpenWorldView(defaultGameState, focus);
  expect(view.placements.some((p) => p.entityId === "kva.chicken-yard")).toBe(true);
  const plan = buildAnimalWorldPlan(seed, view, assets);
  const flock = plan.homes.filter((h) => h.habitatId === "kva.south-fowl");
  expect(flock.filter((h) => h.species === "rooster")).toHaveLength(1);
  expect(flock.filter((h) => h.species === "hen").length).toBeGreaterThanOrEqual(3);
  expect(
    flock.every(
      (h) => h.position.x > -73.2 && h.position.x < -65 && h.position.z > 36 && h.position.z < 42.1,
    ),
  ).toBe(true);
});
