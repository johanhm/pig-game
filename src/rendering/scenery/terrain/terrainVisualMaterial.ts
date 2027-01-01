import * as T from "three";
/** Original seamless procedural data texture. 64 KiB base level / ~85 KiB with mipmaps.
 * It encodes neutral macro mottling, fine grit and stone grain, NOT geometry or physics. */
export const TERRAIN_TEXTURE_SIZE = 128;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const wrap = (n: number, period: number) => ((n % period) + period) % period;
function hash(x: number, z: number, salt: number) {
  let n = Math.imul(x ^ salt, 0x9e3779b1) ^ Math.imul(z + 0x9e37, 0x85ebca77);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
/** Continuous periodic noise over one unit tile. Integer frequencies ensure that
 * opposite tile coordinates and derivatives match, including negative positions. */
export function periodicTerrainNoise(u: number, v: number, cells: number, salt: number): number {
  const x = u * cells,
    z = v * cells,
    ix = Math.floor(x),
    iz = Math.floor(z),
    fx = smooth(x - ix),
    fz = smooth(z - iz);
  const at = (a: number, b: number) => hash(wrap(a, cells), wrap(b, cells), salt);
  return mix(mix(at(ix, iz), at(ix + 1, iz), fx), mix(at(ix, iz + 1), at(ix + 1, iz + 1), fx), fz);
}
export function createTerrainDetailTexture(): T.DataTexture {
  const size = TERRAIN_TEXTURE_SIZE,
    bytes = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size,
        v = (y + 0.5) / size,
        index = (y * size + x) * 4;
      const meadow =
        0.66 * periodicTerrainNoise(u, v, 4, 19) + 0.34 * periodicTerrainNoise(u, v, 9, 47);
      const grit =
        0.45 * periodicTerrainNoise(u, v, 17, 89) + 0.55 * periodicTerrainNoise(u, v, 42, 131);
      const granite =
        0.54 * periodicTerrainNoise(u, v, 7, 97) + 0.46 * periodicTerrainNoise(u, v, 27, 163);
      bytes[index] = Math.round(255 * meadow);
      bytes[index + 1] = Math.round(255 * grit);
      bytes[index + 2] = Math.round(255 * granite);
      bytes[index + 3] = 255;
    }
  const texture = new T.DataTexture(bytes, size, size, T.RGBAFormat, T.UnsignedByteType);
  texture.name = "OriginalNordicTerrainGrain";
  texture.wrapS = T.RepeatWrapping;
  texture.wrapT = T.RepeatWrapping;
  texture.magFilter = T.LinearFilter;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.colorSpace = T.NoColorSpace;
  texture.needsUpdate = true;
  return texture;
}
export type TerrainVisualMaterialKind = "terrain" | "gravel-road";
function replaceOnce(source: string, token: string, extra: string): string {
  if (source.split(token).length !== 2) throw new Error(`Terrain shader expected one ${token}`);
  return source.replace(token, extra);
}
/** Preserve original geometry/normals and existing authoritative linear vertex RGB.
 * Axis-aligned faces use the matching world-space planar projection; smooth V3
 * faces use a dominant-axis projection. Every sample is anchored to world position,
 * never vertex density or chunk-local UVs (no seams at detailed/merged boundaries). */
