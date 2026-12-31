import { describe, expect, it } from "vitest";
import {
  applyTerrainEdits,
  chunkFeatures,
  chunkKey,
  decodeTerrainSpec,
  emptyJournal,
  generateChunk,
  globalCell,
  MAX_CHUNK,
  MIN_CHUNK,
  sampleBaseCell,
  sampleCell,
  terrainCellId,
  terrainHeight,
  TerrainMaterial,
  validateTerrainJournal,
  type ChunkCoord,
  type TerrainSpec,
  type CellCoord,
} from "./index";

const spec = { seed: 20894, generatorVersion: 3 } as const;

describe("independently versioned real mountain terrain", () => {
  it("preserves raw/composed version separation and stable resource identity", () => {
    expect(decodeTerrainSpec(spec)).toEqual(spec);
    expect(decodeTerrainSpec({ seed: spec.seed, generatorVersion: 2 })).toBeNull();
    expect(decodeTerrainSpec({ seed: spec.seed, generatorVersion: 4 })).toBeNull();
    expect(terrainCellId(spec, [1, -1, 0])).toBe("voxel.v3.20894.1,-1,0");
  });
  it("generates meaningful nearby relief and mountain regions, with walkable cardinal steps", () => {
    for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
      const terrain: TerrainSpec = { ...spec, seed };
      let low = Infinity,
        high = -Infinity,
        near = -Infinity;
      const hub = terrainHeight(terrain, 0, 0);
      for (let x = -1024; x <= 1024; x += 16)
        for (let z = -1024; z <= 1024; z += 16) {
          const h = terrainHeight(terrain, x, z);
          low = Math.min(low, h);
          high = Math.max(high, h);
          if (Math.hypot(x, z) < 200) near = Math.max(near, h);
          expect(Math.abs(h - terrainHeight(terrain, x + 1, z))).toBeLessThanOrEqual(1);
          expect(Math.abs(h - terrainHeight(terrain, x, z + 1))).toBeLessThanOrEqual(1);
        }
      expect(high - low).toBeGreaterThanOrEqual(85);
      expect(near - hub).toBeGreaterThanOrEqual(50);
      expect(terrainHeight(terrain, 0, 72) - hub).toBeGreaterThanOrEqual(12);
    }
    // A continuous surface path up the near ridge; no artificial backdrops.
    let previous = terrainHeight(spec, 0, 0),
      highest = previous;
    for (let z = 1; z <= 184; z++) {
      const h = terrainHeight(spec, 0, z);
      expect(sampleBaseCell(spec, [0, h, z])).toBe(TerrainMaterial.Grass);
      expect(sampleBaseCell(spec, [0, h + 1, z])).toBe(TerrainMaterial.Air);
      expect(sampleBaseCell(spec, [0, h + 2, z])).toBe(TerrainMaterial.Air);
      expect(Math.abs(h - previous)).toBeLessThanOrEqual(1);
      highest = Math.max(highest, h);
      previous = h;
    }
    expect(highest - terrainHeight(spec, 0, 0)).toBeGreaterThan(50);
    const east = terrainHeight(spec, 128, 196),
      saddle = terrainHeight(spec, 66, 182);
    expect(east).toBeGreaterThan(45);
    expect(east - saddle).toBeGreaterThan(4);
    expect(highest - saddle).toBeGreaterThan(8);
  }, 30000);
  it("is chunk/scalar identical at high elevation, negative and finite-lattice boundaries", () => {
    const coords: ChunkCoord[] = [
      [0, 0, 0],
      [0, 3, 10],
      [0, 4, 10],
      [-37, 4, -35],
      [MAX_CHUNK, 0, MIN_CHUNK],
    ];
    const first = coords.map((c) => generateChunk(spec, c).materials);
    for (let c = 0; c < coords.length; c++) {
      const coord = coords[c];
      for (let i = 0; i < first[c].length; i += 7)
        expect(first[c][i]).toBe(sampleBaseCell(spec, globalCell(coord, i)));
    }
    expect(
      [...coords]
        .reverse()
        .map((c) => generateChunk(spec, c).materials)
        .reverse(),
    ).toEqual(first);
    expect(first.some((data) => data.includes(TerrainMaterial.Stone))).toBe(true);
    expect(first.some((data) => data.includes(TerrainMaterial.Air))).toBe(true);
  }, 30000);
  it("opens real connected chambers and crossing links, with versioned feature identities", () => {
    const features = new Map<string, ReturnType<typeof chunkFeatures>[number]>();
    for (let x = -10; x <= 10; x += 2)
      for (let z = -10; z <= 10; z += 2)
        for (let y = -2; y <= 4; y += 2) {
          for (const f of chunkFeatures(spec, [x, y, z])) features.set(f.id, f);
        }
    const entrances = [...features.values()].filter((f) => f.kind === "entrance");
    const links = [...features.values()].filter((f) => f.kind === "tunnel");
    expect(entrances.length).toBeGreaterThan(0);
    expect(links.length).toBeGreaterThan(0);
    for (const f of [...entrances, ...links]) {
      expect(f.id.startsWith("cave.v3.")).toBe(true);
      const n = Math.ceil(Math.hypot(...f.to.map((v, i) => v - f.from[i])));
      let prior = f.from;
      for (let i = 0; i <= n; i++) {
        const point = f.from.map((v, j) => Math.round(v + ((f.to[j] - v) * i) / n)) as [
          number,
          number,
          number,
        ];
        expect(sampleBaseCell(spec, point)).toBe(TerrainMaterial.Air);
        // Every sampled point has a contiguous cardinal connection to previous:
        // independently walk the intervening axes within the carved tube.
        const cursor: [number, number, number] = [...prior];
        for (let axis = 0; axis < 3; axis++)
          while (cursor[axis] !== point[axis]) {
            cursor[axis] += Math.sign(point[axis] - cursor[axis]);
            expect(sampleBaseCell(spec, cursor)).toBe(TerrainMaterial.Air);
          }
        prior = point;
      }
      if (f.kind === "entrance") expect(f.to[1]).toBe(terrainHeight(spec, f.to[0], f.to[2]) + 1);
    }
  }, 30000);
  it("edits real mountain voxels and preserves immutable journal semantics across chunk boundaries", () => {
    const y = terrainHeight(spec, 0, 172) - 5;
    const a: CellCoord = [15, y, 160],
      b: CellCoord = [16, y, 160];
    const cells = [a, b].filter((c) => sampleBaseCell(spec, c) !== TerrainMaterial.Bedrock);
    const edits = cells.map((cell) => ({
      cell,
      material:
        sampleBaseCell(spec, cell) === TerrainMaterial.Air
          ? TerrainMaterial.Stone
          : TerrainMaterial.Air,
    }));
    const result = applyTerrainEdits(spec, emptyJournal(), edits);
    expect(result.changedCells).toEqual(cells);
    expect(result.dirtyChunks).toContain(chunkKey([0, Math.floor(y / 16), 10]));
    expect(result.dirtyChunks).toContain(chunkKey([1, Math.floor(y / 16), 10]));
    expect(validateTerrainJournal(spec, result.journal)).toBe(true);
    for (const e of edits) expect(sampleCell(spec, e.cell, result.journal)).toBe(e.material);
  });
});
