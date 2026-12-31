import {
  CHUNK_SIZE,
  CHUNK_VOLUME,
  chunkOrigin,
  isCellCoord,
  type CellCoord,
  type ChunkCoord,
} from "./coordinates";

export const GENERATOR_VERSION = 1;
export const MOUNTAIN_GENERATOR_VERSION = 3;
// Raw 2 is intentionally unused: persisted composed V2 already owns that ID.
export type TerrainSpec =
  | { readonly seed: number; readonly generatorVersion: typeof GENERATOR_VERSION }
  | { readonly seed: number; readonly generatorVersion: typeof MOUNTAIN_GENERATOR_VERSION };
export const TerrainMaterial = Object.freeze({
  Air: 0,
  Grass: 1,
  Soil: 2,
  Stone: 3,
  Gem: 4,
  Bedrock: 5,
} as const);
export type TerrainMaterial = (typeof TerrainMaterial)[keyof typeof TerrainMaterial];
export const BEDROCK_Y = -96;

export function isTerrainMaterial(value: unknown): value is TerrainMaterial {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= TerrainMaterial.Bedrock
  );
}
export function decodeTerrainSpec(value: unknown): TerrainSpec | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("seed" in value) ||
    !("generatorVersion" in value)
  )
    return null;
  const { seed, generatorVersion } = value;
  if (
    typeof seed !== "number" ||
    !Number.isInteger(seed) ||
    seed < 0 ||
    seed > 0xffffffff ||
    (generatorVersion !== GENERATOR_VERSION && generatorVersion !== MOUNTAIN_GENERATOR_VERSION)
  )
    return null;
  return { seed: seed >>> 0, generatorVersion };
}
function assertSpec(spec: TerrainSpec): void {
  if (!decodeTerrainSpec(spec)) throw new RangeError("Unknown terrain seed or generator version");
}

