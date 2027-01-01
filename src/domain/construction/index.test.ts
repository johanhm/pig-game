import { describe, expect, it } from "vitest";
import { planTreeHarvest, type MiningWorld } from "../mining";
import { removeCells } from "../mining/resources";
import {
  chunkKey,
  decodeTerrainSpec,
  emptyJournal,
  parseChunkKey,
  sampleBaseCell,
  splitCell,
  TerrainMaterial,
  terrainCellId,
  validateTerrainJournal,
  type CellCoord,
  type TerrainSpec,
} from "../terrain";
import {
  createWorldSnapshot,
  decodeWorldBackup,
  decodeWorldCommit,
  encodeWorldBackup,
  type TerrainPersistenceCodec,
  type WorldCommit,
  type WorldSnapshot,
} from "../world/persistence";
import {
  classifyRawBuildClaim,
  getBuildInventory,
  getBuildPreview,
  planBuild,
  planRemoveBuild,
  planReplant,
  rotateBuildSelection,
  type BuildAccess,
  type BuildProposal,
  type BuildSelection,
} from ".";

const spec: TerrainSpec = { seed: 321, generatorVersion: 1 };
const codec: TerrainPersistenceCodec<TerrainSpec, TerrainMaterial> = {
  decodeSpec: decodeTerrainSpec,
  validateJournal: validateTerrainJournal,
  isChunkKey: (key) => parseChunkKey(key) !== null,
};
type World = WorldSnapshot<TerrainSpec, TerrainMaterial>;
const origin = [0, 1, 0] as const;
const access: BuildAccess<TerrainSpec> = {
  readCell: (cell) => (cell[1] < 0 ? "solid" : "empty"),
  classifyClaim: classifyRawBuildClaim,
};
const wood: BuildSelection = { piece: "wood-block", rotation: 0 };
function initial(woods = 5, stones = 3): World {
  const snapshot = createWorldSnapshot(codec, "build-demo", spec);
  if (!snapshot.ok) throw Error(snapshot.message);
  let mining: MiningWorld = { spec, journal: emptyJournal(), resourceClaims: [] };
  const trees = [];
  for (let index = 0; index < woods; index++) {
    const result = planTreeHarvest(mining, origin, {
      entityId: `tree-${index}`,
      position: origin,
      protected: false,
      removed: false,
    });
    mining = result.world;
    if (!result.objectTombstone) throw Error("No tree harvest");
    trees.push(result.objectTombstone);
  }
  const mined: CellCoord[] = [];
  for (let x = 0; mined.length < stones && x < 100; x++) {
    const cell: CellCoord = [x, -60, 0];
    if (sampleBaseCell(spec, cell) === TerrainMaterial.Stone) mined.push(cell);
  }
  const readyRevisions = Object.fromEntries(
    mined.map((cell) => [chunkKey(splitCell(cell).chunk), 0]),
  );
  const result = removeCells(mining, { readyRevisions }, mined);
  return {
    ...snapshot.value,
    header: { ...snapshot.value.header, terrainRevision: result.world.journal.revision },
    terrain: result.world.journal,
    objects: trees,
    resourceClaims: result.world.resourceClaims,
  };
}
function applyCommit(world: World, commit: WorldCommit<TerrainMaterial>): World | null {
  const decoded = decodeWorldCommit(codec, world.header, commit);
  if (!decoded.ok) return null;
  const objects = new Map(world.objects.map((object) => [object.entityId, object]));
  for (const { entityId, value } of decoded.value.objects) {
    if (value) objects.set(entityId, value);
    else objects.delete(entityId);
  }
  if (commit.chunks.length || commit.resourceClaims.length)
    throw Error("Construction must not change claims or terrain");
  return {
    ...world,
    header: { ...world.header, revision: world.header.revision + 1 },
    objects: [...objects.values()],
  };
}
function apply(world: World, proposal: BuildProposal<TerrainMaterial>): World {
  if (!proposal.ok) throw Error(proposal.reason);
  const next = applyCommit(world, proposal.commit);
  if (!next) throw Error("Invalid commit");
  return next;
}

