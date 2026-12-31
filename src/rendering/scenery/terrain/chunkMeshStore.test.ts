import { describe, expect, it, vi } from "vitest";
import { Mesh } from "three";
import { ChunkMeshStore } from "./chunkMeshStore";
import { meshVoxelChunk, paddedIndex } from "./voxelMesher";
function mesh(empty = false) {
  const materials = new Uint8Array(27);
  if (!empty) materials[paddedIndex(1, 0, 0, 0)] = 3;
  return meshVoxelChunk({ size: 1, materials }, "merged");
}
describe("GPU geometry ownership", () => {
  it("replaces and releases exactly one geometry; empty chunk has no drawable", () => {
    const store = new ChunkMeshStore(2);
    expect(store.replace("a", 1, [0, 0, 0], mesh())).toBe(true);
    const original = store.group.children[0] as Mesh;
    const dispose = vi.spyOn(original.geometry, "dispose");
    expect(store.replace("a", 0, [0, 0, 0], mesh())).toBe(false);
    expect(dispose).not.toHaveBeenCalled();
    expect(store.replace("a", 2, [16, -16, 0], mesh())).toBe(true);
    expect(dispose).toHaveBeenCalledTimes(1);
    const next = store.group.children[0] as Mesh;
    expect(next.position.toArray()).toEqual([16, -16, 0]);
    const nextDispose = vi.spyOn(next.geometry, "dispose");
    expect(store.replace("a", 3, [16, -16, 0], mesh(true))).toBe(true);
    expect(nextDispose).toHaveBeenCalledTimes(1);
    expect(store.status).toEqual({ resident: 1, drawable: 0 });
    store.release("a");
    store.dispose();
    expect(nextDispose).toHaveBeenCalledTimes(1);
  });
  it("enforces bounded resident keys and disposes final objects/material once", () => {
    const store = new ChunkMeshStore(1);
    store.replace("a", 0, [0, 0, 0], mesh());
    expect(store.replace("b", 0, [0, 0, 0], mesh())).toBe(false);
    const current = store.group.children[0] as Mesh;
    const dispose = vi.spyOn(current.geometry, "dispose");
    store.dispose();
    store.dispose();
    expect(dispose).toHaveBeenCalledTimes(1);
    expect(store.status).toEqual({ resident: 0, drawable: 0 });
    expect(store.replace("a", 0, [0, 0, 0], mesh())).toBe(false);
  });
});
