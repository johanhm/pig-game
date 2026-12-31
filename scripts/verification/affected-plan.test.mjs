import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, unlink, utimes, stat, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { execFileSync } from "node:child_process";
import { captureSnapshot, changedInputs, planTests, snapshotDigest } from "./affected-plan.mjs";

async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), "pig-game-plan-fixture-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  const git = (...args) => execFileSync("git", args, { cwd: root, stdio: "ignore" });
  git("init");
  async function write(name, text) {
    await mkdir(dirname(join(root, name)), { recursive: true });
    await writeFile(join(root, name), text);
  }
  await write(
    "tsconfig.json",
    JSON.stringify({
      compilerOptions: {
        module: "ESNext",
        moduleResolution: "Bundler",
        baseUrl: ".",
        paths: { "@/*": ["src/*"] },
      },
      include: ["src"],
    }),
  );
  await write("src/test/setup.ts", "export const setup=1;");
  await write("src/a.ts", "export const a=1;");
  await write("src/b.ts", "export const b=2;");
  await write("src/a.test.ts", 'import {a} from "@/a"; console.log(a);');
  await write("src/b.test.ts", 'import {b} from "./b"; console.log(b);');
  await write("public/image.txt", "art1");
  git("add", ".");
  async function plan(runtime = "runtime") {
    return planTests(root, await captureSnapshot(root), runtime);
  }
  return { root, git, write, plan };
}
const keys = (plan) => Object.fromEntries(plan.tests.map((t) => [t.file, t.key]));
const affected = (before, after) =>
  after.tests.filter((t) => keys(before)[t.file] !== t.key).map((t) => t.file);

test("static alias and unrelated source edits select only transitive tests", async (t) => {
  const w = await workspace(t),
    before = await w.plan();
  assert.deepEqual(before.uncertain, []);
  await w.write("src/a.ts", "export const a=3;");
  assert.deepEqual(affected(before, await w.plan()), ["src/a.test.ts"]);
});

test("mtime-only change is ignored, same-size same-mtime content edit is not", async (t) => {
  const w = await workspace(t),
    before = await w.plan();
  const file = join(w.root, "src/a.ts");
  const old = await stat(file);
  await utimes(file, new Date(1), new Date(1));
  assert.deepEqual(affected(before, await w.plan()), []);
  await w.write("src/a.ts", "export const a=9;");
  await utimes(file, old.atime, old.mtime);
  assert.deepEqual(affected(before, await w.plan()), ["src/a.test.ts"]);
});

test("new untracked test, renamed source and removed source are detected", async (t) => {
  const w = await workspace(t),
    before = await w.plan();
  const initial = await captureSnapshot(w.root);
  await w.write("src/new.test.ts", 'import {a} from "./a"; console.log(a);');
  const added = await w.plan();
  assert.deepEqual(affected(before, added), ["src/new.test.ts"]);
  w.git("mv", "src/a.ts", "src/renamed.ts");
  await w.write("src/a.test.ts", 'import {a} from "./renamed"; console.log(a);');
  await w.write("src/new.test.ts", 'import {a} from "./renamed"; console.log(a);');
  const renamed = await w.plan();
  assert.deepEqual(affected(added, renamed), ["src/a.test.ts", "src/new.test.ts"]);
  const changed = changedInputs([...initial.files], (await captureSnapshot(w.root)).files);
  assert(
    changed.includes("src/a.ts") &&
      changed.includes("src/renamed.ts") &&
      changed.includes("src/new.test.ts"),
  );
  await unlink(join(w.root, "src/renamed.ts"));
  const missing = await w.plan();
  assert(missing.uncertain.some((v) => v.includes("unresolved local import")));
});

