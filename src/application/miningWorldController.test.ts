import { expect, it, vi } from "vitest";
import { starterSiteTemplates } from "../content/world/siteTemplates";
import { createNewComposedTerrain, type TerrainIdentity } from "../domain/world/terrainAuthority";
import {
  createWorldSnapshot,
  decodeWorldCommit,
  type WorldSnapshot,
} from "../domain/world/persistence";
import { TerrainMaterial, chunkKey, type TerrainJournal } from "../domain/terrain";
import { bootstrapFailure } from "../domain/world/bootstrap";
import type { BootstrappedWorld } from "./proceduralBootstrap";
import { TerrainWorldSession, type TerrainSessionPort } from "./terrainWorldSession";
import { MiningWorldController, type MiningWorldObstacles } from "./miningWorldController";
import { chooseMiningLane } from "../test/miningLane";

type Snapshot = WorldSnapshot<TerrainIdentity, TerrainMaterial>;
const bound = createNewComposedTerrain(12345, starterSiteTemplates);
const created = createWorldSnapshot(
  bound.authority.codec,
  "mining-v4-unit",
  bound.authority.identity,
  bound.plan?.savedSites ?? [],
);
if (!created.ok) throw Error(created.message);
const bootstrap: BootstrappedWorld = { ...bound, snapshot: created.value };
const lane = chooseMiningLane(bootstrap);
function fixture(obstacles: MiningWorldObstacles = {}) {
  let snapshot: Snapshot = bootstrap.snapshot,
    commits = 0,
    loads = 0,
    failReadback = false;
  const port: TerrainSessionPort = {
    async loadWorld() {
      loads++;
      return { ok: true, value: snapshot };
    },
    async loadChunkDeltas(_worldId, keys) {
      if (failReadback) {
        failReadback = false;
        return bootstrapFailure("unavailable", "test readback failure");
      }
      const terrain: TerrainJournal = {
        revision: snapshot.terrain.revision,
        chunks: Object.fromEntries(
          Object.entries(snapshot.terrain.chunks).filter(([id]) => keys.includes(id)),
        ),
      };
      return { ok: true, value: { header: snapshot.header, terrain } };
    },
    async commitWorld(commit) {
      const validated = decodeWorldCommit(bound.authority.codec, snapshot.header, commit);
      if (!validated.ok) return bootstrapFailure("conflict", validated.message);
      commits++;
      const chunks = { ...snapshot.terrain.chunks },
        objects = new Map(snapshot.objects.map((item) => [item.entityId, item]));
      for (const row of commit.chunks) {
        if (row.value === null) delete chunks[row.chunkKey];
        else chunks[row.chunkKey] = row.value;
      }
      for (const row of commit.objects) {
        if (row.value === null) objects.delete(row.entityId);
        else objects.set(row.entityId, row.value);
      }
      snapshot = {
        header: {
          ...snapshot.header,
          revision: snapshot.header.revision + 1,
          terrainRevision: commit.terrainRevision,
        },
        terrain: { revision: commit.terrainRevision, chunks },
        objects: [...objects.values()],
        resourceClaims: [...snapshot.resourceClaims, ...commit.resourceClaims].sort(),
      };
      return { ok: true, value: snapshot.header };
    },
  };
  const session = new TerrainWorldSession(bootstrap, port),
    controller = new MiningWorldController(session, lane.facility, obstacles);
  const keys: string[] = [];
  const [x, y, z] = lane.facility.center.map((n) => Math.floor(n / 16));
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -2; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++) keys.push(chunkKey([x + dx, y + dy, z + dz]));
  const ready = (revision = session.view.header.terrainRevision) =>
    Object.fromEntries(keys.map((id) => [id, revision]));
  return {
    session,
    controller,
    keys,
    ready,
    load: () => session.loadWindow(keys),
    commits: () => commits,
    loads: () => loads,
    snapshot: () => snapshot,
    failReadback: () => {
      failReadback = true;
    },
  };
}
const forward = { direction: [0, 0, 1] as const, throttle: 1 as const, dig: false };
const down = { direction: [0, -1, 0] as const, throttle: 1 as const, dig: true };

