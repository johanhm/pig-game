/*
 * Iteration-only verification, NOT a release/CI gate.
 * Build and browser E2E are deliberately not claimed by this command.
 */
import fs from "node:fs/promises";
import path from "node:path";
import { tmpdir, homedir } from "node:os";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { spawnSync, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import {
  captureSnapshot,
  changedInputs,
  hash,
  planTests,
  snapshotDigest,
  schemaVersion,
} from "./affected-plan.mjs";
import { fingerprintDependencies } from "./dependency-seal.mjs";
const totalStart = performance.now();

const root = fileURLToPath(new URL("../..", import.meta.url));
const args = process.argv.slice(2);
let noCache = false,
  planOnly = false,
  cacheOverride;
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--no-cache") noCache = true;
  else if (args[i] === "--plan") planOnly = true;
  else if (args[i] === "--cache-dir" && args[i + 1]) cacheOverride = path.resolve(args[++i]);
  else throw new Error("usage: verify-affected.mjs [--no-cache] [--plan] [--cache-dir DIRECTORY]");
}
const req = createRequire(path.join(root, "package.json"));
function bin(name, command = name) {
  const manifestPath = req.resolve(name + "/package.json");
  const pkg = req(manifestPath);
  const rel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.[command];
  if (!rel) throw new Error("missing executable " + command + " in " + name);
  return path.join(path.dirname(manifestPath), rel);
}
const commonDir = await fs.realpath(
  execFileSync("git", ["rev-parse", "--path-format=absolute", "--git-common-dir"], {
    cwd: root,
    encoding: "utf8",
  }).trim(),
);
const cache =
  cacheOverride ??
  path.join(homedir(), ".cache", "pig-game", "affected-v" + schemaVersion, hash(commonDir));
const relCache = path.relative(root, cache);
if (
  relCache === "" ||
  (!relCache.startsWith(".." + path.sep) && relCache !== ".." && !path.isAbsolute(relCache))
)
  throw new Error("affected cache must be outside the worktree");
const localKey = hash(await fs.realpath(root));
// Preserve the actual subprocess environment. Hash values only; no secrets
// or raw environment data are retained in cache receipts.
const env = Object.fromEntries(Object.entries(process.env).sort(([a], [b]) => a.localeCompare(b)));
const dependencySeal = fingerprintDependencies(root);
// Paths may affect library internals even when our code's direct path probes
// are statically rejected. Share local storage, not pass receipts across paths.
const runtimeKey = hash([
  process.versions,
  process.platform,
  process.arch,
  process.execPath,
  env,
  dependencySeal.key,
  dependencySeal.root,
  localKey,
]);
const initial = await captureSnapshot(root);
let plan;
try {
  plan = await planTests(root, initial, runtimeKey, dependencySeal.root);
} catch (error) {
  plan = {
    tests: [],
    globalKey: hash([runtimeKey, snapshotDigest(initial)]),
    allKey: snapshotDigest(initial),
    uncertain: ["static test planner failed: " + error.message],
  };
}
// The exact reviewed configuration uses only React + local setup, no external
// envDir/custom dependency pipeline. Future changes require a fresh review;
// full unfiltered tests remain safe and usable meanwhile.
const reviewedViteConfig = "b314045bd4d584d9ba91a740e4085f57aaca6e8021d883c871148d91922882c2";
const fallbackReasons = [...plan.uncertain, ...dependencySeal.uncertain];
const reviewedLintConfig = "da88df60dcb1421b06f1083080386647eef6327217d289a0731c09999162dc49";
if (
  initial.files.get("eslint.config.mjs") !== reviewedLintConfig ||
  initial.files.get(".prettierrc.json") !==
    "ac5868af5fec64d1f0285340fd1b9f3536e387a9bd626d9e87ff6fb1098905b1" ||
  Object.hasOwn(req(path.join(root, "package.json")), "prettier") ||
  [...initial.files.keys()].some(
    (n) =>
      /^(?:eslint\.config|prettier\.config|\.prettierrc)\.(?:js|mjs|cjs|mts|cts)$/.test(n) &&
      n !== "eslint.config.mjs",
  )
)
  fallbackReasons.push("executable lint/format configuration differs from reviewed tooling");
if (
  process.env.NODE_OPTIONS &&
  /(?:--require|--import|--loader|--experimental-loader|(?:^|\s)-r(?:\s|=))/.test(
    process.env.NODE_OPTIONS,
  )
)
  fallbackReasons.push("Node runtime preload requires full execution");
for (const tool of [
  bin("prettier"),
  bin("eslint"),
  bin("typescript", "tsc"),
  bin("vitest"),
  req.resolve("vite"),
  req.resolve("vitest/config"),
  req.resolve("@vitejs/plugin-react"),
]) {
  const relative = path.relative(dependencySeal.root, await fs.realpath(tool));
  if (
    relative === ".." ||
    relative.startsWith(".." + path.sep) ||
    path.isAbsolute(relative) ||
    relative === ""
  )
    fallbackReasons.push("toolchain executable outside sealed dependency root");
}
if (
  initial.files.get("vite.config.ts") !== reviewedViteConfig ||
  [...initial.files.keys()].some((n) =>
    /^(?:vitest\.config|vitest\.workspace|vite\.config)\.(?:js|mjs|cjs|mts|cts)$/.test(n),
  )
)
  fallbackReasons.push("test/Vite configuration differs from reviewed static graph");
