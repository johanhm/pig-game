import { describe, expect, it } from "vitest";
import {
  advanceRocket,
  boardRocket,
  rocketExit,
  FLIGHT_RADIUS,
  ORBIT_MIN_ALTITUDE,
  ORBIT_START_ALTITUDE,
  ORBIT_MAX_ALTITUDE,
  STORYBOOK_PLANET_RADIUS,
  rocketAltitude,
  rocketAtmosphereOpacity,
  rocketOrbitalPosition,
  rocketSceneryCell,
  rocketUsesOrbitalView,
  type RocketFlight,
} from "./flight";
const dock = {
  entityId: "rocket.playground",
  position: { x: 4, y: 3, z: 9 },
  exitPosition: { x: 8, y: 3, z: 9 },
};
const start = () => boardRocket(dock, dock.position)!;
function tick(flight: RocketFlight, count: number, horizontal = 0, vertical = 0) {
  let state = flight;
  for (let i = 0; i < count; i++)
    state = advanceRocket(state, { type: "tick", elapsed: 0.1, input: { horizontal, vertical } });
  return state;
}
function until(flight: RocketFlight, phase: RocketFlight["phase"], limit: number) {
  let state = flight;
  for (let i = 0; i < limit && state.phase !== phase; i++) state = tick(state, 1);
  expect(state.phase).toBe(phase);
  return state;
}
const cruise = () => until(advanceRocket(start(), { type: "launch" }), "cruise", 41);
const orbit = () => until(advanceRocket(cruise(), { type: "climb" }), "orbit", 81);
const shellNorm = (flight: RocketFlight) => {
  const p = rocketOrbitalPosition(flight);
  return Math.hypot(p.x, p.y, p.z);
};
describe("fictional arcade rocket", () => {
  it("uses a stable scenery cell across flight ticks and handles negative world coordinates", () => {
    expect(rocketSceneryCell({ x: 0.1, y: 30, z: -0.1 })).toEqual({ x: 8, z: -8 });
    expect(rocketSceneryCell({ x: 15.9, y: 100, z: -15.9 })).toEqual({ x: 8, z: -8 });
    expect(rocketSceneryCell({ x: 16, y: 30, z: -16.01 })).toEqual({ x: 24, z: -24 });
  });

  it("only boards at a finite nearby dock", () => {
    expect(boardRocket(dock, { x: 200, y: 0, z: 9 })).toBeNull();
    expect(boardRocket(dock, { x: NaN, y: 0, z: 9 })).toBeNull();
    expect(boardRocket(dock, dock.position, Infinity)).toBeNull();
    expect(start().phase).toBe("aboard");
    expect(advanceRocket(start(), { type: "climb" })).toEqual(start());
  });

  it("keeps ascent straight, rejects early exit and reaches the real-world cruise", () => {
    const launch = advanceRocket(start(), { type: "launch" });
    expect(rocketExit(launch)).toBeNull();
    expect(advanceRocket(launch, { type: "return" })).toBe(launch);
    const rising = tick(launch, 10, 1, 1);
    expect(rising.progress).toBeCloseTo(0.25);
    expect(rising.turn).toBe(0);
    expect(rising.orbitHeight).toBe(0);
    expect(rocketAltitude(rising)).toBeGreaterThan(0);
    expect(rocketAltitude(rising)).toBeLessThan(24);
    expect(tick(rising, 31).phase).toBe("cruise");
  });

  it("moves through the dock's real coordinates and returns locally without low horizontal travel", () => {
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

  it("climbs continuously above the real local scene and enters the globe chart through clouds", () => {
    const local = tick(cruise(), 30, 0.3);
    const original = { ...local.position };
    let flight = advanceRocket(local, { type: "climb" });
    expect(flight.position).toEqual(original);
    expect(rocketUsesOrbitalView(flight)).toBe(false);
    let previousAltitude = rocketAltitude(flight);
    let crossed = false;
    for (let i = 0; i < 81; i++) {
      const wasOrbital = rocketUsesOrbitalView(flight);
      flight = tick(flight, 1);
      const altitude = rocketAltitude(flight);
      expect(altitude).toBeGreaterThanOrEqual(previousAltitude);
      if (!wasOrbital && rocketUsesOrbitalView(flight)) {
        crossed = true;
        expect(rocketAtmosphereOpacity(flight)).toBeGreaterThan(0.8);
        expect(flight.position.x).toBeCloseTo(dock.position.x);
        expect(flight.position.z).toBeCloseTo(dock.position.z);
        expect(altitude).toBeGreaterThan(100);
      }
      previousAltitude = altitude;
      expect(rocketExit(flight)).toBeNull();
    }
    expect(crossed).toBe(true);
    expect(flight.phase).toBe("orbit");
    expect(rocketAltitude(flight)).toBe(ORBIT_START_ALTITUDE);
    expect(shellNorm(flight)).toBeCloseTo(STORYBOOK_PLANET_RADIUS + ORBIT_START_ALTITUDE);
    expect(rocketAtmosphereOpacity(flight)).toBe(0);
    expect(rocketSceneryCell(flight.position)).toEqual(rocketSceneryCell(dock.position));
  });

  it("also enters the climb using the ordinary higher control", () => {
    expect(tick(cruise(), 19, 0, 1).phase).toBe("climb");
  });

  it("steers the globe trajectory, rises much higher or sinks to a lower orbital shell", () => {
    const space = orbit();
    const right = tick(space, 10, 1, 1),
      left = tick(space, 10, -1, -1);
    expect(right.turn).toBeGreaterThan(0);
    expect(left.turn).toBeLessThan(0);
    expect(right.orbitLatitude).toBeGreaterThan(0);
    expect(left.orbitLatitude).toBeLessThan(0);
    expect(right.orbitAngle).not.toEqual(left.orbitAngle);
    expect(rocketOrbitalPosition(right)).not.toEqual(rocketOrbitalPosition(left));
    expect(rocketAltitude(right)).toBeGreaterThan(ORBIT_START_ALTITUDE);
    expect(rocketAltitude(left)).toBeLessThan(ORBIT_START_ALTITUDE);
    const high = tick(right, 100, 1, 1);
    const low = tick(left, 100, -1, -1);
    expect(rocketAltitude(high)).toBe(ORBIT_MAX_ALTITUDE);
    expect(rocketAltitude(low)).toBe(ORBIT_MIN_ALTITUDE);
    for (const f of [right, left, high, low]) {
      expect(shellNorm(f)).toBeCloseTo(STORYBOOK_PLANET_RADIUS + rocketAltitude(f));
      expect(rocketSceneryCell(f.position)).toEqual(rocketSceneryCell(dock.position));
    }
  });

  it("completes full globe circuits without touching the procedural ground chart", () => {
    const initial = orbit();
    const quarter = tick(initial, 63);
    const p = rocketOrbitalPosition(quarter);
    expect(p.x).toBeGreaterThan(STORYBOOK_PLANET_RADIUS);
    expect(Math.abs(p.z)).toBeLessThan(10_000);
    const full = tick(initial, 252);
    expect(full.orbitLaps).toBeGreaterThanOrEqual(1);
    expect(full.orbitAngle).toBeLessThan(0.1);
    expect(shellNorm(full)).toBeCloseTo(shellNorm(initial));
    expect(rocketSceneryCell(full.position)).toEqual(rocketSceneryCell(dock.position));
  });

  it("takes a curved short return around the globe, descends over the original dock and lands safely", () => {
    const space = tick(orbit(), 160, 0.4, 1);
    expect(space.orbitAngle).toBeGreaterThan(Math.PI);
    const descending = advanceRocket(space, { type: "return" });
    expect(rocketOrbitalPosition(descending)).toEqual(rocketOrbitalPosition(space));
    expect(descending.returnOrbitFrom?.angle).toBeLessThan(0);
    expect(rocketExit(descending)).toBeNull();
    const overDock = tick(descending, 45);
    expect(overDock.orbitAngle).toBeCloseTo(0);
    expect(overDock.orbitLatitude).toBeCloseTo(0);
    const beforeHandoff = tick(overDock, 31);
    expect(rocketUsesOrbitalView(beforeHandoff)).toBe(true);
    const afterHandoff = tick(beforeHandoff, 2);
    expect(rocketUsesOrbitalView(afterHandoff)).toBe(false);
    expect(rocketAltitude(afterHandoff)).toBeGreaterThan(80);
    expect(rocketAtmosphereOpacity(afterHandoff)).toBeGreaterThan(0.8);
    const landed = tick(afterHandoff, 50, 1, 1);
    expect(landed.phase).toBe("landed");
    expect(landed.bank).toBe(0);
    expect(landed.position).toEqual(dock.position);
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
    const steer = advanceRocket(orbit(), {
      type: "tick",
      elapsed: 1,
      input: { horizontal: NaN, vertical: Infinity },
    });
    expect(rocketAltitude(steer)).toBe(ORBIT_START_ALTITUDE);
    expect(rocketExit(start())).toEqual(dock.exitPosition);
  });
});
