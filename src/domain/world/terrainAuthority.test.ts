import { describe, expect, it } from "vitest";
import { starterSiteTemplates } from "../../content/world/siteTemplates";
import {
  applyTerrainEdits,
  chunkKey,
  emptyJournal,
  generateChunk,
  globalCell,
  sampleBaseCell,
  splitCell,
  TerrainMaterial,
  terrainCellId,
  type CellCoord,
  type ChunkCoord,
} from "../terrain";
import {
  bindTerrainHeader,
  createNewComposedTerrain,
  createRawTerrainAuthority,
  decodeTerrainIdentity,
  sameTerrainIdentity,
  type BoundTerrain,
  type TerrainAuthority,
} from "./terrainAuthority";
import { planTerrainMutation, type LoadedTerrainSubset } from "./terrainMutation";
import { createWorldSnapshot, decodeWorldCommit, decodeWorldMetadata } from "./persistence";

function requiredPlan(bound: BoundTerrain) {
  if (!bound.plan) throw Error("Expected site plan");
  return bound.plan;
}
const generated = createNewComposedTerrain(12345, starterSiteTemplates, false, 1);
const legacy = createNewComposedTerrain(0, starterSiteTemplates, true);
const generatedPlan = requiredPlan(generated);
const legacyPlan = requiredPlan(legacy);
const filled = generatedPlan.gradeColumns.find((column) => column.targetY > column.naturalY);
if (!filled) throw Error("No generated fill fixture");
const fillCell: CellCoord = [filled.x, filled.targetY - 1, filled.z];
function subsetFor(authority: TerrainAuthority, cell: CellCoord): LoadedTerrainSubset {
  const snapshot = createWorldSnapshot(
    authority.codec,
    "authority-fixture",
    authority.identity,
    generatedPlan.savedSites,
  );
  if (!snapshot.ok) throw Error(snapshot.message);
  return {
    header: snapshot.value.header,
    journal: snapshot.value.terrain,
    knownKeys: new Set([chunkKey(splitCell(cell).chunk)]),
  };
}
function assertParity(authority: TerrainAuthority, coord: ChunkCoord) {
  const chunk = authority.generateChunk(coord);
  for (let i = 0; i < chunk.materials.length; i++)
    if (chunk.materials[i] !== authority.sampleBase(globalCell(coord, i)))
      throw Error(`Chunk/scalar discrepancy at ${coord} index ${i}`);
}

