import { useGameTerrain } from "./useGameTerrain";
import type { DrillInput } from "../domain/mining";
import { farmhouseObstacleId } from "../domain/world/farmhouse";
import { createMapCheckpoint, worldMapKey } from "../domain/world/mapDiscovery";
import { act, renderHook } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { TerrainWorldSession, type TerrainSessionPort } from "../application/terrainWorldSession";
import { createPlannedGameRules } from "../application/plannedProgression";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { createNewComposedTerrain, type TerrainIdentity } from "../domain/world/terrainAuthority";
import {
  createWorldSnapshot,
  decodeWorldCommit,
  type WorldSnapshot,
} from "../domain/world/persistence";
import { bootstrapFailure } from "../domain/world/bootstrap";
import { TerrainMaterial, chunkKey } from "../domain/terrain";
import type { BootstrappedWorld } from "../application/proceduralBootstrap";
import type { GeneratedMiningLayout } from "../application/plannedWorldFacilities";
import type { ProceduralWorldRuntime } from "./proceduralWorldRuntime";
import { chooseMiningLane } from "../test/miningLane";
import { useMiningWorld, type MiningWorldOptions } from "./useMiningWorld";

const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates);
const made = createWorldSnapshot(
  bound.authority.codec,
  "runtime-test",
  bound.authority.identity,
  bound.plan?.savedSites ?? [],
);
if (!made.ok || !bound.plan) throw Error("Missing actual test world");
const world: BootstrappedWorld = { ...bound, snapshot: made.value };
const rules = createPlannedGameRules(bound.plan),
  lane = chooseMiningLane(world);
const { center, heading, standoff } = lane.facility;
const point = ([x, y, z]: readonly [number, number, number]) => ({ x, y, z });
const layout: GeneratedMiningLayout = {
  drill: {
    id: "hub.mining-drill-dock",
    interactionId: "activity.mining.board",
    nodeId: "hub.mining-board",
    ground: point([center[0], standoff[1], center[2]]),
    standoff: point(standoff),
    center,
    heading,
    yaw: 0,
    bounds: { minX: center[0] - 5, maxX: center[0] + 5, minZ: center[2] - 5, maxZ: center[2] + 5 },
  },
  construction: {
    id: "hub.construction-yard",
    interactionId: "activity.construction.open",
    nodeId: "hub.construction-board",
    position: point(lane.buildTarget),
    standoff: point(standoff),
    bounds: {
      minX: lane.buildTarget[0] - 2,
      maxX: lane.buildTarget[0] + 2,
      minZ: lane.buildTarget[2] - 2,
      maxZ: lane.buildTarget[2] + 2,
    },
  },
  walkway: [],
};

async function setup() {
  let snapshot: WorldSnapshot<TerrainIdentity, TerrainMaterial> = world.snapshot;
  const port: TerrainSessionPort = {
    async loadWorld() {
      return { ok: true, value: snapshot };
    },
    async loadChunkDeltas(_worldId, keys) {
      return {
        ok: true,
        value: {
          header: snapshot.header,
          terrain: {
            revision: snapshot.terrain.revision,
            chunks: Object.fromEntries(
              Object.entries(snapshot.terrain.chunks).filter(([id]) => keys.includes(id)),
            ),
          },
        },
      };
    },
    async commitWorld(commit) {
      const validated = decodeWorldCommit(bound.authority.codec, snapshot.header, commit);
      if (!validated.ok) return bootstrapFailure("conflict", validated.message);
      const chunks = { ...snapshot.terrain.chunks };
      for (const row of commit.chunks) {
        if (row.value === null) delete chunks[row.chunkKey];
        else chunks[row.chunkKey] = row.value;
      }
      snapshot = {
        ...snapshot,
        header: {
          ...snapshot.header,
          revision: snapshot.header.revision + 1,
          terrainRevision: commit.terrainRevision,
        },
        terrain: { revision: commit.terrainRevision, chunks },
        resourceClaims: [...snapshot.resourceClaims, ...commit.resourceClaims].sort(),
      };
      return { ok: true, value: snapshot.header };
    },
  };
  const session = new TerrainWorldSession(world, port);
  const keys: string[] = [];
  const [x, y, z] = center.map((n) => Math.floor(n / 16));
  for (let dx = -1; dx <= 1; dx++)
    for (let dy = -1; dy <= 1; dy++)
      for (let dz = -1; dz <= 1; dz++) keys.push(chunkKey([x + dx, y + dy, z + dz]));
  await session.loadWindow(keys);
  const runtime: ProceduralWorldRuntime = {
    world,
    link: {
      schemaVersion: 1,
      worldId: snapshot.header.worldId,
      identity: bound.authority.identity,
    },
    rules,
    state: rules.defaultGameState,
    terrainSession: session,
    mapCheckpoint: createMapCheckpoint(
      worldMapKey(snapshot.header.worldId, bound.authority.identity),
    ),
    close() {},
  };
  const ready = () =>
    Object.fromEntries(keys.map((id) => [id, session.view.header.terrainRevision]));
  let free = true;
  const onExitFeet = vi.fn(),
    onSessionChange = vi.fn(),
    onControlOwner = vi.fn();
  const options: MiningWorldOptions = {
    runtime,
    layout,
    worldView: null,
    assets: [],
    protectedCellIds: new Set(),
    canAcquire: () => free,
    onExitFeet,
    onSessionChange,
    onControlOwner,
  };
  return {
    options,
    session,
    ready,
    onExitFeet,
    onSessionChange,
    onControlOwner,
    setFree: (v: boolean) => {
      free = v;
    },
  };
}
const drive = { direction: [0, 0, 1] as const, throttle: 1 as const, dig: false };

