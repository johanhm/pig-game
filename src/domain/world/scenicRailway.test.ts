import { describe, expect, it } from "vitest";
import { createNewComposedTerrain } from "./terrainAuthority";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import {
  scenicRailway,
  railwayPose,
  railwayLength,
  trainDistance,
  TRAIN_OFFSETS,
  TRAIN_END_MARGIN,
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
      for (let t = 0; t < 100; t += 0.1) {
        const d = trainDistance(railway, t);
        expect(d <= length - TRAIN_END_MARGIN + 1e-8).toBe(true);
        expect(d - TRAIN_OFFSETS[3] >= TRAIN_END_MARGIN - 1e-8).toBe(true);
        expect(Number.isFinite(railwayPose(railway, d).yaw)).toBe(true);
      }
    });
  }
});

it("keeps animation time stable while paused and caps resumed frame jumps", () => {
  expect(railwayClock(5, 0.5, true)).toBe(5);
  expect(railwayClock(5, 10, false)).toBeCloseTo(5.12);
  expect(railwayClock(5, -1, false)).toBe(5);
});
