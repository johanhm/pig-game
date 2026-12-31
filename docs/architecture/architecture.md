# Architecture decision: layered state machine and composable real-time renderer

## Context and decision

This browser adventure has a small finite story progression (landing → world → farm/toilet/reveal → finale), declarative farm content, and a real-time scene containing independently animated actors. It does not have thousands of dynamic gameplay entities that need arbitrary component queries. A full ECS would introduce a second state model, synchronization with React, and migration complexity with little demonstrated benefit. Use a layered modular architecture, a pure reducer/state machine for durable game progress, a data-first catalog, and composition for the rendering/simulation systems instead. Reconsider ECS only if profiling or game design demonstrates an entity-scale problem that cannot be handled by the existing boundaries.

Research grounding:

- [React: Extracting state logic into a reducer](https://react.dev/learn/extracting-state-logic-into-a-reducer): keep update logic pure and centralized, express actions as events; don't run side effects inside reducer/updater callbacks.
- [Unity: Level up your code with game programming patterns](https://unity.com/blog/games/level-up-your-code-with-game-programming-patterns): state and command patterns, composition, and the game loop, applied as appropriate rather than dogmatically.
- [Three.js game development guide](https://threejs.org/manual/pages/game.html): component composition and distinct frame-driven behavior; do not overengineer a simple game.
- [Robert Nystrom, Game Programming Patterns: Game Loop](https://github.com/munificent/game-programming-patterns/blob/master/book/game-loop.markdown): advance simulation at frame intervals rather than tying it to user input or DOM rendering.
- [ESLint: no-restricted-imports](https://eslint.org/docs/latest/rules/no-restricted-imports): import boundaries need mechanical enforcement. Our guard resolves imports with TypeScript rather than relying solely on spelling-sensitive patterns.

## Responsibility and dependency boundaries

```text
                  browser entry
                       |
                     app/
           +-----------+----------------------+
           |           |            |         |
      application/  platform/   rendering/  ui/
           |           |            |         |
           +-> content/|            |         |
           |     |     |            |         |
           +-----+-----+------------+---------+--> domain/
```

| From               | Permitted internal dependencies                                  | Responsibilities                                                                                                                            |
| ------------------ | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| entry (`main.tsx`) | app, UI style                                                    | Mount React, not game logic                                                                                                                 |
| app                | app, application, domain, platform, rendering public entries, UI | Wire ports and adapters; translate commands into dispatch and audio effects                                                                 |
| application        | application, domain, content                                     | Project state into a view; resolve a world interaction into a domain action + sound-effect intent; bind the content catalog                 |
| domain             | domain                                                           | Pure, deterministic state transitions and invariants, catalog port, value types, route algorithms. No browser/React/Three or content import |
| content            | content, domain                                                  | Canonical characters, cases, world configuration, seeded procedural content; no services or runtime imports                                 |
| platform           | platform, domain                                                 | LocalStorage serialization, audio. No game rules or rendering                                                                               |
| rendering          | rendering, domain                                                | Render the view; own transient movement, camera and actor simulation; callbacks for intentional durable state changes                       |
| UI                 | UI, domain                                                       | Display props and emit user intent; never directly read content, storage or game provider                                                   |

Tests may integrate multiple layers but **production modules may never import tests**. Within rendering, the public façade (`WorldViewport.tsx`, `overlayDebug.ts`) is used by app. Runtime coordinates actors, scenery, overlays and simulation; these systems cannot import the coordinating runtime. `shared/` supports low-level renderer-only math and state. `simulation/vehicleDynamics.ts` advances a Three-vector-based local actor without React, DOM, persistence or sound side effects; no global progression state is stored in it.

## Durable vs. transient state and event flow

1. The input adapter translates keys, pointers or UI buttons into intents. The renderer emits a `WorldInteractable` or an explicit position/observation event.
2. The app asks the application layer to resolve an interaction against the current scene and view. It receives a typed `GameAction` and an effect name; the application layer does not run effects.
3. The domain reducer validates the transition and returns a new state. It consumes an explicit, read-only `GameCatalog` lookup port; only application binds the authored content.
4. The provider persists durable state via the storage adapter. Persistence failure leaves playable in-memory state.
5. The view is derived again from the state and supplied to presentational and rendering adapters. The frame loop updates transient movement/camera/vehicle state; it commits bounded position snapshots or discrete intents, not every rendered mesh/frame.

Save v2 remains supported, including older saves without pending toilet state. Valid newer saves restore the sequence; legacy ones safely resume the corresponding farm. The canonical scene determines its case; invalid or repeated solved IDs are ignored. The last reveal is completed before the finale, including after reload. Unknown targets, stale scene position updates and premature cutscene completion cannot create a valid transition. A WebGL probe is made once per viewport, and its temporary context is released.

## Enforcement

`npm run check:architecture` walks every production source module, resolves static imports, type imports, re-exports, literal dynamic imports and aliases using the compiler's settings, rejects impermissible dependencies and cycles, and refuses dynamic/nonliteral or CommonJS/glob import bypasses. Unknown source locations are errors. Rendering subsystem imports and the public façade are checked separately. The five negative/positive architecture test cases in `scripts/check-architecture.test.mjs` prove the guard rejects violations rather than merely reporting a tree.

ESLint treats hook rules and warnings as errors, rejects inline lint configuration, and forbids browser services, time and unseeded randomness in pure layers. TypeScript strict checking and authored-content invariant tests complement the graph. Prettier enforces consistent layout. GitHub Actions executes these gates and unit, React and real-browser tests. To change the architecture, update this decision and its policy/tests with an explicit documented review; do not add exceptions just to pass the guard.
