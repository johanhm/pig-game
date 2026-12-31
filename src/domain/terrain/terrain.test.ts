import { describe, expect, it } from "vitest";
import {
  applyTerrainEdits,
  BEDROCK_Y,
  cellIndex,
  CHUNK_SIZE,
  CHUNK_VOLUME,
  chunkFeatures,
  chunkKey,
  chunkOrigin,
  decodeTerrainSpec,
  emptyJournal,
  generateChunk,
  globalCell,
  isCellCoord,
  MAX_CELL,
  MAX_CHUNK,
  MAX_EDIT_CELLS,
  MIN_CELL,
  MIN_CHUNK,
  parseChunkKey,
  sampleBaseCell,
  sampleCell,
  splitCell,
  TerrainMaterial,
  terrainCellId,
  terrainHeight,
  validateTerrainJournal,
  type CellCoord,
  type ChunkCoord,
  type TerrainEdit,
  type TerrainSpec,
} from "./index";

const spec = { seed: 20894, generatorVersion: 1 } as const;
const stone: CellCoord = [0, -80, 0];
const air: CellCoord = [0, 40, 0];

function snapshot(coords: readonly ChunkCoord[], terrainSpec: TerrainSpec = spec) {
  return Object.fromEntries(
    coords.map((coord) => [chunkKey(coord), generateChunk(terrainSpec, coord).materials]),
  );
}

// A platform-independent checksum freezes representative V1 material snapshots.
function fnv(bytes: Uint8Array): number {
  let value = 0x811c9dc5;
  for (const byte of bytes) value = Math.imul(value ^ byte, 0x01000193);
  return value >>> 0;
}

describe("finite coordinates, practically infinite terrain", () => {
  it("round-trips signed absolute cells and canonical chunk keys", () => {
    for (const cell of [
      [0, 0, 0],
      [-1, -1, -1],
      [-16, 16, -17],
      [MIN_CELL, MAX_CELL, MIN_CELL],
      [MAX_CELL, MIN_CELL, MAX_CELL],
    ] as const) {
      const { chunk, local, index } = splitCell(cell);
      expect(local.every((v) => v >= 0 && v < CHUNK_SIZE)).toBe(true);
      expect(globalCell(chunk, index)).toEqual(cell);
      expect(parseChunkKey(chunkKey(chunk))).toEqual(chunk);
    }
    expect(splitCell([-1, -16, -17])).toEqual({
      chunk: [-1, -1, -2],
      local: [15, 0, 15],
      index: cellIndex(15, 0, 15),
    });
    expect(parseChunkKey("-0,1,2")).toBeNull();
    expect(parseChunkKey("1,01,2")).toBeNull();
    expect(parseChunkKey("1, 0,2")).toBeNull();
    expect(isCellCoord(new Array(3))).toBe(false);
    expect(isCellCoord([0, Infinity, 0])).toBe(false);
    expect(() => splitCell([MAX_CELL + 1, 0, 0])).toThrow(RangeError);
    expect(() => chunkOrigin([MIN_CHUNK - 1, 0, 0])).toThrow(RangeError);
    expect(() => cellIndex(16, 0, 0)).toThrow(RangeError);
  });
  it("decodes only supported uint32 seeds and generator version", () => {
    expect(decodeTerrainSpec({ seed: 0, generatorVersion: 1 })).toEqual({
      seed: 0,
      generatorVersion: 1,
    });
    expect(decodeTerrainSpec({ seed: 0xffffffff, generatorVersion: 1 })).not.toBeNull();
    for (const input of [
      null,
      {},
      { seed: -1, generatorVersion: 1 },
      { seed: 2 ** 32, generatorVersion: 1 },
      { seed: 0.1, generatorVersion: 1 },
      { seed: 0, generatorVersion: 2 },
    ])
      expect(decodeTerrainSpec(input)).toBeNull();
  });
  it("generates bounded chunks by coordinates regardless of order or distance", () => {
    const coords: ChunkCoord[] = [
      [1, -2, 0],
      [0, 0, 1],
      [-1, -2, -1],
      [MAX_CHUNK, 0, MIN_CHUNK],
      [123456, -2, -654321],
    ];
    const first = snapshot(coords);
    const reverse = snapshot([...coords].reverse());
    expect(first).toEqual(reverse);
    expect(snapshot(coords, { ...spec, seed: spec.seed + 1 })).not.toEqual(first);
    expect(Object.values(first).every((materials) => materials.byteLength === CHUNK_VOLUME)).toBe(
      true,
    );
    const chunk = generateChunk(spec, [0, 0, 0]);
    const checksum = fnv(chunk.materials);
    chunk.materials.fill(255);
    expect(fnv(generateChunk(spec, [0, 0, 0]).materials)).toBe(checksum);
  });
  it("freezes representative V1 snapshots for save compatibility", () => {
    const coords: ChunkCoord[] = [
      [0, 0, 0],
      [-1, -2, -1],
      [2, -3, 3],
      [MAX_CHUNK, 0, MIN_CHUNK],
    ];
    expect(coords.map((coord) => fnv(generateChunk(spec, coord).materials))).toMatchInlineSnapshot(`
      [
        1995431365,
        278496649,
        2570596624,
        1484842701,
      ]
    `);
  });
});

