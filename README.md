# Find the Önki · Pig Game

A Swedish 3D open-world adventure: choose a character and a world seed, explore mountain valleys and four farm regions, investigate three interconnected detective mysteries, meet Nordic animals, drive a Volvo or tractor, roll a giant toy ball, fly a fictional rocket, excavate terrain with hand tools or the Grottmullvaden, and build with collected materials. [Play on GitHub Pages](https://johanhm.github.io/pig-game/) or locally in a browser; the game stores story progress locally and the generated world, sparse terrain edits, collected resources and constructed objects in native IndexedDB. WebGL 2 is required for the actual terrain and safe movement; a browser without it receives an explicit recovery message rather than a simulated playable world.

## Run locally

Requires Node.js 22.13+ (22 LTS) or 24+. Install the exact locked dependencies:

```sh
npm ci
npm run dev
```

Open the printed local URL. On Windows the existing `start-dev.cmd` and `start-dev.ps1` launchers also work after `npm ci`; `node start-dev.mjs --no-browser` starts the same server on other supported systems. Use `--check` to display the command without launching it.

Controls: WASD or arrows to walk/drive, Space to jump, Enter or E to interact, Q (or Nästa mål) to cycle overlapping reachable targets, F for the magnifier, Shift for the handbrake, H for the horn. The notebook records found evidence, witness observations and timelines; select an answer and its supporting evidence, not just a plausible guess. The fullscreen game shell offers actual touch movement, a compass/map, tools and material pouch. Equip Spade or Hacka and interact with a nearby highlighted terrain cell. At the mining dock use the fictional Grottmullvaden controls; turn excavation on before entering unprotected rock, choose horizontal/up/down aim, use the local scanner, and recall if no safe exit exists. New terrain worlds are versioned seed identities; current world saves are authoritative and edits survive reload.

## Development

```sh
npm run verify       # complete style, architecture, planner, asset, type, unit/integration, build gates
npm run verify:affected # local exact-receipt developer loop, not release certification
npm run test:run     # game rules, save data, authored content, navigation, simulation, React integration
npm run format       # apply consistent formatting
npx playwright install chromium
npm run test:e2e     # after building: real WebGL gameplay and explicit recovery/adapter checks
```

GitHub Actions runs complete static, unit and integration verification once per event, while independent build jobs prepare the two exact production artifacts and twelve browser matrix jobs run all Chromium journeys (six shards per base). Each browser job retains one worker for software WebGL and verifies its downloaded artifact inventory before and after the tests. Deployment requires every verification, build and browser job to succeed; only the Pages build job uploads the exact Pages artifact. The `docs/audits/overlay` folder retains the earlier visual audit and its evidence for history.

## Layout

```text
src/
├── app/          React composition root and the game provider
├── application/  commands, read model, and content binding
├── domain/       pure game rules, state/types and navigation
├── content/      authoritative authored and generated world data
├── platform/     local persistence and Web Audio adapter
├── rendering/    3D/fallback adapters, actors, scenery, overlays and simulation
├── ui/           presentational screens, cards, art and styles
└── test/         test setup
public/           portraits and static assets
scripts/          portable launcher and architecture verification
tests/e2e/        full-browser gameplay smoke tests
docs/architecture/ architecture decisions and dependency rules
```

See [architecture and invariants](docs/architecture/architecture.md) before adding functionality. Preserve the game's established look, characters and creative content. Older incompatible save formats are not a release requirement; major changes can use a new namespace, without deleting previous user data. New worlds must preserve their own exact generated identity, committed edits and progress.

## Static hosting

The game needs no backend. `npm run build:pages` emits a production build suitable for a GitHub project site at `/pig-game/`; `npm run preview:pages` serves it locally under that path. `npm run test:e2e:pages` tests the real subpath, including portrait asset loading and gameplay. The default development and production build still use `/`. One quality workflow validates both builds concurrently, verifies the Pages output remains byte-identical across its browser tests, and uploads that exact `dist/` for the separate master-only deployment job. It never deploys pull requests or superseded master revisions. In Settings → Pages, select GitHub Actions once as the publishing source. See [Vite static deployment](https://vite.dev/guide/static-deploy) and [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

The repository uses SHA-256 Git object IDs. CI clones the public repository, fetches the event ref and verifies the exact event commit before building (the original checkout action failed fetching its 64-character ref). No check is skipped because of that compatibility issue.
