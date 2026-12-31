# Pig Game repository guidance

Read `docs/architecture/architecture.md` before changing source. The UI and 3D adapters render the application view; durable progression belongs in the pure domain state machine. Content has one canonical home. Use the existing typed command flow and injected catalog rather than reaching across layers.

- Keep features, Swedish dialogue, art, gameplay and v2 saves compatible unless an explicit change is requested.
- Work through the smallest appropriate module; do not recreate monolithic renderer or App files. Frame-driven behavior belongs in a dedicated rendering system; React state update callbacks and the domain reducer must remain side-effect-free.
- Do not circumvent ESLint or the resolved dependency guard, introduce generic exceptions, or import tests from production. Architecture changes require a corresponding decision record and guard tests.
- Add regression tests for fixed bugs and authored-content invariant tests when changing identifiers/routes. Run `npm run format`, then `npm run verify` and `npm run test:e2e` (after installing Chromium). Report a genuine blocker rather than claiming unrun tests passed.
- Preserve source and historical evidence, use normal commits, and never force-push or deploy without permission.
