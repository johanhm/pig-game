import { describe, expect, it } from "vitest";
import { planTerrainStream } from "./terrainStreamPlan";
describe("bounded terrain stream plan", () => {
  it("prioritizes nearest chunks across signed coordinates and respects cap", () => {
    const targets = planTerrainStream([-0.5, -0.5, -0.5], new Map(), 10);
    expect(targets[0].coord).toEqual([-1, -1, -1]);
    expect(targets).toHaveLength(10);
    expect(new Set(targets.map((t) => t.key)).size).toBe(10);
    expect(planTerrainStream([0, 0, 0], new Map())).toHaveLength(75);
  });
  it("retains recent chunks and detailed geometry inside hysteresis", () => {
    const before = planTerrainStream([0, 0, 0], new Map());
    const previous = new Map(before.map((t) => [t.key, t.detail]));
    const after = planTerrainStream([16, 0, 0], previous);
    expect(after.find((t) => t.key === "-1,0,0")?.detail).toBe("detailed");
    expect(after.find((t) => t.key === "-2,0,0")?.detail).toBe("merged");
    expect(after.length).toBeLessThanOrEqual(96);
    const distant = planTerrainStream([1600, 0, 0], new Map(after.map((t) => [t.key, t.detail])));
    expect(distant.some((t) => t.key === "0,0,0")).toBe(false);
  });
});
