import fs from "node:fs/promises";
import path from "node:path";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
const project = path.resolve(process.argv[2] ?? fileURLToPath(new URL("../..", import.meta.url)));
const output = path.resolve(process.argv[3] ?? path.join(project, "public/assets/models/props"));
const req = createRequire(path.join(project, "package.json"));
const threeRoot = path.resolve(path.dirname(req.resolve("three")), "..");
const T = await import(pathToFileURL(path.join(threeRoot, "build/three.module.js")));
const { GLTFLoader } = await import(
  pathToFileURL(path.join(threeRoot, "examples/jsm/loaders/GLTFLoader.js"))
);
const m = JSON.parse(await fs.readFile(path.join(output, "manifest.json"), "utf8"));
assert.equal(m.entries.length, 12);
assert.equal(new Set(m.entries.map((e) => e.assetId)).size, 12);
let bytes = 0,
  triangles = 0,
  checks = 0;
for (const e of m.entries) {
  assert.equal(e.origin.units, "nominal-m");
  assert.equal(e.origin.up, "+Y");
  assert.equal(e.origin.forward, "+Z");
  assert.equal(e.provenance.kind, "original-procedural");
  assert.equal(e.provenance.source, "scripts/assets/build-props.mjs");
  assert.equal(e.provenance.license, "LicenseRef-ProjectOriginal");
  assert.equal(e.colliderOwner, e.colliders.length ? "world" : "none");
  assert(/^prop\.[a-z][a-z0-9-]*$/.test(e.assetId));
  assert(await fs.stat(path.join(project, e.provenance.source)));
  assert.deepEqual(
    e.lods.map((v) => v.level),
    ["high", "medium", "low"],
  );
  assert.equal(e.lods.length, 3);
  let prior = Infinity,
    priorCalls = Infinity,
    priorDistance = 0;
  const base = new URL(
    "assets/models/props/manifest.json",
    new URL("https://example.invalid/pig-game/"),
  );
  assert.deepEqual(e.localBounds, e.lods[0].bounds);
  for (const v of e.lods) {
    assert(v.maxDistance > priorDistance);
    priorDistance = v.maxDistance;
    assert.equal(v.sourceKind, "glb");
    assert.equal(v.source, e.assetId.slice(5) + "." + v.level + ".glb");
    assert.equal(new URL(v.source, base).pathname, "/pig-game/assets/models/props/" + v.source);
    assert((await fs.lstat(path.join(output, v.source))).isFile());
    assert(v.maxDrawCalls <= 2);
    assert(v.maxDrawCalls <= priorCalls);
    priorCalls = v.maxDrawCalls;
    assert(v.triangleBudget < prior);
    prior = v.triangleBudget;
    const buf = await fs.readFile(path.join(output, v.source));
    assert.equal(buf.toString("utf8", 0, 4), "glTF");
    assert.equal(buf.readUInt32LE(4), 2);
    assert.equal(buf.readUInt32LE(8), buf.length);
    assert.equal(buf.length, v.bytes);
    assert.equal(createHash("sha256").update(buf).digest("hex"), v.sha256);
    const jsonLen = buf.readUInt32LE(12);
    const json = JSON.parse(buf.toString("utf8", 20, 20 + jsonLen));
    assert(!json.images?.length, "unexpected external texture");
    assert(!json.buffers?.some((b) => b.uri), "unexpected URI");
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    const gltf = await new GLTFLoader().parseAsync(ab, "");
    const bounds = new T.Box3().setFromObject(gltf.scene);
    assert(bounds.min.y >= -0.015);
    for (const [actual, expected] of [
      [bounds.min.toArray(), v.bounds.min],
      [bounds.max.toArray(), v.bounds.max],
    ]) {
      actual.forEach((value, i) =>
        assert(
          Math.abs(value - expected[i]) <= 1e-5,
          JSON.stringify([e.assetId, v.level, actual, expected]),
        ),
      );
    }
    let faces = 0,
      calls = 0;
    gltf.scene.traverse((x) => {
      if (x.isMesh) {
        calls++;
        assert(x.geometry.attributes.color);
        const p = x.geometry.attributes.position.array;
        for (const value of p) assert(Number.isFinite(value));
        faces += (x.geometry.index?.count ?? x.geometry.attributes.position.count) / 3;
      }
    });
    assert.equal(calls, v.maxDrawCalls);
    assert.equal(faces, v.triangleBudget);
    for (const p of e.colliders) {
      assert(p.center.every(Number.isFinite));
      assert(p.halfExtents.every((x) => Number.isFinite(x) && x > 0));
    }
    bytes += buf.length;
    triangles += faces;
    checks++;
  }
}
console.log(
  JSON.stringify(
    {
      assets: m.entries.length,
      verifiedGLBs: checks,
      totalBytes: bytes,
      totalTriangles: triangles,
      externalDependencies: 0,
      passes: true,
    },
    null,
    2,
  ),
);