// Frozen V1 arithmetic. Independent salts separate heights, chambers, entrances,
// links and gems. All hash operations have defined ECMAScript uint32 semantics.
function mix(value: number): number {
  value = Math.imul(value ^ (value >>> 16), 0x7feb352d);
  value = Math.imul(value ^ (value >>> 15), 0x846ca68b);
  return (value ^ (value >>> 16)) >>> 0;
}
function spatialHash(seed: number, x: number, y: number, z: number, salt: number): number {
  return mix(
    mix(seed ^ 0x9e3779b9 ^ salt) ^ mix(x ^ 0xa341316c) ^ mix(y ^ 0xc8013ea4) ^ mix(z ^ 0xad90777d),
  );
}
function unitHash(seed: number, x: number, y: number, z: number, salt: number): number {
  return spatialHash(seed, x, y, z, salt) / 0x100000000;
}
function smooth(fraction: number): number {
  return fraction * fraction * (3 - 2 * fraction);
}
function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
function valueNoise(seed: number, x: number, z: number, spacing: number, salt: number): number {
  const gx = Math.floor(x / spacing),
    gz = Math.floor(z / spacing);
  const fx = smooth(x / spacing - gx),
    fz = smooth(z / spacing - gz);
  const a = unitHash(seed, gx, 0, gz, salt),
    b = unitHash(seed, gx + 1, 0, gz, salt);
  const c = unitHash(seed, gx, 0, gz + 1, salt),
    d = unitHash(seed, gx + 1, 0, gz + 1, salt);
  return lerp(lerp(a, b, fx), lerp(c, d, fx), fz);
}
function heightV1(seed: number, x: number, z: number): number {
  return Math.floor(
    12 * (valueNoise(seed, x, z, 64, 101) - 0.5) + 4 * (valueNoise(seed, x, z, 16, 102) - 0.5),
  );
}
// V3 is a distinct height field, never an update to persisted V1 terrain.
// Rounded, jittered massifs blend by maximum (not sum), leaving genuine valleys
// between ranges. The smooth radial profile has bounded derivative 1.5*A/R.
const MOUNTAIN_CELL = 512;
export const MOUNTAIN_MAX_SURFACE = 114;
export const MOUNTAIN_MIN_SURFACE = -6;
function massif(
  x: number,
  z: number,
  cx: number,
  cz: number,
  radius: number,
  peak: number,
  angle = 0,
  stretch = 1,
) {
  const dx = x - cx,
    dz = z - cz,
    cos = Math.cos(angle),
    sin = Math.sin(angle);
  // Elongate one axis, never squeeze either; this cannot increase the maximum
  // slope of the circular profile. Oriented overlapping shapes form ridgelines.
  const along = (cos * dx + sin * dz) / stretch,
    across = -sin * dx + cos * dz;
  const distance = Math.hypot(along, across);
  return peak * (1 - smooth(Math.min(1, distance / radius)));
}
function heightV3(seed: number, x: number, z: number): number {
  const gx = Math.floor(x / MOUNTAIN_CELL),
    gz = Math.floor(z / MOUNTAIN_CELL);
  // A real, nearby southern ridge makes the starter countryside visibly hilly
  // while all authored starter farm candidate zones stay primarily in valleys.
  let mountain = massif(
    x,
    z,
    -24 + 48 * unitHash(seed, 0, 0, 0, 401),
    160 + 20 * unitHash(seed, 0, 0, 0, 402),
    170,
    60 + 10 * unitHash(seed, 0, 0, 0, 403),
  );
  // Two lower asymmetric shoulders form separate summits and a saddle. They
  // remain real volumetric terrain and don't add slopes to the main summit.
  mountain = Math.max(
    mountain,
    massif(
      x,
      z,
      116 + 18 * unitHash(seed, 0, 0, 0, 404),
      178 + 28 * unitHash(seed, 0, 0, 0, 405),
      155,
      52 + 9 * unitHash(seed, 0, 0, 0, 406),
      -0.35,
      1.18,
    ),
    massif(
      x,
      z,
      -115 + 14 * unitHash(seed, 0, 0, 0, 407),
      214 + 24 * unitHash(seed, 0, 0, 0, 408),
      145,
      40 + 12 * unitHash(seed, 0, 0, 0, 409),
      0.48,
      1.24,
    ),
  );
  for (let rx = gx - 1; rx <= gx + 1; rx++)
    for (let rz = gz - 1; rz <= gz + 1; rz++) {
      const cx = (rx + 0.5) * MOUNTAIN_CELL + 144 * (unitHash(seed, rx, 0, rz, 411) - 0.5),
        cz = (rz + 0.5) * MOUNTAIN_CELL + 144 * (unitHash(seed, rx, 0, rz, 412) - 0.5);
      const near = Math.hypot(cx, cz) < 400;
      const peak = (near ? 16 : 80) + (near ? 12 : 28) * unitHash(seed, rx, 0, rz, 413);
      const radius = 275 + 47 * unitHash(seed, rx, 0, rz, 414);
      const angle = Math.PI * unitHash(seed, rx, 0, rz, 415);
      const stretch = 1.15 + 0.45 * unitHash(seed, rx, 0, rz, 416);
      mountain = Math.max(mountain, massif(x, z, cx, cz, radius, peak, angle, stretch));
    }
  const foothills =
    7 * (valueNoise(seed, x, z, 128, 421) - 0.5) +
    2.5 * (valueNoise(seed, x, z, 48, 422) - 0.5) +
    (valueNoise(seed, x, z, 16, 423) - 0.5);
  // Global real-valued height is Lipschitz < 1 on each cardinal axis:
  // max(1.5*70/170, 1.5*108/275, 1.5*61/155) + 1.5*(7/128+2.5/48+1/16) < 0.88.
  // Therefore adjacent integer surface columns differ by at most one metre,
  // fitting exactly the avatar's existing one-voxel step-up.
  return Math.floor(mountain + foothills);
}
function heightFor(spec: TerrainSpec, x: number, z: number): number {
  return spec.generatorVersion === MOUNTAIN_GENERATOR_VERSION
    ? heightV3(spec.seed, x, z)
    : heightV1(spec.seed, x, z);
}
export function terrainHeight(spec: TerrainSpec, x: number, z: number): number {
  assertSpec(spec);
  if (!isCellCoord([x, 0, z])) throw new RangeError("Invalid terrain surface coordinate");
  return heightFor(spec, x, z);
}

