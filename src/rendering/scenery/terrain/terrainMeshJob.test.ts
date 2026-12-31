import { describe, expect, it } from "vitest";
import {
  applyTerrainEdits,
  CHUNK_SIZE,
  MAX_CHUNK,
  chunkFeatures,
  generateChunk,
  chunkKey,
  chunkOrigin,
  emptyJournal,
  sampleCell,
  TerrainMaterial,
  type CellCoord,
  type ChunkCoord,
  type TerrainSpec,
} from "../../../domain/terrain";
import {
  executeTerrainMesh,
  paddedChunk,
  terrainMeshJob,
  transferMeshBuffers,
} from "./terrainMeshJob";
import { paddedIndex, type VoxelMeshBuffers } from "./voxelMesher";
const spec: TerrainSpec = { seed: 42, generatorVersion: 1 };
function unitFaces(mesh: VoxelMeshBuffers): string[] {
  const result = new Set<string>();
  for (let t = 0; t < mesh.index.length; t += 3) {
    const ia = mesh.index[t] * 3,
      ib = mesh.index[t + 1] * 3,
      ic = mesh.index[t + 2] * 3;
    const normal = [...mesh.normal.slice(ia, ia + 3)],
      axis = normal.findIndex((n) => n !== 0),
      u = (axis + 1) % 3,
      v = (axis + 2) % 3;
    const points = [ia, ib, ic].map((i) => [mesh.position[i + u], mesh.position[i + v]]);
    const plane = mesh.position[ia + axis];
    const bounds = [0, 1].map((n) => [
      Math.floor(Math.min(...points.map((p) => p[n]))),
      Math.ceil(Math.max(...points.map((p) => p[n]))),
    ]);
    const cross = (a: number[], b: number[], p: number[]) =>
      (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    for (let x = bounds[0][0]; x < bounds[0][1]; x++)
      for (let y = bounds[1][0]; y < bounds[1][1]; y++) {
        const p = [x + 0.5, y + 0.5],
          signs = points.map((a, i) => cross(a, points[(i + 1) % 3], p));
        if (signs.every((n) => n >= 0) || signs.every((n) => n <= 0))
          result.add([axis, normal[axis], plane, x, y, ...mesh.color.slice(ia, ia + 3)].join(","));
      }
  }
  return [...result].sort();
}
function snapshot(coord: ChunkCoord) {
  const journal = emptyJournal(),
    job = terrainMeshJob(spec, coord, journal, "detailed");
  return paddedChunk(job);
}
describe("actual terrain domain adapter", () => {
  it("matches all six canonical face halos and core at negative coordinates", () => {
    const coord: ChunkCoord = [-1, -1, 0],
      origin = chunkOrigin(coord),
      padded = snapshot(coord);
    for (let z = -1; z <= CHUNK_SIZE; z++)
      for (let y = -1; y <= CHUNK_SIZE; y++)
        for (let x = -1; x <= CHUNK_SIZE; x++) {
          const outside = [x, y, z].filter((n) => n < 0 || n >= CHUNK_SIZE).length;
          if (outside > 1) continue;
          const expected = sampleCell(spec, [origin[0] + x, origin[1] + y, origin[2] + z]);
          expect(padded.materials[paddedIndex(CHUNK_SIZE, x, y, z)]).toBe(expected);
        }
  });
  it("treats the unaddressable outer lattice halo as air without touching invalid domain coordinates", () => {
    const coord: ChunkCoord = [MAX_CHUNK, -6, 0],
      job = terrainMeshJob(spec, coord, emptyJournal(), "merged");
    const padded = paddedChunk(job);
    for (let y = 0; y < 16; y++)
      for (let z = 0; z < 16; z++) {
        expect(padded.materials[paddedIndex(16, 16, y, z)]).toBe(TerrainMaterial.Air);
        const global = chunkOrigin(coord);
        expect(padded.materials[paddedIndex(16, 15, y, z)]).toBe(
          sampleCell(spec, [global[0] + 15, global[1] + y, global[2] + z]),
        );
      }
  });
  it("both exact geometry tiers cover identical material/normal unit faces", () => {
    for (const coord of [
      [0, 0, 0],
      [-1, -1, 0],
      [1, -2, 1],
    ] as const) {
      const journal = emptyJournal();
      const a = executeTerrainMesh({
          token: 1,
          job: terrainMeshJob(spec, coord, journal, "detailed"),
        }),
        b = executeTerrainMesh({ token: 2, job: terrainMeshJob(spec, coord, journal, "merged") });
      expect(unitFaces(a.buffers)).toEqual(unitFaces(b.buffers));
      expect(b.buffers.quads).toBeLessThanOrEqual(a.buffers.quads);
      expect(b.buffers.index.length).toBeLessThanOrEqual(a.buffers.index.length);
      expect(b.origin).toEqual(chunkOrigin(coord));
      expect(transferMeshBuffers(b)).toEqual([
        b.buffers.position.buffer,
        b.buffers.normal.buffer,
        b.buffers.color.buffer,
        b.buffers.index.buffer,
      ]);
    }
  });
  it("meshes a genuinely generated cave crossing without duplicate or missing border faces", () => {
    const caveSpec: TerrainSpec = { seed: 20894, generatorVersion: 1 };
    let pair: { a: ChunkCoord; b: ChunkCoord; feature: string } | undefined;
    for (let x = -3; x <= 3 && !pair; x++)
      for (let y = -3; y <= -1 && !pair; y++)
        for (let z = -3; z <= 3 && !pair; z++) {
          const a: ChunkCoord = [x, y, z],
            b: ChunkCoord = [x + 1, y, z];
          const af = chunkFeatures(caveSpec, a),
            bf = chunkFeatures(caveSpec, b);
          const shared = af.find((f) => bf.some((g) => g.id === f.id));
          if (!shared) continue;
          const aa = generateChunk(caveSpec, a).materials,
            bb = generateChunk(caveSpec, b).materials;
          let voids = 0,
            transitions = 0;
          for (let j = 0; j < CHUNK_SIZE; j++)
            for (let k = 0; k < CHUNK_SIZE; k++) {
              const l = aa[15 + 16 * (j + 16 * k)],
                r = bb[16 * (j + 16 * k)];
              if (!l && !r) voids++;
              if ((l === 0) !== (r === 0)) transitions++;
            }
          if (voids > 0 && transitions > 0) pair = { a, b, feature: shared.id };
        }
    expect(pair).toBeDefined();
    if (!pair) throw new Error("No natural cave crossing fixture");
    const journal = emptyJournal(),
      a = executeTerrainMesh({
        token: 1,
        job: terrainMeshJob(caveSpec, pair.a, journal, "detailed"),
      }),
      b = executeTerrainMesh({
        token: 2,
        job: terrainMeshJob(caveSpec, pair.b, journal, "merged"),
      });
    const af = unitFaces(a.buffers).filter((face) => face.startsWith("0,1,16,")),
      bf = unitFaces(b.buffers).filter((face) => face.startsWith("0,-1,0,"));
    const ao = chunkOrigin(pair.a),
      bo = chunkOrigin(pair.b);
    let expected = 0;
    for (let y = 0; y < 16; y++)
      for (let z = 0; z < 16; z++) {
        const left = sampleCell(caveSpec, [ao[0] + 15, ao[1] + y, ao[2] + z]),
          right = sampleCell(caveSpec, [bo[0], bo[1] + y, bo[2] + z]);
        const lf = af.filter((f) => f.startsWith(`0,1,16,${y},${z},`)),
          rf = bf.filter((f) => f.startsWith(`0,-1,0,${y},${z},`));
        expect(lf.length).toBe(left !== 0 && right === 0 ? 1 : 0);
        expect(rf.length).toBe(right !== 0 && left === 0 ? 1 : 0);
        if ((left === 0) !== (right === 0)) expected++;
      }
    expect(af.length + bf.length).toBe(expected);
    expect(expected).toBeGreaterThan(0);
  });
  it("cross-border edit invalidates both neighbors, with exact halo parity and unrelated edits omitted", () => {
    const from: CellCoord = [-1, -12, 1],
      to: CellCoord = [0, -12, 1];
    const edited = applyTerrainEdits(spec, emptyJournal(), [
      { cell: from, material: TerrainMaterial.Air },
      { cell: to, material: TerrainMaterial.Air },
      { cell: [160, -12, 160], material: TerrainMaterial.Air },
    ]);
    expect(edited.dirtyChunks).toEqual(
      expect.arrayContaining([chunkKey([-1, -1, 0]), chunkKey([0, -1, 0])]),
    );
    const a = terrainMeshJob(spec, [-1, -1, 0], edited.journal, "merged"),
      b = terrainMeshJob(spec, [0, -1, 0], edited.journal, "merged");
    expect(a.revision).toBe(edited.journal.revision);
    expect(Object.keys(a.journal.chunks)).not.toContain("10,-1,10");
    expect(paddedChunk(a).materials[paddedIndex(CHUNK_SIZE, 16, 4, 1)]).toBe(TerrainMaterial.Air);
    expect(paddedChunk(b).materials[paddedIndex(CHUNK_SIZE, -1, 4, 1)]).toBe(TerrainMaterial.Air);
    const output = executeTerrainMesh({ token: 9, job: a });
    expect(output.token).toBe(9);
    expect(output.revision).toBe(edited.journal.revision);
    expect(output.key).toBe(a.key);
  });
});
