import * as T from "three";
import type { WorldBounds } from "../../../domain/model";
import type { VoxelMeshBuffers } from "./voxelMesher";
type Point = readonly [number, number, number];
export interface TerrainVisualSample {
  readonly position: Point;
  readonly material: "grass" | "stone";
}
export interface TerrainDetailItem {
  readonly id: string;
  readonly kind: "tuft" | "pebble";
  readonly position: Point;
  readonly yaw: number;
  readonly scale: number;
  readonly color: string;
}
const tupleFinite = (p: Point) => p.length === 3 && p.every(Number.isFinite);
function unitHash(x: number, y: number, z: number, seed: number, salt: number) {
  let n =
    Math.imul(x ^ seed, 0x9e3779b1) ^ Math.imul(y ^ salt, 0x85ebca77) ^ Math.imul(z, 0xc2b2ae3d);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function triangleContains(x: number, z: number, a: Point, b: Point, c: Point) {
  const cross = (p: Point, q: Point) => (q[0] - p[0]) * (z - p[2]) - (q[2] - p[2]) * (x - p[0]);
  const s = [cross(a, b), cross(b, c), cross(c, a)];
  return s.every((v) => v >= -1e-7) || s.every((v) => v <= 1e-7);
}
function kindOf(r: number, g: number, b: number): TerrainVisualSample["material"] | null {
  if (g >= r * 1.25 && g >= b * 1.42 && !(g >= r * 2 && b >= g * 0.82)) return "grass";
  if (Math.max(r, g, b) - Math.min(r, g, b) < 0.06 && r > 0.18) return "stone";
  return null;
}
/** Recover deterministic per-cell top-face visual sample positions from actual
 * accepted render buffers. A merged triangle fan and unit faces yield identical
 * integer cell centers; never estimate terrain height or add decoration to holes.
 * Stone must be explicitly opted in by a caller that knows these faces are exterior. */
export function collectTerrainVisualSamples(
  buffers: VoxelMeshBuffers,
  origin: Point,
  { includeStone = false }: { includeStone?: boolean } = {},
): readonly TerrainVisualSample[] {
  if (!tupleFinite(origin)) throw new Error("Invalid terrain detail origin");
  const { position, normal, color, index } = buffers;
  if (
    position.length % 3 ||
    normal.length !== position.length ||
    color.length !== position.length ||
    index.length % 3
  )
    throw new Error("Invalid terrain detail buffers");
  const found = new Map<string, TerrainVisualSample>();
  const point = (i: number): Point => [
    origin[0] + position[i * 3],
    origin[1] + position[i * 3 + 1],
    origin[2] + position[i * 3 + 2],
  ];
  for (let t = 0; t < index.length; t += 3) {
    const ia = index[t],
      ib = index[t + 1],
      ic = index[t + 2];
    if (ia * 3 >= position.length || ib * 3 >= position.length || ic * 3 >= position.length)
      throw Error("Invalid detail triangle index");
    if (normal[ia * 3 + 1] < 0.99 || normal[ib * 3 + 1] < 0.99 || normal[ic * 3 + 1] < 0.99)
      continue;
    const kind = kindOf(color[ia * 3], color[ia * 3 + 1], color[ia * 3 + 2]);
    if (!kind || (kind === "stone" && !includeStone)) continue;
    const a = point(ia),
      b = point(ib),
      c = point(ic);
    if (
      ![a, b, c].every(tupleFinite) ||
      Math.abs(a[1] - b[1]) > 1e-6 ||
      Math.abs(a[1] - c[1]) > 1e-6
    )
      continue;
    const minX = Math.floor(Math.min(a[0], b[0], c[0])),
      maxX = Math.ceil(Math.max(a[0], b[0], c[0])),
      minZ = Math.floor(Math.min(a[2], b[2], c[2])),
      maxZ = Math.ceil(Math.max(a[2], b[2], c[2]));
    // Canonical 16 m chunks. Reject malformed, enormous visual bounds rather than
    // performing arbitrary user/worker-controlled sampling work.
    if (maxX - minX > 16 || maxZ - minZ > 16)
      throw Error("Terrain detail triangle exceeds chunk bounds");
    for (let x = minX; x < maxX; x++)
      for (let z = minZ; z < maxZ; z++)
        if (triangleContains(x + 0.5, z + 0.5, a, b, c)) {
          const id = `${x}:${a[1]}:${z}`;
          found.set(id, { position: [x + 0.5, a[1], z + 0.5], material: kind });
        }
  }
  return [...found.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([, value]) => value);
}
export interface TerrainDetailOptions {
  readonly focus: Point;
  readonly seed: number;
  readonly exclusions?: readonly WorldBounds[];
  readonly radius?: number;
  readonly maxTufts?: number;
  readonly maxPebbles?: number;
}
const greens = ["#597834", "#718940", "#82944d", "#9b9d54"] as const;
const stones = ["#8e8d7f", "#a19a88", "#777e78", "#a8a38e"] as const;
/** Bounded purely cosmetic detail plan, independent of input order. The caller
 * supplies current exact exposed faces and explicit road/site/entrance exclusions.
 * No claim/resource IDs, colliders, durable writes or replacement terrain. */
export function planTerrainVisualDetails(
  samples: readonly TerrainVisualSample[],
  options: TerrainDetailOptions,
): readonly TerrainDetailItem[] {
  if (!tupleFinite(options.focus) || !Number.isFinite(options.seed)) return [];
  const radius = Number.isFinite(options.radius)
    ? Math.max(0, Math.min(24, options.radius ?? 18))
    : 18;
  const maxTufts = Number.isFinite(options.maxTufts)
    ? Math.max(0, Math.min(160, Math.floor(options.maxTufts ?? 144)))
    : 144;
  const maxPebbles = Number.isFinite(options.maxPebbles)
    ? Math.max(0, Math.min(32, Math.floor(options.maxPebbles ?? 24)))
    : 24;
  const seen = new Set<string>(),
    items: { item: TerrainDetailItem; distance: number }[] = [];
  for (const sample of samples) {
    const p = sample.position;
    if (!tupleFinite(p) || !(["grass", "stone"] as const).includes(sample.material)) continue;
    const x = Math.floor(p[0]),
      y = Math.floor(p[1]),
      z = Math.floor(p[2]),
      id = `${x}:${y}:${z}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const u = unitHash(x, y, z, options.seed, 41);
    const kind =
      sample.material === "grass"
        ? u < 0.36
          ? "tuft"
          : u < 0.41
            ? "pebble"
            : null
        : u < 0.16
          ? "pebble"
          : null;
    if (!kind) continue;
    const jitterX = (unitHash(x, y, z, options.seed, 71) - 0.5) * 0.49,
      jitterZ = (unitHash(x, y, z, options.seed, 99) - 0.5) * 0.49;
    const point: Point = [p[0] + jitterX, p[1] + 0.015, p[2] + jitterZ];
    const distance = Math.hypot(
      point[0] - options.focus[0],
      point[1] - options.focus[1],
      point[2] - options.focus[2],
    );
    if (
      distance > radius ||
      (options.exclusions ?? []).some(
        (b) =>
          point[0] >= b.minX - 0.22 &&
          point[0] <= b.maxX + 0.22 &&
          point[2] >= b.minZ - 0.22 &&
          point[2] <= b.maxZ + 0.22,
      )
    )
      continue;
    const colors = kind === "tuft" ? greens : stones;
    items.push({
      distance,
      item: {
        id,
        kind,
        position: point,
        yaw: unitHash(x, y, z, options.seed, 121) * Math.PI * 2,
        scale: 0.72 + unitHash(x, y, z, options.seed, 161) * 0.56,
        color: colors[Math.floor(unitHash(x, y, z, options.seed, 181) * colors.length)],
      },
    });
  }
  items.sort((a, b) => a.distance - b.distance || a.item.id.localeCompare(b.item.id));
  let grass = 0,
    rock = 0;
  return items
    .filter(({ item }) => (item.kind === "tuft" ? grass++ < maxTufts : rock++ < maxPebbles))
    .map(({ item }) => item);
}
function tuftGeometry() {
  const positions: number[] = [],
    indices: number[] = [];
  for (let i = 0; i < 5; i++) {
    const theta = i * 2.399963,
      dx = Math.cos(theta),
      dz = Math.sin(theta),
      wx = -dz * 0.033,
      wz = dx * 0.033,
      baseX = dx * 0.055,
      baseZ = dz * 0.055,
      first = positions.length / 3;
    const height = 0.18 + (i % 3) * 0.035;
    positions.push(
      baseX - wx,
      0,
      baseZ - wz,
      baseX + wx,
      0,
      baseZ + wz,
      baseX + dx * 0.045 + wx * 0.55,
      height * 0.55,
      baseZ + dz * 0.045 + wz * 0.55,
      baseX + dx * 0.045 - wx * 0.55,
      height * 0.55,
      baseZ + dz * 0.045 - wz * 0.55,
      baseX + dx * 0.105,
      height,
      baseZ + dz * 0.105,
    );
    indices.push(
      first,
      first + 1,
      first + 2,
      first,
      first + 2,
      first + 3,
      first + 3,
      first + 2,
      first + 4,
    );
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}
/** At most two instanced draw groups, no shadow casters, collision or interaction.
 * Recreate only when caller's current near chunk/coverage set or focus cell changes. */
export function createTerrainVisualDetailLayer(items: readonly TerrainDetailItem[]) {
  const group = new T.Group();
  group.name = "NordicTerrainCosmeticDetail";
  const tuft = tuftGeometry(),
    pebble = new T.IcosahedronGeometry(0.125, 0);
  const tuftMaterial = new T.MeshStandardMaterial({ roughness: 1, side: T.DoubleSide }),
    pebbleMaterial = new T.MeshStandardMaterial({ roughness: 0.96 });
  const keyToGeometry = { tuft, pebble },
    keyToMaterial = { tuft: tuftMaterial, pebble: pebbleMaterial };
  for (const kind of ["tuft", "pebble"] as const) {
    const relevant = items
      .filter((item) => item.kind === kind)
      .slice(0, kind === "tuft" ? 160 : 32);
    if (!relevant.length) continue;
    const mesh = new T.InstancedMesh(keyToGeometry[kind], keyToMaterial[kind], relevant.length),
      dummy = new T.Object3D();
    mesh.name = `terrain-decoration-${kind}`;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    relevant.forEach((item, index) => {
      dummy.position.set(...item.position);
      dummy.rotation.set(0, item.yaw, 0);
      dummy.scale.set(item.scale, item.scale * (kind === "pebble" ? 0.55 : 1), item.scale);
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      mesh.setColorAt(index, new T.Color(item.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  }
  let disposed = false;
  return {
    group,
    dispose() {
      if (!disposed) {
        disposed = true;
        for (const child of [...group.children]) {
          if (child instanceof T.InstancedMesh) child.dispose();
          group.remove(child);
        }
        tuft.dispose();
        pebble.dispose();
        tuftMaterial.dispose();
        pebbleMaterial.dispose();
      }
    },
  };
}
