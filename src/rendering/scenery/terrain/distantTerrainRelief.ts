import * as T from "three";
import type { WorldBounds } from "../../../domain/model";
import { CHUNK_SIZE, isCellCoord, TerrainMaterial, type CellCoord } from "../../../domain/terrain";

type XZ = readonly [number, number];
type Point = readonly [number, number, number];
/** Exact bound surface authority provided by the caller, including site grading. */
export interface DistantSurfaceAuthority {
  surfaceHeight(x: number, z: number): number;
  sampleBase(cell: CellCoord): TerrainMaterial;
}
export interface DistantSurfaceKnowledge {
  /** False until all edited columns AND conservative surface-opening bounds are known.
   * A near-only loaded journal is not sufficient. */
  readonly complete: boolean;
  readonly editedColumns: ReadonlySet<string>;
  readonly excludedBounds: readonly WorldBounds[];
}
export interface DistantReliefOptions {
  readonly authority: DistantSurfaceAuthority;
  readonly focus: XZ;
  /** Union of selected/requested and still-rendered exact near column ownership. */
  readonly nearOwnedColumns: ReadonlySet<string>;
  readonly knowledge: DistantSurfaceKnowledge;
  readonly radius?: number;
  readonly mobile?: boolean;
  readonly guardColumns?: 0 | 1;
  /** Optional absolute world coordinate corresponding to rendered scene origin. */
  readonly renderOrigin?: XZ;
}
const MAX_RADIUS = 208;
const DEFAULT_RADIUS = 192;
export const terrainColumnKey = (x: number, z: number) => `${x},${z}`;
const validXZ = (p: XZ) => p.length === 2 && isCellCoord([Math.floor(p[0]), 0, Math.floor(p[1])]);
const palette: Partial<Record<TerrainMaterial, Point>> = {
  [TerrainMaterial.Grass]: [0.22, 0.4, 0.12],
  [TerrainMaterial.Soil]: [0.3, 0.18, 0.09],
  [TerrainMaterial.Stone]: [0.32, 0.34, 0.36],
  [TerrainMaterial.Bedrock]: [0.13, 0.15, 0.18],
  [TerrainMaterial.Gem]: [0.06, 0.65, 0.69],
};
interface ReliefSample {
  readonly position: Point;
  readonly color: Point;
}
export interface DistantReliefBuffers {
  readonly position: Float32Array;
  readonly color: Float32Array;
  readonly index: Uint32Array;
  /** Mesh-local coordinates avoid float32 position loss during world shifts. */
  readonly origin: XZ;
  readonly columns: readonly string[];
  /** Contiguous triangle-index ranges, one per world column and terminal offset. */
  readonly columnIndexOffsets: Uint32Array;
  /** Canonical top patches in opening regions or along the near seam. */
  readonly exactPatchColumns: readonly string[];
  readonly sampled: number;
}
function intersectsBounds(x: number, z: number, bounds: WorldBounds) {
  return (
    x + CHUNK_SIZE >= bounds.minX &&
    x <= bounds.maxX &&
    z + CHUNK_SIZE >= bounds.minZ &&
    z <= bounds.maxZ
  );
}
function containsNeighbor(columns: ReadonlySet<string>, x: number, z: number, guard: number) {
  for (let dx = -guard; dx <= guard; dx++)
    for (let dz = -guard; dz <= guard; dz++)
      if (columns.has(terrainColumnKey(x + dx, z + dz))) return true;
  return false;
}
function validBounds(b: WorldBounds) {
  return (
    [b.minX, b.maxX, b.minZ, b.maxZ].every(Number.isFinite) && b.minX <= b.maxX && b.minZ <= b.maxZ
  );
}
/** Assemble one bounded, globally aligned coarse surface outside near authority.
 * No generated fallback for unknown edits, roof over known openings, or overlap
 * with selected near columns. Samples are actual first-air heights and actual
 * voxel materials; triangles between samples are explicitly a visual LOD.
 */
