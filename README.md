# Find the Önki · Pig Game

A small Swedish 3D adventure: choose a character, explore the open countryside, investigate three farm mysteries, drive a Volvo and find Önki. Play locally in a browser; the game stores progress on the device. WebGL 2 is used for the 3D world, with an accessible button-based fallback when WebGL is unavailable.

## Run locally

Requires Node.js 22.13+ (22 LTS) or 24+. Install the exact locked dependencies:

```sh
npm ci
npm run dev
```

Open the printed local URL. On Windows the existing `start-dev.cmd` and `start-dev.ps1` launchers also work after `npm ci`; `node start-dev.mjs --no-browser` starts the same server on other supported systems. Use `--check` to display the command without launching it.

Controls: WASD or arrows to walk/drive, Space to jump, Enter or E to interact, F for the magnifier, Shift for the handbrake, H for the horn. The on-screen buttons provide the same core actions in fallback mode.

## Development

```sh
npm run verify       # format, lint, dependency graph, architecture tests, types, unit/integration tests, production build
npm run test:run     # game rules, save data, authored content, navigation, simulation, React integration
npm run format       # apply consistent formatting
npx playwright install chromium
npm run test:e2e     # after building: real WebGL + no-WebGL browser journeys
```

GitHub Actions runs the complete verification and Chromium journeys on pushes and pull requests, including the GitHub Pages-style subpath. No deployment occurs in CI. The `docs/audits/overlay` folder retains the earlier visual audit and its evidence for history.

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

See [architecture and invariants](docs/architecture/architecture.md) before adding functionality. Preserve existing save compatibility and the game's established look, characters and creative content.

## Static hosting

The game needs no backend. `npm run build:pages` emits a production build suitable for a GitHub project site at `/pig-game/`; `npm run preview:pages` serves it locally under that path. `npm run test:e2e:pages` tests the real subpath, including portrait asset loading and gameplay. The default development and production build still use `/`. The separate Pages workflow validates and publishes `dist/` on master after GitHub Pages has been enabled with GitHub Actions as its publishing source. In Settings → Pages, select GitHub Actions once. The quality-gate CI itself never deploys. See [Vite static deployment](https://vite.dev/guide/static-deploy) and [GitHub Pages publishing source](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

The repository uses SHA-256 Git object IDs. CI clones the public repository, fetches the event ref and verifies the exact event commit before building (the original checkout action failed fetching its 64-character ref). No check is skipped because of that compatibility issue.
