import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm, utimes, stat, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fingerprintDependencies } from "./dependency-seal.mjs";
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), "pig-game-dependency-seal-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(join(root, "node_modules/pack"), { recursive: true });
  await writeFile(join(root, "node_modules/.package-lock.json"), "{}");
  await writeFile(join(root, "node_modules/pack/index.js"), "export const flag=1;");
  return root;
}
test("installed dependency mutation with same lock, size and mtime invalidates actual seal", async (t) => {
  const root = await fixture(t),
    first = fingerprintDependencies(root);
  const target = join(root, "node_modules/pack/index.js"),
    before = await stat(target);
  await writeFile(target, "export const flag=2;");
  await utimes(target, before.atime, before.mtime);
  const second = fingerprintDependencies(root);
  assert.notEqual(first.key, second.key);
  assert.equal(first.bytes, second.bytes);
  assert.deepEqual(second.uncertain, []);
});
test("top-level tool cache changes do not affect package seal, nested source still does", async (t) => {
  const root = await fixture(t),
    first = fingerprintDependencies(root);
  await mkdir(join(root, "node_modules/.vitest-cache"));
  await writeFile(join(root, "node_modules/.vitest-cache/output.js"), "cache");
  assert.equal(fingerprintDependencies(root).key, first.key);
  await mkdir(join(root, "node_modules/pack/.cache"));
  await writeFile(join(root, "node_modules/pack/.cache/source.js"), "package contents");
  assert.notEqual(fingerprintDependencies(root).key, first.key);
});
test("external linked packages disable result reuse", async (t) => {
  const root = await fixture(t);
  await mkdir(join(root, "external"));
  await symlink(
    join(root, "external"),
    join(root, "node_modules/external"),
    process.platform === "win32" ? "junction" : "dir",
  );
  assert(fingerprintDependencies(root).uncertain.some((v) => v.includes("outside sealed")));
});
