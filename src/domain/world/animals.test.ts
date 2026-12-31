import type { Vector3Like, WorldBounds } from "../model";
import {
  animalSpecies,
  animalSpeciesSpecs,
  buildAnimalPopulationPlan,
  createAnimalPopulation,
  makeSeededWildlifeHabitat,
  selectAnimalRenderViews,
  stepAnimalPopulation,
  MAX_ACTIVE_ANIMALS,
  MAX_HIGH_LOD_ANIMALS,
  MAX_MEDIUM_LOD_ANIMALS,
  type AnimalHabitat,
  type AnimalPopulationState,
  type AnimalSpecies,
  type AnimalPopulationPlan,
  type WildlifeCellPatch,
} from "./animals";
import { segmentIntersectsBounds } from "./spatial";
import { animalAssets } from "../../content/world/animalAssets";
import { animalIds } from "../../rendering/actors/animals/animalGeometry";

const point = (x: number, z: number): Vector3Like => ({ x, y: 0, z });
const dist = (a: Vector3Like, b: Vector3Like) => Math.hypot(a.x - b.x, a.z - b.z);
const seed = "pig-game-world-v1";
function habitat(
  id: string,
  bounds: WorldBounds,
  groups: readonly [AnimalSpecies, number][],
): AnimalHabitat {
  return {
    id,
    bounds,
    groundY: 0,
    kind: "pasture",
    groups: groups.map(([species, count]) => ({ species, count })),
  };
}
function assertSafe(state: AnimalPopulationState) {
  expect(new Set(state.animals.map((a) => a.id)).size).toBe(state.animals.length);
  for (let i = 0; i < state.animals.length; i++) {
    const a = state.animals[i],
      radius = animalSpeciesSpecs[a.home.species].radius;
    const b = a.home.bounds;
    expect(a.position.x).toBeGreaterThanOrEqual(b.minX + radius - 1e-8);
    expect(a.position.x).toBeLessThanOrEqual(b.maxX - radius + 1e-8);
    expect(a.position.z).toBeGreaterThanOrEqual(b.minZ + radius - 1e-8);
    expect(a.position.z).toBeLessThanOrEqual(b.maxZ - radius + 1e-8);
    expect(
      a.home.obstacles.some((b) => segmentIntersectsBounds(a.position, a.position, b, radius)),
    ).toBe(false);
    for (const other of state.animals.slice(i + 1))
      expect(dist(a.position, other.position)).toBeGreaterThanOrEqual(
        radius + animalSpeciesSpecs[other.home.species].radius + 0.08 - 1e-7,
      );
  }
}