export function buildDistantTerrainRelief(options: DistantReliefOptions): DistantReliefBuffers {
  const {
    authority,
    focus,
    nearOwnedColumns,
    knowledge,
    mobile = false,
    guardColumns = 0,
  } = options;
  if (!validXZ(focus) || (options.renderOrigin && !validXZ(options.renderOrigin)))
    throw new RangeError("Invalid distant-terrain focus or origin");
  const cx = Math.floor(focus[0] / CHUNK_SIZE),
    cz = Math.floor(focus[1] / CHUNK_SIZE);
  const origin: XZ = [cx * CHUNK_SIZE, cz * CHUNK_SIZE];
  const empty = (): DistantReliefBuffers => ({
    origin,
    sampled: 0,
    position: new Float32Array(),
    color: new Float32Array(),
    index: new Uint32Array(),
    columns: [],
    columnIndexOffsets: new Uint32Array([0]),
    exactPatchColumns: [],
  });
  if (!knowledge.complete) return empty();
  if (!knowledge.excludedBounds.every(validBounds))
    throw new Error("Uncertain distant-terrain surface exclusion");
  if (!Number.isFinite(options.radius ?? DEFAULT_RADIUS) || ![0, 1].includes(guardColumns))
    throw new RangeError("Invalid distant-terrain budget");
  const radius = Math.max(CHUNK_SIZE, Math.min(MAX_RADIUS, options.radius ?? DEFAULT_RADIUS)),
    ring = Math.ceil(radius / CHUNK_SIZE),
    step = mobile ? 8 : 4;
  const samples = new Map<string, ReliefSample | null>(),
    vertices = new Map<string, number>();
  const position: number[] = [],
    color: number[] = [],
    index: number[] = [],
    columns: string[] = [],
    columnIndexOffsets: number[] = [0],
    exactPatchColumns: string[] = [];
  // Limit synchronous work even if many cave mouths are present. Unrendered
  // exceptional tiles remain absent, never replaced with an invented roof.
  const maxPatchColumns = mobile ? 48 : 80;
  function sample(x: number, z: number): ReliefSample | null {
    const key = terrainColumnKey(x, z);
    if (samples.has(key)) return samples.get(key) ?? null;
    let result: ReliefSample | null = null;
    if (isCellCoord([x, 0, z])) {
      const height = authority.surfaceHeight(x, z);
      const cell: CellCoord = [x, height - 1, z];
      if (isCellCoord(cell) && isCellCoord([x, height, z])) {
        const rgb = palette[authority.sampleBase(cell)];
        if (rgb && authority.sampleBase([x, height, z]) === TerrainMaterial.Air)
          result = { position: [x, height, z], color: rgb };
      }
    }
    samples.set(key, result);
    return result;
  }
  function vertex(x: number, z: number, value: ReliefSample) {
    const key = terrainColumnKey(x, z);
    const previous = vertices.get(key);
    if (previous !== undefined) return previous;
    const i = position.length / 3;
    vertices.set(key, i);
    position.push(value.position[0] - origin[0], value.position[1], value.position[2] - origin[1]);
    color.push(...value.color);
    return i;
  }

  function exactQuad(corners: readonly Point[], rgb: Point) {
    const start = position.length / 3;
    for (const p of corners) {
      position.push(p[0] - origin[0], p[1], p[2] - origin[1]);
      color.push(...rgb);
    }
    index.push(start, start + 1, start + 2, start, start + 2, start + 3);
  }
  /** Actual side faces belong only to a solid source voxel with an Air
   * neighbor; no synthetic skirt, overhang or roof. */
  function ownedSide(x: number, z: number, dx: number, dz: number) {
    const a = sample(x, z);
    if (!a) return;
    const top = a.position[1];
    const nx = x + dx,
      nz = z + dz;
    if (!isCellCoord([nx, 0, nz])) return;
    const neighbor = sample(nx, nz);
    // Surface cells above a known solid adjacent top are the likely
    // exposed faces; a missing top at a true opening needs the full band.
    const floor = Math.max(top - 4, neighbor?.position[1] ?? top - 4);
    for (let y = top - 1; y >= floor; y--) {
      if (!isCellCoord([x, y, z]) || !isCellCoord([nx, y, nz])) continue;
      const rgb = palette[authority.sampleBase([x, y, z])];
      if (!rgb || authority.sampleBase([nx, y, nz]) !== TerrainMaterial.Air) continue;
      const tone = rgb.map((v) => v * (dx === 0 ? 0.91 : 0.83)) as [number, number, number];
      const up = y + 1;
      const corners: readonly Point[] =
        dx === -1
          ? [
              [x, y, z],
              [x, y, z + 1],
              [x, up, z + 1],
              [x, up, z],
            ]
          : dx === 1
            ? [
                [x + 1, y, z + 1],
                [x + 1, y, z],
                [x + 1, up, z],
                [x + 1, up, z + 1],
              ]
            : dz === -1
              ? [
                  [x + 1, y, z],
                  [x, y, z],
                  [x, up, z],
                  [x + 1, up, z],
                ]
              : [
                  [x, y, z + 1],
                  [x + 1, y, z + 1],
                  [x + 1, up, z + 1],
                  [x, up, z + 1],
                ];
      exactQuad(corners, tone);
    }
  }
  /** Exact nominal top faces, not a coarse roof over a known opening. Merge
   * same-height/material runs along Z only; every constituent unit cell has
   * independently verified solid top + directly exposed Air. Add actual side
   * faces at relief steps within a short surface band. */
  function patchColumn(tx: number, tz: number): boolean {
    if (exactPatchColumns.length >= maxPatchColumns) return false;
    const x0 = tx * CHUNK_SIZE,
      z0 = tz * CHUNK_SIZE;
    const start = index.length;
    for (let x = x0; x < x0 + CHUNK_SIZE; x++) {
      let z = z0;
      while (z < z0 + CHUNK_SIZE) {
        const a = sample(x, z);
        if (!a) {
          z++;
          continue;
        }
        let end = z + 1;
        while (end < z0 + CHUNK_SIZE) {
          const b = sample(x, end);
          if (!b || b.position[1] !== a.position[1] || b.color !== a.color) break;
          end++;
        }
        const y = a.position[1];
        exactQuad(
          [
            [x, y, z],
            [x, y, end],
            [x + 1, y, end],
            [x + 1, y, z],
          ],
          a.color,
        );
        z = end;
      }
    }
    for (let x = x0; x < x0 + CHUNK_SIZE; x++)
      for (let z = z0; z < z0 + CHUNK_SIZE; z++)
        for (const [dx, dz] of [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ] as const)
          ownedSide(x, z, dx, dz);
    if (index.length === start) return false;
    exactPatchColumns.push(terrainColumnKey(tx, tz));
    return true;
  }
  const tiles: { tx: number; tz: number; distance: number }[] = [];
  for (let tx = cx - ring; tx <= cx + ring; tx++)
    for (let tz = cz - ring; tz <= cz + ring; tz++) {
      const x = tx * CHUNK_SIZE,
        z = tz * CHUNK_SIZE;
      // Use the nearest point of the tile to the focus; the finite outer ring
      // is only visual and is expected to fade into the real horizon fog.
      const distance = Math.hypot(
        Math.max(0, x - focus[0], focus[0] - x - CHUNK_SIZE),
        Math.max(0, z - focus[1], focus[1] - z - CHUNK_SIZE),
      );
      if (
        distance >= radius ||
        containsNeighbor(nearOwnedColumns, tx, tz, guardColumns) ||
        // Boundary samples are shared with adjacent columns. Conservatively
        // omit tiles touching any edited column, including corner contact.
        containsNeighbor(knowledge.editedColumns, tx, tz, 1)
      )
        continue;
      tiles.push({ tx, tz, distance });
    }
  tiles.sort((a, b) => a.distance - b.distance || a.tx - b.tx || a.tz - b.tz);
  // Identify exact transition/opening tiles before coarse tessellation, so
  // adjacent coarse tile edges sample at one-metre spacing.
  const patchCandidates = new Set(
    tiles
      .filter(
        ({ tx, tz }) =>
          containsNeighbor(nearOwnedColumns, tx, tz, 1) ||
          knowledge.excludedBounds.some((b) =>
            intersectsBounds(tx * CHUNK_SIZE, tz * CHUNK_SIZE, b),
          ),
      )
      .map(({ tx, tz }) => terrainColumnKey(tx, tz)),
  );
  for (const { tx, tz } of tiles) {
    const x = tx * CHUNK_SIZE,
      z = tz * CHUNK_SIZE,
      tileKey = terrainColumnKey(tx, tz);
    if (patchCandidates.has(tileKey)) {
      if (patchColumn(tx, tz)) {
        columns.push(tileKey);
        columnIndexOffsets.push(index.length);
      }
      continue;
    }
    const exactNeighbor = (x: number, z: number) =>
      nearOwnedColumns.has(terrainColumnKey(x, z)) || patchCandidates.has(terrainColumnKey(x, z));

    // A boundary adjacent to exact near terrain samples every metre, giving
    // the closest available silhouette on our side of the ownership seam.
    const n = new Set([
      exactNeighbor(tx - 1, tz) ? "west" : "",
      exactNeighbor(tx + 1, tz) ? "east" : "",
      exactNeighbor(tx, tz - 1) ? "north" : "",
      exactNeighbor(tx, tz + 1) ? "south" : "",
    ]);
    const quads: { boundary: XZ[]; center?: XZ }[] = [];
    const points = new Map<string, ReliefSample>();
    let valid = true;
    function requirePoint(a: number, b: number): XZ {
      const point = sample(a, b);
      if (!point) valid = false;
      else points.set(terrainColumnKey(a, b), point);
      return [a, b];
    }
    for (let a = 0; a < CHUNK_SIZE; a += step)
      for (let b = 0; b < CHUNK_SIZE; b += step) {
        const west = a === 0 && n.has("west"),
          east = a + step === CHUNK_SIZE && n.has("east"),
          north = b === 0 && n.has("north"),
          south = b + step === CHUNK_SIZE && n.has("south");
        // Counter-clockwise viewed from above (Y-up).
        const boundary: XZ[] = [];
        for (let d = 0; d < step; d += west ? 1 : step)
          boundary.push(requirePoint(x + a, z + b + d));
        for (let d = 0; d < step; d += south ? 1 : step)
          boundary.push(requirePoint(x + a + d, z + b + step));
        for (let d = 0; d < step; d += east ? 1 : step)
          boundary.push(requirePoint(x + a + step, z + b + step - d));
        for (let d = 0; d < step; d += north ? 1 : step)
          boundary.push(requirePoint(x + a + step - d, z + b));
        quads.push({
          boundary,
          center:
            west || east || north || south
              ? requirePoint(x + a + step / 2, z + b + step / 2)
              : undefined,
        });
      }
    // An unexpectedly sampled opening cannot be covered by interpolation.
    // Use exactly exposed top patches if budget permits, never coarse roof.
    if (!valid) {
      if (patchColumn(tx, tz)) {
        columns.push(tileKey);
        columnIndexOffsets.push(index.length);
      }
      continue;
    }
    function findPoint(p: XZ) {
      const value = points.get(terrainColumnKey(...p));
      if (!value) throw new Error("Incomplete validated relief tile");
      return vertex(...p, value);
    }
    for (const q of quads) {
      const perimeter = q.boundary.map(findPoint);
      if (q.center) {
        const center = findPoint(q.center);
        for (let i = 0; i < perimeter.length; i++)
          index.push(center, perimeter[i], perimeter[(i + 1) % perimeter.length]);
      } else
        index.push(
          perimeter[0],
          perimeter[1],
          perimeter[2],
          perimeter[0],
          perimeter[2],
          perimeter[3],
        );
    }
    // The counterpart of an exact step can belong to the coarse-owned
    // cell. Include that real exposed voxel face at exact-patch seams too.
    for (let d = 0; d < CHUNK_SIZE; d++) {
      if (n.has("west")) ownedSide(x, z + d, -1, 0);
      if (n.has("east")) ownedSide(x + CHUNK_SIZE - 1, z + d, 1, 0);
      if (n.has("north")) ownedSide(x + d, z, 0, -1);
      if (n.has("south")) ownedSide(x + d, z + CHUNK_SIZE - 1, 0, 1);
    }
    columns.push(terrainColumnKey(tx, tz));
    columnIndexOffsets.push(index.length);
  }
  return {
    origin,
    position: new Float32Array(position),
    color: new Float32Array(color),
    index: new Uint32Array(index),
    columns,
    columnIndexOffsets: new Uint32Array(columnIndexOffsets),
    exactPatchColumns,
    sampled: samples.size,
  };
}