export function extendTerrainVisualShaders(
  vertexShader: string,
  fragmentShader: string,
  kind: TerrainVisualMaterialKind,
) {
  const varying = `varying vec3 vSurfaceWorld;\nvarying vec3 vSurfaceAxis;\n`;
  const vertex = replaceOnce(
    vertexShader,
    "#include <project_vertex>",
    `#include <project_vertex>\n vSurfaceWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\n vSurfaceAxis = normalize(mat3(modelMatrix) * normal);`,
  );
  const common = `
 vec3 surfaceAxis = normalize(vSurfaceAxis);
 vec3 absSurfaceAxis = abs(surfaceAxis);
 vec2 grainPlane = absSurfaceAxis.y >= max(absSurfaceAxis.x, absSurfaceAxis.z) ? vSurfaceWorld.xz : (absSurfaceAxis.x >= absSurfaceAxis.z ? vSurfaceWorld.zy : vSurfaceWorld.xy);
 vec3 landscapeMacro = texture2D(terrainGrain, vSurfaceWorld.xz * 0.048).rgb;
 vec3 landscapeDetail = texture2D(terrainGrain, grainPlane * 0.72).rgb;
 float macroTone = landscapeMacro.r - 0.5;
 float gritTone = landscapeDetail.g - 0.5;
 float rockTone = landscapeDetail.b - 0.5;
 `;
  const terrain = `
 // The mesher's palette is linear RGB; classify by relative channel relation so
 // its existing directional shade does not change the terrain material identity.
 vec3 baseTerrain = diffuseColor.rgb;
 float isGem = step(baseTerrain.r * 2.0, baseTerrain.g) * step(baseTerrain.g * 0.82, baseTerrain.b);
 float isGrass = step(baseTerrain.r * 1.25, baseTerrain.g) * step(baseTerrain.b * 1.42, baseTerrain.g) * (1.0 - isGem);
 float isSoil = step(baseTerrain.g * 1.24, baseTerrain.r) * step(baseTerrain.b * 1.3, baseTerrain.g);
 float isRock = max(0.0, 1.0 - max(max(isGrass,isSoil),isGem));
 float upFacing = max(0.0, surfaceAxis.y);
 float elevation = smoothstep(18.0, 92.0, vSurfaceWorld.y);
 // Moss/sunlit straw mottling rather than an arbitrary biome transition. Darker
 // grass on exposed side slopes; taller actual terrain gets cooler exposed stone.
 vec3 greenHue = vec3(1.0 + macroTone * 0.39 + elevation * 0.07, 1.0 + macroTone * 0.09, 1.0 - macroTone * 0.23 + elevation * 0.10);
 float greenTone = 0.91 + macroTone * 0.34 + gritTone * 0.24 + upFacing * 0.10;
 float earthLayer = sin(vSurfaceWorld.y * 2.8 + landscapeMacro.b * 3.8) * 0.055;
 vec3 earthHue = vec3(1.02 + macroTone * 0.20, 1.0 + macroTone * 0.06, 0.94 + macroTone * 0.12);
 float earthTone = 0.89 + macroTone * 0.29 + gritTone * 0.30 + earthLayer;
 vec3 stoneHue = vec3(0.98 + rockTone * 0.12, 1.0 + macroTone * 0.06, 1.02 - rockTone * 0.08 + elevation * 0.08);
 float stoneTone = 0.87 + macroTone * 0.33 + gritTone * 0.29 + rockTone * 0.19;
 vec3 variation = isGrass * greenHue * greenTone + isSoil * earthHue * earthTone + isRock * stoneHue * stoneTone + isGem * vec3(0.98 + gritTone * 0.10);
 diffuseColor.rgb *= clamp(variation, vec3(0.65), vec3(1.30));
 // Seasonal color is visual only, layered onto the existing authoritative material.
 diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.12,1.08,0.92), isGrass * seasonSpring * 0.65);
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.38,0.20,0.065) * (0.9 + macroTone * 0.36), isGrass * seasonAutumn * 0.77);
 float snowCover = seasonCover * smoothstep(0.34,0.86,upFacing) * (1.0-isGem) * (0.88+macroTone*0.16);
 diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.82,0.89,0.95) * (0.94 + gritTone*0.13), clamp(snowCover,0.0,1.0));
 `;
  const road = `
 float gravelTone = 0.93 + macroTone * 0.23 + gritTone * 0.42 + rockTone * 0.15;
 diffuseColor.rgb *= vec3(gravelTone * 1.02, gravelTone, gravelTone * 0.95);
 `;
  const fragment = replaceOnce(
    fragmentShader,
    "#include <color_fragment>",
    `#include <color_fragment>\n${common}\n${kind === "terrain" ? terrain : road}`,
  );
  // The declarations are inserted ahead of Three's main function, without a new
  // material pass, extra attribute, vertex displacement or additional samples.
  return {
    vertexShader: varying + vertex,
    fragmentShader: `uniform sampler2D terrainGrain;\nuniform float seasonSpring;\nuniform float seasonAutumn;\nuniform float seasonCover;\n${varying}${fragment}`,
  };
}
export interface TerrainSeasonVisual {
  readonly spring: number;
  readonly autumn: number;
  readonly cover: number;
}
const seasonalUniforms = new WeakMap<
  T.MeshStandardMaterial,
  { spring: { value: number }; autumn: { value: number }; cover: { value: number } }
>();
export function setTerrainSeasonVisual(
  material: T.MeshStandardMaterial,
  season: TerrainSeasonVisual,
) {
  const uniforms = seasonalUniforms.get(material);
  if (!uniforms) return;
  uniforms.spring.value = season.spring;
  uniforms.autumn.value = season.autumn;
  uniforms.cover.value = season.cover;
}
function makeMaterial(
  texture: T.DataTexture,
  kind: TerrainVisualMaterialKind,
): T.MeshStandardMaterial {
  const material = new T.MeshStandardMaterial({
    name: kind === "terrain" ? "NordicLivingTerrain" : "NordicGravelRoad",
    color: kind === "terrain" ? 0xffffff : "#baa27e",
    vertexColors: kind === "terrain",
    roughness: 0.94,
    metalness: 0,
  });
  const season = { spring: { value: 0 }, autumn: { value: 0 }, cover: { value: 0 } };
  seasonalUniforms.set(material, season);
  material.onBeforeCompile = (shader) => {
    shader.uniforms.terrainGrain = { value: texture };
    shader.uniforms.seasonSpring = season.spring;
    shader.uniforms.seasonAutumn = season.autumn;
    shader.uniforms.seasonCover = season.cover;
    const revised = extendTerrainVisualShaders(shader.vertexShader, shader.fragmentShader, kind);
    shader.vertexShader = revised.vertexShader;
    shader.fragmentShader = revised.fragmentShader;
  };
  material.customProgramCacheKey = () => `pig-game-terrain-visual-v2/${kind}`;
  return material;
}
/** One owner, one shared texture, two optional terrain/graded-road materials.
 * Call dispose once after all attached meshes are removed; never per chunk. */
export function createTerrainVisualMaterials() {
  const texture = createTerrainDetailTexture(),
    terrain = makeMaterial(texture, "terrain"),
    gravelRoad = makeMaterial(texture, "gravel-road");
  let disposed = false;
  return {
    terrain,
    gravelRoad,
    texture,
    dispose() {
      if (!disposed) {
        disposed = true;
        terrain.dispose();
        gravelRoad.dispose();
        texture.dispose();
      }
    },
  };
}
/** Narrow constructor-friendly adapter for ChunkMeshStore. */
export function createTerrainSurfaceMaterial() {
  const texture = createTerrainDetailTexture(),
    material = makeMaterial(texture, "terrain");
  let disposed = false;
  return {
    material,
    texture,
    dispose() {
      if (!disposed) {
        disposed = true;
        material.dispose();
        texture.dispose();
      }
    },
  };
}
