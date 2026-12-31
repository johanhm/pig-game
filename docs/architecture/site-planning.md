# Seeded site planning and the composed terrain base

This is an independent domain/content/application foundation, not a change to
the currently published flat continuous-world game. The existing game's
original local farm maps are the reusable source of truth. No duplicate scene,
clue, NPC, cutscene or prop definition is authored.

## Stable templates and world identity

- `src/content/world/siteTemplates.ts` defines the semantic village hub and
  four farm template IDs, their actual local scene footprints, local gate/entry
  positions, approach apron and bounded candidate grid. Solgläntan,
  Kvällsviken, Granbacka and Tulpanfarmen retain their existing semantic roles.
- `src/domain/world/sitePlanning.ts` deterministically chooses a seeded
  layout on the existing 26m road lattice, using supported exact quarter turns.
  Prefer terrain-compatible pads with no raw cave entrance, then explicitly
  relax the cut/fill search budget and expand the bounded candidate grid.
  If no connected compatible layout exists within budget, fail explicitly;
  never generate an inaccessible quest site. The hub's normal candidates are
  at the origin; a fallback can select nearby compatible ground.
- Seed zero and explicit legacy migration retain **exact** historic site
  transforms: hub (0,0,0), Solgläntan (0,0,-78), Kvällsviken (-78,0,0),
  Granbacka (78,0,0), Tulpanfarmen (78,0,-78); all yaw zero. Existing legacy
  scene/placement/evidence/path coordinates are returned without rounding or
  translation changes. The old flat-world route/visual compatibility path
  remains unchanged until the future integration.
- Save the five authoritative `SavedSite` records in the world header.
  When loading a save, pass those exact records to the planner; validate
  role/template IDs, integral site positions, supported yaw and non-overlap.
  A missing/unsupported/corrupt saved layout must be rejected, never replaced
  with independently regenerated positions. Starter routes/grade plans are
  deterministic from the pinned raw terrain version and saved transforms.
- A content revision digests semantic local scene coordinates/navigation,
  actors, clues, evidence standoffs and registry placements. The composed
  site-plan fingerprint also includes the exact five records, layout version
  and grade profile. Base creation additionally requires the exact supplied
  template catalog to match the plan and recomputes its fingerprint. Template IDs are versioned; any future semantic/template
  change needs explicit compatible migration rather than silent relocation.
  This digest is a non-cryptographic identity pin, not a security token; exact
  saved site records are also independently compared.

`src/application/siteWorldPlan.ts` materializes the relocated original scenes,
props, named gate approaches, NPCs, Onki observation/reveal beats, cutscene
coordinates, evidence markers/standoffs and footpaths. All story/interaction
IDs and navigation references remain unchanged. The renderer must use a
single local scenic template group at its authoritative origin **and yaw**
and transform global focus back with the inverse quarter turn. Global logical
scene actors/interactions from the adapter are not duplicate local mesh actors.
Current registry placements/evidence are returned with original IDs and their
correct transformed poses. Actual gate/entry graph nodes reuse semantic IDs.
The independent starter animal-habitat adapter and any other authored site
content must likewise derive their associated coordinates from the saved site
transform when procedural layouts are integrated.

## Grading and routes

The terrain generator supplies the exact raw integer top solid cell; world
surface Y is one higher. The site terrain analysis examines actual heights,
cave-entrance envelopes, support and required cut/fill. Pads reserve complete
local compound footprints and the approach props; the hub's field fence is
also reserved. Candidate selection and routes avoid other footprints and
entrances. Grading columns use deterministic target surface Y, with precise
owner IDs and no differing grade at overlapping intersections.

The planner derives a bounded connected road lattice route from the hub exit
to every required gate/entry using only verified continuous design slopes
(maximum 0.22 rise/run) and bounded cut/fill. Roads are width 4; inner gate
entry connects the actual authored scene entry. These are geometry/graph
contracts, not proof of actual car traversal over raw voxel steps. Future
terrain meshing/rig support needs matching graded road surfaces/ramp physics,
and runtime collision verification, before claiming the route is driveable.

The seed-zero migration reports one conservative projected raw V1 cave
entrance overlap: `cave.v1.0.0,0.entrance`. The actual passage extends from
(43,-32,28) to (35,3,36), radius 2. Its projected footprint intersects an east
outbound road, but the surface mouth is separate. `legacyEntranceProof.ts`
verifies the conflict against the actual unchanged composed grade: 9,258 grade
columns, 18,516 two-layer support checks and 27,774 three-cell clearance checks
pass; 26 exact feature-envelope grade columns leave all 220 existing subsurface
Air and five Gem cells unchanged. All 14 original natural-surface aperture
cells are ungraded with exterior clearance and their one-cell mouth shoulder
is also ungraded. A bounded six-neighbor flood fill
proves 480 original Air cells remain connected from chamber to every aperture
and the endpoint. This proves preserved terrain access, not walkability of a
steep cave shaft or end-to-end vehicle traversal.

