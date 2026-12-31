# Fast developer verification, full release verification

Use `npm run verify:affected` for iterative local feedback. The existing `npm run verify`, all Playwright root and Pages tests, and existing release CI remain full, uncached correctness gates. **Affected verification is not release certification:** it runs format, lint, architecture, architecture tests, a complete TypeScript check (with the compiler's incremental graph), and Vitest test files selected using verified previous local results. It does not claim a production build or browser tests were run. When finished with a change, still run full verification and both browser bases.

```sh
npm run verify:affected
npm run verify:affected -- --plan
npm run verify:affected -- --no-cache
npm run test:affected-plan
```

The cache is local to this user/machine/repository; worktrees share its storage location (Git common directory identity), but passing receipts are deliberately keyed to the exact real worktree path: vendor libraries can inspect absolute paths even when our application does not. Portable cross-worktree _content fingerprints_ are deterministic; portable test-result reuse is not asserted. By default the cache is outside the worktree; override with `--cache-dir` outside the worktree. No remote cache, checkout-specific build outputs, credentials or raw environment data are uploaded. Node/OS/architecture/executable identity, full installed package-byte seal, environment digest, exact checkout path, global and per-test transitive file contents form the key. `--plan` asks the actual Vitest configuration for its inventory, executes no tests and records no success. `--no-cache` bypasses reuse and native caches, runs the unfiltered full test suite, and does not create passing receipts; an old receipt is invalidated before a forced test run. Missing installed dependency lock or external dependency links disable reuse.

## Decision and safety

- Turborepo's task caching is useful in multi-package builds, but its normal `--affected` scope is package-based. Pig Game is one package and does not need a monorepo or new task-runner dependencies simply to select tests. Use the existing TypeScript resolver and native test/tools instead. Turborepo's own documentation warns that cached worktree-specific output paths can point to the wrong checkout; we cache only local verified test receipts, not release output.
- Vitest's dependency relation is static and cannot fully prove nonliteral imports or non-imported runtime files. Build a transitive graph from actual TypeScript imports/re-exports/import types and literal dynamic imports with TypeScript's module resolver. Hash the current Git inventory (tracked and untracked nonignored files, missing tracked markers, root .env variants) plus independently walk all src/public files including ignored files. Ask actual Vitest for its authoritative test-file inventory, not merely git. Any global/noncode input, setup dependency, package/config/asset/runtime change invalidates every test key; ignored source/assets, source symlinks, unresolved imports, nonliteral runtime dependencies, path introspection and file-reading/mock APIs or inventory mismatch disable all cache reuse and run the actual unfiltered full suite. Unchanged bytes with a different mtime are not considered changed. New test files have no receipt and run. Renaming/deleting a dependency changes the closure or triggers fail-closed unresolved dependency fallback.
- A Vitest subprocess must succeed and return its actual JSON report proving each selected test file ran, passed, had positive assertion count, and contained no skipped assertions. No empty, failed, missing, or corrupt result becomes a passing receipt. Snapshot before/after verification must match. Cache receipts only after successful checks; failed forced reruns remove their selected old receipts.
- Prettier uses its native content cache (keyed by global/runtime inputs including dependencies). ESLint's per-file cache cannot generally detect imported-file issues, so the developer cache namespace also hashes the complete project inventory; any source/config/dependency change invalidates that lint namespace. The architecture graph and architecture tests always run. Full TypeScript uses its incremental build-info cache per checkout/runtime; it still checks the entire project. Release commands never rely on these developer receipts.
- Hash actual installed package contents, metadata and local link targets before and after a reusable verification. Skip only the known top-level generated tool cache directories; a linked target outside that tree disables reuse. npm's hidden lock alone is explicitly insufficient. Disable Vitest's disk module cache for this path. Reviewed Vite config identity must match the exact canonical config; alternate or modified configuration forces full unfiltered execution until reviewed. Extended/referenced TypeScript configs also fail closed. Use normal `npm ci` when dependencies change; local receipts are trusted-local iteration feedback, not a tamper-proof attestation.

## Unit-test environment

Existing pure test files that depend only on TypeScript/domain/Three.js data and math explicitly declare `// @vitest-environment node`. Global Vitest configuration still defaults to jsdom, discovering every existing and future `src/**/*.test.{ts,tsx}` file. App and storage tests retain jsdom. DOM setup is lazy/conditional, avoiding nine unnecessary jsdom initializations without changing test isolation, discovery, expectations or skipped status. New tests use jsdom by default; add the annotation only after verifying they do not depend on browser globals or jsdom behavior.

## Release pipeline (integrated)

One exact event-SHA workflow now runs every format/lint/architecture/test and asset gate, one complete TypeScript check, and two distinct Vite builds (root `/` and Pages `/pig-game/`). Browser tests run on both actual artifacts. The Pages artifact tested underneath its subpath is exactly the same directory uploaded and deployed; the deployment checks the verified revision is still current master. Public PRs remain unprivileged. Developer test receipts never certify release artifacts. Runtime asset loads remain fail-closed in the affected planner when their dependency closure is not statically provable.

## Primary sources

- [Turborepo: caching](https://turborepo.dev/docs/crafting-your-repository/caching), [run and affected](https://turborepo.dev/docs/reference/run)
- [Vitest CLI](https://vitest.dev/guide/cli), [forceRerunTriggers](https://vitest.dev/config/forcereruntriggers.html), [non-imported file limitations](https://vitest.dev/guide/recipes/watch-templates)
- [ESLint CLI cache caveats](https://eslint.org/docs/latest/use/command-line-interface), [Prettier CLI cache](https://prettier.io/docs/cli)
- [TypeScript incremental](https://www.typescriptlang.org/tsconfig/incremental.html), [tsBuildInfoFile](https://www.typescriptlang.org/tsconfig/tsBuildInfoFile.html)
- [Playwright CLI (only changed test files, not proof of affected product code)](https://playwright.dev/docs/test-cli), [Vite static deployment bases](https://vite.dev/guide/static-deploy)
- [GitHub Actions dependency cache security](https://docs.github.com/en/actions/reference/workflows-and-actions/dependency-caching)

## Local experiments (2026-12-31, base c1d2ece)

These are developer-iteration measurements, not controlled performance claims. Both comparisons ran on a cloud host where other work may have been active. No production code, expected test result or browser coverage was removed.

| Experiment                                                  |                          Baseline |                         Candidate | Outcome                                                                              |
| ----------------------------------------------------------- | --------------------------------: | --------------------------------: | ------------------------------------------------------------------------------------ |
| Pure test Node annotations, 3 alternating pairs             | Median 4.672 s wall, 21.543 CPU-s | Median 3.946 s wall, 10.050 CPU-s | −15.5% wall, −53.4% CPU; all six runs: identical 11 files and 56 named passing tests |
| Affected developer verification, cold vs warm exact content |       31.299 s wall, 46.845 CPU-s |       12.106 s wall, 16.159 CPU-s | 11/11 vs 0/11 Vitest files rerun; −61.3% wall, −65.5% CPU                            |

The affected timings include full dependency sealing before and after the checks, authoritative Vitest discovery, all style/type/architecture checks and all planner tests, but not a build or Playwright. The measured candidate was subsequently hardened to require toolchain binaries and reviewed lint/format configs inside the verified dependency scope, and adds readable Vitest diagnostics alongside the same machine-readable report.

Adversarial end-to-end verification in the isolated worktree: a temporary real navigation calculation regression selected exactly 3 of 11 dependent test files (App, navigation, vehicle dynamics), reused eight prior exact receipts, and failed. An immediate re-plan selected the same three, proving no successful receipt was issued for the failing source. A gitignored deliberately failing test triggered actual inventory detection, full unfiltered 12/12 selection with no cache reuse, and failed. Restoring both temporary changes recovered the original 0/11 warm selection. Fourteen separate planner and dependency-seal fixture tests passed, including same-size/same-mtime byte mutation, external dependency resolution, dynamic-path fallback, new/untracked/ignored/deleted/renamed sources and global config/assets.
