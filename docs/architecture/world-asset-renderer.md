# World asset renderer adapter

`src/rendering/scenery/WorldAssetPlacements.tsx` draws registry-owned placements
from an `OpenWorldRenderView`. It does not import content, own colliders, dispatch
story actions, choose the active stage, or modify save state. The integrating
scenery component supplies the validated catalog (the prop manifest and
procedural environment entries), world focus, canonical click callback, and
literal clue artwork facade. Registry interaction IDs resolve through the actual
world scene. The original region meshes remain the sole owner of
`renderOwnership: "legacy-bridge"` visuals; omit registry-owned interaction IDs
from the scene renderer's old generic clue meshes, but keep the canonical
interaction records available for navigation, keyboard and UI.

```tsx
<WorldAssetPlacements
  worldView={worldView}
  assets={worldView.assets}
  focusPosition={focusPosition}
  onInteractableClick={onInteractableClick}
  clueArtwork={{
    Component: DetectiveClueArtwork,
    hasArtwork: hasLiteralClueArtwork,
  }}
/>
<WorldAssetFootpaths footpaths={worldView.footpaths} />
```

All transforms use nominal world metres, stable entity IDs, the authored yaw and
exactly one native-forward correction. Literal clue art is rendered at the
authored marker position with its native unit-size geometry, not scaled again
by the neutral tag placeholder. Only a marker with a currently canonical
interaction is shown. No literal marker and neutral prop are drawn together.
The renderer does not use asset mesh bounds as collision shapes. Import the
existing domain collider data separately if simulation needs it.

The renderer chooses high/medium/low tiers using XZ distance to the transformed
asset extent, with a two-metre hysteresis on transition boundaries. Distant
objects are omitted. Only explicit known procedural factory IDs may render; the
manifest source string is never executed. Apple seed is based on stable entity
ID; greenhouse door geometry is consistent across tiers. GLB files use
same-origin, base-aware URLs below `assets/models/props/`. The asset manifest
validator and build verifier enforce safe paths, embedded media, provenance, and
geometry limits. The registry source scene cache retains up to 24 inactive LOD
entries for 12 seconds, deduplicates concurrent requests, and evicts unused
geometry/materials/embedded texture resources; instances share immutable source
resources but have independent transforms and named GLB material overrides.
The current authored procedural asset entries use their original factory
materials, not overrides. Collision, scene selection and persisted progress do
not depend on graphics readiness.

## Verification

Run the normal repository quality gates:

```sh
npm run verify
```

For the independent production-bundled WebGL fixture, run:

```sh
node scripts/test-world-asset-renderer.mjs
```

It uses a dedicated loopback preview port (4279), builds to ignored
`test-results/world-assets/dist` with `/pig-game/` base, does not create an app
debug route or contact external hosts, and closes its browser/server. A local
Playwright browser installation or the usual
`PLAYWRIGHT_CHROMIUM_EXECUTABLE` override is required. The fixture checks actual
asset mesh loads, canonical clicks on a literal clue and a GLB object, active
stage filtering, no legacy bridge duplicates, orchard assets, and no WebGL loss
or browser errors. Screenshots remain local in ignored
`test-results/world-assets/`. Unit tests additionally validate real
manifest/factory bounds and triangle budgets, URL safety, LOD hysteresis,
shared geometry versus instance material disposal, retry, and late-result
eviction.

The fixture proves the adapter independently. The final game still needs its
normal integrated gameplay and deployment tests.