The compatibility proof is restricted to the exact known seed-zero world,
five historic transforms, raw V1 entrance descriptor and single known hazard ID.
Source labels alone cannot bypass it. It recomputes the conservative hazards
and rejects missing/duplicate/unknown/
support conflicts, true aperture overlap, lost support, changed void/gem, or
blocked passage. There is no cave relocation, raw V1 change, terrain fill or
player-save repair. The conflict-only composed identity pins this proof policy
and conflict IDs, while nonconflicting existing V2 identities remain unchanged.
Previously refused legacy conflict plans could not have had valid composed
journals. Later deliberate player edits are not silently undone by this initial
base proof.

## Virtually unbounded regional discovery

The signed procedural terrain lattice is enormous but finite. Use deterministic
regional owners of 208m (eight 26m road cells, thirteen voxel chunks). Query
only the needed regional cells. `discoverRegionalSites` independently derives
up to one optional farm in a region from reusable visual templates, with a
namespaced **regional** role/entry ID, not another copy of a detective role or
NPC/evidence ID. A farm that cannot be placed safely is deferred.

Neighboring regions derive the same shared boundary ports (same canonical
global grid ID, location and elevation). Candidate ports verify the first
inward road step on both sides. A regional route can cross an owner boundary
only at its shared ports; roads and chosen farm approaches are connected inside
each ready region. Their grade overlap agrees at the border. Regions whose
terrain cannot supply verified connections report unavailable; core starter
regions report starter-owned, not duplicate procedural sites.

This provides stable far discovery/adjacent stitching, not a precomputed route
from the origin to every point. A future streamed runtime must route between
loaded/discovered regions, connect starter-owned boundary roads explicitly,
and distinguish an unverified region from a real accessible road. No finite
array of all world sites, road nodes, meshes or terrain is kept.

## One base for grading, collision and persistence

Grading is a **derived base**, not a journal overlay or just visual geometry.
A cell filled above raw V1 surface would be raw Air but composed Soil/Grass.
Removing it must persist an Air delta. Comparing that edit to raw V1 normalizes
it away, which would resurrect the voxel on reload.

`src/domain/world/siteGradedTerrain.ts` proposes a **separate composed
generator identity**: `generatorVersion: 2`, `rawGeneratorVersion: 1`,
`siteBaseVersion: 1`, seed and `sitePlanFingerprint`. Raw V1 refuses version 2.
No existing V1 generator or journal codec was changed. The new sampler composes
raw V1 plus deterministic site/road grading and then applies sparse journal
cells. It exposes exact base sampling, material edit normalization, and a
grade-aware codec compatible with the existing generic IndexedDB transactions.
Generated regional grades are derived from the same immutable planner
identity; the bounded memo cache is not durable state. Future runtime should
precompute regional plans away from the render frame before introducing active
terrain meshes. Deep underground reads bypass planning.

A loader first reads only the syntactically valid composed identity and exact
persisted sites, reconstructs the plan from those records, checks the exact
records/fingerprint, then constructs the site-bound journal codec. **Do not
load an entire journal with a header-only codec.** Terrain generation,
meshing/collision, edits, resource IDs, normalization and journal validation
must all consume the same explicitly versioned composed base. The current raw
edit transaction helper must be adapted to a shared base sampler before
activating this feature, not silently reused against raw ground. The candidate
codec/normalizer proves the required contract without modifying storage or
current raw terrain code.

## Post-edit recovery

`assessSiteRecovery` takes the authoritative composed terrain read function and
inspects planned grade support/clearance, road-edge connectivity, explicit
collider support/clearance and explicit semantic quest standoffs. It reports
blocked road owners and disconnected site roles. For a blocked quest access
point it may suggest a nearby safe graded standoff within the same site, but
that suggestion must undergo actual navigation/collider validation. The clue
ID and exact saved site remain unchanged. This API never silently repairs a
road, moves a saved site, restores excavated cells, teleports a player or awards
a clue. A caller can use the grade target to propose an explicit repair and
re-validate the route. Future runtime owns that interaction and transaction.

## Verification

Run the standard `npm run verify`. The new tests exercise actual terrain
seeds, exact legacy and persisted transforms, deterministic forced fallback,
terrain-compatible connected routes, grade support and distinct reserves,
all relocated evidence targets, shared far-region ports and grade overlap,
semantic identity changes, recovery, and graded-base backup round-trip.

For a real browser IndexedDB proof:

```sh
node scripts/test-site-graded-storage.mjs
```

This loads a standalone bundled fixture at an intercepted loopback origin
(not a public route), creates a composed-version world, removes a real generated
fill voxel which equals raw Air, commits the explicit Air delta, reloads the
browser, reconstructs from the actual saved five records and reloads/backup-
restores the delta. It also checks raw V1 refuses the composed header. It uses
an isolated browser database; existing application saves are never touched.
The legacy proof fixture additionally stores a deliberate player edit in an
original cave aperture, reloads the exact conflict-specific identity and
records, and verifies the edit remains without changing raw V1 terrain.
The final integrated terrain/renderer/physics and protected recovery workflow
still require end-to-end gameplay validation.
