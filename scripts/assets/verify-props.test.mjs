import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, cp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { spawnSync } from "node:child_process";

const root = fileURLToPath(new URL("../..", import.meta.url));
const source = join(root, "public/assets/models/props");
const verifier = join(root, "scripts/assets/verify-props.mjs");

function verify(directory) {
  return spawnSync(process.execPath, [verifier, root, directory], {
    encoding: "utf8",
    timeout: 10000,
  });
}

async function fixture(t) {
  const temp = await mkdtemp(join(tmpdir(), "pig-game-props-test-"));
  t.after(() => rm(temp, { recursive: true, force: true }));
  await cp(source, temp, { recursive: true });
  const manifestPath = join(temp, "manifest.json");
  const manifest = JSON.parse(await readFile(manifestPath, "utf8"));
  return {
    temp,
    manifest,
    async save() {
      await writeFile(manifestPath, JSON.stringify(manifest), "utf8");
    },
  };
}

test("all exact shipped prop files pass actual GLTFLoader verification", () => {
  const result = verify(source);
  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).verifiedGLBs, 36);
});

test("manifest traversal must fail before loading a model", async (t) => {
  const f = await fixture(t);
  f.manifest.entries[0].lods[0].source = "../fence-rail.high.glb";
  await f.save();
  assert.equal(verify(f.temp).status, 1);
});

test("tampered asset bytes must fail integrity validation", async (t) => {
  const f = await fixture(t);
  const target = join(f.temp, f.manifest.entries[0].lods[0].source);
  const bytes = await readFile(target);
  bytes[bytes.length - 1] ^= 0xff;
  await writeFile(target, bytes);
  assert.equal(verify(f.temp).status, 1);
});

test("truthful filename/hash does not excuse a false triangle count", async (t) => {
  const f = await fixture(t);
  f.manifest.entries[0].lods[0].triangleBudget++;
  await f.save();
  assert.equal(verify(f.temp).status, 1);
});

test("missing provenance and wrong collider ownership fail closed", async (t) => {
  const f = await fixture(t);
  f.manifest.entries[0].provenance.license = "";
  await f.save();
  assert.equal(verify(f.temp).status, 1);
  f.manifest.entries[0].provenance.license = "LicenseRef-ProjectOriginal";
  f.manifest.entries[0].colliderOwner = "none";
  await f.save();
  assert.equal(verify(f.temp).status, 1);
});