const MACRO_SIZE = 64;
export interface TerrainFeature {
  readonly id: string;
  readonly kind: "chamber" | "tunnel" | "entrance";
  readonly from: CellCoord;
  readonly to: CellCoord;
  readonly radius: number;
}
function chamber(seed: number, rx: number, rz: number): TerrainFeature | null {
  if (unitHash(seed, rx, 0, rz, 201) > 0.46) return null;
  const position: CellCoord = [
    rx * MACRO_SIZE + 12 + (spatialHash(seed, rx, 0, rz, 202) % 40),
    -22 - (spatialHash(seed, rx, 0, rz, 203) % 13),
    rz * MACRO_SIZE + 12 + (spatialHash(seed, rx, 0, rz, 204) % 40),
  ];
  return {
    id: `cave.v1.${seed}.${rx},${rz}`,
    kind: "chamber",
    from: position,
    to: position,
    radius: 5 + (spatialHash(seed, rx, 0, rz, 205) % 5),
  };
}
function inLattice(feature: TerrainFeature): boolean {
  return isCellCoord(feature.from) && isCellCoord(feature.to);
}
function regionalFeatures(seed: number, rx: number, rz: number): TerrainFeature[] {
  const center = chamber(seed, rx, rz);
  if (!center || !inLattice(center)) return [];
  const result = [center];
  for (const [dx, dz, salt] of [
    [1, 0, 211],
    [0, 1, 212],
  ]) {
    const next = chamber(seed, rx + dx, rz + dz);
    if (next && inLattice(next) && unitHash(seed, rx, 0, rz, salt) < 0.75) {
      result.push({
        id: `${center.id}.link.${dx},${dz}`,
        kind: "tunnel",
        from: center.from,
        to: next.from,
        radius: 2 + (spatialHash(seed, rx, 0, rz, salt + 20) % 2),
      });
    }
  }
  if (unitHash(seed, rx, 0, rz, 213) < 0.42) {
    const x = center.from[0] - 8,
      z = center.from[2] + 8;
    const entrance: TerrainFeature = {
      id: `${center.id}.entrance`,
      kind: "entrance",
      from: center.from,
      to: [x, heightV1(seed, x, z) + 2, z],
      radius: 2,
    };
    if (inLattice(entrance)) result.push(entrance);
  }
  return result;
}
const MOUNTAIN_CAVE_REGION = 96;
function mountainChamber(seed: number, rx: number, rz: number): TerrainFeature | null {
  if (unitHash(seed, rx, 0, rz, 431) > 0.68) return null;
  const x = rx * MOUNTAIN_CAVE_REGION + 24 + (spatialHash(seed, rx, 0, rz, 432) % 48);
  const z = rz * MOUNTAIN_CAVE_REGION + 24 + (spatialHash(seed, rx, 0, rz, 433) % 48);
  const localFloor = Math.min(
    heightV3(seed, x, z),
    ...[
      [-12, 0],
      [12, 0],
      [0, -12],
      [0, 12],
    ].map(([dx, dz]) => heightV3(seed, x + dx, z + dz)),
  );
  const position: CellCoord = [x, localFloor - 12 - (spatialHash(seed, rx, 0, rz, 434) % 5), z];
  return {
    id: `cave.v3.${seed}.${rx},${rz}`,
    kind: "chamber",
    from: position,
    to: position,
    radius: 5 + (spatialHash(seed, rx, 0, rz, 435) % 3),
  };
}
function computeMountainRegionalFeatures(seed: number, rx: number, rz: number): TerrainFeature[] {
  const center = mountainChamber(seed, rx, rz);
  if (!center || !inLattice(center)) return [];
  const result = [center];
  // Every chosen link is genuinely underground. An entrance never becomes an
  // accidental exposed trench because a straight segment crosses another valley.
  for (const [dx, dz, salt] of [
    [1, 0, 441],
    [0, 1, 442],
  ]) {
    const next = mountainChamber(seed, rx + dx, rz + dz);
    if (!next || !inLattice(next) || unitHash(seed, rx, 0, rz, salt) > 0.84) continue;
    const distance = Math.hypot(next.from[0] - center.from[0], next.from[2] - center.from[2]);
    if (Math.abs(next.from[1] - center.from[1]) / distance > 0.65) continue;
    const steps = Math.ceil(distance / 4);
    let sealed = true;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const x = Math.round(lerp(center.from[0], next.from[0], t));
      const z = Math.round(lerp(center.from[2], next.from[2], t));
      if (heightV3(seed, x, z) - lerp(center.from[1], next.from[1], t) < 6) {
        sealed = false;
        break;
      }
    }
    if (sealed)
      result.push({
        id: `${center.id}.link.${dx},${dz}`,
        kind: "tunnel",
        from: center.from,
        to: next.from,
        radius: 3,
      });
  }
  // An angled access passage joins the chamber to an actual surface cell. Keep
  // the immediate hub free of entrance hazards, without barring underground caves.
  if (Math.hypot(center.from[0], center.from[2]) < 65 || unitHash(seed, rx, 0, rz, 443) > 0.56)
    return result;
  const turns = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ];
  const start = spatialHash(seed, rx, 0, rz, 444) % 4;
  for (let turn = 0; turn < 4; turn++) {
    const [dx, dz] = turns[(start + turn) % 4];
    const x = center.from[0] + 32 * dx,
      z = center.from[2] + 32 * dz;
    const end: CellCoord = [x, heightV3(seed, x, z) + 1, z];
    if (!isCellCoord(end) || Math.abs(end[1] - center.from[1]) > 20) continue;
    let enclosed = true;
    for (let i = 4; i <= 20; i += 4) {
      const t = i / 32;
      if (
        heightV3(seed, center.from[0] + i * dx, center.from[2] + i * dz) -
          lerp(center.from[1], end[1], t) <
        4
      ) {
        enclosed = false;
        break;
      }
    }
    if (!enclosed) continue;
    result.push({
      id: `${center.id}.entrance`,
      kind: "entrance",
      from: center.from,
      to: end,
      radius: 3,
    });
    break;
  }
  return result;
}
// A fixed-size deterministic feature cache amortizes repeated scalar collision
// and site-planning queries without growing with explored distance. Freeze cached
// descriptors so public read APIs cannot poison later generation by mutation.
const mountainFeatureCache = new Map<string, readonly TerrainFeature[]>();
function mountainRegionalFeatures(seed: number, rx: number, rz: number): readonly TerrainFeature[] {
  const key = `${seed},${rx},${rz}`,
    old = mountainFeatureCache.get(key);
  if (old) {
    mountainFeatureCache.delete(key);
    mountainFeatureCache.set(key, old);
    return old;
  }
  const features = Object.freeze(
    computeMountainRegionalFeatures(seed, rx, rz).map((f) =>
      Object.freeze({
        ...f,
        from: Object.freeze(f.from),
        to: Object.freeze(f.to),
      }),
    ),
  );
  mountainFeatureCache.set(key, features);
  if (mountainFeatureCache.size > 128)
    mountainFeatureCache.delete(mountainFeatureCache.keys().next().value!);
  return features;
}
function overlaps(feature: TerrainFeature, low: CellCoord, high: CellCoord): boolean {
  return low.every(
    (coordinate, axis) =>
      coordinate <= Math.max(feature.from[axis], feature.to[axis]) + feature.radius &&
      high[axis] >= Math.min(feature.from[axis], feature.to[axis]) - feature.radius,
  );
}
function nearbyFeatures(spec: TerrainSpec, low: CellCoord, high: CellCoord): TerrainFeature[] {
  const mountain = spec.generatorVersion === MOUNTAIN_GENERATOR_VERSION;
  if (mountain ? low[1] > MOUNTAIN_MAX_SURFACE + 4 || high[1] < -40 : low[1] > 12 || high[1] < -45)
    return [];
  const size = mountain ? MOUNTAIN_CAVE_REGION : MACRO_SIZE;
  const features: TerrainFeature[] = [];
  // Chamber endpoints stay in their macro-region and links connect only adjacent
  // east/south regions. The surrounding macro-region halo covers all possible
  // intersecting feature owners, even on negative boundaries.
  for (let rx = Math.floor(low[0] / size) - 1; rx <= Math.floor(high[0] / size) + 1; rx++) {
    for (let rz = Math.floor(low[2] / size) - 1; rz <= Math.floor(high[2] / size) + 1; rz++) {
      for (const feature of mountain
        ? mountainRegionalFeatures(spec.seed, rx, rz)
        : regionalFeatures(spec.seed, rx, rz))
        if (overlaps(feature, low, high)) features.push(feature);
    }
  }
  return features;
}
/** Descriptors are stable IDs; a spanning feature can appear in both chunks. */
export function chunkFeatures(spec: TerrainSpec, coord: ChunkCoord): readonly TerrainFeature[] {
  assertSpec(spec);
  const low = chunkOrigin(coord);
  const high: CellCoord = [
    low[0] + CHUNK_SIZE - 1,
    low[1] + CHUNK_SIZE - 1,
    low[2] + CHUNK_SIZE - 1,
  ];
  return nearbyFeatures(spec, low, high);
}
/** Surface planning checks the full vertical cave envelope exactly once per XZ
 * chunk instead of guessing that openings occur at sea level. */
