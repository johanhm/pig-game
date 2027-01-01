# Passive animal population

The 19 Nordic animal rigs are visual assets, not simulation state. This
work adds independent deterministic animal actors whose position, active state
and behavior belong to the simulation. No extra permanent world placement,
legacy-scene duplicate, navigation node, story clue or save entry is created.

## Ownership and behavior

- `src/content/world/animalHabitats.ts` defines the 11 authored starter habitat
  patches beside (not inside) original farm compounds. Cows, Highland cattle, horses, sheep and
  goats graze; domestic rabbits, pigs, cats, dogs, hens, ducks and geese roam appropriate flat farm
  ground; hares, deer, foxes, moose, squirrels, magpies and boars occupy nearby
  meadow and wooded-edge patches. Domestic habitats now receive open-gate paddocks and
  appropriate original wooden shelters (cattle hall, horse stable, pigsty, rabbit hutch,
  sheep/goat shelter, kennel, cat nook, and fowl housing). These runtime-only placements
  reuse the already graded habitat and their authored wall/rail colliders; the terrain
  fingerprint, wildlife areas, existing scenery and clues are preserved.
- `src/domain/world/animals.ts` owns stable seeded home IDs and deterministic
  initial positions, passive idle/wander/yield behavior, conservative
  rig-envelope discs, swept static/actor separation, fixed-step timing, LOD
  decisions and capped spatial sound events. No attack, damage, hunting,
  aggression, animal story dependency, synthetic time or unseeded randomness.
- `src/application/animalWorldView.ts` builds a bounded local population plan
  from actual region reserves, road graph widths, authored walking paths,
  world-owned prop colliders and conservative procedural farm envelopes. It
  derives the same potential procedural road/teaser bounds locally at each
  habitat, independent of which camera window happens to be loaded. A fully
  blocked spawn slot is absent rather than moved into forbidden geometry.
  Unknown decorative mesh-only obstacles remain outside simulation authority;
  a future terrain author must publish those explicitly if they need avoidance.

Animal simulation discs discourage overlapping visuals. They do not register
new player collision walls or alter road/path navigation. If a player or Volvo
moves into an existing animal's position, the animal may retreat or wait;
there is no forced teleport, attack or injury. Water-edge species use flat
walkable ground only; this does not implement swimming, flight or slope IK.

## Bounded continuous-world integration

The starter population is now mounted in the real continuous world via `WorldAnimals`. Its fixed seed and plan follow the canonical chunk, actual live player/Volvo positions feed avoidance, and the mounted actors interpolate their read-model positions. The accessible status reflects the number of actual rendered actors and walking agents without exposing precise wildlife locations. Species sound-event playback remains intentionally unwired until appropriate original audio exists.

Use the project's existing 52 nominal-metre owner chunks. This is compatible
with the worldbuilder's current flat, bounded starter coordinates and with a
future streamed terrain source. It does not claim that the current terrain has
a full biome map or that it is mathematically infinite.

1. Keep a stable world seed for the lifetime of a generated world. Build an
   animal plan using `buildAnimalWorldPlan(seed, worldView, assetCatalog,
wildlifePatches)` at owner chunk or relevant layout revision changes, not
   every render frame. The plan is centered on the chunk and covers a 150m
   neighborhood to encompass the entire chunk's retained 98m population radius.
2. Keep one `AnimalPopulationState` for the continuous world, initially
   `createAnimalPopulation(plan, playerPosition, avoidances)`. The avoidance
   list includes the player (e.g. radius 0.6) and live vehicle positions with
   appropriate clearance; it is not the stale original parked-car spawn.
3. At a fixed 0.25s simulation step call
   `stepAnimalPopulation(state, plan, focusPosition, avoidances)`. Retain the
   returned state; consume its at-most-two nearby passive sound events through
   the existing audio system when actual species sound effects are available.
   Do not treat these events as campaign clues. Use an accumulator and a bounded
   catch-up limit after tab suspension; never run hours of catch-up.
4. Call `selectAnimalRenderViews(state, focusPosition, previousLods?)` and mount
   a separate dynamic actor group per stable ID. Feed each `species`, `lod`,
   `walking` and `phase` into `AnimalBody`; place and orient the parent group
   with the provided world position/yaw. The renderer can interpolate between
   consecutive simulation samples and use the shortest yaw arc for smooth motion.
   Never add the same animal again to static registry placements.
5. The cap is 32 active actors, with at most 8 high and 12 medium detail models;
   remaining visible actors use low detail. LOD hysteresis can use the previous
   read model's tier map. Actors beyond the retained neighborhood are discarded;
   returning to a habitat deterministically recreates the same home slots and
   IDs. Ambient wandering poses are not historical story state and do not grow
   the save. An exact whole-world tick/history replay would need a separate
   versioned recording contract, not an unbounded animal save.

For future virtually infinite terrain, the authoritative terrain generator
provides local `WildlifeCellPatch` descriptors: signed integer owner cell,
unique patch ID, true habitat type (meadow/woodland/wetland), verified walkable
bounds and ground height. `makeSeededWildlifeHabitat` generates species groups
from world seed and signed owner coordinates independent of load order.
Authored habitat zones take precedence; global or overlapping generated patches
are not accepted as one giant plan. A provider must deliver only the bounded
neighborhood and mark genuinely suitable flat ground, not spawn wildlife
blindly on fabricated terrain. Without this provider only the authored starter
population exists; future water, cliffs, roads and terrain changes need actual
domain walkability/obstacle data.

## Verification

Run `npm run verify`. The two animal test files check the species list against the
actual visual factories and measured asset metadata, same-seed deterministic
homes, both corners of an owner chunk, nonempty far-away cell generation with
verified fixture patches, real starter layout road/prop avoidance, 320 replayed
passive movement ticks, swept separation, dynamic player yielding, nearby sound
cooldowns/caps, LOD budget/hysteresis and stable unload/re-entry/recreation.
The browser test additionally proves actual animated animal population in the continuous WebGL world with a stable Canvas and the 32-actor cap. It does not claim subjective sound verification or real terrain ecology.
