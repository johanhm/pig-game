/* Audited runtime edges. These are not exemptions by path alone: the entire
 * source digest, exact opaque-operation inventory and loader caller set must
 * match this review. A new pattern or changed owner falls back to full tests. */
import path from "node:path";
import fs from "node:fs/promises";
import { createHash } from "node:crypto";

const manifestPath = "public/assets/models/props/manifest.json";
const propPrefix = "public/assets/models/props/";
const cachePath = "src/rendering/scenery/assetSceneCache.ts";
const contract = Object.freeze({
  "src/platform/usePropManifest.ts": {
    digest: "45e9a93e1c27f301d0c3d29344873b48e856c656ce96e56324ad3f688165d479",
    operations: ["runtime input or mock: fetch"],
    assets: "manifest",
  },
  "src/rendering/scenery/worldAssetRegistry.ts": {
    digest: "0c92755e8c90d8998655ef2c1c8ee2b9a1f11511860d9c8df54f4be918b4bc94",
    operations: Array(3).fill("runtime URL/worker dependency"),
    assets: "manifest",
  },
  "src/content/world/placements.test.ts": {
    digest: "9841376a11b6d1030e3f2c36bf1e4671fb4b9f5c0e4b07a88984a1f068e2d758",
    operations: ["runtime input or mock: readFileSync"],
    external: ["node:fs"],
    assets: "manifest",
  },
  "src/rendering/scenery/worldAssetRegistry.test.ts": {
    digest: "c6dbfd1d7fdc2c11dca5a12528f6a0861a24c9ecf4f7f9db84cd078ce1ccdf79",
    operations: ["runtime input or mock: readFileSync"],
    external: ["node:fs"],
    assets: "manifest",
  },
  [cachePath]: {
    digest: "eb495ec27c9631972a7ea8001bb940850f1ffb59bcdca984025af5ec19476b1d",
    operations: [
      "runtime asset loader constructor: GLTFLoader",
      "runtime input or mock: loadAsync",
    ],
    external: ["three/examples/jsm/loaders/GLTFLoader.js"],
    assets: "all-props",
    callers: [
      "src/rendering/scenery/WorldAssetPlacements.tsx",
      "src/rendering/scenery/worldAssetRegistry.test.ts",
    ],
  },
  "src/rendering/scenery/WorldAssetPlacements.tsx": {
    digest: "7c86fdaf0d9319460a1cd3f4d32019267a2cdea3d67350205b58cff6000cec18",
    operations: [],
    assets: "all-props",
  },
});
// Only the audited literal Vite worker entry is mapped; no generic URL, worker,
// filesystem or remote-resource permission. Its TS imports are traversed normally.
export const terrainWorkerOwner = "src/rendering/scenery/terrain/browserTerrainWorker.ts";
export const terrainWorkerTarget = "./terrainMesh.worker.ts";

export function runtimeReview(name, digest, findings) {
  const entry = Object.hasOwn(contract, name) ? contract[name] : null;
  if (!entry) return { accepted: false, extra: [] };
  const actual = findings.map((finding) => finding.reason).sort();
  const expected = [...entry.operations].sort();
  if (entry.digest !== digest || JSON.stringify(actual) !== JSON.stringify(expected))
    return {
      accepted: false,
      extra: [name + ": audited runtime source/operations changed; review required"],
    };
  return { accepted: true, extra: [], entry };
}

export function restrictedRuntimeImport(name, target, files) {
  const entry = Object.hasOwn(contract, target) ? contract[target] : null;
  if (!entry?.callers) return true;
  return (
    entry.callers.includes(name) &&
    Object.hasOwn(contract, name) &&
    files.get(name) === contract[name].digest
  );
}

export function externalRuntimeImport(specifier) {
  return (
    specifier === "fs" ||
    specifier === "node:fs" ||
    specifier.startsWith("node:fs/") ||
    specifier.startsWith("fs/") ||
    specifier === "child_process" ||
    specifier === "node:child_process" ||
    specifier === "fake-indexeddb" ||
    specifier.startsWith("fake-indexeddb/") ||
    /^three\/examples\/jsm\/loaders\//.test(specifier) ||
    /^three\/addons\/loaders\//.test(specifier)
  );
}

/** Model the exact local manifest and every registered GLB. Keep every public
 * asset in the global content fingerprint as well: UI asset strings and future
 * consumers are not sufficiently constrained to prove disjoint asset tests. */
export async function inspectPropInputs(root, files) {
  const errors = [],
    inputs = [manifestPath];
  const digest = files.get(manifestPath);
  if (!digest || digest === "deleted" || digest === "opaque")
    return { inputs, errors: ["audited prop manifest missing or opaque: " + manifestPath] };
  let manifest;
  try {
    const bytes = await fs.readFile(path.join(root, manifestPath));
    if (createHash("sha256").update(bytes).digest("hex") !== digest)
      throw new Error("changed while planning");
    manifest = JSON.parse(bytes.toString("utf8"));
    if (
      manifest.schemaVersion !== 1 ||
      manifest.assetUnits !== "nominal-m" ||
      !Array.isArray(manifest.entries) ||
      !manifest.entries.length
    )
      throw new Error("unsupported manifest shape");
    const registered = new Set();
    for (const entry of manifest.entries) {
      if (!Array.isArray(entry.lods) || !entry.lods.length) throw new Error("missing LOD entries");
      for (const lod of entry.lods) {
        if (
          lod.sourceKind !== "glb" ||
          typeof lod.source !== "string" ||
          !/^[a-z0-9][a-z0-9-]*\.(high|medium|low)\.glb$/.test(lod.source) ||
          !/^[a-f0-9]{64}$/.test(lod.sha256 ?? "")
        )
          throw new Error("unsupported runtime model source");
        const filename = propPrefix + lod.source;
        if (registered.has(filename)) throw new Error("duplicate runtime model source");
        registered.add(filename);
        inputs.push(filename);
        if (files.get(filename) !== lod.sha256)
          errors.push("audited model missing, opaque, or digest differs: " + filename);
      }
    }
    for (const [name, value] of files)
      if (
        name.startsWith(propPrefix) &&
        name !== manifestPath &&
        value !== "deleted" &&
        !registered.has(name)
      )
        errors.push("unregistered input in audited prop directory: " + name);
  } catch (error) {
    errors.push("audited prop manifest invalid: " + error.message);
  }
  return { inputs: inputs.sort(), errors };
}

export function propPathsFor(entry, inspection) {
  if (entry.assets === "manifest") return [manifestPath];
  if (entry.assets === "all-props") return inspection.inputs;
  return [];
}
