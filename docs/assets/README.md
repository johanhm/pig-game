# Pig Game prop asset library

This independently authored, generated library contains 12 individually reusable props, each with three levels of detail. It is an asset library only: the worldbuilder and forthcoming seamless world own placement and game interactions. It does not change the current gameplay.

![Prop model contact sheet, each model normalized solely for inspection](props-preview.png)

## Repository layout

- `public/assets/models/props/manifest.json`: registry with stable IDs, source, provenance, origin and bounds, collider ownership, LODs, material slots, draw-call and triangle counts, file sizes and SHA-256 integrity.
- `public/assets/models/props/*.glb`: texture-free glTF 2.0 binary models, one asset/one LOD per file.
- `scripts/assets/build-props.mjs`: deterministic original generator using the existing Three.js dependency and Prettier; no additional dependencies.
- `scripts/assets/verify-props.mjs`: real Three.js loader verification.
- `scripts/assets/verify-props.test.mjs`: positive validation and adversarial tamper, path traversal, geometry and provenance tests.
- `scripts/assets/render-props-preview.py`: optional Blender contact-sheet renderer.
- [Open asset candidates](OPEN_ASSET_CANDIDATES.md): prospective licensed reuse, not imported into the game.

## Asset convention

All assets use one nominal metre per world unit, +Y up, +Z forward and a contact/ground-centred pivot. These are game dimensions, not measured physical dimensions. Placement instances own identity, pose, scale, lookup and any interaction reference; no world coordinates or progression rules are embedded in GLBs. For repeated props, cache the three model templates and instance static compatible meshes by chunk, LOD and material; manage shared geometry/material lifetimes separately from durable game state. No per-frame GLB parsing or disposal of shared resources.

World-owned box colliders are local, simple approximations; test fit, pedestrian/vehicle navigation and walkability after placement. For decorative or small clue assets, `colliderOwner: "none"` and empty colliders leave traversal unobstructed. Rendering LOD never changes game semantics or collision. The finite LOD distance recommendations are high up to 18, medium up to 45, low up to 120 nominal metres, then cull; adapt thresholds to target device/camera without dropping any interaction state. Quest props must remain recognizable at inspection distances independently of render LOD.

Runtime paths in `lods[].source` are relative to the manifest. Resolve the manifest under Vite's `import.meta.env.BASE_URL`, then resolve model URLs against this absolute manifest URL. Do not fetch a root-absolute `/assets/...` path that would fail on a GitHub Pages project subpath. The verifier checks the expected `/pig-game/assets/models/props/...` URL and rejects traversal/non-listed filename shapes. Provenance source paths are relative to the repository root, not the served manifest. Runtime model source kind is `glb`.

The blank signpost boards support locale-aware text overlays. The tulip evidence tag does not embed a delivery number. The static cart has an original contrasting right-wheel notch intended for the trophy story; the clue's actual predicate belongs in the detective content/domain. The lantern's glow uses an additional emissive mesh, not an actual light. Other static models use one vertex-colored mesh per LOD.

## Rebuild and verify

Install the pinned dependencies using `npm ci`, then run from the project root:

```sh
node scripts/assets/build-props.mjs
node scripts/assets/verify-props.mjs
node --test scripts/assets/verify-props.test.mjs
```

The same generator and pinned toolchain must reproduce byte-identical GLBs and canonical JSON. The scripts optionally accept a project root and output directory for isolated builds. All shipped files are parsed by Three.js GLTFLoader; full integrity, actual triangle/draw-call counts, bounds, finite positions, no external textures/buffers, independent LODs and ownership/provenance are checked. The tests deliberately corrupt the asset or manifest to ensure the verifier rejects them.

The 36 model files collectively total 1,141,728 bytes and 31,752 triangles across all LOD variants. These are asset totals, not a simultaneous scene budget or a performance claim. The asset preview is separate from the runtime path and each model is normalized for display.

Regenerate the optional reference image using Blender:

```sh
blender -b -t 2 -P scripts/assets/render-props-preview.py
```

## Provenance

All models, geometry, material colours and marks are original procedural work for Pig Game, with no imported art textures or third-party models. `LicenseRef-ProjectOriginal` in the manifest is a provenance marker, not a declaration of a third-party license or unilateral choice of project license. The project owner determines the eventual distribution license. The separate CC0 candidate register does not claim that any external files have been acquired or validated.

Future asset additions must establish exact source and license before acceptance, update the manifest, regenerate source-derived assets, and verify actual files and gameplay integration. No runtime scene changes or deployment have been made by this branch.
