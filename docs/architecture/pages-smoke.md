# GitHub Pages: verify what players actually receive

The Pages source must be **GitHub Actions**, not Deploy from branch → master → root. The latter can overwrite a working production deployment with repository `index.html`, which refers to `/src/main.tsx`; a 200 HTML response can then still be a white page. A deployed Pages URL must represent the exact Vite `/pig-game/` artifact that passed quality gates.

## Release marker and post-deploy check

`pages-smoke.mjs` supports two commands. In the exact event-revision checkout, after the Vite Pages build and **before** the existing SHA256 artifact-parity test and upload, stamp the immutable artifact:

```sh
node --test scripts/verification/pages-smoke.test.mjs
./node_modules/.bin/vite build --base /pig-game/ --emptyOutDir
node scripts/verification/pages-smoke.mjs stamp --dist dist --sha "$GITHUB_SHA"
```

The stamp command refuses a mismatched Git HEAD and existing release marker. It creates `dist/release.json` with the exact 40/64-character commit SHA, schema/base, SHA256 of built `index.html`, and the URL, media kind and SHA256 of each hashed entry script, stylesheet and module preload. No secrets, environment data, or system paths enter the marker. The existing pre/post-test manifest must cover **this** file too; upload the exact tested `dist` as before. Do not generate the marker after upload or mutate the manifest-tested artifact.

After `actions/deploy-pages` succeeds (and only if this run was not skipped for a newer master revision), the deploy/smoke runner uses an exact checkout of the same event SHA, Node 24, `npm ci`, and `npx playwright install --with-deps chromium`. Invoke:

```sh
node scripts/verification/pages-smoke.mjs check \
  --url "$PAGE_URL" --sha "$GITHUB_SHA" --timeout 180
```

`PAGE_URL` must be the actual deployed URL from `steps.deployment.outputs.page_url`, not localhost or a guessed URL. A separate smoke job can consume the deploy job's page URL output; explicitly skip if no deployment occurred. Let any nonzero result fail the overall release workflow. The smoke runner has no need for Pages write, secrets, or certificate bypass; normal TLS verification remains enabled. The command requires HTTPS for public hosts, permits HTTP only for local loopback proof, and bounds propagation retries to 1–300 seconds (default 180). The existing freshness check remains authoritative before deployment.

The check verifies:

1. Actual public index HTTP 200 / HTML and Vite hashed JavaScript, CSS and modulepreload URLs beneath the same-origin `/pig-game/assets/` directory. Raw source, wrong base, inline or foreign module are rejected.
2. Public `release.json` HTTP 200 / JSON, expected exact revision, and the index hash plus exact entry set. A stale or missing marker is not a pass. Each entry must return HTTP 200, correct MIME (JS or CSS) and matching SHA256 bytes; mixed/stale CDN responses fail until a coherent artifact is available.
3. Fresh real Chromium desktop context opens the same actual URL and checks the received document and entry responses against the stamped hashes. It clicks Johan, begins the 3D game, verifies the world heading and WebGL canvas, and moves using real keyboard input plus persisted position. Page errors and console errors fail. A second fresh mobile-size touch context taps the same controls and checks that a visible WebGL or genuine interactive non-WebGL view starts without errors. This is Chromium touch emulation, not a claim about a physical iPhone/Safari test.

A successful result is stronger than an HTTP response or presence of a canvas: a blank application can have valid MIME, a correct stamp and hashed bundles, yet still fail the game-start interaction. A release must not be reported working until this check succeeds. On persistent failure, retain the previous deployment/commit status in reporting and investigate; do not lower or remove verification and do not reconfigure Pages source without user direction.

## Parallel browser release gate

The build matrix creates each production base exactly once and publishes its complete file inventory as `production.sha256`. All six independent Chromium shards for each base download the corresponding exact artifact and compare that inventory before and after executing their full share of the tests. The Pages build also uploads its untouched deployment artifact; the deployment job waits for static verification, both builds, and **every** browser shard. Uploading the artifact does not authorize or initiate deployment.

This preserves the original two complete suites while avoiding the former serial wall time (approximately 16 minutes for root and 15 minutes for Pages in run 53013197157). The target is under 15 minutes, not a measured guarantee until the revised workflow runs on GitHub Actions. A timeout or failed shard prevents deployment rather than skipping coverage.

## Local proof and tests

Run `node --test scripts/verification/pages-smoke.test.mjs` and the normal lint/format checks. For an exact local Pages build, stamp its actual HEAD, `vite preview --base /pig-game/ --host 127.0.0.1 --port 4199 --strictPort`, and `check --url http://127.0.0.1:4199/pig-game/ --sha <exact HEAD>`. The script honors existing `PLAYWRIGHT_CHROMIUM_EXECUTABLE` for local browser installations; it never disables TLS verification.

Verification used an actual exact-revision Pages artifact and real Chromium desktop movement and mobile touch initialization. A whole-dist SHA256 inventory was unchanged before/after. Negative HTTP fixtures cover the real raw-source failure pattern, stale/missing marker, mixed CDN bytes, wrong MIME/HTTP status, remote/root/inline module, malformed or differing release inventory. A real Chromium blank-page fixture returned HTTP 200 with correct MIME and matching release hashes but exited nonzero when the actual Johan button was missing. The live public URL could not be fetched directly from the isolated cloud command environment; the independently observed branch-source failure is not claimed as a successful live smoke run.
