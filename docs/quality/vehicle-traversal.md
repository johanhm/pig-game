# Vehicle traversability QA

The full-size car previously refused a height spread of more than one metre anywhere under its roughly 5.5-metre chassis. This incorrectly treated consecutive individually traversable terrain steps as cliffs. The revised sweep finds actual support in every footprint column and fits a bounded grade across that support. Each neighboring column may differ by at most one metre; total relief, slope, chassis clearance, obstacle checks, vertical continuity, and small swept substeps still apply. Unknown terrain and abrupt excavation/void edges remain impassable.

## Reproduction

Seed **12345**, Gransjön wide dry railway arch (segment 8), from near `(66.77, 11, 62.16)` to `(74.77, 14, 71.11)`. The real route straddles multiple one-metre steps under the chassis (three metres maximum sampled spread), has no lake cell within eight metres of the crossing center, and clears the generated static obstacle projection. The new route fixture proves the full twelve-metre sweep and a real Volvo Amazon boarding standoff. The browser test is a pose-only precondition followed by ordinary boarding and driving; no terrain, progression, or occupied state is granted.

Focused local verification: 13 Volvo/compact traffic tests and the generated crossing test passed. The new browser test requires genuine WebGL 2 CI verification; do not treat the local geometry proof as a browser result.

## Follow-up, outside this correction

- Railway track/deck, piers, and scenic lake are decorative renderer geometry, not an alternate collision authority or drivable bridge surface. The regression uses a real open dry arch approach, not the elevated deck or submerged lake. Other spans may appear visually obstructed by piers; a deliberate surface/collider design is needed before claiming every visible bridge or lake is navigable.
- Existing diagonal parking uses a conservative axis-aligned dynamic vehicle volume. At diagonal yaw, a full-size body can cover the current side and bumper exit candidates even though visible door clearance exists. Starter Volvo boarding also has a smaller reach than its rotated collision envelope. Reproduce in a flat open area at yaw about `0.73` rad with the current dynamic vehicle volume and `findVolvoExit`. A bounded escape/re-entry contract should use positive actual standing support and clearance, never teleport the player through an obstacle, and be validated separately from this grade fix.
