import { describe, expect, it } from "vitest";
import {
  createNewComposedTerrain,
  bindTerrainHeader,
  sameTerrainIdentity,
} from "./terrainAuthority";
import { createWorldSnapshot } from "./persistence";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import {
  scenicRailway,
  railwayPose,
  railwayLength,
  trainDistance,
  TRAIN_OFFSETS,
  RAIL_SPANS,
  railwayClock,
} from "./scenicRailway";
import { boundsOverlap, roadBounds } from "./spatial";
describe("scenic mountain railway", () => {
  for (const seed of [12345, 20894, 42, 1, 77]) {
    it(`finds plausible grounded approaches, avoids reserved routes and retains train on track (seed ${seed})`, () => {
      const bound = createNewComposedTerrain(seed, mountainStarterSiteTemplates),
        plan = bound.plan!;
      const railway = scenicRailway(plan, bound.authority.surfaceHeight);
      expect(railway).not.toBeNull();
      if (!railway) throw Error("No suitable scenic railway");
      expect(railway.points).toHaveLength(RAIL_SPANS + 1);
      expect(railway.points[0]).toEqual(railway.points[railway.points.length - 1]);
      expect(railway.stations).toHaveLength(2);
      expect(railway.stations[0].name).not.toEqual(railway.stations[1].name);
      expect(railway.lake.cells.length).toBeGreaterThan(24);
      expect(railway.lake.spruces.length).toBeGreaterThan(2);
      expect(
        railway.lake.cells.some((c) =>
          railway.points.some((p) => Math.floor(p.x) === c.x && Math.floor(p.z) === c.z),
        ),
      ).toBe(true);
      expect(
        railway.lake.spruces.every(
          (tree) => tree.position.y + tree.scale * 4.3 < railway.points[0].y,
        ),
      ).toBe(true);
      expect(railway.viaductSegments.length).toBeGreaterThan(6);
      expect(railway.points[0].y - railway.lake.center.y).toBeGreaterThanOrEqual(5.3 - 1e-8);
      expect(railway.lake.cells.every((c) => c.ground < railway.lake.center.y)).toBe(true);
      for (const tree of railway.lake.spruces) {
        expect(
          railway.lake.cells.some(
            (c) => c.x === Math.floor(tree.position.x) && c.z === Math.floor(tree.position.z),
          ),
        ).toBe(false);
      }
      expect(
        plan.sites.flatMap((s) => s.footprints).some((b) => boundsOverlap(b, railway.bounds)),
      ).toBe(false);
      expect(
        plan.roads.edges.some((e) =>
          boundsOverlap(roadBounds(e.start, e.end, e.halfWidth), railway.bounds),
        ),
      ).toBe(false);
      expect(railway.points.every((p) => p.y > p.ground)).toBe(true);
      const length = railwayLength(railway);
      expect(trainDistance(railway, 0)).toBe(trainDistance(railway, 4));
      let last = trainDistance(railway, 0);
      let secondStopFrames = 0;
      for (let t = 0.1; t < 160; t += 0.1) {
        const d = trainDistance(railway, t);
        if (Math.abs((((d % length) + length) % length) - railway.stations[1].distance) < 1e-6)
          secondStopFrames++;
        expect(d).toBeGreaterThanOrEqual(last - 1e-8);
        expect(d - last).toBeLessThanOrEqual(0.401);
        for (const offset of TRAIN_OFFSETS) {
          expect(Number.isFinite(railwayPose(railway, d - offset).yaw)).toBe(true);
          const p = railwayPose(railway, d - offset),
            q = railwayPose(railway, d - offset + length);
          expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)).toBeLessThan(1e-7);
        }
        last = d;
      }
      expect(last).toBeGreaterThan(length);
      expect(secondStopFrames).toBeGreaterThan(40);
    });
  }
});

it("keeps animation time stable while paused and caps resumed frame jumps", () => {
  expect(railwayClock(5, 0.5, true)).toBe(5);
  expect(railwayClock(5, 10, false)).toBeCloseTo(5.12);
  expect(railwayClock(5, -1, false)).toBe(5);
});

it("never participates in durable terrain identity and reopens the exact saved landscape", () => {
  const bound = createNewComposedTerrain(20894, mountainStarterSiteTemplates),
    plan = bound.plan!;
  const snapshot = createWorldSnapshot(
    bound.authority.codec,
    "railway-regression",
    bound.authority.identity,
    plan.savedSites,
  );
  if (!snapshot.ok) throw Error(snapshot.message);
  const oldIdentity = JSON.stringify(bound.authority.identity);
  const railway = scenicRailway(plan, bound.authority.surfaceHeight)!;
  const rebound = bindTerrainHeader(snapshot.value.header, mountainStarterSiteTemplates);
  expect(sameTerrainIdentity(rebound.authority.identity, bound.authority.identity)).toBe(true);
  expect(JSON.stringify(bound.authority.identity)).toBe(oldIdentity);
  expect(scenicRailway(rebound.plan!, rebound.authority.surfaceHeight)).toEqual(railway);
});
