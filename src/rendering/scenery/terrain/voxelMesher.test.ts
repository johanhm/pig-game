import { describe, expect, it } from "vitest";
import { meshVoxelChunk, paddedIndex, type PaddedVoxelChunk } from "./voxelMesher";
function make(size: number, solid: (x: number, y: number, z: number) => number): PaddedVoxelChunk {
  const materials = new Uint8Array((size + 2) ** 3);
  for (let z = -1; z <= size; z++)
    for (let y = -1; y <= size; y++)
      for (let x = -1; x <= size; x++) materials[paddedIndex(size, x, y, z)] = solid(x, y, z);
  return { size, materials };
}
describe("surface meshing", () => {
  it("empty and fully enclosed chunks are safe and emit nothing", () => {
    for (const material of [0, 3]) {
      const m = meshVoxelChunk(
        make(4, () => material),
        "merged",
      );
      expect(m.index.length).toBe(0);
      expect(m.position.length).toBe(0);
    }
  });
  it("six faces have outward winding and exact unit normals", () => {
    const m = meshVoxelChunk(
      make(2, (x, y, z) => +(x === 0 && y === 0 && z === 0)),
      "detailed",
    );
    expect(m.quads).toBe(6);
    expect(m.index.length).toBe(36);
    for (let t = 0; t < m.index.length; t += 3) {
      const [a, b, c] = [m.index[t], m.index[t + 1], m.index[t + 2]].map((n) =>
        Array.from(m.position.slice(n * 3, n * 3 + 3)),
      );
      const u = b.map((v, i) => v - a[i]),
        v = c.map((n, i) => n - a[i]);
      const cross = [
        u[1] * v[2] - u[2] * v[1],
        u[2] * v[0] - u[0] * v[2],
        u[0] * v[1] - u[1] * v[0],
      ];
      expect(cross).toEqual(Array.from(m.normal.slice(m.index[t] * 3, m.index[t] * 3 + 3)));
    }
  });
  it("greedy merges same material planes without losing exposed area", () => {
    const c = make(4, (x, y, z) => (x >= 0 && x < 4 && y >= 0 && y < 4 && z >= 0 && z < 4 ? 3 : 0));
    const high = meshVoxelChunk(c, "detailed"),
      low = meshVoxelChunk(c, "merged");
    expect(high.quads).toBe(96);
    expect(low.quads).toBe(6);
    expect(low.exposedFaces).toBe(high.exposedFaces);
    expect(low.index.length).toBe(6 * 16 * 3);
    expect(low.index.length).toBeLessThan(high.index.length);
    // Every merged edge vertex is integral, including the complete 4-unit borders.
    for (let i = 0; i < low.position.length; i += 3)
      expect([...low.position.slice(i, i + 3)].every(Number.isInteger)).toBe(true);
  });
  it("material boundaries cannot be merged", () => {
    const c = make(2, (x, y, z) => (y === 0 && z === 0 && x >= 0 && x < 2 ? x + 1 : 0));
    const m = meshVoxelChunk(c, "merged");
    expect(m.quads).toBe(10);
    expect(m.exposedFaces).toBe(10);
  });
  it("neighbor halo prevents duplicate seam faces and exposes new cross-boundary hole", () => {
    const size = 4;
    const solid = (x: number, y: number, z: number) =>
      y === 0 && z === 0 && x >= 0 && x < 8 ? 3 : 0;
    const chunk = (origin: number, hole: boolean) =>
      make(size, (x, y, z) => (hole && x + origin === 3 ? 0 : solid(x + origin, y, z)));
    const faces = (m: ReturnType<typeof meshVoxelChunk>, x: number) =>
      Array.from({ length: m.position.length / 3 }, (_, i) => i).filter(
        (i) => m.position[3 * i] === x && Math.abs(m.normal[3 * i]) === 1,
      ).length;
    for (const detail of ["detailed", "merged"] as const) {
      expect(faces(meshVoxelChunk(chunk(0, false), detail), 4)).toBe(0);
      expect(faces(meshVoxelChunk(chunk(4, false), detail), 0)).toBe(0);
      expect(faces(meshVoxelChunk(chunk(4, true), detail), 0)).toBe(4);
    }
  });
  it("rejects malformed or out-sized snapshots", () => {
    expect(() => meshVoxelChunk({ size: 0, materials: new Uint8Array() }, "merged")).toThrow();
    expect(() => meshVoxelChunk({ size: 2, materials: new Uint8Array(1) }, "merged")).toThrow();
  });
});
