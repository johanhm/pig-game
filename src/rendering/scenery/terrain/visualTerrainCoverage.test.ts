import { describe, expect, it, vi } from "vitest";
import { MeshStandardMaterial } from "three";
import { TerrainMaterial } from "../../../domain/terrain";
import type { TerrainRead, TerrainReader } from "../../../domain/world/terrainCollision";
import {
  buildDistantTerrainRelief,
  createDistantTerrainReliefFromBuffers,
  validColumnRanges,
  type DistantReliefOptions,
} from "./distantTerrainRelief";
import {
  reliefSupportsGround,
  retainedReliefColumns,
  VisualTerrainCoverageTracker,
} from "./visualTerrainCoverage";

const flat = {
  surfaceHeight: () => 1,
  sampleBase: ([, y]: readonly [number, number, number]) =>
    y >= 1 ? TerrainMaterial.Air : TerrainMaterial.Grass,
};
function options(near: readonly string[] = []): DistantReliefOptions {
  return {
    authority: flat,
    focus: [0, 0],
    nearOwnedColumns: new Set(near),
    knowledge: { complete: true, editedColumns: new Set(), excludedBounds: [] },
    radius: 48,
    mobile: true,
  };
}

describe("actual rendered terrain coverage", () => {
  it("retains safe old triangle ranges while immediately excluding selected near and edited shoulder columns", () => {
    const data = buildDistantTerrainRelief(options(["0,0"]));
    expect(validColumnRanges(data)).toBe(true);
    expect(data.columnIndexOffsets[0]).toBe(0);
    expect(data.columnIndexOffsets[data.columnIndexOffsets.length - 1]).toBe(data.index.length);
    expect(data.columns).toContain("1,0");
    for (let i = 0; i < data.columns.length; i++) {
      const [tx, tz] = data.columns[i].split(",").map(Number);
      for (let j = data.columnIndexOffsets[i]; j < data.columnIndexOffsets[i + 1]; j++) {
        const v = data.index[j] * 3,
          x = data.position[v] + data.origin[0],
          z = data.position[v + 2] + data.origin[1];
        expect(x).toBeGreaterThanOrEqual(tx * 16);
        expect(x).toBeLessThanOrEqual((tx + 1) * 16);
        expect(z).toBeGreaterThanOrEqual(tz * 16);
        expect(z).toBeLessThanOrEqual((tz + 1) * 16);
      }
    }
    const near = new Set(["1,0"]),
      edits = new Set(["-2,0"]);
    const allowed = retainedReliefColumns(data, near, edits);
    expect(allowed.size).toBeGreaterThan(0);
    expect(allowed.size).toBeLessThan(data.columns.length);
    expect(allowed.has("1,0")).toBe(false);
    for (const id of allowed) {
      const [x, z] = id.split(",").map(Number);
      expect(Math.abs(x + 2) <= 1 && Math.abs(z) <= 1).toBe(false);
    }
    const mat = new MeshStandardMaterial(),
      layer = createDistantTerrainReliefFromBuffers(data, [0, 0], mat);
    const attr = layer.mesh.geometry.getIndex();
    layer.retainColumns(allowed);
    expect(layer.visibleColumns).toEqual(allowed);
    expect(layer.mesh.geometry.getIndex()).toBe(attr);
    const oracle = Array.from(
      data.columns.flatMap((id, i) =>
        allowed.has(id)
          ? [...data.index.subarray(data.columnIndexOffsets[i], data.columnIndexOffsets[i + 1])]
          : [],
      ),
    );
    expect(layer.mesh.geometry.drawRange.count).toBe(oracle.length);
    expect(Array.from(attr!.array).slice(0, oracle.length)).toEqual(oracle);
    expect(layer.mesh.visible).toBe(true);
    layer.retainColumns(new Set());
    expect(layer.mesh.geometry.drawRange.count).toBe(0);
    expect(layer.mesh.visible).toBe(false);
    layer.dispose();
    mat.dispose();
  });
  it("rejects malformed or duplicate range ownership metadata", () => {
    const data = buildDistantTerrainRelief(options());
    expect(validColumnRanges({ ...data, columnIndexOffsets: new Uint32Array([0]) })).toBe(false);
    expect(
      validColumnRanges({ ...data, columns: [data.columns[0], ...data.columns.slice(0, -1)] }),
    ).toBe(false);
    const material = new MeshStandardMaterial();
    expect(() =>
      createDistantTerrainReliefFromBuffers(
        { ...data, columnIndexOffsets: new Uint32Array([0]) },
        [0, 0],
        material,
      ),
    ).toThrow("Invalid distant-terrain buffer");
    material.dispose();
  });
  it("uses real triangle interpolation, not a coarse column's existence as proof of the authored ground", () => {
    const slope = {
      surfaceHeight: (x: number) => Math.floor(x / 2),
      sampleBase: ([x, y]: readonly [number, number, number]) =>
        y >= Math.floor(x / 2) ? TerrainMaterial.Air : TerrainMaterial.Grass,
    };
    const data = buildDistantTerrainRelief({ ...options(), authority: slope });
    const index = data.columns.indexOf("0,0");
    expect(index).toBeGreaterThanOrEqual(0);
    expect(reliefSupportsGround(data, index, [2, 1, 2])).toBe(true);
    expect(reliefSupportsGround(data, index, [2.5, 1, 2])).toBe(false); // actual coarse triangle is at 1.25
    expect(reliefSupportsGround(data, index, [2.5, 1.25, 2])).toBe(true);
  });
  it("publishes only readiness transitions, refuses stale far overlap and stops showing mined surfaces", () => {
    let mode: TerrainRead = "unready";
    const read: TerrainReader = ([, y]) =>
      mode === "unready" ? mode : y === 0 ? mode : TerrainMaterial.Air;
    const tracker = new VisualTerrainCoverageTracker(read),
      listener = vi.fn();
    const unsubscribe = tracker.subscribe(listener);
    const data = buildDistantTerrainRelief(options());
    const point = [2, 1, 2] as const;
    expect(tracker.supports(point)).toBe(false);
    tracker.updateRelief(data, new Set(data.columns));
    expect(tracker.supports(point)).toBe(true);
    const epoch = tracker.getSnapshot();
    tracker.updateRelief(data, new Set(data.columns));
    expect(tracker.getSnapshot()).toBe(epoch);
    tracker.updateNear("revision0-pending", new Set(["0,0"]));
    expect(tracker.supports(point)).toBe(false); // near selected, but currently no mesh/known material
    mode = TerrainMaterial.Grass;
    tracker.updateNear("revision0-ready", new Set(["0,0"]));
    expect(tracker.supports(point)).toBe(true);
    expect(tracker.supports(point, epoch)).toBe(false); // stale React snapshot cannot expose ready scenery
    expect(tracker.supports(point, tracker.getSnapshot())).toBe(true);
    mode = TerrainMaterial.Air;
    tracker.updateNear("revision1-ready", new Set(["0,0"]));
    expect(tracker.supports(point)).toBe(false);
    tracker.updateNear("revision1-far", new Set());
    tracker.updateRelief(data, retainedReliefColumns(data, new Set(), new Set(["0,0"])));
    expect(tracker.supports(point)).toBe(false);
    expect(listener).toHaveBeenCalledTimes(6);
    unsubscribe();
    tracker.updateRelief(null, new Set());
    expect(listener).toHaveBeenCalledTimes(6);
  });
});