describe("3D terrain and cross-boundary cave features", () => {
  it("has air, surface, soil, stone, immutable bedrock and generated gems", () => {
    expect(sampleBaseCell(spec, air)).toBe(TerrainMaterial.Air);
    const height = terrainHeight(spec, 0, 0);
    expect(sampleBaseCell(spec, [0, height, 0])).toBe(TerrainMaterial.Grass);
    expect(sampleBaseCell(spec, [0, height - 1, 0])).toBe(TerrainMaterial.Soil);
    expect(sampleBaseCell(spec, [0, BEDROCK_Y, 0])).toBe(TerrainMaterial.Bedrock);
    expect(generateChunk(spec, [0, -5, 0]).materials).toContain(TerrainMaterial.Gem);
    expect(generateChunk(spec, [0, -5, 0]).materials).toContain(TerrainMaterial.Stone);
  });
  it("agrees with single-cell queries on all faces of adjoining negative and positive chunks", () => {
    for (const coord of [
      [-1, -2, -1],
      [0, -2, -1],
      [0, -1, -1],
      [0, -2, 0],
      [3, -3, 2],
    ] as const) {
      const chunk = generateChunk(spec, coord);
      for (let index = 0; index < CHUNK_VOLUME; index++) {
        const cell = globalCell(coord, index);
        const { local } = splitCell(cell);
        if (local.some((v) => v === 0 || v === CHUNK_SIZE - 1)) {
          expect(chunk.materials[index]).toBe(sampleBaseCell(spec, cell));
        }
      }
    }
  });
  it("discovers stable chambers, links, entrances and real subterranean voids", () => {
    const byId = new Map<string, ReturnType<typeof chunkFeatures>[number]>();
    const seen = new Map<string, number>();
    for (let x = -8; x <= 8; x++)
      for (let z = -8; z <= 8; z++)
        for (let y = -3; y <= 0; y++) {
          for (const feature of chunkFeatures(spec, [x, y, z])) {
            expect(byId.get(feature.id) ?? feature).toEqual(feature);
            byId.set(feature.id, feature);
            seen.set(feature.id, (seen.get(feature.id) ?? 0) + 1);
          }
        }
    const features = [...byId.values()];
    expect(features.some((f) => f.kind === "chamber")).toBe(true);
    expect(features.some((f) => f.kind === "tunnel")).toBe(true);
    expect(features.some((f) => f.kind === "entrance")).toBe(true);
    expect([...seen.values()].some((n) => n > 1)).toBe(true);
    for (const feature of features) {
      const { from, to } = feature;
      expect(sampleBaseCell(spec, from)).toBe(TerrainMaterial.Air);
      expect(sampleBaseCell(spec, to)).toBe(TerrainMaterial.Air);
      const midpoint: CellCoord = [
        Math.floor((from[0] + to[0]) / 2),
        Math.floor((from[1] + to[1]) / 2),
        Math.floor((from[2] + to[2]) / 2),
      ];
      expect(sampleBaseCell(spec, midpoint)).toBe(TerrainMaterial.Air);
    }
  });
});

