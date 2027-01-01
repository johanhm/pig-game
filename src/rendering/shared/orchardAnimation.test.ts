import { orchardPickFrame, orchardPickTiming, ORCHARD_PICK_SECONDS } from "./orchardAnimation";
import { orchardApproachZ, orchardPickingHeight } from "../../domain/activities/orchard";
import { orchardPickMode } from "../../domain/activities/orchardPicking";
it("climbs taller ladder, reaches a real ripe branch, plucks, carries and returns to the exact safe approach", () => {
  const time = orchardPickTiming("high"),
    start = orchardPickFrame(0),
    climb = orchardPickFrame(time.climbEnd / 2),
    reach = orchardPickFrame(time.pluckAt - 0.05),
    pluck = orchardPickFrame(time.pluckAt),
    end = orchardPickFrame(ORCHARD_PICK_SECONDS);
  expect(start.localZ).toBe(orchardApproachZ);
  expect(start.footY).toBe(0);
  expect(start.removed).toBe(false);
  expect(climb.footY).toBeGreaterThan(0);
  expect(climb.footY).toBeLessThan(orchardPickingHeight);
  expect(reach.footY).toBe(orchardPickingHeight);
  expect(reach.reach).toBeGreaterThan(0.8);
  expect(reach.removed).toBe(false);
  expect(pluck.held).toBe(true);
  expect(pluck.removed).toBe(true);
  expect(pluck.done).toBe(false);
  expect(end.localZ).toBeCloseTo(orchardApproachZ);
  expect(end.footY).toBe(0);
  expect(end.held).toBe(false);
  expect(end.done).toBe(true);
  expect(orchardPickFrame(NaN)).toEqual(start);
});
it("Jennie stays on ground unless explicitly asking Johan to climb; helper thanks occurs only after ground return", () => {
  expect(orchardPickMode("jennie")).toBe("low");
  expect(orchardPickMode("johan")).toBe("high");
  expect(orchardPickMode("jennie", true)).toBe("johan-help");
  expect(orchardPickMode("johan", true)).toBe("high");
  const low = orchardPickTiming("low");
  for (let t = 0; t <= low.duration; t += 0.1) {
    const f = orchardPickFrame(t, "low");
    expect(f.footY).toBe(0);
    expect(f.climb).toBe(0);
  }
  expect(orchardPickFrame(low.pluckAt, "low").held).toBe(true);
  expect(orchardPickFrame(low.duration, "low").done).toBe(true);
  const help = orchardPickTiming("johan-help");
  const thank = orchardPickFrame(help.returnEnd + 0.6, "johan-help");
  expect(thank.footY).toBe(0);
  expect(thank.thanks).toBeCloseTo(1);
  expect(thank.done).toBe(false);
  expect(orchardPickFrame(help.duration, "johan-help").done).toBe(true);
});