it("boards actual composed dock, commits excavation without motion, rejects stale readiness, then moves after correct revision", async () => {
  const f = fixture();
  expect(f.controller.board(lane.facility.standoff, {})).toBe("waiting-chunks");
  await f.load();
  expect(f.controller.board(lane.facility.standoff, f.ready())).toBe("boarded");
  for (let i = 0; i < 28; i++) expect(await f.controller.tick(forward, f.ready())).toBe("moved");
  const above = f.controller.drillState.position,
    oldReady = f.ready();
  expect(await f.controller.tick(down, oldReady)).toBe("excavating");
  expect(f.controller.drillState.position).toEqual(above);
  expect(f.commits()).toBe(1);
  expect(f.snapshot().header.terrainRevision).toBe(1);
  expect(f.snapshot().resourceClaims.length).toBeGreaterThan(0);
  expect(await f.controller.tick(down, oldReady)).toBe("waiting-chunks");
  expect(f.controller.drillState.position).toEqual(above);
  expect(f.commits()).toBe(1);
  const next = await f.controller.tick(down, f.ready());
  expect(["moved", "falling", "excavating"]).toContain(next);
  const claims = f.snapshot().resourceClaims;
  expect(new Set(claims).size).toBe(claims.length);
  const field = f.controller.scan(f.ready());
  expect(field?.radius).toBe(8);
  expect(field?.samples.every((sample) => Math.hypot(...sample.offset) <= 8)).toBe(true);
  expect(f.controller.requestRecall()).toBe("waiting-chunks");
  expect(f.controller.finishRecall({})).toBe("waiting-chunks");
  expect(f.controller.finishRecall(f.ready())).toBe("recalled");
  expect(f.controller.drillState.position).toEqual(lane.facility.center);
  expect(f.controller.exit(f.ready())).toBe("exited");
  expect(f.controller.view.exitFeet).toEqual(lane.facility.standoff);
});
it("recovery releases a stranded drill even during excavation without losing committed claims", async () => {
  const f = fixture();
  await f.load();
  expect(f.controller.board(lane.facility.standoff, f.ready())).toBe("boarded");
  for (let i = 0; i < 28; i++) expect(await f.controller.tick(forward, f.ready())).toBe("moved");
  const mining = f.controller.tick(down, f.ready());
  f.controller.recoverToDock();
  await mining;
  expect(f.controller.drillState.occupied).toBe(false);
  expect(f.controller.drillState.position).toEqual(lane.facility.center);
  expect(f.snapshot().resourceClaims.length).toBeGreaterThan(0);
  expect(f.controller.recallTarget).toBeUndefined();
});
it("fails closed after durable readback failure, reconciles full ledger without duplicate award", async () => {
  const f = fixture();
  await f.load();
  f.failReadback();
  const outcome = await f.controller.dig(
    [lane.facility.standoff[0], lane.facility.standoff[1] + 1, lane.facility.standoff[2]],
    lane.handTarget,
    "shovel",
    f.ready(),
  );
  expect(outcome).toMatchObject({ committed: true, status: "storage-error", grants: [] });
  expect(f.session.view.subset).toBeNull();
  expect(f.session.view.editedColumnsComplete).toBe(false);
  expect(f.session.view.resourceClaims).toEqual([]);
  expect(f.snapshot().resourceClaims).toHaveLength(1);
  expect((await f.load()).ok).toBe(true);
  expect(f.session.view.resourceClaims).toEqual(f.snapshot().resourceClaims);
  expect(f.loads()).toBeGreaterThan(0);
  const repeated = await f.controller.dig(
    [lane.facility.standoff[0], lane.facility.standoff[1] + 1, lane.facility.standoff[2]],
    lane.handTarget,
    "shovel",
    f.ready(),
  );
  expect(repeated.status).toBe("already-removed");
  expect(f.commits()).toBe(1);
});
it("nonterrain collider and protected support cannot be excavated, one full-ledger construction proposal reserves earned wood", async () => {
  let block = false;
  const treeId = "fixture.nordic-tree";
  const treeAnchor = lane.buildTarget;
  const f = fixture({
    blockedCell: (_cell, operation) => block && operation === "drill",
    tree: (id) =>
      id === treeId
        ? {
            entityId: id,
            anchor: treeAnchor,
            occupiedCells: [treeAnchor],
            position: treeAnchor,
            protected: false,
            removed: false,
          }
        : null,
  });
  await f.load();
  expect(f.controller.board(lane.facility.standoff, f.ready())).toBe("boarded");
  block = true;
  const before = f.controller.drillState.position;
  expect(await f.controller.tick(down, f.ready())).toBe("blocked");
  expect(f.controller.drillState.position).toEqual(before);
  expect(f.commits()).toBe(0);
  block = false;
  expect(f.controller.exit(f.ready())).toBe("exited");
  const origin = f.controller.view.exitFeet!;
  expect(await f.controller.harvest(origin, treeId, f.ready())).toBe("removed");
  expect(f.controller.view.inventory?.available.wood).toBe(1);
  expect(await f.controller.harvest(origin, treeId, f.ready())).toBe("already-removed");
  expect(
    f.controller.preview(origin, treeAnchor, { piece: "wood-block", rotation: 0 }, f.ready())
      ?.status,
  ).toBe("ready");
  expect(
    await f.controller.build(origin, treeAnchor, { piece: "wood-block", rotation: 0 }, f.ready()),
  ).toBe("removed");
  expect(f.controller.view.inventory?.available.wood).toBe(0);
  expect(f.snapshot().header.terrainRevision).toBe(0);
  expect(f.snapshot().header.revision).toBe(2);
  expect(f.snapshot().resourceClaims).toEqual([`tree.${treeId}`]);
  const built = f.snapshot().objects.find((item) => item.kind === "placed");
  expect(built).toBeDefined();
  expect(await f.controller.removeBuild(origin, built!.entityId, {})).toBe("waiting-chunks");
  expect(await f.controller.removeBuild(origin, built!.entityId, f.ready())).toBe("removed");
  expect(f.controller.view.inventory?.available.wood).toBe(1);
  expect(await f.controller.replant(origin, treeId, f.ready())).toBe("removed");
  expect(f.snapshot().objects).toEqual([]);
  expect(f.snapshot().resourceClaims).toEqual([`tree.${treeId}`]);
});