test("public assets, setup, configuration, dependency/runtime change invalidate all", async (t) => {
  const w = await workspace(t);
  let before = await w.plan();
  for (const [name, text] of [
    ["public/image.txt", "art2"],
    ["src/test/setup.ts", "export const setup=2;"],
    [".env.local", "VITE_EXAMPLE=1"],
    ["package-lock.json", "{}"],
    ["vite.config.ts", "export default {};"],
  ]) {
    await w.write(name, text);
    const after = await w.plan();
    assert.deepEqual(affected(before, after), ["src/a.test.ts", "src/b.test.ts"]);
    before = after;
  }
  assert.deepEqual(affected(before, await w.plan("different-toolchain")), [
    "src/a.test.ts",
    "src/b.test.ts",
  ]);
});

test("literal re-exports and dynamic imports resolve, nonliteral runtime paths fail closed", async (t) => {
  const w = await workspace(t);
  await w.write("src/bridge.ts", 'export {a} from "./a";');
  await w.write("src/a.test.ts", 'const x=import("./bridge"); console.log(x);');
  const before = await w.plan();
  assert.deepEqual(before.uncertain, []);
  await w.write("src/a.ts", "export const a=7;");
  assert.deepEqual(affected(before, await w.plan()), ["src/a.test.ts"]);
  await w.write("src/a.test.ts", 'const file="./a"; import(file);');
  assert((await w.plan()).uncertain.some((v) => v.includes("nonliteral import")));
});

test("non-import runtime asset reads disable reuse", async (t) => {
  const w = await workspace(t);
  await w.write("src/a.test.ts", 'fetch("/image.txt");');
  assert((await w.plan()).uncertain.some((v) => v.includes("runtime input")));
});

test("byte-identical independent checkouts have identical test keys", async (t) => {
  const a = await workspace(t),
    b = await workspace(t);
  assert.deepEqual(keys(await a.plan()), keys(await b.plan()));
  assert.equal(
    snapshotDigest(await captureSnapshot(a.root)),
    snapshotDigest(await captureSnapshot(b.root)),
  );
});

test("source symlinks never silently qualify a static graph", async (t) => {
  const w = await workspace(t);
  await mkdir(join(w.root, "outside"));
  await symlink(
    join(w.root, "outside"),
    join(w.root, "src/link"),
    process.platform === "win32" ? "junction" : "dir",
  );
  assert((await w.plan()).uncertain.some((v) => v.includes("non-regular input")));
});

test("ignored source tests are inventoried and force full selection", async (t) => {
  const w = await workspace(t);
  await w.write(".gitignore", "src/hidden.test.ts\n");
  await w.write("src/hidden.test.ts", "throw new Error('must never be skipped');");
  const plan = await w.plan();
  assert(plan.tests.some((v) => v.file === "src/hidden.test.ts"));
  assert(plan.uncertain.some((v) => v.includes("ignored source/runtime asset")));
});

test("path-introspective source or tests disable result reuse", async (t) => {
  const w = await workspace(t);
  for (const text of [
    "console.log(process.cwd());",
    "console.log(import.meta.url);",
    "console.log(__dirname);",
  ]) {
    await w.write("src/a.test.ts", text);
    assert(
      (await w.plan()).uncertain.some(
        (v) => v.includes("path/introspection") || v.includes("path introspection"),
      ),
    );
  }
});

test("resolved external modules must be under the actual sealed dependency root", async (t) => {
  const w = await workspace(t);
  await w.write(
    "node_modules/pack/package.json",
    '{"name":"pack","version":"1.0.0","types":"index.d.ts"}',
  );
  await w.write("node_modules/pack/index.d.ts", "export declare const value: number;");
  await w.write(".gitignore", "node_modules/\n");
  await w.write("src/a.test.ts", 'import {value} from "pack"; console.log(value);');
  const snapshot = await captureSnapshot(w.root);
  const sealed = await planTests(w.root, snapshot, "runtime", join(w.root, "node_modules"));
  assert.deepEqual(sealed.uncertain, []);
  const elsewhere = await planTests(w.root, snapshot, "runtime", join(w.root, "outside"));
  assert(elsewhere.uncertain.some((v) => v.includes("dependency outside sealed package tree")));
});