it("leases one actual mode synchronously, pauses modal drive and returns a safe walking pose", async () => {
  const f = await setup();
  const h = renderHook((opts: MiningWorldOptions) => useMiningWorld(opts), {
    initialProps: f.options,
  });
  const send = async (input: typeof drive | null = null) => {
    await act(async () =>
      h.result.current.port?.onFrame({ dt: 0.1, feet: standoff, readyRevisions: f.ready(), input }),
    );
  };
  await send();
  const dockCell = center.map(Math.floor) as [number, number, number];
  expect(h.result.current.port?.walkBlockedCell(dockCell)).toBe(true);
  expect(h.result.current.port?.walkBlockedCell(dockCell, layout.drill.id)).toBe(false);
  f.setFree(false);
  act(() => h.result.current.board());
  expect(h.result.current.mode).toBe("none");
  f.setFree(true);
  const beforeRender = h.result.current;
  act(() => {
    beforeRender.board();
    expect(beforeRender.ownsInput()).toBe(true);
  });
  expect(h.result.current.mode).toBe("drill");
  expect(h.result.current.view?.drill.occupied).toBe(true);
  expect(h.result.current.port?.walkBlockedCell(dockCell)).toBe(false);
  // Generated selectors may reconstruct identical facility objects per pose.
  h.rerender({
    ...f.options,
    layout: { ...layout, drill: { ...layout.drill }, construction: { ...layout.construction } },
  });
  expect(h.result.current.mode).toBe("drill");
  expect(h.result.current.view?.drill.occupied).toBe(true);
  act(() => h.result.current.openScanner());
  expect(h.result.current.mode).toBe("scanner");
  expect(h.result.current.overlay).not.toBeNull();
  const initial = h.result.current.view?.drill.position;
  await send(drive);
  await send(drive);
  expect(h.result.current.view?.drill.position).toEqual(initial);
  act(() => h.result.current.closeModal());
  expect(h.result.current.mode).toBe("drill");
  await send(drive);
  await send(drive);
  expect(h.result.current.view?.drill.position[2]).toBeGreaterThan(center[2]);
  expect(f.onSessionChange).not.toHaveBeenCalled();
  act(() => h.result.current.requestRecall());
  expect(h.result.current.port?.focusOverride).toEqual(center);
  await send();
  await send();
  expect(h.result.current.view?.drill.position).toEqual(center);
  const leaseBeforeExit = h.result.current;
  act(() => {
    leaseBeforeExit.exit();
    expect(leaseBeforeExit.ownsInput()).toBe(false);
  });
  expect(h.result.current.mode).toBe("none");
  expect(f.onExitFeet).toHaveBeenCalledWith(standoff);
  expect(f.onControlOwner.mock.calls.flat()).toEqual(["drill", "scanner", "drill", "none"]);
});
it("build aim acquires world clicks before modal; terrain hand edits use the same session and refresh once", async () => {
  const f = await setup(),
    h = renderHook(() => useMiningWorld(f.options));
  await act(async () =>
    h.result.current.port?.onFrame({
      dt: 0.1,
      feet: [standoff[0] + 20, standoff[1], standoff[2]],
      readyRevisions: f.ready(),
      input: null,
    }),
  );
  // Actual player walks inside an unchanged logical-ready window; preview
  // must use the newest frame, not the former distant feet.
  await act(async () =>
    h.result.current.port?.onFrame({
      dt: 0.1,
      feet: standoff,
      readyRevisions: f.ready(),
      input: null,
    }),
  );
  act(() => h.result.current.startBuildAim());
  expect(h.result.current.mode).toBe("build-aim");
  const actual = h.result.current;
  act(() =>
    expect(
      actual.port?.onTerrainTarget({
        origin: standoff,
        cell: lane.buildTarget,
        readyRevisions: f.ready(),
      }),
    ).toBe(true),
  );
  expect(h.result.current.mode).toBe("build");
  expect(h.result.current.port?.preview?.status).toBe("insufficient-resources");
  expect(h.result.current.overlay).not.toBeNull();
  expect(
    h.result.current.onDig(
      [standoff[0], standoff[1] + 1, standoff[2]],
      lane.handTarget,
      "shovel",
      f.ready(),
    ),
  ).toBe(false);
  act(() => h.result.current.closeModal());
  expect(h.result.current.ownsInput()).toBe(false);
  await act(async () => {
    expect(
      h.result.current.onDig(
        [standoff[0], standoff[1] + 1, standoff[2]],
        lane.handTarget,
        "shovel",
        f.ready(),
      ),
    ).toBe(true);
  });
  expect(f.session.view.header.terrainRevision).toBe(1);
  expect(f.session.view.resourceClaims).toHaveLength(1);
  expect(f.onSessionChange).toHaveBeenCalledTimes(1);
  // A hand tool begins inside the player's body but must never dig its own support.
  await act(async () =>
    h.result.current.port?.onFrame({
      dt: 0.1,
      feet: standoff,
      readyRevisions: f.ready(),
      input: null,
    }),
  );
  const support = [
    Math.floor(standoff[0]),
    Math.floor(standoff[1]) - 1,
    Math.floor(standoff[2]),
  ] as const;
  await act(async () => {
    expect(
      h.result.current.onDig(
        [standoff[0], standoff[1] + 1, standoff[2]],
        support,
        "shovel",
        f.ready(),
      ),
    ).toBe(true);
  });
  expect(f.session.view.header.terrainRevision).toBe(1);
  expect(f.onSessionChange).toHaveBeenCalledTimes(1);
});
it("rejects old floating facility instead of pretending corrected canonical dock metadata", async () => {
  const f = await setup(),
    wrong = {
      ...layout,
      drill: { ...layout.drill, center: [center[0], standoff[1] + 3, center[2]] as const },
    };
  const h = renderHook(() => useMiningWorld({ ...f.options, layout: wrong }));
  expect(h.result.current.port).toBeNull();
  expect(h.result.current.ownsInput()).toBe(false);
});

