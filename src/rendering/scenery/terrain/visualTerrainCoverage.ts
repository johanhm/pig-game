import { CHUNK_SIZE, isCellCoord, TerrainMaterial } from "../../../domain/terrain";
import type { TerrainReader } from "../../../domain/world/terrainCollision";
import type { CoordinateTuple } from "../../../domain/world/types";
import type { DistantReliefBuffers } from "./distantTerrainRelief";

/** A renderer-owned readiness subscription. This is not a physics authority. */
export interface TerrainVisualCoverage {
  supports(position: CoordinateTuple, expectedSnapshot?: number): boolean;
  subscribe(listener: () => void): () => void;
  getSnapshot(): number;
}
const key = (x: number, z: number) => `${x},${z}`;
function touching(columns: ReadonlySet<string>, x: number, z: number) {
  for (let dx = -1; dx <= 1; dx++)
    for (let dz = -1; dz <= 1; dz++) if (columns.has(key(x + dx, z + dz))) return true;
  return false;
}

/** On a new request keep only the old tiles that remain authoritative visual
 * surfaces. Never draw selected near ownership or distant edited shoulders.
 * Coarse tiles at a newly adjacent near seam are not valid replacements for
 * the exact one-metre seam; leave them absent until the new worker returns. */
export function retainedReliefColumns(
  data: DistantReliefBuffers,
  near: ReadonlySet<string>,
  edits: ReadonlySet<string>,
): ReadonlySet<string> {
  const exact = new Set(data.exactPatchColumns);
  return new Set(
    data.columns.filter((id) => {
      const [x, z] = id.split(",").map(Number);
      return !near.has(id) && !touching(edits, x, z) && (exact.has(id) || !touching(near, x, z));
    }),
  );
}

/** Match actual rasterizable terrain triangles at the authored ground height.
 * A coarse triangle is not an excuse to move a tree to a fake height. */
export function reliefSupportsGround(
  data: DistantReliefBuffers,
  columnIndex: number,
  position: CoordinateTuple,
): boolean {
  const [x, y, z] = position;
  const lx = x - data.origin[0],
    lz = z - data.origin[1];
  const first = data.columnIndexOffsets[columnIndex],
    last = data.columnIndexOffsets[columnIndex + 1];
  if (first === undefined || last === undefined) return false;
  const vertices = data.position;
  // The actual top face is horizontal or a coarse sloping triangle. Ignore
  // exposed vertical side faces, and require the same authored ground height.
  for (let i = first; i < last; i += 3) {
    const a = data.index[i] * 3,
      b = data.index[i + 1] * 3,
      c = data.index[i + 2] * 3;
    const ax = vertices[a],
      az = vertices[a + 2];
    const ux = vertices[b] - ax,
      uz = vertices[b + 2] - az;
    const vx = vertices[c] - ax,
      vz = vertices[c + 2] - az;
    const det = ux * vz - uz * vx;
    if (Math.abs(det) < 1e-8) continue;
    const dx = lx - ax,
      dz = lz - az;
    const u = (dx * vz - dz * vx) / det,
      v = (ux * dz - uz * dx) / det;
    if (u < -1e-6 || v < -1e-6 || u + v > 1 + 1e-6) continue;
    const height =
      vertices[a + 1] +
      u * (vertices[b + 1] - vertices[a + 1]) +
      v * (vertices[c + 1] - vertices[a + 1]);
    if (Math.abs(height - y) <= 0.025) return true;
  }
  return false;
}

/** Cache at actual visual-coverage boundaries rather than on every frame. */
export class VisualTerrainCoverageTracker implements TerrainVisualCoverage {
  private epoch = 0;
  private nearSignature = "";
  private near = new Set<string>();
  private far: DistantReliefBuffers | null = null;
  private visible = new Set<string>();
  private farIndices = new Map<string, number>();
  private readonly cache = new Map<string, boolean>();
  private readonly listeners = new Set<() => void>();
  constructor(private readonly read: TerrainReader) {}

  readonly subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };
  readonly getSnapshot = () => this.epoch;
  private changed() {
    this.epoch++;
    this.cache.clear();
    for (const listener of this.listeners) listener();
  }
  updateNear(signature: string, near: ReadonlySet<string>) {
    if (signature === this.nearSignature) return;
    this.nearSignature = signature;
    this.near = new Set(near);
    this.changed();
  }
  updateRelief(data: DistantReliefBuffers | null, visible: ReadonlySet<string>) {
    if (
      data === this.far &&
      visible.size === this.visible.size &&
      [...visible].every((id) => this.visible.has(id))
    )
      return;
    this.far = data;
    this.visible = new Set(visible);
    this.farIndices = new Map(data?.columns.map((id, i) => [id, i]) ?? []);
    this.changed();
  }
  readonly supports = (position: CoordinateTuple, expectedSnapshot?: number): boolean => {
    if (expectedSnapshot !== undefined && expectedSnapshot !== this.epoch) return false;
    if (!position.every(Number.isFinite)) return false;
    const [x, y, z] = position,
      iy = Math.round(y),
      ix = Math.floor(x),
      iz = Math.floor(z);
    if (Math.abs(iy - y) > 1e-4 || !isCellCoord([ix, iy, iz]) || !isCellCoord([ix, iy - 1, iz]))
      return false;
    const id = key(Math.floor(ix / CHUNK_SIZE), Math.floor(iz / CHUNK_SIZE));
    const nearOwned = this.near.has(id);
    const entry = nearOwned ? `near:${ix},${iy},${iz}` : `far:${x},${y},${z}`;
    if (this.cache.has(entry)) return this.cache.get(entry)!;
    let supported = false;
    if (nearOwned) {
      const below = this.read([ix, iy - 1, iz]);
      supported =
        typeof below === "number" &&
        below !== TerrainMaterial.Air &&
        this.read([ix, iy, iz]) === TerrainMaterial.Air;
    } else if (this.far && this.visible.has(id)) {
      const i = this.farIndices.get(id);
      if (i !== undefined) supported = reliefSupportsGround(this.far, i, position);
    }
    if (this.cache.size < 16_384) this.cache.set(entry, supported);
    return supported;
  };
}
