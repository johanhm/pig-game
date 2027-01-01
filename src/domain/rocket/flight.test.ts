import { describe, expect, it } from "vitest";
import {
  advanceRocket,
  boardRocket,
  rocketExit,
  FLIGHT_RADIUS,
  rocketSceneryCell,
  type RocketFlight,
} from "./flight";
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
  it("uses a stable scenery cell across flight ticks and handles negative world coordinates", () => {
    expect(rocketSceneryCell({ x: 0.1, y: 30, z: -0.1 })).toEqual({ x: 8, z: -8 });
    expect(rocketSceneryCell({ x: 15.9, y: 100, z: -15.9 })).toEqual({ x: 8, z: -8 });
    expect(rocketSceneryCell({ x: 16, y: 30, z: -16.01 })).toEqual({ x: 24, z: -24 });
  });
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
  it("moves through the dock's own coordinates, remains within the neighborhood, and returns without low horizontal travel", () => {
    const initial = boardRocket(dock, dock.position, dock.position.y + 30)!;
    const flying = tick(advanceRocket(initial, { type: "launch" }), 41);
    expect(flying.position.y).toBeCloseTo(dock.position.y + 30);
    expect(
      Math.hypot(flying.position.x - dock.position.x, flying.position.z - dock.position.z),
    ).toBeLessThan(2);
    let moving = tick(flying, 200);
    expect(
      Math.hypot(moving.position.x - dock.position.x, moving.position.z - dock.position.z),
    ).toBeCloseTo(FLIGHT_RADIUS);
    moving = tick(moving, 20, 1, -1);
    expect(moving.position.x).not.toEqual(flying.position.x);
    const returning = tick(advanceRocket(moving, { type: "return" }), 15);
    expect(returning.position.y).toBeCloseTo(moving.position.y);
    const overDock = tick(returning, 10);
    expect(overDock.position.x).toBeCloseTo(dock.position.x);
    expect(overDock.position.z).toBeCloseTo(dock.position.z);
    const landed = tick(overDock, 20);
    expect(landed.position).toEqual(dock.position);
    expect(rocketExit(landed)).toEqual(dock.exitPosition);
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
