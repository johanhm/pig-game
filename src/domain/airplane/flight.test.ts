import { describe, expect, it } from "vitest";
import {
  advanceAirplane,
  airplaneParking,
  airplaneStandoff,
  boardAirplane,
  requestAirplaneLanding,
  type AirplaneTerrain,
} from "./flight";
const p = { x: 0, y: 4, z: 0 },
  parking = { position: p, exitPosition: airplaneStandoff(p, 0), yaw: 0 };
const flat: AirplaneTerrain = {
  bounds: { minX: -500, maxX: 500, minZ: -500, maxZ: 500 },
  surfaceY: () => 4,
  groundAt: () => 4,
};
const fly = () => {
  let flight = boardAirplane(parking, parking.exitPosition)!;
  for (let i = 0; i < 80; i++) flight = advanceAirplane(flight, { turn: 0, climb: 1 }, 0.05, flat);
  return flight;
};
describe("airplane travel", () => {
  it("boards only from the actual standoff and taxis into continuous takeoff", () => {
    expect(boardAirplane(parking, { x: 20, y: 4, z: 20 })).toBeNull();
    const ready = boardAirplane(parking, parking.exitPosition)!;
    const taxi = advanceAirplane(ready, { turn: 0, climb: 1 }, 0.05, flat);
    expect(taxi.phase).toBe("taxi");
    expect(taxi.position.z).toBeGreaterThan(0);
    const flight = fly();
    expect(flight.phase).toBe("airborne");
    expect(flight.position.y).toBeGreaterThan(15);
    expect(flight.position.z).toBeGreaterThan(20);
    expect(airplaneParking(flight)).toBeNull();
  });
  it("steers across terrain and changes height, without relocating to another scene", () => {
    const before = fly();
    let after = before;
    for (let i = 0; i < 30; i++) after = advanceAirplane(after, { turn: 1, climb: 1 }, 0.05, flat);
    expect(after.position.x).toBeGreaterThan(before.position.x + 10);
    expect(after.position.y).toBeGreaterThan(before.position.y);
    expect(after.bank).toBeLessThan(0);
  });
  it("lands at a different safe site, comes to rest and exposes a local exit pose", () => {
    let flight = requestAirplaneLanding(fly());
    for (let i = 0; i < 500 && flight.phase !== "taxi"; i++)
      flight = advanceAirplane(flight, { turn: 0, climb: 0 }, 0.05, flat);
    expect(flight.phase).toBe("taxi");
    expect(flight.position.z).toBeGreaterThan(30);
    for (let i = 0; i < 30; i++)
      flight = advanceAirplane(flight, { turn: 0, climb: 0 }, 0.05, flat);
    expect(airplaneParking(flight)?.exitPosition.x).toBeCloseTo(-2.95);
  });
  it("climbs in place instead of snapping upward onto an approaching high ledge", () => {
    const ledge: AirplaneTerrain = {
      ...flat,
      surfaceY: (_, z) => (z > 0 ? 12 : 4),
      groundAt: (position) => (position.z > 0 ? 12 : 4),
    };
    const before = {
      ...fly(),
      position: { x: 0, y: 8, z: 0 },
      yaw: 0,
      speed: 4,
      phase: "landing" as const,
    };
    const after = advanceAirplane(before, { turn: 0, climb: 0 }, 0.05, ledge);
    expect(after.phase).toBe("landing");
    expect(after.position.x).toBe(before.position.x);
    expect(after.position.z).toBe(before.position.z);
    expect(after.position.y).toBeGreaterThan(before.position.y);
    expect(after.position.y).toBeLessThan(before.position.y + 0.5);
  });
  it("does not land on unknown ground or taxi across excavated support", () => {
    const blocked = { ...flat, groundAt: () => null };
    const ready = boardAirplane(parking, parking.exitPosition)!;
    expect(advanceAirplane(ready, { turn: 0, climb: 1 }, 0.05, blocked).position).toEqual(p);
    let flight = requestAirplaneLanding(fly());
    for (let i = 0; i < 200; i++)
      flight = advanceAirplane(flight, { turn: 0, climb: 0 }, 0.05, blocked);
    expect(flight.phase).toBe("landing");
    expect(flight.position.y).toBeGreaterThan(4);
  });
});
