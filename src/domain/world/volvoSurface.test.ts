import { solveVolvoGround, sweepVolvoGround, findVolvoExit } from "./volvoSurface";
import { TerrainMaterial } from "../terrain";
import { avatarStandStatus, type TerrainReader } from "./terrainCollision";
const ground =
  (top: (x: number, z: number) => number): TerrainReader =>
  ([x, y, z]) =>
    y < top(x, z) ? TerrainMaterial.Soil : TerrainMaterial.Air;
const initial = { position: { x: 0, y: 8, z: 0 }, yaw: 0, pitch: 0, roll: 0 };
describe("actual Volvo terrain footprint", () => {
  it("preserves a real elevated flat floor and safe exit, never projects to zero", () => {
    const read = ground(() => 8);
    expect(solveVolvoGround(read, initial, 8)).toEqual(initial);
    expect(findVolvoExit(read, initial, { x: -1.65, y: 0, z: 0.24 })).toEqual({
      x: -(1.6 + 0.42),
      y: 8,
      z: 0.24,
    });
  });
  it("exits beyond actual occupied body voxels without losing re-entry reach or inventing support", () => {
    const read = ground(() => 8);
    const blocked = ([x, y, z]: readonly [number, number, number]) =>
      x < 1.6 && x + 1 > -1.6 && z < 2.75 && z + 1 > -2.75 && y >= 8 && y < 10;
    const feet = findVolvoExit(read, initial, { x: -1.65, y: 0, z: 0.24 }, blocked)!;
    expect(feet).not.toBeNull();
    expect(Math.abs(feet.x)).toBeGreaterThan(2.02);
    expect(Math.hypot(feet.x, feet.z)).toBeLessThan(3.2);
    expect(
      avatarStandStatus(
        (cell) =>
          read(cell) === TerrainMaterial.Air && blocked(cell) ? TerrainMaterial.Stone : read(cell),
        [feet.x, feet.y, feet.z],
      ),
    ).toBe("safe");
    expect(findVolvoExit(read, initial, { x: -1.65, y: 0, z: 0.24 }, () => true)).toBeNull();
    expect(solveVolvoGround(read, initial, 8, [], () => true)).toBeNull();
  });
  it("accepts one bounded actual road-grade step with pitch and changed Y", () => {
    const read = ground((_x, z) => (z >= 0 ? 9 : 8));
    const moved = solveVolvoGround(read, initial, 8);
    expect(moved).not.toBeNull();
    expect(moved!.position.y).toBeGreaterThan(8);
    expect(moved!.pitch).toBeLessThan(0);
  });
  it("refuses unknown, deep gaps, tall cliff and nonterrain footprint obstacle", () => {
    expect(
      solveVolvoGround((c) => (c[0] > 0 ? "unready" : ground(() => 8)(c)), initial, 8),
    ).toBeNull();
    expect(
      solveVolvoGround(
        ground((x) => (x > 0 ? 4 : 8)),
        initial,
        8,
      ),
    ).toBeNull();
    expect(
      solveVolvoGround(
        ground((_x, z) => (z >= 0 ? 11 : 8)),
        initial,
        8,
      ),
    ).toBeNull();
    expect(
      solveVolvoGround(
        ground(() => 8),
        initial,
        8,
        [{ groundY: 8, bounds: { minX: 1, maxX: 2, minZ: 1, maxZ: 2 } }],
      ),
    ).toBeNull();
  });
  it("refuses mixed swept unknown destination without modifying previous pose", () => {
    const read: TerrainReader = (c) => (c[2] >= 4 ? "unready" : ground(() => 8)(c));
    expect(
      sweepVolvoGround(read, initial, { position: { x: 0, y: 8, z: 1.9 }, yaw: 0 }),
    ).toBeNull();
    expect(initial.position.y).toBe(8);
  });
});

it("blocks taller truck under low cabin clearance while allowing the original car", () => {
  const read: TerrainReader = (cell) =>
    cell[1] === 10 ? TerrainMaterial.Stone : ground(() => 8)(cell);
  expect(solveVolvoGround(read, initial, 8)).not.toBeNull();
  expect(solveVolvoGround(read, initial, 8, [], undefined, 2.85)).toBeNull();
});

describe("off-road grade and railway embankment support", () => {
  it("drives in both directions across a ridge with successive one-voxel grades", () => {
    // The full chassis straddles both step edges at once: the old one-metre
    // overall height range rejected this even though each rise was driveable.
    const road = ground(
      (_x, z) => 8 + Math.max(0, 3 - Math.ceil(Math.max(0, Math.abs(z) - 2) / 2)),
    );
    const pose = { position: { x: 0.5, y: 8, z: -11.5 }, yaw: 0, pitch: 0, roll: 0 };
    let current = solveVolvoGround(road, pose, pose.position.y)!;
    expect(current).not.toBeNull();
    let highest = current.position.y;
    for (let z = -11.25; z <= 11.5; z += 0.25) {
      const next = sweepVolvoGround(road, current, {
        position: { x: 0.5, y: current.position.y, z },
        yaw: 0,
      });
      expect(next, `forward sweep at z=${z}`).not.toBeNull();
      expect(Math.abs(next!.position.y - current.position.y)).toBeLessThanOrEqual(1.1);
      current = next!;
      highest = Math.max(highest, current.position.y);
    }
    expect(highest).toBeGreaterThan(10);
    expect(current.position.y).toBe(8);
    for (let z = 11.25; z >= -11.5; z -= 0.25) {
      const next = sweepVolvoGround(road, current, {
        position: { x: 0.5, y: current.position.y, z },
        yaw: 0,
      });
      expect(next, `reverse sweep at z=${z}`).not.toBeNull();
      current = next!;
    }
    expect(current.position.y).toBe(8);
  });
  it("does not drive up a two-metre discontinuity or across a narrow excavated void", () => {
    for (const read of [
      ground((_x, z) => (z >= 0 ? 10 : 8)),
      ground((_x, z) => (z === 0 ? 6 : 8)),
    ]) {
      const start = { position: { x: 0.5, y: 8, z: -3 }, yaw: 0, pitch: 0, roll: 0 };
      expect(solveVolvoGround(read, start, 8)).not.toBeNull();
      expect(
        sweepVolvoGround(read, start, { position: { x: 0.5, y: 8, z: 0 }, yaw: 0 }),
      ).toBeNull();
    }
  });
  it("does not mistake an overhead slab for support when the car has no clearance beneath it", () => {
    const ceiling: TerrainReader = (cell) =>
      cell[1] >= 9 && cell[1] <= 10 ? TerrainMaterial.Stone : ground(() => 8)(cell);
    expect(solveVolvoGround(ceiling, initial, 8)).toBeNull();
  });
});
