import { createRawTerrainAuthority } from "./terrainAuthority";
import { describe, expect, it, vi } from "vitest";
import { TerrainMaterial, emptyJournal, chunkKey, splitCell, type CellCoord } from "../terrain";
import {
  TerrainCollisionCache,
  advanceTerrainAvatar,
  avatarStandStatus,
  createTerrainAvatar,
  recallTerrainAvatar,
  terrainCellFromFace,
  type TerrainReader,
} from "./terrainCollision";

const ground: TerrainReader = (cell) => (cell[1] < 0 ? TerrainMaterial.Stone : TerrainMaterial.Air);
function move(
  read: TerrainReader,
  steps: number,
  input: { x: number; z: number; jump: boolean },
  initial = createTerrainAvatar([0.5, 0, 0.5]),
) {
  let state = initial;
  for (let i = 0; i < steps; i++)
    state = advanceTerrainAvatar(
      read,
      state,
      { ...input, jump: i === 0 && input.jump },
      1 / 60,
    ).avatar;
  return state;
}
describe("actual voxel avatar occupancy", () => {
  it("walks smoothly on real support and refuses solid wall", () => {
    const wall: TerrainReader = (cell) =>
      cell[0] === 2 && cell[1] >= 0 && cell[1] < 3 ? TerrainMaterial.Stone : ground(cell);
    const walked = move(ground, 30, { x: 1, z: 0, jump: false });
    expect(walked.feet[0]).toBeCloseTo(2.5, 4);
    expect(walked.feet[1]).toBeCloseTo(0, 3);
    const blocked = move(wall, 60, { x: 1, z: 0, jump: false });
    expect(blocked.feet[0]).toBeLessThan(2);
    expect(blocked.feet[0]).toBeGreaterThan(1.5);
    expect(avatarStandStatus(wall, blocked.feet)).toBe("safe");
  });
  it("falls into a real excavated 1m voxel and steps back out", () => {
    const hole: TerrainReader = (cell) =>
      cell[0] === 1 && cell[2] === 0 && cell[1] === -1 ? TerrainMaterial.Air : ground(cell);
    const down = move(hole, 15, { x: 1, z: 0, jump: false });
    const settled = move(hole, 30, { x: 0, z: 0, jump: false }, down);
    expect(settled.feet[0]).toBeCloseTo(1.5, 4);
    expect(settled.feet[1]).toBeCloseTo(-1, 2);
    expect(settled.grounded).toBe(true);
    const up = move(hole, 20, { x: -1, z: 0, jump: false }, settled);
    expect(up.feet[1]).toBeGreaterThan(-0.02);
    expect(up.feet[0]).toBeLessThan(1);
  });
  it("freezes before unready data, jumps and safely recalls only loaded support", () => {
    const unknown: TerrainReader = (cell) => (cell[0] >= 1 ? "unready" : ground(cell));
    const initial = createTerrainAvatar([0.5, 0, 0.5]);
    const jumped = move(ground, 15, { x: 0, z: 0, jump: true }, initial);
    expect(jumped.feet[1]).toBeGreaterThan(0.5);
    const landed = move(ground, 60, { x: 0, z: 0, jump: false }, jumped);
    expect(landed.feet[1]).toBeCloseTo(0, 2);
    const stopped = move(unknown, 40, { x: 1, z: 0, jump: false }, initial);
    expect(stopped.feet[0]).toBeLessThan(1);
    expect(advanceTerrainAvatar(unknown, stopped, { x: 1, z: 0, jump: false }, 0.1).status).toBe(
      "waiting",
    );
    expect(recallTerrainAvatar(() => "unready", stopped)).toBeNull();
    expect(recallTerrainAvatar(ground, stopped)?.grounded).toBe(true);
  });
  it("ray selection maps actual exposed face to solid cell including negative coordinates", () => {
    expect(terrainCellFromFace([-0.5, 1, 2.4], [0, 1, 0])).toEqual([-1, 0, 2] satisfies CellCoord);
    expect(terrainCellFromFace([0, 2.4, -0.5], [-1, 0, 0])).toEqual([0, 2, -1]);
    expect(terrainCellFromFace([0, 0, 0], [0.2, 0.2, 0.2])).toBeNull();
  });
});

it("retains unchanged logical chunks and keeps readiness snapshots stable until residency or revision changes", () => {
  const authority = createRawTerrainAuthority({ seed: 123, generatorVersion: 3 });
  const spy = vi.spyOn(authority, "generateChunk");
  const cache = new TerrainCollisionCache(authority);
  const solid: CellCoord = [0, authority.surfaceHeight(0, 0) - 1, 0];
  const neighbor: CellCoord = [16, solid[1], 0];
  const a = chunkKey(splitCell(solid).chunk),
    b = chunkKey(splitCell(neighbor).chunk);
  const known = new Set([a, b]);
  const journal = emptyJournal();
  cache.update(journal, known, { [a]: 0, [b]: 0 });
  cache.read(solid);
  cache.read(neighbor);
  const before = cache.readyRevisions;
  expect(spy).toHaveBeenCalledTimes(2);
  expect(cache.readyRevisions).toBe(before);
  cache.read(solid);
  expect(cache.readyRevisions).toBe(before);
  const changed = authority.applyEdits(journal, [
    { cell: solid, material: TerrainMaterial.Air },
  ]).journal;
  expect(changed.revision).toBe(1);
  cache.update(changed, known, { [a]: 1, [b]: 1 });
  expect(cache.readyRevisions).toEqual({ [b]: 1 });
  cache.read(neighbor);
  expect(spy).toHaveBeenCalledTimes(2);
  expect(cache.read(solid)).toBe(TerrainMaterial.Air);
  expect(spy).toHaveBeenCalledTimes(3);
  cache.update(changed, known, { [a]: 0, [b]: 1 });
  expect(cache.read(solid)).toBe("unready");
  expect(cache.readyRevisions).toEqual({ [b]: 1 });
});
