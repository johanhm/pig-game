# Mountain terrain (raw generator V3)

Raw V3 is a new-world choice, distinct from raw V1 and composed V2. Composed V4 must bind raw V3 with a pinned site plan and versioned grade policy; a raw V3 spec is not a composed identity. Preserve existing stored data; do not silently reinterpret edits against a new base.

## Terrain shape

- One-metre voxels remain the actual editable terrain, not decorative distant mountains.
- A seeded nearby ridge south of the starter valley has a 170 m radius and 60–70 m potential peak, flanked by two separately formed offset summits. It is surrounded by rounded, jittered, elliptically oriented 512 m macro-cell massifs (275–322 m radius, 80–108 m potential peak outside the starter region). Nearby general massifs have lower peaks to leave room for settlements. Taking the maximum rather than adding all peaks keeps the valleys and prevents unbounded height.
- Three low-amplitude value-noise scales (128, 48, 16 m) make the valley floor gently irregular. Top solid-cell ordinate is an integer in the conservative interval -6 to 114. Feet stand on the first Air cell, one metre higher.
- The maximum continuous cardinal slope is bounded by the maximum massif derivative plus the sum of the noise derivatives: less than 0.88 m/m. Each cardinal integer surface step is consequently no more than one metre, matching the existing terrain avatar step-up. This is not a promise that every corridor is obstacle-free (actual caves, authored props and player excavation may obstruct a route).
- V3 cave chambers, underground links and angled surface entrances are real carved Air; stable IDs use `cave.v3`. Candidate links are checked against the intervening terrain, entrance access is connected to its chamber and exits at the first natural Air cell. A bounded 128-entry immutable feature cache amortizes local repeated queries, independent of explored world extent.

## Site and road compatibility

The site plan uses actual V3 surface columns and inspects cave entrances through the full altitude band, not just sea level. The deterministic starter placement search retains the original semantic template roles, while new seeds (including zero) build a new plan. Saved site heights are bounded by 128 m for this generator. All selected roads use the existing 22% grade limit, real foundation support, and connected road graph; steep regional areas may not support four road ports and are explicitly unavailable for generated farms/roads, not flattened to force a site.

The composed V4 adapter must apply the grade override at high elevations, pin the raw-generator and site-base versions, and use that one authority for chunk generation, collision, journaling and resource claim identity. New-world selection and runtime stream/camera adaptation belong to the integration layer. This branch does not alter current player saves, camera, App, worker protocol or live gameplay.

## Verification

The five seed test (0, 1, 12345, 20894 and 4294967295) checks connected starter graphs, supported columns, exact reconstruction, 166,410 cardinal slope comparisons, near ridge relief over 50 m, and real surface clearance along the sampled 184 m axial route. A separate 25-region discovery test verifies actual shared port identity on neighboring ready regions without inventing road connections through steep mountains. Raw V1 snapshots remain unchanged.

Generated chunks and individual samples agree at high elevation, negative coordinates and the finite lattice edge; an edit crossing a chunk boundary demonstrates sparse journal rules. Cave descriptors are tested for actual cardinally connected Air, not merely intersecting metadata.