describe("construction proposals and durable resource reservations", () => {
  it("counts actual mining wood/stone grants; atomically reserves placement costs and rejects stale duplicate spends", () => {
    const world = initial(1, 1);
    expect(getBuildInventory(world, access)?.available).toEqual({ wood: 1, stone: 1 });
    const first = planBuild(world, access, origin, [0, 0, 0], wood);
    const stale = planBuild(world, access, origin, [1, 0, 0], wood);
    const built = apply(world, first);
    expect(getBuildInventory(built, access)?.available).toEqual({ wood: 0, stone: 1 });
    expect(built.resourceClaims).toEqual(world.resourceClaims);
    expect(built.terrain).toBe(world.terrain);
    if (!stale.ok) throw Error("Expected stale proposal");
    expect(applyCommit(built, stale.commit)).toBeNull();
    expect(planBuild(built, access, origin, [1, 0, 0], wood)).toEqual({
      ok: false,
      reason: "insufficient-resources",
    });
    expect(world.objects).toHaveLength(1);
  });
  it("rejects collision, out-of-reach, unready chunks and insufficient support without writes", () => {
    const world = initial();
    expect(getBuildPreview(world, access, origin, [20, 0, 0], wood).status).toBe("out-of-reach");
    expect(getBuildPreview(world, access, origin, [0, 1, 0], wood).status).toBe("unsupported");
    expect(
      getBuildPreview(world, { ...access, readCell: () => "unready" }, origin, [0, 0, 0], wood)
        .status,
    ).toBe("waiting-chunks");
    expect(
      getBuildPreview(world, { ...access, readCell: () => "blocked" }, origin, [0, 0, 0], wood)
        .status,
    ).toBe("occupied");
    const built = apply(world, planBuild(world, access, origin, [0, 0, 0], wood));
    expect(getBuildPreview(built, access, origin, [0, 0, 0], wood).status).toBe("occupied");
    const upper = apply(built, planBuild(built, access, origin, [0, 1, 0], wood));
    expect(planRemoveBuild(upper, access, origin, "construction.v1:0:0:0")).toEqual({
      ok: false,
      reason: "supports-other-piece",
    });
  });
  it("creates a rotated shelter as one bounded atomic placement; reload/refund keeps original grant ledger", () => {
    const world = initial();
    const selection = rotateBuildSelection({ piece: "shelter", rotation: 0 });
    const preview = getBuildPreview(world, access, origin, [-1, 0, -1], selection);
    expect(preview.size).toEqual([2, 2, 3]);
    const placed = planBuild(world, access, origin, [-1, 0, -1], selection);
    const built = apply(world, placed);
    const object = built.objects.find((object) => object.entityId === "construction.v1:-1:0:-1");
    expect(object).toMatchObject({
      kind: "placed",
      placement: {
        assetId: "building.toy-shelter-v1",
        position: [0, 0, 0.5],
        yaw: Math.PI / 2,
        scale: [1, 1, 1],
      },
    });
    expect(getBuildInventory(built, access)?.available).toEqual({ wood: 1, stone: 1 });
    const backup = encodeWorldBackup(codec, built);
    if (!backup.ok) throw Error(backup.message);
    const restored = decodeWorldBackup(codec, backup.value);
    if (!restored.ok) throw Error(restored.message);
    expect(getBuildInventory(restored.value, access)).toEqual(getBuildInventory(built, access));
    const removed = apply(
      restored.value,
      planRemoveBuild(restored.value, access, origin, "construction.v1:-1:0:-1"),
    );
    expect(getBuildInventory(removed, access)?.available).toEqual({ wood: 5, stone: 3 });
    expect(removed.resourceClaims).toEqual(world.resourceClaims);
    expect(planRemoveBuild(removed, access, origin, "construction.v1:-1:0:-1")).toEqual({
      ok: false,
      reason: "not-found",
    });
    expect(planBuild(removed, access, origin, [-1, 0, -1], selection).ok).toBe(true);
  });
  it("protects the entire structure footprint, not only its anchor; flower stand cannot support a stacked block", () => {
    const world = initial();
    const flower = { piece: "flower-stand", rotation: 0 } as const;
    expect(
      getBuildPreview(
        world,
        { ...access, readCell: (cell) => (cell[0] === 1 ? "blocked" : access.readCell(cell)) },
        origin,
        [0, 0, 0],
        flower,
      ).status,
    ).toBe("occupied");
    const built = apply(world, planBuild(world, access, origin, [0, 0, 0], flower));
    expect(getBuildPreview(built, access, origin, [1, 0, 0], wood).status).toBe("occupied");
    expect(getBuildPreview(built, access, origin, [0, 1, 0], wood).status).toBe("unsupported");
  });
  it("replants an original harvested tree without issuing a new grant, rejects duplicate or blocked replant", () => {
    const world = initial(1, 0);
    const tree = {
      entityId: "tree-0",
      anchor: [0, 0, 0] as const,
      occupiedCells: [[0, 0, 0] as const, [0, 1, 0] as const],
      protected: false,
    };
    expect(planReplant(world, { ...access, readCell: () => "blocked" }, origin, tree)).toEqual({
      ok: false,
      reason: "occupied",
    });
    const built = apply(world, planBuild(world, access, origin, [0, 0, 0], wood));
    expect(planReplant(built, access, origin, tree)).toEqual({ ok: false, reason: "occupied" });
    const restored = apply(world, planReplant(world, access, origin, tree));
    expect(restored.objects).toEqual([]);
    expect(restored.resourceClaims).toEqual(world.resourceClaims);
    expect(planReplant(restored, access, origin, tree)).toEqual({ ok: false, reason: "not-found" });
    const harvest = planTreeHarvest(
      { spec, journal: emptyJournal(), resourceClaims: restored.resourceClaims },
      origin,
      { entityId: "tree-0", position: origin, protected: false, removed: false },
    );
    expect(harvest.grants).toEqual([]);
    expect(harvest.world.resourceClaims).toEqual(restored.resourceClaims);
  });
  it("fails closed on forged construction asset poses, out-of-budget or duplicate claims and overlapping placements", () => {
    const world = initial(1, 1);
    const built = apply(world, planBuild(world, access, origin, [0, 0, 0], wood));
    expect(
      getBuildInventory(
        { ...world, resourceClaims: [...world.resourceClaims, ...world.resourceClaims] },
        access,
      ),
    ).toBeNull();
    expect(getBuildInventory({ ...built, resourceClaims: [] }, access)).toBeNull();
    const item = built.objects.find((object) => object.kind === "placed");
    if (!item || item.kind !== "placed") throw Error("Missing placement");
    expect(
      getBuildInventory({ ...world, objects: [{ ...item, entityId: "unreserved" }] }, access),
    ).toBeNull();
    expect(
      getBuildInventory(
        { ...world, objects: [{ ...item, placement: { ...item.placement, scale: [2, 1, 1] } }] },
        access,
      ),
    ).toBeNull();
    expect(classifyRawBuildClaim(spec, terrainCellId(spec, [0, 100, 0]))).toBeNull();
    expect(classifyRawBuildClaim(spec, "voxel.v1.999.0,-60,0")).toBeNull();
    expect(classifyRawBuildClaim(spec, "tree.")).toBeNull();
    expect(
      getBuildInventory(
        { ...world, objects: [{ entityId: "construction.v2:0:0:0", kind: "removed" }] },
        access,
      ),
    ).toBeNull();
  });
  it("uses injected version-aware claim and occupancy data, never samples an alternate site base implicitly", () => {
    const world = { ...initial(0, 0), resourceClaims: ["site.stone"] };
    const siteAccess: BuildAccess<TerrainSpec> = {
      ...access,
      classifyClaim: (_, id) => (id === "site.stone" ? "stone" : null),
    };
    expect(getBuildInventory(world, access)?.available.stone).toBe(0);
    expect(
      getBuildPreview(world, siteAccess, origin, [0, 0, 0], { piece: "stone-block", rotation: 0 })
        .status,
    ).toBe("ready");
  });
});

it("places and persists garden bench and fence using existing wood claims and occupancy rules", () => {
  const world = initial(5, 0);
  const bench = { piece: "garden-bench", rotation: 0 } as const;
  const fence = { piece: "fence", rotation: 1 } as const;
  const placed = apply(world, planBuild(world, access, origin, [0, 0, 0], bench));
  expect(getBuildInventory(placed, access)?.available).toEqual({ wood: 2, stone: 0 });
  expect(getBuildPreview(placed, access, origin, [0, 1, 0], wood).status).toBe("unsupported");
  expect(getBuildPreview(placed, access, origin, [1, 0, 0], fence).status).toBe("occupied");
  const fenced = apply(placed, planBuild(placed, access, origin, [2, 0, 0], fence));
  expect(getBuildInventory(fenced, access)?.available).toEqual({ wood: 0, stone: 0 });
  const backup = encodeWorldBackup(codec, fenced);
  if (!backup.ok) throw Error(backup.message);
  const restored = decodeWorldBackup(codec, backup.value);
  if (!restored.ok) throw Error(restored.message);
  expect(getBuildInventory(restored.value, access)).toEqual(getBuildInventory(fenced, access));
});