describe("world animal species and deterministic habitats", () => {
  it("uses every actual animal rig and conservatively covers its nominal rotating XZ envelope", () => {
    expect(new Set(animalIds)).toEqual(new Set(animalSpecies));
    expect(new Set(animalAssets.entries.map((a) => a.assetId))).toEqual(
      new Set(animalSpecies.map((s) => `actor.${s}`)),
    );
    for (const spec of animalAssets.entries) {
      const species = animalSpecies.find((s) => `actor.${s}` === spec.assetId)!;
      const x = Math.max(Math.abs(spec.localBounds.min[0]), Math.abs(spec.localBounds.max[0]));
      const z = Math.max(Math.abs(spec.localBounds.min[2]), Math.abs(spec.localBounds.max[2]));
      expect(animalSpeciesSpecs[species].radius).toBeGreaterThanOrEqual(Math.hypot(x, z));
      expect(spec.colliderOwner).toBe("simulation");
      expect(spec.colliders).toEqual([]);
      expect(spec.lods.map((l) => l.maxDistance)).toEqual([18, 42, 90]);
    }
  });

  it("has the same seeded stable homes independent of habitat/group load order", () => {
    const a = habitat("a", { minX: 0, maxX: 20, minZ: 0, maxZ: 20 }, [
      ["horse", 2],
      ["duck", 2],
    ]);
    const b = habitat("b", { minX: 25, maxX: 45, minZ: 0, maxZ: 20 }, [["cow", 3]]);
    const obstacles = [
      { minX: 8, maxX: 11, minZ: 2, maxZ: 18 },
      { minX: 27, maxX: 30, minZ: 2, maxZ: 5 },
    ];
    const first = buildAnimalPopulationPlan(seed, [a, b], obstacles);
    const second = buildAnimalPopulationPlan(
      seed,
      [b, { ...a, groups: [...a.groups].reverse() }],
      [...obstacles].reverse(),
    );
    expect(first).toEqual(second);
    expect(first.homes).toHaveLength(7);
    expect(first).not.toEqual(buildAnimalPopulationPlan("another-seed", [a, b], obstacles));
    assertSafe(createAnimalPopulation(first, point(10, 10)));
  });

  it("uses explicit biome cell patches, including negative/far coordinates, and refuses invalid or overlapping descriptors", () => {
    const patch: WildlifeCellPatch = {
      cellX: -7,
      cellZ: 12,
      patchId: "wood.1",
      biome: "woodland",
      bounds: { minX: -363, maxX: -345, minZ: 625, maxZ: 646 },
      groundY: 0,
    };
    expect(makeSeededWildlifeHabitat(seed, patch)).toEqual(makeSeededWildlifeHabitat(seed, patch));
    const remote: WildlifeCellPatch = {
      ...patch,
      cellX: 9000,
      cellZ: -9000,
      bounds: { minX: 468001, maxX: 468022, minZ: -467999, maxZ: -467977 },
    };
    const far = makeSeededWildlifeHabitat(seed, remote);
    if (far) expect(far.id).toBe("wild.9000.-9000.wood.1");
    expect(() =>
      makeSeededWildlifeHabitat(seed, { ...patch, bounds: { ...patch.bounds, minX: -400 } }),
    ).toThrow();
    const a = habitat("a", { minX: 0, maxX: 20, minZ: 0, maxZ: 20 }, [["deer", 1]]);
    expect(() => buildAnimalPopulationPlan(seed, [a, { ...a, id: "b" }], [])).toThrow(
      "Overlapping",
    );
    expect(() => buildAnimalPopulationPlan(seed, [a, a], [])).toThrow();
    const fullyBlocked = buildAnimalPopulationPlan(seed, [a], [a.bounds]);
    expect(fullyBlocked.homes).toEqual([]);
  });
});