it("releases stale synchronous input lease on world identity teardown", async () => {
  const f = await setup();
  const h = renderHook((opts: MiningWorldOptions) => useMiningWorld(opts), {
    initialProps: f.options,
  });
  await act(async () =>
    h.result.current.port?.onFrame({
      dt: 0.1,
      feet: standoff,
      readyRevisions: f.ready(),
      input: null,
    }),
  );
  act(() => h.result.current.board());
  const old = h.result.current;
  expect(old.ownsInput()).toBe(true);
  h.rerender({ ...f.options, runtime: null });
  expect(old.ownsInput()).toBe(false);
  expect(h.result.current.port).toBeNull();
  expect(f.onControlOwner.mock.calls.flat()).toEqual(["drill", "none"]);
});

it("exposes the hand obstacle projection without including the player's own body", async () => {
  const f = await setup(),
    h = renderHook(() => useMiningWorld(f.options));
  const cell = lane.handTarget;
  const volume = {
    entityId: "moving-animal",
    kind: "actor" as const,
    min: [...cell] as [number, number, number],
    max: cell.map((n) => n + 1) as [number, number, number],
  };
  await act(async () =>
    h.result.current.port?.onFrame({
      dt: 0.1,
      feet: standoff,
      readyRevisions: f.ready(),
      input: null,
      dynamicObstacles: [volume],
    }),
  );
  expect(h.result.current.port?.handTargetAccess(f.ready())?.blockedCell(cell)).toBe(true);
  await act(async () =>
    h.result.current.port?.onFrame({
      dt: 0.1,
      feet: standoff,
      readyRevisions: f.ready(),
      input: null,
      dynamicObstacles: [{ ...volume, entityId: "player" }],
    }),
  );
  expect(h.result.current.port?.handTargetAccess(f.ready())?.blockedCell(cell)).toBe(false);
});