describe("versioned terrain authority", () => {
  it("preserves raw terrain APIs, bytes, edit order and claim identities exactly", () => {
    const spec = { seed: 12345, generatorVersion: 1 as const },
      authority = createRawTerrainAuthority(spec);
    const coord: ChunkCoord = [-1, -5, 1],
      cell = globalCell(coord, 0);
    expect(authority.generateChunk(coord)).toEqual(generateChunk(spec, coord));
    const edits = [
      { cell, material: TerrainMaterial.Air },
      { cell: [-15, -80, 16] as const, material: TerrainMaterial.Air },
    ];
    expect(authority.applyEdits(emptyJournal(), edits)).toEqual(
      applyTerrainEdits(spec, emptyJournal(), edits),
    );
    expect(authority.claimId(cell)).toBe(terrainCellId(spec, cell));
    expect(authority.codec.decodeSpec(generated.authority.identity)).toBeNull();
    expect(authority.codec.decodeSpec({ seed: 321, generatorVersion: 1 })).toBeNull();
    expect(decodeTerrainIdentity({ seed: 12345, generatorVersion: 5 })).toBeNull();
  });
  it("matches complete composed chunks to scalar base at grade fill, cut, seam, negative cells and deep legacy cave", () => {
    const cut = generatedPlan.gradeColumns.find((column) => column.targetY < column.naturalY);
    if (!cut) throw Error("No grade cut fixture");
    const coords: ChunkCoord[] = [
      splitCell(fillCell).chunk,
      splitCell([cut.x, cut.targetY, cut.z]).chunk,
      [-1, -1, -1],
    ];
    const [x, y, z] = coords[0];
    coords.push([x + 1, y, z], [x, y + 1, z], [x, y, z - 1]);
    for (const coord of coords) assertParity(generated.authority, coord);
    for (const coord of [
      [2, 0, 2],
      [2, -2, 1],
      [-1, -5, -1],
    ] as const)
      assertParity(legacy.authority, coord);
    expect(generated.authority.identity).toMatchObject({
      generatorVersion: 2,
      sitePlanFingerprint: "sitebase.v1.2e41e5dfe8c1c5bc",
    });
    expect(legacy.authority.identity).toMatchObject({
      generatorVersion: 2,
      sitePlanFingerprint: "sitebase.v1.87e748b9a82ecc85",
    });
    expect(legacyPlan.sites.find((site) => site.record.roleId === "hub")?.record.position).toEqual([
      0, 0, 0,
    ]);
  }, 30000);
  it("binds exact saved sites and rejects mismatched fingerprint rather than regenerating", () => {
    const snapshot = createWorldSnapshot(
      generated.authority.codec,
      "generated",
      generated.authority.identity,
      generatedPlan.savedSites,
    );
    if (!snapshot.ok) throw Error(snapshot.message);
    const parsed = decodeWorldMetadata(decodeTerrainIdentity, snapshot.value.header);
    if (!parsed.ok) throw Error(parsed.message);
    const rebound = bindTerrainHeader(parsed.value, starterSiteTemplates);
    expect(sameTerrainIdentity(rebound.authority.identity, generated.authority.identity)).toBe(
      true,
    );
    expect(rebound.plan?.savedSites).toEqual(generatedPlan.savedSites);
    const bad = decodeWorldMetadata(decodeTerrainIdentity, {
      ...parsed.value,
      spec: { ...parsed.value.spec, sitePlanFingerprint: "sitebase.v1.0000000000000000" },
    });
    if (!bad.ok) throw Error("Metadata syntax should accept unknown fingerprint before binding");
    expect(() => bindTerrainHeader(bad.value, starterSiteTemplates)).toThrow();
    const rawHeader = {
      schemaVersion: 1 as const,
      worldId: "raw",
      spec: { seed: 12345, generatorVersion: 1 as const },
      revision: 0,
      terrainRevision: 0,
      sites: [],
    };
    expect(bindTerrainHeader(rawHeader, starterSiteTemplates).plan).toBeNull();
  }, 30000);
  it("removes generated fill even though raw cell is Air, restores sparse delta, and never grants twice", () => {
    const authority = generated.authority;
    expect(sampleBaseCell(generatedPlan.spec, fillCell)).toBe(TerrainMaterial.Air);
    expect(authority.sampleBase(fillCell)).toBe(TerrainMaterial.Grass);
    const original = subsetFor(authority, fillCell);
    const remove = { cell: fillCell, material: TerrainMaterial.Air };
    const mined = planTerrainMutation(authority, original, new Set(), [remove]);
    if (!mined.ok || mined.kind !== "commit") throw Error("Missing composed mutation");
    const key = chunkKey(splitCell(fillCell).chunk),
      index = splitCell(fillCell).index;
    expect(mined.commit.chunks).toEqual([
      { chunkKey: key, value: { revision: 1, cells: { [index]: TerrainMaterial.Air } } },
    ]);
    expect(mined.grants).toEqual([{ id: authority.claimId(fillCell), material: "soil" }]);
    expect(mined.commit.resourceClaims).toEqual([authority.claimId(fillCell)]);
    expect(authority.claimId(fillCell)).toContain("sitebase.v1.");
    expect(legacy.authority.classifyClaim(authority.claimId(fillCell))).toBeNull();
    expect(decodeWorldCommit(authority.codec, original.header, mined.commit).ok).toBe(true);
    expect(authority.generateChunk(splitCell(fillCell).chunk, mined.journal).materials[index]).toBe(
      TerrainMaterial.Air,
    );
    const next = {
      ...original,
      header: { ...original.header, revision: 1, terrainRevision: 1 },
      journal: mined.journal,
    };
    const restored = planTerrainMutation(authority, next, new Set(mined.commit.resourceClaims), [
      { cell: fillCell, material: TerrainMaterial.Grass },
    ]);
    if (!restored.ok || restored.kind !== "commit") throw Error("Missing restore");
    expect(restored.commit.chunks).toEqual([{ chunkKey: key, value: null }]);
    expect(restored.grants).toEqual([]);
    const current = {
      ...next,
      header: { ...next.header, revision: 2, terrainRevision: 2 },
      journal: restored.journal,
    };
    const repeated = planTerrainMutation(authority, current, new Set(mined.commit.resourceClaims), [
      remove,
    ]);
    if (!repeated.ok || repeated.kind !== "commit") throw Error("Missing repeat");
    expect(repeated.grants).toEqual([]);
    expect(repeated.commit.resourceClaims).toEqual([]);
    expect(authority.codec.validateJournal(authority.identity, repeated.journal)).toBe(true);
  });
  it("rejects unqueried rows and mismatched revision, immutable bedrock, manufactured gems; dirties seam neighbors", () => {
    const authority = generated.authority,
      initial = subsetFor(authority, fillCell);
    expect(
      planTerrainMutation(authority, { ...initial, knownKeys: new Set() }, new Set(), [
        { cell: fillCell, material: TerrainMaterial.Air },
      ]),
    ).toEqual({ ok: false, reason: "unready" });
    expect(
      planTerrainMutation(
        authority,
        { ...initial, header: { ...initial.header, terrainRevision: 2 } },
        new Set(),
        [{ cell: fillCell, material: TerrainMaterial.Air }],
      ),
    ).toEqual({ ok: false, reason: "identity-mismatch" });
    expect(
      planTerrainMutation(authority, initial, new Set(), [
        { cell: fillCell, material: TerrainMaterial.Gem },
      ]),
    ).toEqual({ ok: false, reason: "invalid" });
    expect(() =>
      authority.applyEdits(emptyJournal(), [
        { cell: [0, -96, 0], material: TerrainMaterial.Bedrock },
      ]),
    ).toThrow();
    const cell: CellCoord = [-16, 40, -16],
      key = chunkKey(splitCell(cell).chunk);
    const placed = planTerrainMutation(
      authority,
      { ...initial, knownKeys: new Set([key]) },
      new Set(),
      [{ cell, material: TerrainMaterial.Stone }],
    );
    if (!placed.ok || placed.kind !== "commit") throw Error("Expected placed toy stone");
    expect(placed.dirtyChunks).toEqual(["-1,2,-1", "-1,2,-2", "-2,2,-1"]);
    expect(placed.commit.chunks).toHaveLength(1);
    expect(placed.commit.resourceClaims).toEqual([]);
    expect(placed.grants).toEqual([]);
  });
});
