import { validateAssets, validatePlacements } from "./assets";
import { chunksTouching, placementFootprint, worldChunkKey } from "./spatial";
import type { AssetManifestEntry, WorldPlacement } from "./types";

const asset: AssetManifestEntry = {
  assetId: "prop.crate",
  version: "1.0.0-prototype",
  label: "Crate",
  provenance: {
    kind: "original-procedural",
    source: "scripts/assets/build-props.mjs",
    license: "LicenseRef-ProjectOriginal",
  },
  origin: { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+Z" },
  localBounds: { min: [-1, 0, -0.5], max: [1, 1, 0.5] },
  colliderOwner: "world",
  colliders: [{ kind: "box", center: [0, 0.5, 0], halfExtents: [1, 0.5, 0.5] }],
  lods: [
    {
      level: "high",
      source: "crate.high.glb",
      sourceKind: "glb",
      maxDistance: 18,
      triangleBudget: 120,
      maxDrawCalls: 1,
    },
    {
      level: "low",
      source: "crate.low.glb",
      sourceKind: "glb",
      maxDistance: 120,
      triangleBudget: 12,
      maxDrawCalls: 1,
    },
  ],
  materials: ["wood"],
};
const placement: WorldPlacement = {
  entityId: "crate-01",
  assetId: asset.assetId,
  pose: { position: [51, 0, 1], yaw: Math.PI / 2, scale: [2, 1, 1] },
  interactionId: "crate-clue",
  navNodeId: "crate-nav",
  materialOverrides: { wood: "pine" },
};

describe("World placement contracts", () => {
  it("keeps chunk ownership half-open across negative coordinates and indexes footprints", () => {
    expect(worldChunkKey({ x: -0.01, y: 0, z: -52 })).toBe("-1:-1");
    expect(worldChunkKey({ x: 0, y: 0, z: -0.1 })).toBe("0:-1");
    expect(chunksTouching({ minX: -1, maxX: 53, minZ: 51, maxZ: 52 })).toEqual([
      "-1:0",
      "-1:1",
      "0:0",
      "0:1",
      "1:0",
      "1:1",
    ]);
    expect(() => chunksTouching({ minX: 0, maxX: 100000, minZ: 0, maxZ: 100000 })).toThrow(
      "budget",
    );
    expect(() => chunksTouching({ minX: NaN, maxX: 0, minZ: 0, maxZ: 0 })).toThrow("footprint");
  });
  it("rotates the native asset once and computes all touched cells", () => {
    const b = placementFootprint(asset, placement);
    expect(b.minX).toBeCloseTo(50.5);
    expect(b.maxX).toBeCloseTo(51.5);
    expect(b.minZ).toBeCloseTo(-1);
    expect(b.maxZ).toBeCloseTo(3);
    expect(chunksTouching(b)).toEqual(["0:-1", "0:0"]);
    expect(
      placementFootprint({ ...asset, origin: { ...asset.origin, forward: "+X" } }, placement),
    ).toEqual({ minX: 49, maxX: 53, minZ: 0.5, maxZ: 1.5 });
  });
  it("validates manifest identity, source paths, bounds, collider ownership and monotonic LODs", () => {
    expect(validateAssets([asset])).toEqual([]);
    expect(validateAssets([asset, asset])).toContain("invalid/duplicate asset prop.crate");
    expect(
      validateAssets([{ ...asset, provenance: { ...asset.provenance, source: "../secret" } }]),
    ).toContain("missing/invalid provenance/version prop.crate");
    expect(validateAssets([{ ...asset, colliderOwner: "none" }])).toContain(
      "collider ownership conflict prop.crate",
    );
    expect(
      validateAssets([{ ...asset, localBounds: { min: [3, 0, 0], max: [1, 1, 1] } }]),
    ).toContain("invalid bounds prop.crate");
    expect(validateAssets([{ ...asset, lods: [asset.lods[1], asset.lods[0]] }])).toContain(
      "invalid LOD prop.crate:high",
    );
  });
  it("checks every placement reference and rejects duplicate or malformed records", () => {
    const nav = new Set(["crate-nav"]),
      interactions = new Set(["crate-clue"]);
    expect(validatePlacements([placement], [asset], [], nav, interactions)).toEqual([]);
    expect(validatePlacements([placement, placement], [asset], [], nav, interactions)).toContain(
      "duplicate/invalid entity crate-01",
    );
    expect(
      validatePlacements(
        [{ ...placement, assetId: "prop.missing" }],
        [asset],
        [],
        nav,
        interactions,
      ),
    ).toContain("missing asset prop.missing");
    expect(
      validatePlacements(
        [{ ...placement, materialOverrides: { bad: "x" } }],
        [asset],
        [],
        nav,
        interactions,
      ),
    ).toContain("unknown material crate-01:bad");
    expect(validatePlacements([placement], [asset], [], new Set(), new Set())).toEqual([
      "missing nav crate-nav",
      "missing interaction crate-clue",
    ]);
    expect(
      validatePlacements(
        [{ ...placement, pose: { ...placement.pose, scale: [-1, 1, 1] } }],
        [asset],
        [],
        nav,
        interactions,
      ),
    ).toContain("invalid pose crate-01");
  });
});
