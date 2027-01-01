import { expect, test } from "vitest";
import { horizontalDistance, whistleSites, whistleCarRoute, whistleRocketFrame } from "./whistle";
import type { VolvoGroundPose } from "./volvoSurface";
const player = { x: 4, y: 3, z: -2 };
test("whistle candidates are nearest-first, bounded, and never overlap the player", () => {
  const sites = whistleSites(player);
  expect(sites).toHaveLength(80);
  const distances = sites.map((s) => horizontalDistance(s.position, player));
  expect(Math.min(...distances)).toBeCloseTo(5);
  expect(Math.max(...distances)).toBeCloseTo(12);
  expect(distances[0]).toBeCloseTo(5);
  expect(distances[distances.length - 1]).toBeCloseTo(12);
});
test("car requires a continuous supported route and never skips a candidate", () => {
  const start: VolvoGroundPose = {
    position: { x: 0, y: 2, z: 0 },
    yaw: Math.PI / 2,
    pitch: 0,
    roll: 0,
  };
  const dest = { x: 5, y: 2, z: 0 };
  const path = whistleCarRoute(start, dest, (position, yaw) => ({ ...start, position, yaw }))!;
  expect(path[path.length - 1]?.position).toEqual(dest);
  expect(
    path.every((p, i) => !i || horizontalDistance(p.position, path[i - 1]!.position) < 0.3),
  ).toBe(true);
  expect(
    whistleCarRoute(start, dest, (position, yaw) =>
      position.x > 2 && position.x < 2.6 ? null : { ...start, position, yaw },
    ),
  ).toBeNull();
});
test("fictional rocket moves upward before translation and descends at its new parking site", () => {
  const start = { x: 0, y: 2, z: 0 },
    dest = { x: 20, y: 4, z: 6 };
  expect(whistleRocketFrame(start, dest, 0, 40)).toEqual(start);
  expect(whistleRocketFrame(start, dest, 0.1, 40)).toEqual({ x: 0, y: 21, z: 0 });
  expect(whistleRocketFrame(start, dest, 0.5, 40).y).toBe(40);
  expect(whistleRocketFrame(start, dest, 0.9, 40).x).toBe(20);
  expect(whistleRocketFrame(start, dest, 1, 40)).toEqual(dest);
});
