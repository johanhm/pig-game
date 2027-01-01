import { expect, test } from "vitest";
import {
  nearbyTrafficRoads,
  trafficClock,
  trafficPassBy,
  trafficPose,
  trafficRoads,
  TRAFFIC_CAP,
  TRAFFIC_LANE_OFFSET,
} from "./roadTraffic";
import type { NavigationNode } from "../../domain/model";

const nodes: NavigationNode[] = [
  { id: "a", position: { x: 0, y: 0, z: 0 }, links: ["b"] },
  { id: "b", position: { x: 26, y: 0, z: 0 }, links: ["a"] },
];
const cells = Array.from({ length: 26 * 4 }, (_, i) => ({
  x: Math.floor(i / 4),
  z: (i % 4) - 2,
  y: 0,
}));
test("only complete existing wide roads permit bounded, opposite-direction ambient traffic", () => {
  const { roads } = trafficRoads(nodes, cells);
  expect(roads).toHaveLength(1);
  expect(
    trafficRoads(
      nodes,
      cells.filter((c) => c.x !== 12),
    ).roads,
  ).toHaveLength(0);
  const road = roads[0];
  const a = trafficPose(road, 0, 0),
    b = trafficPose(road, 0, 1);
  expect(a).toEqual(trafficPose(road, 0, 0));
  expect(Math.abs(a.z + b.z)).toBeLessThan(1e-8);
  expect(Math.cos(a.yaw - b.yaw)).toBeCloseTo(-1);
  for (let t = 0; t < 20; t += 0.1) {
    const p = trafficPose(road, t, 0);
    expect(p.x).toBeGreaterThan(1);
    expect(p.x).toBeLessThan(25);
    expect(Math.abs(p.z)).toBeLessThanOrEqual(TRAFFIC_LANE_OFFSET + 1e-8);
  }
  expect(
    nearbyTrafficRoads(
      Array.from({ length: 20 }, (_, i) => ({ ...road, id: String(i) })),
      { x: 10, y: 0, z: 0 },
    ),
  ).toHaveLength(TRAFFIC_CAP / 2);
  expect(nearbyTrafficRoads(roads, { x: 200, y: 0, z: 0 })).toEqual([]);
});
test("pausing freezes road progress and suppresses repeat sound until a new approaching crossing", () => {
  expect(trafficClock(8, 0.08, true)).toBe(8);
  expect(trafficClock(8, 0.08, false)).toBe(8.08);
  expect(trafficPassBy(11, 10, 0, false)).toBe(true);
  expect(trafficPassBy(11, 10, 0, true)).toBe(false);
  expect(trafficPassBy(11, 10, 1, false)).toBe(false);
  expect(trafficPassBy(9, 8, 0, false)).toBe(false);
  expect(trafficPassBy(8, 11, 0, false)).toBe(false);
});

test("the actual starter seed has marked traffic roads without modifying world data", async () => {
  const { createNewComposedTerrain } = await import("../../domain/world/terrainAuthority");
  const { mountainStarterSiteTemplates } =
    await import("../../content/world/mountainSiteTemplates");
  const { resolvePlannedInitialPose } = await import("../../application/plannedOpenWorldView");
  const { selectGameView } = await import("../../application/gameView");
  const { gameReducer, defaultGameState } = await import("../../application/progression");
  const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates);
  const spawn = resolvePlannedInitialPose(bound.plan!);
  const state = {
    ...gameReducer(defaultGameState, { type: "startGame", characterId: "johan" }),
    worldPosition: spawn.position,
  };
  const before = JSON.stringify(state);
  const view = selectGameView(state, bound).worldView!;
  const plan = trafficRoads(view.roadNavigationNodes, view.plannedTerrain!.roadCells);
  expect(nearbyTrafficRoads(plan.roads, spawn.position).length).toBeGreaterThan(0);
  expect(JSON.stringify(state)).toBe(before);
}, 15000);