it("reuses generated chunks across repeated driving ticks, invalidates on journal changes", async () => {
  const f = fixture();
  await f.load();
  const generate = vi.spyOn(bound.authority, "generateChunk");
  try {
    expect(f.controller.board(lane.facility.standoff, f.ready())).toBe("boarded");
    const initial = generate.mock.calls.length;
    expect(initial).toBeGreaterThan(0);
    for (let i = 0; i < 10; i++) expect(await f.controller.tick(forward, f.ready())).toBe("moved");
    // All the movement fits the same small local voxel window, not 10 complete
    // regenerations of the same terrain.
    expect(generate.mock.calls.length).toBeLessThan(initial + 5);
    for (let i = 10; i < 28; i++) expect(await f.controller.tick(forward, f.ready())).toBe("moved");
    expect(await f.controller.tick(down, f.ready())).toBe("excavating");
    generate.mockClear();
    expect(await f.controller.tick(down, f.ready(0))).toBe("waiting-chunks");
    expect(generate).not.toHaveBeenCalled();
    await f.controller.tick(down, f.ready());
    expect(generate).toHaveBeenCalled();
  } finally {
    generate.mockRestore();
  }
});

it("keeps distant exclusion identity stable across repeated edits in the same column", async () => {
  const f = fixture();
  await f.load();
  const a = lane.handTarget;
  const b = [a[0], a[1], a[2] + (a[2] % 16 === 15 || a[2] % 16 === -1 ? -1 : 1)] as const;
  const dig = (cell: typeof a | typeof b) =>
    f.session.dig([cell[0] + 0.5, cell[1] + 1.5, cell[2] + 0.5], cell, "shovel", f.ready());
  expect((await dig(a)).status).toBe("removed");
  const columns = f.session.view.editedColumns;
  expect(columns.size).toBe(1);
  expect(f.controller.view.inventory).not.toBeNull();
  expect((await dig(b)).status).toBe("removed");
  expect(f.session.view.header.terrainRevision).toBe(2);
  expect(f.session.view.editedColumns).toBe(columns);
  expect(f.session.view.resourceClaims).toHaveLength(2);
  const classify = vi.spyOn(bound.authority, "classifyClaim");
  try {
    expect(f.controller.view.inventory).not.toBeNull();
    expect(classify.mock.calls.map(([id]) => id)).toEqual([bound.authority.claimId(b)]);
  } finally {
    classify.mockRestore();
  }
});

it("preserves drill identity for an accepted supported idle tick", async () => {
  const f = fixture();
  await f.load();
  expect(f.controller.board(lane.facility.standoff, f.ready())).toBe("boarded");
  const parked = f.controller.drillState;
  expect(
    await f.controller.tick({ direction: parked.heading, throttle: 0, dig: false }, f.ready()),
  ).toBe("parked");
  expect(f.controller.drillState).toBe(parked);
  expect(await f.controller.tick({ direction: parked.heading, throttle: 0, dig: false }, {})).toBe(
    "waiting-chunks",
  );
});