describe("passive animal simulation", () => {
  const area = { minX: -22, maxX: 22, minZ: -22, maxZ: 22 };
  const obstacles = [
    { minX: -1.9, maxX: 1.9, minZ: -22, maxZ: 22 },
    { minX: 10, maxX: 13, minZ: -5, maxZ: 5 },
  ];
  const plan = buildAnimalPopulationPlan(
    seed,
    [
      habitat("grazing", area, [
        ["cow", 2],
        ["horse", 1],
        ["dog", 2],
        ["cat", 2],
        ["sheep", 3],
        ["hare", 2],
      ]),
    ],
    obstacles,
  );

  it("replays deterministically and wanders without swept static or animal collisions", () => {
    const focus = point(12, 13);
    let left = createAnimalPopulation(plan, focus),
      right = createAnimalPopulation(plan, focus);
    const homes = new Map(left.animals.map((a) => [a.id, a.position]));
    const moved = new Set<string>();
    let heard = 0;
    for (let i = 0; i < 320; i++) {
      const before = new Map(left.animals.map((a) => [a.id, a.position]));
      const moving = [
        { position: point(2 + Math.sin(i * 0.07) * 8, 10 + Math.cos(i * 0.05) * 5), radius: 1.1 },
      ];
      const a = stepAnimalPopulation(left, plan, focus, moving);
      const b = stepAnimalPopulation(right, plan, focus, moving);
      expect(a).toEqual(b);
      left = a.state;
      right = b.state;
      expect(a.soundEvents.length).toBeLessThanOrEqual(2);
      for (const event of a.soundEvents) {
        heard++;
        expect(dist(event.position, focus)).toBeLessThanOrEqual(18);
      }
      assertSafe(left);
      for (const animal of left.animals) {
        const prev = before.get(animal.id);
        const home = homes.get(animal.id);
        const radius = animalSpeciesSpecs[animal.home.species].radius;
        if (prev)
          expect(
            animal.home.obstacles.some((b) =>
              segmentIntersectsBounds(prev, animal.position, b, radius),
            ),
          ).toBe(false);
        if (home && dist(home, animal.position) > 0.35) moved.add(animal.id);
      }
    }
    expect(moved.size).toBeGreaterThan(5);
    expect(heard).toBeGreaterThan(0);
  });

  it("defers spawning into a player/vehicle and yields away without combat or damage", () => {
    const single = buildAnimalPopulationPlan(
      seed,
      [habitat("one", { minX: -30, maxX: 30, minZ: -30, maxZ: 30 }, [["cow", 1]])],
      [],
    );
    const home = single.homes[0];
    const blocked = createAnimalPopulation(single, home.position, [
      { position: home.position, radius: 2.5 },
    ]);
    expect(blocked.animals).toHaveLength(0);
    const initial = stepAnimalPopulation(blocked, single, home.position, []).state;
    expect(initial.animals).toHaveLength(1);
    const start = initial.animals[0].position;
    const length = Math.hypot(start.x, start.z) || 1;
    const player = {
      position: point(start.x + (start.x / length) * 3, start.z + (start.z / length) * 3),
      radius: 0.6,
    };
    const result = stepAnimalPopulation(initial, single, player.position, [player]);
    expect(result.state.animals[0].mode).toBe("yield");
    expect(dist(result.state.animals[0].position, player.position)).toBeGreaterThan(
      dist(start, player.position),
    );
    expect(result.soundEvents[0]?.kind).toBe("startled");
    expect(result.soundEvents[0]?.animalId).toBe(home.id);
    // A suddenly overlapping player never causes an attack or an invalid jump.
    const overlap = { position: { ...result.state.animals[0].position }, radius: 0.6 };
    const next = stepAnimalPopulation(result.state, single, overlap.position, [overlap]);
    expect(next.state.animals[0].mode).toBe("yield");
    expect(dist(next.state.animals[0].position, overlap.position)).toBeGreaterThan(0);
    expect(next.soundEvents).toEqual([]); // cooldown prevents spam
  });

  it("uses LOD hysteresis without exceeding the visible actor cap", () => {
    const plan = buildAnimalPopulationPlan(
      seed,
      [habitat("one", { minX: 0, maxX: 20, minZ: 0, maxZ: 20 }, [["horse", 1]])],
      [],
    );
    const a = plan.homes[0];
    const state = createAnimalPopulation(plan, a.position);
    const focus = (d: number) => point(a.position.x + d, a.position.z);
    const high = new Map([[a.id, "high" as const]]);
    const medium = new Map([[a.id, "medium" as const]]);
    expect(selectAnimalRenderViews(state, focus(19), high)[0].lod).toBe("high");
    expect(selectAnimalRenderViews(state, focus(20.1), high)[0].lod).toBe("medium");
    expect(selectAnimalRenderViews(state, focus(17), medium)[0].lod).toBe("medium");
    expect(selectAnimalRenderViews(state, focus(15), medium)[0].lod).toBe("high");
  });

  it("caps active/visible LOD populations, releases distant animals and never duplicates IDs on return", () => {
    const habitats = Array.from({ length: 8 }, (_, i) =>
      habitat(
        `cell.${i}`,
        {
          minX: (i % 4) * 18,
          maxX: (i % 4) * 18 + 17,
          minZ: Math.floor(i / 4) * 18,
          maxZ: Math.floor(i / 4) * 18 + 17,
        },
        [
          ["duck", 8],
          ["hare", 8],
          ["cat", 8],
        ],
      ),
    );
    const large = buildAnimalPopulationPlan(seed, habitats, []);
    const focus = point(30, 18);
    const first = createAnimalPopulation(large, focus);
    expect(first.animals).toHaveLength(MAX_ACTIVE_ANIMALS);
    const render = selectAnimalRenderViews(first, focus);
    expect(render.filter((a) => a.lod === "high").length).toBeLessThanOrEqual(MAX_HIGH_LOD_ANIMALS);
    expect(render.filter((a) => a.lod === "medium").length).toBeLessThanOrEqual(
      MAX_MEDIUM_LOD_ANIMALS,
    );
    const away = stepAnimalPopulation(first, large, point(2000, 2000)).state;
    expect(away.animals).toEqual([]);
    const returned = stepAnimalPopulation(away, large, focus).state;
    expect(returned.animals.map((a) => a.id)).toEqual(first.animals.map((a) => a.id));
    expect(returned.animals.map((a) => a.home.position)).toEqual(
      first.animals.map((a) => a.home.position),
    );
    expect(createAnimalPopulation(large, focus)).toEqual(first);
    const invalid: AnimalPopulationPlan = { ...large, seed: "different" };
    expect(() => stepAnimalPopulation(first, invalid, focus)).toThrow();
  });
});