export function surfaceColumnFeatures(
  spec: TerrainSpec,
  x: number,
  z: number,
): readonly TerrainFeature[] {
  assertSpec(spec);
  const [ox, , oz] = chunkOrigin([x, 0, z]);
  const low: CellCoord = [ox, -48, oz];
  const high: CellCoord = [ox + CHUNK_SIZE - 1, MOUNTAIN_MAX_SURFACE + 4, oz + CHUNK_SIZE - 1];
  return nearbyFeatures(spec, low, high);
}
function inFeature(x: number, y: number, z: number, feature: TerrainFeature): boolean {
  const [ax, ay, az] = feature.from,
    [bx, by, bz] = feature.to;
  const dx = bx - ax,
    dy = by - ay,
    dz = bz - az,
    length2 = dx * dx + dy * dy + dz * dz;
  const t =
    length2 === 0
      ? 0
      : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / length2));
  const u = x - ax - t * dx,
    v = y - ay - t * dy,
    w = z - az - t * dz;
  return u * u + v * v + w * w <= feature.radius ** 2;
}
function materialV1(
  seed: number,
  x: number,
  y: number,
  z: number,
  height: number,
  features: readonly TerrainFeature[],
): TerrainMaterial {
  if (y <= BEDROCK_Y) return TerrainMaterial.Bedrock;
  if (y > height || features.some((feature) => inFeature(x, y, z, feature)))
    return TerrainMaterial.Air;
  if (y === height) return TerrainMaterial.Grass;
  if (y >= height - 3) return TerrainMaterial.Soil;
  if (y < -12 && spatialHash(seed, x, y, z, 301) % 137 === 0) return TerrainMaterial.Gem;
  return TerrainMaterial.Stone;
}
export function sampleBaseCell(spec: TerrainSpec, cell: CellCoord): TerrainMaterial {
  assertSpec(spec);
  if (!isCellCoord(cell)) throw new RangeError("Cell address outside terrain lattice");
  const [x, y, z] = cell;
  return materialV1(spec.seed, x, y, z, heightFor(spec, x, z), nearbyFeatures(spec, cell, cell));
}
/** Bounded allocation, independent of explored world area. */
export function generateBaseMaterials(spec: TerrainSpec, coord: ChunkCoord): Uint8Array {
  const [ox, oy, oz] = chunkOrigin(coord);
  const features = chunkFeatures(spec, coord);
  const materials = new Uint8Array(CHUNK_VOLUME);
  for (let z = 0; z < CHUNK_SIZE; z++) {
    for (let x = 0; x < CHUNK_SIZE; x++) {
      const height = heightFor(spec, ox + x, oz + z);
      for (let y = 0; y < CHUNK_SIZE; y++) {
        materials[x + CHUNK_SIZE * (y + CHUNK_SIZE * z)] = materialV1(
          spec.seed,
          ox + x,
          oy + y,
          oz + z,
          height,
          features,
        );
      }
    }
  }
  return materials;
}
