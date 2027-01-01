import {
  canBoardTraffic,
  trafficBlocksStep,
  trafficYieldFactor,
  trafficFollowFactor,
  TRAFFIC_SCALE,
  type LiveTrafficCar,
} from "./trafficDrive";
import { solveVolvoGround, sweepVolvoGround, findVolvoExit } from "../../domain/world/volvoSurface";
import { TerrainMaterial } from "../../domain/terrain";
const pos = (x: number, z: number, y = 0) => ({ x, y, z });
const car: LiveTrafficCar = {
  id: "road:0",
  position: pos(0, 0),
  yaw: 0,
  color: "#d66",
  stopped: true,
};
it("yields gradually ahead of a pedestrian, stops for adjacent board range and resumes when the lane clears", () => {
  expect(trafficYieldFactor({ x: 0, z: 0, yaw: 0 }, pos(0, 10))).toBe(1);
  expect(trafficYieldFactor({ x: 0, z: 0, yaw: 0 }, pos(0, 5))).toBeGreaterThan(0);
  expect(trafficYieldFactor({ x: 0, z: 0, yaw: 0 }, pos(0, 5))).toBeLessThan(1);
  expect(trafficYieldFactor({ x: 0, z: 0, yaw: 0 }, pos(0, 3))).toBe(0);
  expect(trafficYieldFactor({ x: 0, z: 0, yaw: 0 }, pos(3, 3))).toBe(1);
  expect(trafficFollowFactor({ x: 0, z: 0, yaw: 0 }, pos(1.9, 2))).toBe(1);
  expect(trafficFollowFactor({ x: 0, z: 0, yaw: 0 }, pos(0, 2))).toBe(0);
  expect(canBoardTraffic(car, pos(0, 3))).toBe(true);
  expect(canBoardTraffic({ ...car, stopped: false }, pos(0, 3))).toBe(false);
  expect(canBoardTraffic(car, pos(0, 5))).toBe(false);
  expect(canBoardTraffic(car, pos(0, 3, 2))).toBe(false);
});
it("prevents walking into stopped cars but allows a preexisting overlap to escape", () => {
  expect(trafficBlocksStep([car], pos(0, 2), pos(0, 1.2))).toBe(true);
  expect(trafficBlocksStep([car], pos(0, 1.2), pos(0, 2))).toBe(false);
  expect(trafficBlocksStep([car], pos(2, 2), pos(2, 1.2))).toBe(false);
});
it("compact car uses the same conservative terrain sweep and real safe exit, without loosening fleet defaults", () => {
  const road = (cell: readonly number[]) =>
    cell[1]! < 0 ? TerrainMaterial.Stone : TerrainMaterial.Air;
  const start = { position: pos(0.5, 0.5), yaw: 0 };
  const compact = solveVolvoGround(road, start, 0, [], undefined, 1.05, TRAFFIC_SCALE)!;
  expect(compact).toBeTruthy();
  const moved = sweepVolvoGround(
    road,
    compact,
    { position: pos(0.5, 1.2), yaw: 0 },
    [],
    undefined,
    1.05,
    TRAFFIC_SCALE,
  );
  expect(moved).toBeTruthy();
  expect(
    findVolvoExit(road, moved!, { x: -1.1, y: 0, z: 0 }, undefined, TRAFFIC_SCALE),
  ).toBeTruthy();
  const narrow = (cell: readonly number[]) =>
    cell[1]! < 0 && Math.abs(cell[0]!) <= 1 ? TerrainMaterial.Stone : TerrainMaterial.Air;
  expect(solveVolvoGround(narrow, start, 0, [], undefined, 1.05, TRAFFIC_SCALE)).toBeTruthy();
  expect(solveVolvoGround(narrow, start, 0)).toBeNull();
});