/** Borrow the shared terrain surface material; only the helper's geometry is
 * disposed. No raycast, physics/interaction registration or extra shadow pass. */
export function createDistantTerrainRelief(
  options: DistantReliefOptions,
  material: T.MeshStandardMaterial,
) {
  return createDistantTerrainReliefFromBuffers(
    buildDistantTerrainRelief(options),
    options.renderOrigin ?? [0, 0],
    material,
  );
}

/** Attach the worker's already-built typed buffers. No authority calls or
 * regeneration on the render thread; the caller checks the request signature
 * and current near ownership before attachment. */
export function createDistantTerrainReliefFromBuffers(
  data: DistantReliefBuffers,
  renderOrigin: XZ,
  material: T.MeshStandardMaterial,
) {
  if (
    !validXZ(renderOrigin) ||
    !validXZ(data.origin) ||
    data.position.length % 3 ||
    data.color.length !== data.position.length ||
    data.index.length % 3 ||
    !validColumnRanges(data) ||
    data.index.some((i) => i >= data.position.length / 3) ||
    !data.position.every(Number.isFinite) ||
    !data.color.every(Number.isFinite)
  )
    throw new Error("Invalid distant-terrain buffer shape or origin");
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.BufferAttribute(data.position, 3));
  geometry.setAttribute("color", new T.BufferAttribute(data.color, 3));
  const visibleIndex = data.index.slice();
  const indexAttribute = new T.BufferAttribute(visibleIndex, 1);
  geometry.setIndex(indexAttribute);
  geometry.computeVertexNormals();
  const mesh = new T.Mesh(geometry, material);
  mesh.name = "DistantTerrainRelief (visual-only)";
  mesh.position.set(data.origin[0] - renderOrigin[0], 0, data.origin[1] - renderOrigin[1]);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.raycast = () => undefined;
  mesh.visible = data.index.length > 0;
  let disposed = false;
  let visibleColumns = new Set(data.columns);
  return {
    mesh,
    data,
    get visibleColumns(): ReadonlySet<string> {
      return visibleColumns;
    },
    /** Keep one combined draw while removing overlap/edited columns immediately. */
    retainColumns(allowed: ReadonlySet<string>) {
      if (disposed) return;
      const next = new Set(data.columns.filter((key) => allowed.has(key)));
      if (next.size === visibleColumns.size && [...next].every((key) => visibleColumns.has(key)))
        return;
      let offset = 0;
      for (let i = 0; i < data.columns.length; i++) {
        if (!next.has(data.columns[i])) continue;
        const slice = data.index.subarray(
          data.columnIndexOffsets[i],
          data.columnIndexOffsets[i + 1],
        );
        visibleIndex.set(slice, offset);
        offset += slice.length;
      }
      indexAttribute.needsUpdate = true;
      geometry.setDrawRange(0, offset);
      mesh.visible = offset > 0;
      visibleColumns = next;
    },
    dispose() {
      if (!disposed) {
        disposed = true;
        mesh.removeFromParent();
        geometry.dispose();
      }
    },
  };
}

/** Validate ownership metadata before using a worker result to retain pieces. */
export function validColumnRanges(data: DistantReliefBuffers): boolean {
  const offsets = data.columnIndexOffsets;
  return (
    offsets instanceof Uint32Array &&
    offsets.length === data.columns.length + 1 &&
    offsets[0] === 0 &&
    offsets[offsets.length - 1] === data.index.length &&
    new Set(data.columns).size === data.columns.length &&
    data.columns.every(
      (key, i) =>
        /^-?\d+,-?\d+$/.test(key) && offsets[i + 1] > offsets[i] && offsets[i + 1] % 3 === 0,
    )
  );
}
