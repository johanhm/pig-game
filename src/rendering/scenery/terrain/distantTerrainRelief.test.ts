import * as T from "three";
import { expect, it } from "vitest";
import { TerrainMaterial, terrainHeight, sampleBaseCell } from "../../../domain/terrain";
import {
  buildDistantTerrainRelief,
  createDistantTerrainRelief,
  terrainColumnKey,
  type DistantReliefOptions,
  type DistantSurfaceAuthority,
} from "./distantTerrainRelief";

const spec = { seed: 42, generatorVersion: 1 } as const;
const authority = {
  surfaceHeight: (x, z) => terrainHeight(spec, x, z) + 1,
  sampleBase: (cell) => sampleBaseCell(spec, cell),
} satisfies DistantSurfaceAuthority;
function options(overrides: Partial<DistantReliefOptions> = {}): DistantReliefOptions {
  return {
    authority,
    focus: [-8, 8],
    nearOwnedColumns: new Set(["-1,0", "0,0"]),
    knowledge: {
      complete: true,
      editedColumns: new Set(["-3,-3"]),
      excludedBounds: [{ minX: 16, maxX: 20, minZ: 16, maxZ: 20 }],
    },
    radius: 64,
    ...overrides,
  };
}
it("fails closed when the caller has only a near journal or no complete opening inventory", () => {
  let sampled = 0;
  const data = buildDistantTerrainRelief(
    options({
      authority: {
        ...authority,
        surfaceHeight(x, z) {
          sampled++;
          return authority.surfaceHeight(x, z);
        },
      },
      knowledge: { complete: false, editedColumns: new Set(), excludedBounds: [] },
    }),
  );
  expect(sampled).toBe(0);
  expect(data.index).toHaveLength(0);
  expect(() => buildDistantTerrainRelief(options({ focus: [Number.MAX_VALUE, 0] }))).toThrow();
});
it("uses actual exposed heights and no ownership overlap, cave rectangle or edited neighbor", () => {
  const data = buildDistantTerrainRelief(options());
  expect(data.columns.length).toBeGreaterThan(0);
  for (const id of data.columns) {
    expect(options().nearOwnedColumns.has(id)).toBe(false);
    const [x, z] = id.split(",").map(Number);
    expect(Math.abs(x + 3) <= 1 && Math.abs(z + 3) <= 1).toBe(false);
    if (x >= 0 && x <= 1 && z >= 0 && z <= 1) expect(data.exactPatchColumns).toContain(id);
  }
  // Every interpolated vertex is an exact authority sample. Every top
  // patch rectangle is checked cell by cell, not merely its sampled corners.
  const patchSet = new Set(data.exactPatchColumns);
  for (let i = 0; i < data.index.length; i += 3) {
    const [a, b, c] = data.index.slice(i, i + 3).map((v) => v * 3);
    const xs = [a, b, c].map((k) => data.position[k] + data.origin[0]),
      ys = [a, b, c].map((k) => data.position[k + 1]),
      zs = [a, b, c].map((k) => data.position[k + 2] + data.origin[1]);
    const cx = xs.reduce((sum, v) => sum + v, 0) / 3,
      cz = zs.reduce((sum, v) => sum + v, 0) / 3;
    const crossY = (zs[1] - zs[0]) * (xs[2] - xs[0]) - (xs[1] - xs[0]) * (zs[2] - zs[0]);
    expect(crossY).toBeGreaterThanOrEqual(0);
    if (crossY === 0) continue;
    if (patchSet.has(terrainColumnKey(Math.floor(cx / 16), Math.floor(cz / 16)))) {
      expect(new Set(ys).size).toBe(1);
      for (let x = Math.min(...xs); x < Math.max(...xs); x++)
        for (let z = Math.min(...zs); z < Math.max(...zs); z++) {
          expect(ys[0]).toBe(authority.surfaceHeight(x, z));
          expect(authority.sampleBase([x, ys[0] - 1, z])).not.toBe(TerrainMaterial.Air);
        }
    } else
      for (let j = 0; j < 3; j++) {
        expect(ys[j]).toBe(authority.surfaceHeight(xs[j], zs[j]));
        expect(authority.sampleBase([xs[j], ys[j] - 1, zs[j]])).not.toBe(TerrainMaterial.Air);
      }
  }
});
it("omits a tile containing a sampled air cavity and samples one-metre exact seam vertices", () => {
  const fake = {
    surfaceHeight: (x, z) => Math.floor((x + z) / 2),
    sampleBase: ([x, y, z]) =>
      (x === 8 && z === 8) || y >= Math.floor((x + z) / 2)
        ? TerrainMaterial.Air
        : TerrainMaterial.Grass,
  } satisfies DistantSurfaceAuthority;
  const data = buildDistantTerrainRelief(
    options({
      authority: fake,
      focus: [0, 0],
      nearOwnedColumns: new Set(["-1,0"]),
      knowledge: { complete: true, editedColumns: new Set(), excludedBounds: [] },
      radius: 48,
      mobile: true,
    }),
  );
  expect(data.exactPatchColumns).toContain("0,0");
  // Actual opening at (8,8) must not acquire even a single top triangle.
  for (let i = 0; i < data.index.length; i += 3) {
    const ids = [data.index[i], data.index[i + 1], data.index[i + 2]].map((v) => v * 3);
    const xs = ids.map((k) => data.position[k] + data.origin[0]),
      zs = ids.map((k) => data.position[k + 2] + data.origin[1]);
    const containsOpening =
      Math.min(...xs) < 8.5 &&
      Math.max(...xs) > 8.5 &&
      Math.min(...zs) < 8.5 &&
      Math.max(...zs) > 8.5;
    expect(containsOpening).toBe(false);
  }
  expect(data.columns).not.toContain("-1,0");
  expect(data.columns).toContain("-1,1");
  const vertices = new Set<string>();
  for (let i = 0; i < data.position.length; i += 3)
    vertices.add(
      terrainColumnKey(data.position[i] + data.origin[0], data.position[i + 2] + data.origin[1]),
    );
  for (let x = -16; x <= 0; x++) expect(vertices.has(terrainColumnKey(x, 16))).toBe(true);
});
it("uses finite budgets, coarser mobile sampling, a single non-pickable mesh and borrowed material", () => {
  const flat = {
    surfaceHeight: () => 1,
    sampleBase: ([, y]) => (y >= 1 ? TerrainMaterial.Air : TerrainMaterial.Grass),
  } satisfies DistantSurfaceAuthority;
  const common = options({
    authority: flat,
    radius: 1e9,
    nearOwnedColumns: new Set(["-1,0"]),
    knowledge: { complete: true, editedColumns: new Set(), excludedBounds: [] },
    renderOrigin: [-64, 16],
  });
  const a = buildDistantTerrainRelief(common),
    b = buildDistantTerrainRelief({ ...common, mobile: true });
  expect(a.columns).toEqual(b.columns);
  expect(a.exactPatchColumns.length).toBeLessThanOrEqual(80);
  expect(b.exactPatchColumns.length).toBeLessThanOrEqual(48);
  expect(a.columns.length).toBeLessThan(729);
  expect(a.index.length / 3).toBeLessThan(25_000);
  expect(b.index.length).toBeLessThan(a.index.length / 2);
  expect(b.sampled).toBeLessThan(a.sampled);
  const material = new T.MeshStandardMaterial({ vertexColors: true });
  const layer = createDistantTerrainRelief({ ...common, mobile: true }, material);
  expect(layer.mesh.position.toArray()).toEqual([48, 0, -16]);
  expect(layer.mesh.castShadow).toBe(false);
  expect(layer.mesh.receiveShadow).toBe(false);
  const hits: T.Intersection[] = [];
  layer.mesh.raycast(new T.Raycaster(), hits);
  expect(hits).toHaveLength(0);
  let geom = 0,
    mat = 0;
  layer.mesh.geometry.addEventListener("dispose", () => geom++);
  material.addEventListener("dispose", () => mat++);
  layer.dispose();
  layer.dispose();
  expect([geom, mat]).toEqual([1, 0]);
  material.dispose();
});
