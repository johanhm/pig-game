import { describe, expect, it } from "vitest";
import {
  applyTerrainEdits,
  decodeTerrainSpec,
  parseChunkKey,
  emptyJournal,
  sampleBaseCell,
  TerrainMaterial,
  terrainCellId,
  validateTerrainJournal,
} from "../terrain";
import type { TerrainSpec, CellCoord } from "../terrain";
import {
  createWorldSnapshot,
  decodeWorldBackup,
  decodeWorldCommit,
  decodeWorldSnapshot,
  deriveWorldCommit,
  encodeWorldBackup,
} from "./persistence";
import type { TerrainPersistenceCodec, WorldObjectDelta, WorldSnapshot } from "./persistence";
const codec: TerrainPersistenceCodec<TerrainSpec, TerrainMaterial> = {
  decodeSpec: decodeTerrainSpec,
  validateJournal: validateTerrainJournal,
  isChunkKey: (key) => parseChunkKey(key) !== null,
};
const spec: TerrainSpec = { seed: 123456, generatorVersion: 1 };
const tree: WorldObjectDelta = { entityId: "forest.tree-1", kind: "removed" };
const placement: WorldObjectDelta = {
  entityId: "placed.shelter-1",
  kind: "placed",
  placement: { assetId: "prop.crate", position: [-2.5, 1, 80], yaw: 0.5, scale: [1, 1, 1] },
};
const cells: CellCoord[] = [
  [-1, -80, -1],
  [0, -80, -1],
  [0, -80, 0],
];
function original(): WorldSnapshot<TerrainSpec, TerrainMaterial> {
  const result = createWorldSnapshot(codec, "world-1", spec, [
    { roleId: "home", templateId: "farm-start", position: [0, 1, 2], yaw: 0 },
  ]);
  if (!result.ok) throw new Error(result.message);
  return result.value;
}

describe("procedural world persistence contract, real terrain codec", () => {
  it("round-trips exact sparse terrain, site plan, object tombstones and resource IDs", () => {
    const base = original();
    const edited = applyTerrainEdits(
      spec,
      emptyJournal(),
      cells.map((cell) => ({ cell, material: TerrainMaterial.Air })),
    ).journal;
    const snapshot = {
      header: { ...base.header, revision: 1, terrainRevision: edited.revision },
      terrain: edited,
      objects: [placement, tree],
      resourceClaims: [terrainCellId(spec, cells[0])],
    };
    const encoded = encodeWorldBackup(codec, snapshot);
    expect(encoded.ok).toBe(true);
    if (!encoded.ok) return;
    const decoded = decodeWorldBackup(codec, encoded.value);
    expect(decoded.ok).toBe(true);
    if (!decoded.ok) return;
    expect(decoded.value.terrain).toEqual(edited);
    expect(decoded.value.objects).toEqual([tree, placement]);
    expect(decoded.value.resourceClaims).toEqual(snapshot.resourceClaims);
    expect(decoded.value.header.sites).toEqual(base.header.sites);
    expect(encodeWorldBackup(codec, decoded.value)).toEqual(encoded);
    expect(encoded.value).not.toContain("materials");
  });
  it("diffs only changed chunks and objects; null removes the restored sparse delta", () => {
    const base = original(),
      edited = applyTerrainEdits(
        spec,
        base.terrain,
        cells.map((cell) => ({ cell, material: TerrainMaterial.Air })),
      ).journal;
    const commit = deriveWorldCommit(
      base,
      edited,
      [tree, placement],
      [terrainCellId(spec, cells[0])],
    );
    expect(commit.chunks).toHaveLength(3);
    expect(commit.objects).toHaveLength(2);
    expect(decodeWorldCommit(codec, base.header, commit).ok).toBe(true);
    const current = {
      header: { ...base.header, revision: 1, terrainRevision: edited.revision },
      terrain: edited,
      objects: [tree, placement],
      resourceClaims: commit.resourceClaims,
    };
    const restored = applyTerrainEdits(spec, edited, [
      { cell: cells[0], material: sampleBaseCell(spec, cells[0]) },
    ]).journal;
    const next = deriveWorldCommit(current, restored, [placement]);
    expect(next.chunks).toEqual([{ chunkKey: "-1,-5,-1", value: null }]);
    expect(next.objects).toEqual([{ entityId: tree.entityId, value: null }]);
    expect(next.resourceClaims).toEqual([]);
    expect(decodeWorldCommit(codec, current.header, next).ok).toBe(true);
  });
  it("rejects malformed, unsupported and generator-invalid snapshots rather than normalizing away corruption", () => {
    const base = original();
    const unknownVersion = decodeWorldSnapshot(codec, {
      ...base,
      header: { ...base.header, schemaVersion: 9 },
    });
    expect(unknownVersion).toMatchObject({ ok: false, kind: "unsupported-version" });
    expect(
      decodeWorldSnapshot(codec, {
        ...base,
        header: { ...base.header, spec: { seed: spec.seed, generatorVersion: 999 } },
      }),
    ).toMatchObject({ ok: false, kind: "unsupported-version" });
    expect(decodeWorldSnapshot(codec, { ...base, objects: [tree, tree] })).toMatchObject({
      ok: false,
      kind: "invalid",
    });
    expect(
      decodeWorldSnapshot(codec, { ...base, resourceClaims: ["duplicate", "duplicate"] }),
    ).toMatchObject({ ok: false, kind: "invalid" });
    expect(
      decodeWorldSnapshot(codec, {
        ...base,
        header: { ...base.header, terrainRevision: 1 },
        terrain: { revision: 1, chunks: { "0,-5,0": { revision: 1, cells: { "4096": 0 } } } },
      }),
    ).toMatchObject({ ok: false, kind: "invalid" });
    expect(decodeWorldBackup(codec, '{"format":"pig-game-world","schemaVersion":2}')).toMatchObject(
      { ok: false, kind: "unsupported-version" },
    );
    expect(decodeWorldBackup(codec, "not JSON")).toMatchObject({ ok: false, kind: "invalid" });
  });
  it("rejects stale chunk revisions, duplicated mutations and invalid placements before storage", () => {
    const base = original();
    const edited = applyTerrainEdits(spec, base.terrain, [
      { cell: cells[0], material: TerrainMaterial.Air },
    ]).journal;
    const commit = deriveWorldCommit(base, edited, [tree]);
    expect(
      decodeWorldCommit(codec, base.header, {
        ...commit,
        chunks: [...commit.chunks, ...commit.chunks],
      }),
    ).toMatchObject({ ok: false, kind: "invalid" });
    expect(decodeWorldCommit(codec, base.header, { ...commit, terrainRevision: 0 })).toMatchObject({
      ok: false,
      kind: "invalid",
    });
    expect(
      decodeWorldCommit(codec, base.header, {
        ...commit,
        objects: [{ entityId: "other", value: tree }],
      }),
    ).toMatchObject({ ok: false, kind: "invalid" });
    expect(
      decodeWorldCommit(codec, base.header, {
        ...commit,
        objects: [
          {
            entityId: placement.entityId,
            value: {
              ...placement,
              placement: { assetId: "prop.crate", position: [0, 0, 0], yaw: 0, scale: [0, 1, 1] },
            },
          },
        ],
      }),
    ).toMatchObject({ ok: false, kind: "invalid" });
  });
});
