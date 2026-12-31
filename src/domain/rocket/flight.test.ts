import { describe, expect, it } from "vitest";
import { advanceRocket, boardRocket, rocketExit, type RocketFlight } from "./flight";
const dock = {
  entityId: "rocket.playground",
  position: { x: 4, y: 0, z: 9 },
  exitPosition: { x: 8, y: 0, z: 9 },
};
const start = () => boardRocket(dock, dock.position)!;
function tick(flight: RocketFlight, count: number, horizontal = 0, vertical = 0) {
  let state = flight;
  for (let i = 0; i < count; i++)
    state = advanceRocket(state, { type: "tick", elapsed: 0.1, input: { horizontal, vertical } });
  return state;
}
describe("fictional arcade rocket", () => {
  it("only boards at a finite nearby dock", () => {
    expect(boardRocket(dock, { x: 200, y: 0, z: 9 })).toBeNull();
    expect(boardRocket(dock, { x: NaN, y: 0, z: 9 })).toBeNull();
    expect(start().phase).toBe("aboard");
  });
  it("keeps ascent straight, rejects early exit, and reaches orbit", () => {
    const launch = advanceRocket(start(), { type: "launch" });
    expect(rocketExit(launch)).toBeNull();
    expect(advanceRocket(launch, { type: "return" })).toBe(launch);
    const rising = tick(launch, 10, 1, 1);
    expect(rising.progress).toBeCloseTo(0.25);
    expect(rising.turn).toBe(0);
    expect(rising.orbitHeight).toBe(0);
    expect(tick(rising, 31).phase).toBe("orbit");
  });
  it("steering visibly changes both axes and wraps orbital position", () => {
    const space = tick(advanceRocket(start(), { type: "launch" }), 41);
    const right = tick(space, 10, 1, 1),
      left = tick(space, 10, -1, -1);
    expect(right.turn).toBeGreaterThan(0);
    expect(left.turn).toBeLessThan(0);
    expect(right.bank).toBeGreaterThan(0);
    expect(right.orbitHeight).toBeGreaterThan(0);
    expect(left.orbitHeight).toBeLessThan(0);
    expect(right.orbitAngle).not.toBe(left.orbitAngle);
    const long = tick(right, 2000, 1, 1);
    expect(long.orbitAngle).toBeLessThan(Math.PI * 2);
    expect(long.orbitHeight).toBe(1);
    expect(long.turn).toBe(1);
  });
  it("returns safely to the same exit and can be launched again", () => {
    const space = tick(advanceRocket(start(), { type: "launch" }), 41, 1, 1);
    const descending = advanceRocket(tick(space, 10, 1, 1), { type: "return" });
    expect(rocketExit(descending)).toBeNull();
    const landed = tick(descending, 41, 1, 1);
    expect(landed.phase).toBe("landed");
    expect(landed.bank).toBe(0);
    expect(rocketExit(landed)).toEqual(dock.exitPosition);
    expect(advanceRocket(landed, { type: "launch" }).phase).toBe("launch");
  });
  it("bounds malformed and suspended frame data", () => {
    const launch = advanceRocket(start(), { type: "launch" });
    expect(
      advanceRocket(launch, {
        type: "tick",
        elapsed: Infinity,
        input: { horizontal: 0, vertical: 0 },
      }),
    ).toBe(launch);
    expect(
      advanceRocket(launch, {
        type: "tick",
        elapsed: 300000,
        input: { horizontal: 0, vertical: 0 },
      }).progress,
    ).toBe(0.025);
    expect(rocketExit(start())).toEqual(dock.exitPosition);
  });
});
