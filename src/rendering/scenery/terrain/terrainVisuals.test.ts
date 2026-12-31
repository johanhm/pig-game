import * as T from "three";
import { expect, it } from "vitest";
import {
  CHUNK_SIZE,
  TerrainMaterial,
  emptyJournal,
  terrainHeight,
  type TerrainSpec,
} from "../../../domain/terrain";
import { executeTerrainMesh, terrainMeshJob } from "./terrainMeshJob";
import { meshVoxelChunk, paddedIndex, type PaddedVoxelChunk } from "./voxelMesher";
import {
  createTerrainVisualMaterials,
  createTerrainSurfaceMaterial,
  extendTerrainVisualShaders,
  periodicTerrainNoise,
  TERRAIN_TEXTURE_SIZE,
} from "./terrainVisualMaterial";
import {
  collectTerrainVisualSamples,
  createTerrainVisualDetailLayer,
  planTerrainVisualDetails,
} from "./terrainVisualDetails";
import { terrainVisualAtmosphere } from "./terrainVisualAtmosphere";
const spec: TerrainSpec = { seed: 42, generatorVersion: 1 };
it("procedural texels are deterministic and periodic, with one shared bounded texture and disposal", () => {
  for (const uv of [
    [0.025, 0.992],
    [-0.32, 1.44],
    [0, 0],
    [0.5, 0.5],
  ])
    expect(periodicTerrainNoise(uv[0], uv[1], 9, 47)).toBeCloseTo(
      periodicTerrainNoise(uv[0] + 1, uv[1] - 1, 9, 47),
      12,
    );
  const a = createTerrainVisualMaterials(),
    b = createTerrainSurfaceMaterial();
  expect(a.texture.image.data).toEqual(b.texture.image.data);
  const bytes = a.texture.image.data;
  if (!(bytes instanceof Uint8Array)) throw new Error("Missing procedural texture bytes");
  expect(bytes.length).toBe(TERRAIN_TEXTURE_SIZE ** 2 * 4);
  expect(new Set(bytes).size).toBeGreaterThan(100);
  expect(a.texture.wrapS).toBe(T.RepeatWrapping);
  expect(a.texture.wrapT).toBe(T.RepeatWrapping);
  expect(a.terrain.vertexColors).toBe(true);
  expect(a.gravelRoad.vertexColors).toBe(false);
  let tex = 0,
    terrain = 0,
    road = 0;
  a.texture.addEventListener("dispose", () => tex++);
  a.terrain.addEventListener("dispose", () => terrain++);
  a.gravelRoad.addEventListener("dispose", () => road++);
  a.dispose();
  a.dispose();
  b.dispose();
  expect([tex, terrain, road]).toEqual([1, 1, 1]);
});
it("shader keeps canonical vertex position/normal path and uses at most two texture samples", () => {
  for (const kind of ["terrain", "gravel-road"] as const) {
    const source = T.ShaderLib.standard;
    const shaders = extendTerrainVisualShaders(source.vertexShader, source.fragmentShader, kind);
    expect(shaders.vertexShader).toContain("#include <project_vertex>");
    expect(shaders.vertexShader).toContain("modelMatrix * vec4(transformed, 1.0)");
    expect(shaders.vertexShader).toContain("#include <beginnormal_vertex>");
    expect(shaders.vertexShader).not.toContain("transformed +=");
    expect(shaders.fragmentShader.match(/texture2D\(terrainGrain/g)?.length).toBe(2);
    expect(shaders.fragmentShader).toContain("#include <color_fragment>");
    expect(shaders.fragmentShader).toContain("#include <fog_fragment>");
  }
  expect(() => extendTerrainVisualShaders("invalid", "invalid", "terrain")).toThrow();
});
function surfaceWithHole(): PaddedVoxelChunk {
  const size = CHUNK_SIZE,
    materials = new Uint8Array((size + 2) ** 3);
  for (let x = -1; x <= size; x++)
    for (let z = -1; z <= size; z++)
      for (let y = -1; y < 1; y++)
        if (!(x === 4 && z === 5 && y === 0))
          materials[paddedIndex(size, x, y, z)] =
            y === 0 ? TerrainMaterial.Grass : TerrainMaterial.Soil;
  return { size, materials };
}
it("surface detail samples are identical for detailed/merged faces, exclude real holes and preserve mesher buffers", () => {
  const chunk = surfaceWithHole(),
    origin = [-16, 0, 32] as const;
  const high = meshVoxelChunk(chunk, "detailed"),
    merged = meshVoxelChunk(chunk, "merged");
  const before = high.position.slice();
  const a = collectTerrainVisualSamples(high, origin),
    b = collectTerrainVisualSamples(merged, origin);
  expect(a).toEqual(b);
  expect(a).toHaveLength(255);
  expect(a.some((s) => s.position[0] === -11.5 && s.position[2] === 37.5)).toBe(false);
  expect(a.every((s) => s.position[1] === 1)).toBe(true);
  expect(high.position).toEqual(before);
  const actual = executeTerrainMesh({
    token: 1,
    job: terrainMeshJob(
      spec,
      [0, Math.floor(terrainHeight(spec, 0, 0) / CHUNK_SIZE), 0],
      emptyJournal(),
      "merged",
    ),
  });
  const samples = collectTerrainVisualSamples(actual.buffers, actual.origin);
  expect(samples.length).toBeGreaterThan(0);
  expect(
    samples.every(
      (s) =>
        s.position[1] ===
        terrainHeight(spec, Math.floor(s.position[0]), Math.floor(s.position[2])) + 1,
    ),
  ).toBe(true);
});
it("details obey exact known surface, exclusions, focus and budgets with two draws maximum", () => {
  const high = meshVoxelChunk(surfaceWithHole(), "detailed"),
    samples = collectTerrainVisualSamples(high, [0, 0, 0]);
  const options = {
    focus: [8, 1, 8] as const,
    seed: 42,
    radius: 12,
    maxTufts: 20,
    maxPebbles: 5,
    exclusions: [{ minX: 4, maxX: 8, minZ: 0, maxZ: 16 }],
  };
  const first = planTerrainVisualDetails(samples, options),
    reverse = planTerrainVisualDetails([...samples].reverse(), options);
  expect(first).toEqual(reverse);
  expect(first.length).toBeGreaterThan(0);
  expect(first.filter((i) => i.kind === "tuft").length).toBeLessThanOrEqual(20);
  expect(first.filter((i) => i.kind === "pebble").length).toBeLessThanOrEqual(5);
  expect(first.every((i) => i.position[0] < 3.78 || i.position[0] > 8.22)).toBe(true);
  expect(first.every((i) => i.position[1] === 1.015)).toBe(true);
  const layer = createTerrainVisualDetailLayer(first);
  expect(layer.group.children.length).toBeLessThanOrEqual(2);
  let freed = 0;
  layer.group.children.forEach((child) => {
    if (child instanceof T.InstancedMesh) {
      expect(child.castShadow).toBe(false);
      child.geometry.addEventListener("dispose", () => freed++);
    }
  });
  const groups = layer.group.children.length;
  layer.dispose();
  layer.dispose();
  expect(freed).toBe(groups);
  expect(layer.group.children.length).toBe(0);
});
it("surface and cave atmospheres stay bounded by real resident horizon, with mobile shadow budget", () => {
  const surface = terrainVisualAtmosphere({ visibleRadius: 40, mobile: true });
  expect(surface.fog.color).toBe(surface.sky);
  expect(surface.fog.near).toBeLessThan(surface.fog.far);
  expect(surface.fog.far).toBeLessThan(45);
  expect(surface.sun.shadowMapSize).toBe(1024);
  const mountain = terrainVisualAtmosphere({ visibleRadius: 120 });
  expect(mountain.fog.far).toBeGreaterThan(100);
  expect(mountain.sun.shadowHalfSpan).toBeLessThanOrEqual(42);
  const cave = terrainVisualAtmosphere({ underground: true, visibleRadius: 24, mobile: true });
  expect(cave.fog.color).toBe(cave.sky);
  expect(cave.sun.intensity).toBeLessThan(surface.sun.intensity);
  expect(cave.fog.far).toBeLessThan(surface.fog.far);
});
