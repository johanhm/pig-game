import { CHUNK_SIZE, TerrainMaterial } from "../../../domain/terrain";
/** Core cube plus a one-voxel halo. Core coordinates 0..size-1, halo -1..size.
 * This module shapes an immutable material snapshot; no terrain generation or gameplay state. */
export interface PaddedVoxelChunk {
  readonly size: number;
  readonly materials: Uint8Array;
}
export type MeshDetail = "detailed" | "merged";
export interface VoxelMeshBuffers {
  readonly position: Float32Array;
  readonly normal: Float32Array;
  readonly color: Float32Array;
  readonly index: Uint32Array;
  /** Number of unit exposed faces, independent of tessellation. */
  readonly exposedFaces: number;
  readonly quads: number;
}
type Axis = 0 | 1 | 2;
type Vec3 = [number, number, number];
// Linear RGB palette; three material axes make a readable toy-like Nordic landscape.
const colors: Readonly<Record<number, Vec3>> = {
  [TerrainMaterial.Grass]: [0.22, 0.4, 0.12], // meadow grass
  [TerrainMaterial.Soil]: [0.3, 0.18, 0.09], // rich soil
  [TerrainMaterial.Stone]: [0.32, 0.34, 0.36], // granite
  [TerrainMaterial.Gem]: [0.06, 0.65, 0.69], // luminous turquoise mineral
  [TerrainMaterial.Bedrock]: [0.13, 0.15, 0.18], // dense stone
};
export function paddedIndex(size: number, x: number, y: number, z: number): number {
  const n = size + 2;
  return x + 1 + n * (y + 1 + n * (z + 1));
}
const cyclicAxes: ReadonlyArray<readonly [Axis, Axis, Axis]> = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
];
export function meshVoxelChunk(chunk: PaddedVoxelChunk, detail: MeshDetail): VoxelMeshBuffers {
  const { size, materials } = chunk;
  if (
    !Number.isInteger(size) ||
    size < 1 ||
    size > CHUNK_SIZE ||
    materials.length !== (size + 2) ** 3
  )
    throw new Error("Invalid padded terrain snapshot");
  const position: number[] = [],
    normal: number[] = [],
    color: number[] = [],
    index: number[] = [];
  let exposedFaces = 0,
    quads = 0;
  function emit(
    axis: Axis,
    u: Axis,
    v: Axis,
    sign: number,
    layer: number,
    i: number,
    j: number,
    w: number,
    h: number,
    material: number,
  ) {
    const first = position.length / 3,
      base: Vec3 = [0, 0, 0];
    base[axis] = layer + (sign === 1 ? 1 : 0);
    base[u] = i;
    base[v] = j;
    const n: Vec3 = [0, 0, 0];
    n[axis] = sign;
    const rgb = colors[material];
    if (!rgb) throw new Error(`Unknown terrain material ${material}`);
    const shade = axis === 1 ? (sign === 1 ? 1 : 0.64) : axis === 0 ? 0.83 : 0.91;
    const tone = rgb.map((channel) => channel * shade);
    function vertex(a: number, b: number) {
      const p: Vec3 = [...base];
      p[u] += a;
      p[v] += b;
      position.push(...p);
      normal.push(...n);
      color.push(...tone);
    }
    function tri(a: number, b: number, c: number) {
      if (sign === 1) index.push(a, b, c);
      else index.push(a, c, b);
    }
    if (w === 1 && h === 1) {
      vertex(0, 0);
      vertex(1, 0);
      vertex(1, 1);
      vertex(0, 1);
      tri(first, first + 1, first + 2);
      tri(first, first + 2, first + 3);
    } else {
      // Preserve every integer vertex along the perimeter. Coarse and detailed
      // neighboring surfaces therefore meet at identical edge segments rather
      // than rasterization-sensitive T-junctions (including chunk boundaries).
      for (let x = 0; x < w; x++) vertex(x, 0);
      for (let y = 0; y < h; y++) vertex(w, y);
      for (let x = w; x > 0; x--) vertex(x, h);
      for (let y = h; y > 0; y--) vertex(0, y);
      const count = 2 * (w + h),
        center = first + count;
      vertex(w * 0.5, h * 0.5);
      for (let edge = 0; edge < count; edge++)
        tri(center, first + edge, first + ((edge + 1) % count));
    }
    exposedFaces += w * h;
    quads++;
  }
  for (const [axis, u, v] of cyclicAxes)
    for (const sign of [-1, 1])
      for (let layer = 0; layer < size; layer++) {
        const mask = new Uint8Array(size * size);
        for (let j = 0; j < size; j++)
          for (let i = 0; i < size; i++) {
            const p: Vec3 = [0, 0, 0];
            p[axis] = layer;
            p[u] = i;
            p[v] = j;
            const own = materials[paddedIndex(size, ...p)];
            if (own === 0) continue;
            p[axis] += sign;
            if (materials[paddedIndex(size, ...p)] === 0) mask[j * size + i] = own;
          }
        for (let j = 0; j < size; j++)
          for (let i = 0; i < size; i++) {
            const material = mask[j * size + i];
            if (material === 0) continue;
            let w = 1,
              h = 1;
            if (detail === "merged") {
              while (i + w < size && mask[j * size + i + w] === material) w++;
              height: while (j + h < size) {
                for (let x = 0; x < w; x++)
                  if (mask[(j + h) * size + i + x] !== material) break height;
                h++;
              }
            }
            // Thin strips do not benefit from a conforming perimeter fan.
            if (w * h <= w + h && w * h > 1) {
              for (let y = 0; y < h; y++)
                for (let x = 0; x < w; x++)
                  emit(axis, u, v, sign, layer, i + x, j + y, 1, 1, material);
            } else emit(axis, u, v, sign, layer, i, j, w, h, material);
            for (let y = 0; y < h; y++)
              for (let x = 0; x < w; x++) mask[(j + y) * size + i + x] = 0;
          }
      }
  return {
    position: new Float32Array(position),
    normal: new Float32Array(normal),
    color: new Float32Array(color),
    index: new Uint32Array(index),
    exposedFaces,
    quads,
  };
}