// Independently ask the actual configured runner for its test-file inventory.
const discoveryTemp = await fs.mkdtemp(path.join(tmpdir(), "pig-game-discovery-"));
let discovered;
try {
  const inventory = path.join(discoveryTemp, "files.json");
  const result = spawnSync(
    process.execPath,
    [
      bin("vitest"),
      "list",
      "--filesOnly",
      "--json",
      inventory,
      "--no-fsModuleCache",
      "--allowOnly=false",
    ],
    { cwd: root, env, encoding: "utf8" },
  );
  if (result.error || result.signal || result.status !== 0)
    throw new Error(
      "authoritative Vitest discovery failed: " +
        (result.error?.message ?? result.stderr ?? result.status),
    );
  const raw = JSON.parse(await fs.readFile(inventory, "utf8"));
  if (!Array.isArray(raw) || !raw.length || raw.some((row) => typeof row.file !== "string"))
    throw new Error("empty or invalid authoritative Vitest discovery");
  discovered = raw.map((row) => path.relative(root, row.file).split(path.sep).join("/")).sort();
  if (new Set(discovered).size !== discovered.length)
    fallbackReasons.push("multiple Vitest projects or duplicate test paths");
} finally {
  await fs.rm(discoveryTemp, { recursive: true, force: true });
}
if (JSON.stringify(discovered) !== JSON.stringify(plan.tests.map((t) => t.file).sort()))
  fallbackReasons.push("authoritative Vitest inventory differs from static planner");
const reuse = !noCache && fallbackReasons.length === 0;
const receiptDir = path.join(cache, "receipts");
async function readJson(filename) {
  try {
    return JSON.parse(await fs.readFile(filename, "utf8"));
  } catch (error) {
    if (error.code === "ENOENT" || error instanceof SyntaxError) return null;
    throw error;
  }
}
function receiptPath(key) {
  return path.join(receiptDir, key + ".json");
}
async function hit(test) {
  if (!reuse) return false;
  const r = await readJson(receiptPath(test.key));
  return (
    r?.version === schemaVersion &&
    r.key === test.key &&
    r.file === test.file &&
    r.status === "passed" &&
    Number.isInteger(r.assertions) &&
    r.assertions > 0
  );
}
async function atomicJson(filename, value) {
  await fs.mkdir(path.dirname(filename), { recursive: true, mode: 0o700 });
  const tmp = filename + "." + randomUUID() + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(value) + "\n", { flag: "wx", mode: 0o600 });
  try {
    await fs.rename(tmp, filename);
  } finally {
    await fs.rm(tmp, { force: true });
  }
}
const snapshotFile = path.join(cache, "worktrees", localKey, "last-success.json");
const previous = await readJson(snapshotFile);
const changed = changedInputs(
  previous?.version === schemaVersion &&
    Array.isArray(previous.files) &&
    previous.files.every(
      (row) => Array.isArray(row) && row.length === 2 && row.every((v) => typeof v === "string"),
    )
    ? previous.files
    : [],
  initial.files,
);
const testsToRun = [];
for (const test of plan.tests) if (!(await hit(test))) testsToRun.push(test);
const selectedFiles = reuse ? testsToRun.map((t) => t.file).sort() : discovered;
console.log("Affected verification (developer feedback only; not release certification)");
console.log(
  "Files changed since last successful iteration: " +
    changed.length +
    (previous ? "" : " (first observation)"),
);
if (previous) for (const filename of changed) console.log("  " + filename);
if (!reuse)
  console.log(
    "Full test selection; reuse disabled: " +
      (fallbackReasons.join("; ") || "cache disabled or dependencies unsealed"),
  );