describe("bounded sparse immutable terrain edits", () => {
  it("edits both sides of zero, invalidates direct chunk neighbors and round-trips exactly", () => {
    const initial = emptyJournal();
    const cells: CellCoord[] = [
      [-1, -80, -1],
      [0, -80, -1],
      [0, -80, 0],
    ];
    const result = applyTerrainEdits(
      spec,
      initial,
      cells.map((cell) => ({ cell, material: TerrainMaterial.Air })),
    );
    expect(initial).toEqual({ revision: 0, chunks: {} });
    expect(result.journal.revision).toBe(1);
    expect(result.changedCells).toEqual(cells);
    expect(result.dirtyChunks).toEqual([
      "-1,-5,-1",
      "-1,-5,0",
      "-1,-6,-1",
      "0,-5,-1",
      "0,-5,0",
      "0,-6,-1",
      "0,-6,0",
    ]);
    expect(
      Object.values(result.journal.chunks).flatMap((chunk) => Object.keys(chunk.cells)),
    ).toHaveLength(3);
    const serialized: unknown = JSON.parse(JSON.stringify(result.journal));
    expect(validateTerrainJournal(spec, serialized)).toBe(true);
    if (!validateTerrainJournal(spec, serialized)) throw new Error("Journal failed decoding");
    for (const cell of cells) {
      expect(sampleCell(spec, cell, serialized)).toBe(TerrainMaterial.Air);
      const { chunk, index } = splitCell(cell);
      expect(generateChunk(spec, chunk, serialized).materials[index]).toBe(TerrainMaterial.Air);
      expect(generateChunk(spec, chunk, serialized).revision).toBe(1);
    }
    expect(sampleCell(spec, [100, -80, 100], serialized)).toBe(
      sampleBaseCell(spec, [100, -80, 100]),
    );
  });
  it("increments once per changed batch and removes restored sparse cells", () => {
    const original = sampleBaseCell(spec, stone);
    const first = applyTerrainEdits(spec, emptyJournal(), [
      { cell: stone, material: TerrainMaterial.Air },
      { cell: air, material: TerrainMaterial.Soil },
    ]);
    const repeat = applyTerrainEdits(spec, first.journal, [
      { cell: stone, material: TerrainMaterial.Air },
    ]);
    expect(repeat.journal).toBe(first.journal);
    const duplicate = applyTerrainEdits(spec, repeat.journal, [
      { cell: stone, material: original },
      { cell: stone, material: TerrainMaterial.Air },
    ]);
    expect(duplicate.journal).toBe(first.journal);
    const restored = applyTerrainEdits(spec, first.journal, [
      { cell: stone, material: original },
      { cell: air, material: TerrainMaterial.Air },
    ]);
    expect(restored.journal).toEqual({ revision: 2, chunks: {} });
    expect(generateChunk(spec, [0, -5, 0], restored.journal).materials).toEqual(
      generateChunk(spec, [0, -5, 0]).materials,
    );
    expect(generateChunk(spec, [0, -5, 0], restored.journal).revision).toBe(2);
    expect(validateTerrainJournal(spec, restored.journal)).toBe(true);
  });
  it("rejects over-budget, invalid coordinates, bedrock and manufacturing gems atomically", () => {
    const journal = emptyJournal();
    const valid: TerrainEdit = { cell: stone, material: TerrainMaterial.Air };
    expect(() =>
      applyTerrainEdits(spec, journal, new Array<TerrainEdit>(MAX_EDIT_CELLS + 1).fill(valid)),
    ).toThrow(RangeError);
    for (const invalid of [
      { cell: [0, BEDROCK_Y, 0], material: TerrainMaterial.Air },
      { cell: [MAX_CELL + 1, 0, 0], material: TerrainMaterial.Air },
      { cell: air, material: TerrainMaterial.Gem },
      { cell: air, material: TerrainMaterial.Bedrock },
    ] as const) {
      expect(() => applyTerrainEdits(spec, journal, [valid, invalid])).toThrow(RangeError);
      expect(journal).toEqual(emptyJournal());
    }
  });
  it("rejects external saves with invalid revisions/keys/indices/materials or base-equal edits", () => {
    const { chunk, index } = splitCell(stone),
      key = chunkKey(chunk),
      original = sampleBaseCell(spec, stone);
    const cellKey = String(index);
    const invalid = [
      { revision: -1, chunks: {} },
      { revision: 0, chunks: { [key]: { revision: 1, cells: { [cellKey]: 0 } } } },
      { revision: 1, chunks: { "-0,-5,0": { revision: 1, cells: { [cellKey]: 0 } } } },
      { revision: 1, chunks: { [key]: { revision: 1, cells: {} } } },
      { revision: 1, chunks: { [key]: { revision: 1, cells: { 4096: 0 } } } },
      { revision: 1, chunks: { [key]: { revision: 1, cells: { "01": 0 } } } },
      { revision: 1, chunks: { [key]: { revision: 1, cells: { [cellKey]: 99 } } } },
      { revision: 1, chunks: { [key]: { revision: 1, cells: { [cellKey]: original } } } },
      {
        revision: 1,
        chunks: { [key]: { revision: 1, cells: { [cellKey]: TerrainMaterial.Bedrock } } },
      },
    ];
    for (const value of invalid) expect(validateTerrainJournal(spec, value)).toBe(false);
    expect(
      validateTerrainJournal(
        spec,
        JSON.parse('{"revision":1,"chunks":{"__proto__":{"revision":1,"cells":{"0":0}}}}'),
      ),
    ).toBe(false);
  });
  it("keeps voxel asset IDs stable across edits, separates seed and coordinates", () => {
    const id = terrainCellId(spec, stone);
    expect(terrainCellId(spec, stone)).toBe(id);
    expect(terrainCellId({ ...spec, seed: spec.seed + 1 }, stone)).not.toBe(id);
    expect(terrainCellId(spec, [-1, -80, 0])).not.toBe(id);
  });
  it("does not return out-of-range neighbor at lattice limits", () => {
    const result = applyTerrainEdits(spec, emptyJournal(), [
      { cell: [MIN_CELL, 40, MAX_CELL], material: TerrainMaterial.Stone },
    ]);
    expect(result.dirtyChunks).toEqual([`${MIN_CHUNK},2,${MAX_CHUNK}`]);
  });
});
