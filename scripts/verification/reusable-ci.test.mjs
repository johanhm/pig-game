import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  findReusableRun,
  requiredJobs,
  validatedArtifacts,
  validatedJobs,
} from "./reusable-ci.mjs";
const repository = "johanhm/pig-game",
  repositoryId = 123,
  sha = "a".repeat(64),
  currentRun = 999,
  now = Date.parse("2026-12-31T12:00:00Z");
const run = {
  id: 42,
  event: "push",
  status: "completed",
  conclusion: "success",
  updated_at: "2026-12-31T11:00:00Z",
  head_sha: sha,
  workflow_id: 7,
  path: ".github/workflows/ci.yml@dot/candidate",
  repository: { id: repositoryId, full_name: repository },
  head_repository: { id: repositoryId, full_name: repository },
};
const jobs = requiredJobs.map((name) => ({
  name,
  status: "completed",
  conclusion: "success",
  run_id: 42,
  head_sha: sha,
}));
const artifacts = ["root", "pages"].map((target, index) => ({
  id: index + 1,
  name: `production-${target}`,
  expired: false,
  size_in_bytes: 1000,
  digest: `sha256:${"b".repeat(64)}`,
  workflow_run: {
    id: run.id,
    head_sha: sha,
    repository_id: repositoryId,
    head_repository_id: repositoryId,
  },
}));
function lookup({
  runs = [run],
  actualJobs = jobs,
  actualArtifacts = artifacts,
  partial = false,
  fail = false,
} = {}) {
  const calls = [];
  const promise = findReusableRun({
    apiUrl: "https://api.github.com",
    repository,
    repositoryId,
    sha,
    currentRun,
    token: "unit-test-token",
    now,
    fetcher: async (url, options) => {
      calls.push(url);
      assert.equal(options.redirect, "error");
      if (fail) return { ok: false, status: 403 };
      let value;
      if (url.endsWith("/actions/workflows/ci.yml"))
        value = { id: 7, path: ".github/workflows/ci.yml" };
      else if (url.includes("/runs?")) value = { workflow_runs: runs };
      else if (url.includes("/jobs?"))
        value = { total_count: actualJobs.length + (partial ? 1 : 0), jobs: actualJobs };
      else if (url.includes("/artifacts?"))
        value = { total_count: actualArtifacts.length, artifacts: actualArtifacts };
      else assert.fail(url);
      return { ok: true, json: async () => value };
    },
  });
  return { promise, calls };
}
test("same repository, exact SHA, complete immutable push evidence reuses the tested artifact", async () => {
  const { promise, calls } = lookup();
  assert.deepEqual(await promise, { runId: 42, artifactId: 2 });
  assert.equal(calls.length, 4);
  assert.match(calls[1], new RegExp(`head_sha=${sha}`));
});
test("fork, PR, dispatch, changed SHA, changed workflow, current or failed/in-progress runs never authorize reuse", async () => {
  for (const unlike of [
    { head_repository: { id: 999, full_name: repository } },
    { event: "pull_request" },
    { event: "workflow_dispatch" },
    { head_sha: "b".repeat(64) },
    { workflow_id: 999 },
    { path: ".github/workflows/other.yml" },
    { id: currentRun },
    { conclusion: "failure" },
    { status: "in_progress" },
    { updated_at: "2026-12-29T11:00:00Z" },
    { updated_at: "2027-01-01T11:00:00Z" },
  ]) {
    const { promise, calls } = lookup({ runs: [{ ...run, ...unlike }] });
    assert.equal(await promise, null);
    assert.equal(calls.length, 2);
  }
});
test("every required build and browser shard needs success, not missing/skipped/failed/ambiguous or partial evidence", async () => {
  assert.equal(requiredJobs.length, 19);
  for (const invalid of [
    jobs.slice(1),
    jobs.map((job, index) => (index === 3 ? { ...job, conclusion: "skipped" } : job)),
    jobs.map((job, index) => (index === 4 ? { ...job, conclusion: "failure" } : job)),
    [...jobs, jobs[0]],
  ]) {
    assert.equal(validatedJobs(invalid), false);
    assert.equal(await lookup({ actualJobs: invalid }).promise, null);
  }
  assert.equal(await lookup({ partial: true }).promise, null);
});
test("expired, missing, duplicate or empty artifacts and API errors select the complete fresh test path", async () => {
  for (const invalid of [
    artifacts.slice(0, 1),
    [{ ...artifacts[0], expired: true }, artifacts[1]],
    [...artifacts, artifacts[0]],
    [artifacts[0], { ...artifacts[1], size_in_bytes: 0 }],
  ]) {
    assert.equal(validatedArtifacts(invalid), false);
    assert.equal(await lookup({ actualArtifacts: invalid }).promise, null);
  }
  assert.equal(
    await lookup({
      actualArtifacts: [
        artifacts[0],
        {
          ...artifacts[1],
          workflow_run: { ...artifacts[1].workflow_run, head_sha: "c".repeat(64) },
        },
      ],
    }).promise,
    null,
  );
  assert.equal(
    await lookup({
      actualJobs: jobs.map((job, index) =>
        index === 4 ? { ...job, head_sha: "c".repeat(64) } : job,
      ),
    }).promise,
    null,
  );
  assert.equal(await lookup({ fail: true }).promise, null);
});
test("workflow limits reuse to master, gates all skipped/fresh paths and downloads tested bytes before deployment", async () => {
  const workflow = await readFile(
    new URL("../../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );
  const active = workflow
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");
  const reuse = active.split("\n  reuse:\n")[1].split("\n  verify:\n")[0],
    gate = active.split("\n  gate:\n")[1].split("\n  deploy:\n")[0],
    deploy = active.split("\n  deploy:\n")[1].split("\n  smoke:\n")[0],
    smoke = active.split("\n  smoke:\n")[1];
  assert.match(
    reuse,
    /if: github\.ref == 'refs\/heads\/master' && github\.event_name != 'pull_request'/,
  );
  assert.match(reuse, /actions: read/);
  assert.doesNotMatch(reuse, /pages: write|id-token: write/);
  assert.match(gate, /test "\$REUSE" = success/);
  assert.match(
    gate,
    /test "\$VERIFY" = skipped && test "\$BUILD" = skipped && test "\$BROWSER" = skipped/,
  );
  assert.match(
    gate,
    /test "\$VERIFY" = success && test "\$BUILD" = success && test "\$BROWSER" = success/,
  );
  assert.match(deploy, /needs: \[reuse, gate\]/);
  // A deliberately skipped reuse matrix must not trigger the implicit
  // success() check on downstream jobs; explicit results still fail closed.
  assert.match(
    deploy,
    /if: always\(\) && !cancelled\(\) && needs\.reuse\.result == 'success' && needs\.gate\.result == 'success' && github\.ref == 'refs\/heads\/master' && github\.event_name != 'pull_request'/,
  );
  assert.match(
    smoke,
    /if: always\(\) && !cancelled\(\) && needs\.deploy\.result == 'success' && needs\.deploy\.outputs\.page_url != ''/,
  );
  assert.match(deploy, /run-id: \$\{\{ needs\.reuse\.outputs\.run_id \}\}/);
  assert.match(deploy, /artifact-ids: \$\{\{ needs\.reuse\.outputs\.artifact_id \}\}/);
  assert.match(deploy, /cmp production\.sha256/);
  assert.match(deploy, /r\.commit !== process\.env\.GITHUB_SHA/);
  assert.ok(deploy.indexOf("cmp production.sha256") < deploy.indexOf("upload-pages-artifact"));
  assert.ok(deploy.indexOf('"${latest}" = "${GITHUB_SHA}"') < deploy.indexOf("deploy-pages@v4"));
  assert.match(
    active,
    /key: playwright-ubuntu-24\.04-\$\{\{ runner\.os \}\}-\$\{\{ runner\.arch \}\}-\$\{\{ hashFiles\('source\/package-lock\.json'\) \}\}/,
  );
  assert.doesNotMatch(active, /restore-keys:|continue-on-error: true/);
});

test("the deployed workflow gate shell fails closed on every invalid outcome", async () => {
  const workflow = await readFile(
    new URL("../../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );
  const gate = workflow.split("\n  gate:\n")[1].split("\n  deploy:\n")[0];
  const command = gate
    .split("        run: |\n")[1]
    .split("\n")
    .map((line) => line.slice(10))
    .join("\n");
  const fresh = {
    REUSE: "success",
    RUN_ID: "",
    ARTIFACT_ID: "",
    VERIFY: "success",
    BUILD: "success",
    BROWSER: "success",
  };
  const reused = {
    REUSE: "success",
    RUN_ID: "42",
    ARTIFACT_ID: "2",
    VERIFY: "skipped",
    BUILD: "skipped",
    BROWSER: "skipped",
  };
  const run = (env) =>
    spawnSync("bash", ["-e", "-o", "pipefail", "-c", command], { env: { ...process.env, ...env } })
      .status;
  assert.equal(run(fresh), 0);
  assert.equal(run(reused), 0);
  for (const invalid of [
    { ...fresh, VERIFY: "failed" },
    { ...fresh, BROWSER: "skipped" },
    { ...fresh, BUILD: "cancelled" },
    { ...reused, REUSE: "failure" },
    { ...reused, RUN_ID: "nonnumeric" },
    { ...reused, ARTIFACT_ID: "" },
    { ...fresh, ARTIFACT_ID: "2" },
    { ...reused, BROWSER: "failure" },
    { ...reused, VERIFY: "success" },
    { ...reused, RUN_ID: "" },
  ])
    assert.notEqual(run(invalid), 0);
});

test("both real-browser gates use bounded Chromium preparation before any browser tests", async () => {
  const workflow = await readFile(
    new URL("../../.github/workflows/ci.yml", import.meta.url),
    "utf8",
  );
  const browser = workflow.split("\n  browser:\n")[1].split("\n  gate:\n")[0];
  const smoke = workflow.split("\n  smoke:\n")[1];
  for (const [job, finalCommand] of [
    [browser, "playwright test"],
    [smoke, "pages-smoke.mjs check"],
  ]) {
    const prep = job.indexOf("bash scripts/verification/prepare-chromium.sh");
    assert.ok(prep > job.indexOf("actions/cache/restore@v4"));
    assert.ok(prep < job.indexOf("actions/cache/save@v4"));
    assert.ok(prep < job.indexOf(finalCommand));
  }
  assert.doesNotMatch(workflow, /playwright install --with-deps/);
});

test("Chromium setup skips apt when healthy and only retries proven missing libraries", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "pig-ci-browser-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "node_modules/.bin"), { recursive: true });
  await mkdir(join(root, "bin"));
  await writeFile(
    join(root, "node_modules/.bin/playwright"),
    `#!/bin/bash
echo "$*" >>"$LOG"
case "$1" in
  install) exit "$INSTALL" ;;
  install-deps) touch "$DEPS"; exit "$INSTALL_DEPS" ;;
  *) exit 99 ;;
esac
`,
    { mode: 0o755 },
  );
  await writeFile(
    join(root, "bin/node"),
    `#!/bin/bash
cat >/dev/null
echo probe >>"$LOG"
if [ -f "$DEPS" ]; then exit "$REPROBE"; fi
case "$PROBE" in
  healthy) exit 0 ;;
  missing) echo 'Host system is missing dependencies to run browsers' >&2; exit 1 ;;
  linker) echo 'error while loading shared libraries: libexample.so' >&2; exit 1 ;;
  unrelated) echo 'Browser closed unexpectedly' >&2; exit 1 ;;
  *) exit 99 ;;
esac
`,
    { mode: 0o755 },
  );
  const script = fileURLToPath(new URL("./prepare-chromium.sh", import.meta.url));
  const run = async (overrides = {}) => {
    const LOG = join(root, "calls");
    const DEPS = join(root, "deps-installed");
    await rm(LOG, { force: true });
    await rm(DEPS, { force: true });
    const result = spawnSync("bash", [script], {
      cwd: root,
      env: {
        ...process.env,
        PATH: join(root, "bin") + ":" + process.env.PATH,
        LOG,
        DEPS,
        INSTALL: "0",
        INSTALL_DEPS: "0",
        PROBE: "healthy",
        REPROBE: "0",
        ...overrides,
      },
    });
    return { status: result.status, calls: (await readFile(LOG, "utf8")).trim().split("\n") };
  };
  const noApt = ["install chromium", "probe"];
  const withApt = ["install chromium", "probe", "install-deps chromium", "probe"];
  assert.deepEqual(await run(), { status: 0, calls: noApt });
  assert.deepEqual(await run({ PROBE: "missing" }), { status: 0, calls: withApt });
  assert.deepEqual(await run({ PROBE: "linker" }), { status: 0, calls: withApt });
  assert.deepEqual(await run({ PROBE: "unrelated" }), { status: 1, calls: noApt });
  assert.deepEqual(await run({ INSTALL: "1" }), { status: 1, calls: ["install chromium"] });
  assert.deepEqual(await run({ PROBE: "missing", INSTALL_DEPS: "1" }), {
    status: 1,
    calls: withApt.slice(0, -1),
  });
  assert.deepEqual(await run({ PROBE: "missing", REPROBE: "1" }), { status: 1, calls: withApt });
});