console.log(
  "Vitest test files selected " +
    selectedFiles.length +
    "/" +
    discovered.length +
    " (" +
    (discovered.length - selectedFiles.length) +
    " exact-content receipts reused)",
);
for (const file of selectedFiles) console.log("  run " + file);
if (planOnly) {
  console.log("Plan only; test inventory inspected, no tests run and no success recorded.");
  process.exitCode = 0;
} else {
  const temp = await fs.mkdtemp(path.join(tmpdir(), "pig-game-affected-"));
  const nativeCache = !reuse ? temp : path.join(cache, "worktrees", localKey);
  await fs.mkdir(nativeCache, { recursive: true, mode: 0o700 });
  function run(label, executable, commandArgs) {
    console.log("[" + label + "]");
    const start = performance.now();
    const result = spawnSync(process.execPath, [executable, ...commandArgs], {
      cwd: root,
      env,
      stdio: "inherit",
    });
    if (result.error || result.signal || result.status !== 0)
      throw new Error(
        label + " failed (" + (result.error?.message ?? result.signal ?? result.status) + ")",
      );
    console.log(
      "[" + label + "] passed in " + ((performance.now() - start) / 1000).toFixed(2) + "s",
    );
  }
  try {
    // Forced runs invalidate old selected receipts BEFORE any check, including
    // a failing asset/lint stage before Vitest is reached.
    for (const test of testsToRun) await fs.rm(receiptPath(test.key), { force: true });
    // Native per-file inspection, not a stored successful task result. ESLint
    // cache namespace includes ALL source/global hashes, so imported source or
    // config changes cannot silently reuse the previous lint snapshots.
    run("format", bin("prettier"), [
      "--check",
      ".",
      ...(reuse
        ? [
            "--cache",
            "--cache-strategy",
            "content",
            "--cache-location",
            path.join(nativeCache, "prettier-" + plan.globalKey),
          ]
        : []),
    ]);
    run("lint", bin("eslint"), [
      ".",
      "--max-warnings",
      "0",
      ...(reuse
        ? [
            "--cache",
            "--cache-strategy",
            "content",
            "--cache-location",
            path.join(nativeCache, "eslint-" + plan.allKey),
          ]
        : []),
    ]);
    run("architecture", path.join(root, "scripts/check-architecture.mjs"), []);
    run("architecture tests", "--test", [path.join(root, "scripts/check-architecture.test.mjs")]);
    run("affected planner tests", "--test", [
      path.join(root, "scripts/verification/affected-plan.test.mjs"),
      path.join(root, "scripts/verification/dependency-seal.test.mjs"),
    ]);
    run("Pages smoke tests", "--test", [
      path.join(root, "scripts/verification/pages-smoke.test.mjs"),
    ]);
    // The GLB byte/model/license validator is inexpensive and always executes;
    // a JS/Vitest result cannot prove corrupt binary geometry is valid.
    run("prop asset verification", path.join(root, "scripts/assets/verify-props.mjs"), []);
    run("prop asset verification tests", "--test", [
      path.join(root, "scripts/assets/verify-props.test.mjs"),
    ]);
    run("typecheck", bin("typescript", "tsc"), [
      "--noEmit",
      ...(reuse
        ? [
            "--incremental",
            "--tsBuildInfoFile",
            path.join(nativeCache, "typescript-" + runtimeKey + ".tsbuildinfo"),
          ]
        : []),
    ]);
    let results = [];
    if (selectedFiles.length) {
      const report = path.join(temp, "vitest.json");
      run("Vitest", bin("vitest"), [
        "run",
        ...(reuse && selectedFiles.length < discovered.length ? selectedFiles : []),
        "--no-fsModuleCache",
        "--allowOnly=false",
        "--reporter=default",
        "--reporter=json",
        "--outputFile.json",
        report,
      ]);
      const json = await readJson(report);
      if (!json?.success || json.numFailedTests !== 0 || !Array.isArray(json.testResults))
        throw new Error("Vitest report did not prove success");
      results = json.testResults.map((r) => ({
        file: path.relative(root, r.name).split(path.sep).join("/"),
        assertions: r.assertionResults?.length ?? 0,
        passed:
          r.status === "passed" && (r.assertionResults ?? []).every((a) => a.status === "passed"),
      }));
      const expected = selectedFiles;
      if (
        JSON.stringify(results.map((r) => r.file).sort()) !== JSON.stringify(expected) ||
        results.some((r) => !r.passed || !r.assertions)
      )
        throw new Error(
          "Vitest report has missing, extra, skipped or unexecuted tests; refusing receipts",
        );
    }
    const final = await captureSnapshot(root);
    if (
      snapshotDigest(initial) !== snapshotDigest(final) ||
      JSON.stringify(initial.uncertain) !== JSON.stringify(final.uncertain)
    )
      throw new Error("worktree changed during verification; no success receipts recorded");
    if (reuse) {
      const finalDependencySeal = fingerprintDependencies(root);
      if (
        finalDependencySeal.key !== dependencySeal.key ||
        finalDependencySeal.root !== dependencySeal.root ||
        finalDependencySeal.uncertain.length
      )
        throw new Error(
          "installed dependency content changed during verification; no receipts recorded",
        );
    }
    if (reuse) {
      for (const test of testsToRun) {
        const result = results.find((r) => r.file === test.file);
        await atomicJson(receiptPath(test.key), {
          version: schemaVersion,
          key: test.key,
          file: test.file,
          status: "passed",
          assertions: result.assertions,
        });
      }
    }
    if (reuse)
      await atomicJson(snapshotFile, { version: schemaVersion, files: [...initial.files] });
    console.log(
      "Affected checks passed in " +
        ((performance.now() - totalStart) / 1000).toFixed(2) +
        "s; " +
        selectedFiles.length +
        "/" +
        discovered.length +
        " Vitest files rerun. Build and Playwright NOT run; full release verification still required.",
    );
  } catch (error) {
    for (const test of testsToRun) await fs.rm(receiptPath(test.key), { force: true });
    throw error;
  } finally {
    await fs.rm(temp, { recursive: true, force: true });
  }
}