// The whole farmhouse must protect against construction, while its precise
// wall/furniture colliders (not a solid voxel bounding box) own walking.
it("preserves house construction protection without blocking precise walking inside its envelope", async () => {
  const f = await setup(),
    h = renderHook(() => useMiningWorld(f.options));
  const cell = lane.handTarget;
  const envelope = {
    entityId: farmhouseObstacleId,
    kind: "world" as const,
    min: [...cell] as [number, number, number],
    max: cell.map((n) => n + 1) as [number, number, number],
  };
  const send = async (anotherObstacle = false) =>
    act(async () =>
      h.result.current.port?.onFrame({
        dt: 0.1,
        feet: standoff,
        readyRevisions: f.ready(),
        input: null,
        dynamicObstacles: anotherObstacle
          ? [envelope, { ...envelope, entityId: "another-real-wall" }]
          : [envelope],
      }),
    );
  await send();
  expect(h.result.current.port?.walkBlockedCell(cell)).toBe(true);
  expect(h.result.current.port?.handTargetAccess(f.ready())?.blockedCell(cell)).toBe(true);
  expect(h.result.current.port?.walkBlockedCell(cell, farmhouseObstacleId)).toBe(false);
  await send(true);
  expect(h.result.current.port?.walkBlockedCell(cell, farmhouseObstacleId)).toBe(true);
});

it("turns stationary, defers vertical angle until throttle and resets controls on recall", async () => {
  const f = await setup();
  const h = renderHook(() => useMiningWorld(f.options));
  const frame = async (input: DrillInput | null = null) =>
    act(async () =>
      h.result.current.port?.onFrame({
        dt: 0.1,
        feet: standoff,
        readyRevisions: f.ready(),
        input,
      }),
    );
  await frame();
  act(() => h.result.current.board());
  expect(h.result.current.mode).toBe("drill");
  const original = h.result.current.view!.drill;
  const steering = {
    direction: [Math.sin(0.2), 0, Math.cos(0.2)] as const,
    throttle: 0 as const,
    dig: false,
  };
  await frame(steering);
  await frame(steering);
  expect(h.result.current.view?.drill.position).toEqual(original.position);
  expect(h.result.current.view?.drill.heading[0]).toBeCloseTo(Math.sin(0.2));
  act(() => h.result.current.changeAim("down"));
  expect(h.result.current.dig).toBe(true);
  await frame(steering);
  await frame(steering);
  expect(h.result.current.view?.drill.heading[1]).toBe(0);
  expect(f.session.view.header.terrainRevision).toBe(0);
  act(() => h.result.current.requestRecall());
  expect(h.result.current.aim).toBe("horizontal");
  expect(h.result.current.dig).toBe(false);
});

it("resumes a waiting held drive on fresh readiness without a second full frame interval", async () => {
  const f = await setup();
  const h = renderHook(() => useMiningWorld(f.options));
  const send = async (readyRevisions: Readonly<Record<string, number>>, dt = 0.1) =>
    act(async () =>
      h.result.current.port?.onFrame({ dt, feet: standoff, readyRevisions, input: drive }),
    );
  await send(f.ready());
  act(() => h.result.current.board());
  const before = h.result.current.view?.drill.position;
  await send({});
  expect(h.result.current.view?.status).toBe("waiting-chunks");
  expect(h.result.current.view?.drill.position).toEqual(before);
  await send(f.ready(), 0.001);
  expect(h.result.current.view?.status).toBe("moved");
  expect(h.result.current.view?.drill.position).not.toEqual(before);
});

it("never advertises a hand-tool target from an older committed terrain revision", async () => {
  const f = await setup();
  const h = renderHook(() => useGameTerrain(f.options.runtime, () => undefined));
  act(() => h.result.current.setTool("shovel"));
  act(() => h.result.current.port?.onToolTarget(true, 0, "shovel"));
  expect(h.result.current.toolReady).toBe(true);
  expect(h.result.current.toolTargetRevision).toBe(0);
  act(() => h.result.current.invalidateToolTarget());
  expect(h.result.current.toolReady).toBe(false);
  const dug = await f.session.dig(
    [standoff[0], standoff[1] + 1.08, standoff[2]],
    lane.handTarget,
    "shovel",
    f.ready(),
  );
  expect(dug.committed).toBe(true);
  act(() => h.result.current.refreshSession());
  // A delayed renderer frame with old proof cannot re-enable the button
  // between the durable commit and visible/logical occupancy refresh.
  act(() => h.result.current.port?.onToolTarget(true, 0, "shovel"));
  expect(h.result.current.toolReady).toBe(false);
  expect(h.result.current.toolTargetRevision).toBeNull();
  act(() => h.result.current.port?.onToolTarget(true, 1, "shovel"));
  expect(h.result.current.toolReady).toBe(true);
  expect(h.result.current.toolTargetRevision).toBe(1);
  act(() => h.result.current.setTool("pickaxe"));
  expect(h.result.current.toolReady).toBe(false);
  expect(h.result.current.toolTargetRevision).toBeNull();
});
