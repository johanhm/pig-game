import type { Vector3Like, WorldBounds } from "../model";
import {
  CHUNK_SIZE,
  MIN_CELL,
  MAX_CELL,
  chunkFeatures,
  surfaceColumnFeatures,
  terrainHeight,
  sampleBaseCell,
  TerrainMaterial,
  type TerrainSpec,
  type TerrainFeature,
} from "../terrain";
import { boundsOverlap, roadBounds } from "./spatial";
import { compareId, type GradeColumn, type PlannedRoadEdge } from "./sitePlanGeometry";

export interface EntranceHazard {
  readonly id: string;
  readonly bounds: WorldBounds;
  readonly feature: TerrainFeature;
}
export function withinTerrain(bounds: WorldBounds): boolean {
  return (
    [bounds.minX, bounds.minZ, bounds.maxX, bounds.maxZ].every(Number.isFinite) &&
    bounds.minX >= MIN_CELL &&
    bounds.minZ >= MIN_CELL &&
    bounds.maxX <= MAX_CELL + 1 &&
    bounds.maxZ <= MAX_CELL + 1 &&
    bounds.minX < bounds.maxX &&
    bounds.minZ < bounds.maxZ
  );
}
export function columnKey(x: number, z: number): string {
  return `${x},${z}`;
}
export function* columnsIn(bounds: WorldBounds): Iterable<readonly [number, number]> {
  for (let x = Math.floor(bounds.minX); x < Math.ceil(bounds.maxX); x++)
    for (let z = Math.floor(bounds.minZ); z < Math.ceil(bounds.maxZ); z++) yield [x, z];
}
export class SiteTerrainAnalysis {
  private heights = new Map<string, number>();
  private features = new Map<string, readonly TerrainFeature[]>();
  constructor(readonly spec: TerrainSpec) {}
  surface(x: number, z: number): number {
    const key = columnKey(x, z);
    const cached = this.heights.get(key);
    if (cached !== undefined) return cached;
    const value = terrainHeight(this.spec, x, z) + 1;
    this.heights.set(key, value);
    return value;
  }
  hazards(bounds: WorldBounds): readonly EntranceHazard[] {
    const result = new Map<string, EntranceHazard>();
    // V1 terrain heights are in a narrow surface band. Entrances may be owned
    // by neighboring voxel chunks; inspect both surface-layer chunk levels.
    const minX = Math.floor(Math.max(MIN_CELL, bounds.minX - 5) / CHUNK_SIZE);
    const maxX = Math.floor(Math.min(MAX_CELL, bounds.maxX + 5) / CHUNK_SIZE);
    const minZ = Math.floor(Math.max(MIN_CELL, bounds.minZ - 5) / CHUNK_SIZE);
    const maxZ = Math.floor(Math.min(MAX_CELL, bounds.maxZ + 5) / CHUNK_SIZE);
    for (let x = minX; x <= maxX; x++)
      for (let z = minZ; z <= maxZ; z++)
        for (const y of this.spec.generatorVersion === 3 ? [0] : [-1, 0]) {
          const key = `${x},${y},${z}`;
          let f = this.features.get(key);
          if (!f) {
            f =
              this.spec.generatorVersion === 3
                ? surfaceColumnFeatures(this.spec, x, z)
                : chunkFeatures(this.spec, [x, y, z]);
            this.features.set(key, f);
          }
          for (const feature of f) {
            if (feature.kind !== "entrance") continue;
            // Conservative full entrance XZ envelope, including its access shoulder.
            const margin = feature.radius + 1;
            const b = {
              minX: Math.min(feature.from[0], feature.to[0]) - margin,
              maxX: Math.max(feature.from[0], feature.to[0]) + margin,
              minZ: Math.min(feature.from[2], feature.to[2]) - margin,
              maxZ: Math.max(feature.from[2], feature.to[2]) + margin,
            };
            if (boundsOverlap(bounds, b))
              result.set(feature.id, { id: feature.id, bounds: b, feature });
          }
        }
    return [...result.values()].sort((a, b) => compareId(a.id, b.id));
  }
  supports(x: number, z: number, targetY: number): boolean {
    const top = Math.min(this.surface(x, z), targetY) - 1;
    return (
      sampleBaseCell(this.spec, [x, top, z]) !== TerrainMaterial.Air &&
      sampleBaseCell(this.spec, [x, top - 1, z]) !== TerrainMaterial.Air
    );
  }
}
export function chooseFoundationY(
  analysis: SiteTerrainAnalysis,
  footprints: readonly WorldBounds[],
): number {
  const heights = [
    ...new Set(footprints.flatMap((b) => [...columnsIn(b)].map(([x, z]) => columnKey(x, z)))),
  ]
    .map((key) => {
      const [x, z] = key.split(",").map(Number);
      return analysis.surface(x, z);
    })
    .sort((a, b) => a - b);
  if (!heights.length) throw new Error("Empty site foundation");
  return heights[Math.floor(heights.length / 2)];
}
export function foundationFits(
  analysis: SiteTerrainAnalysis,
  footprints: readonly WorldBounds[],
  targetY: number,
  limit: number,
): boolean {
  if (!footprints.every(withinTerrain) || footprints.some((b) => analysis.hazards(b).length > 0))
    return false;
  for (const b of footprints)
    for (const [x, z] of columnsIn(b))
      if (Math.abs(analysis.surface(x, z) - targetY) > limit) return false;
  // Entrance exclusion handles the underground generator's surface holes.
  // Definitive support is verified for each final compiled grade column.
  return true;
}
export function roadTargetSurface(
  start: Vector3Like,
  end: Vector3Like,
  x: number,
  z: number,
): number {
  const dx = end.x - start.x,
    dz = end.z - start.z,
    length2 = dx * dx + dz * dz;
  const t = length2
    ? Math.max(0, Math.min(1, ((x + 0.5 - start.x) * dx + (z + 0.5 - start.z) * dz) / length2))
    : 0;
  return Math.round(start.y + (end.y - start.y) * t);
}
export function roadFits(
  analysis: SiteTerrainAnalysis,
  start: Vector3Like,
  end: Vector3Like,
  halfWidth: number,
  maxCutFill: number,
): boolean {
  const bounds = roadBounds(start, end, halfWidth);
  if (!withinTerrain(bounds)) return false;
  for (const [x, z] of columnsIn(bounds))
    if (Math.abs(analysis.surface(x, z) - roadTargetSurface(start, end, x, z)) > maxCutFill)
      return false;
  return true;
}
export interface GradeRequest {
  readonly owner: string;
  readonly bounds: WorldBounds;
  readonly targetY: number;
}
export function compileGradeColumns(
  analysis: SiteTerrainAnalysis,
  pads: readonly GradeRequest[],
  edges: readonly PlannedRoadEdge[],
): { columns: GradeColumn[]; unsupported: string[] } {
  const result = new Map<string, GradeColumn>();
  function add(owner: string, x: number, z: number, targetY: number) {
    const key = columnKey(x, z),
      prior = result.get(key);
    if (prior && prior.targetY !== targetY)
      throw new Error(`Grade conflict at ${key}: ${prior.targetY} vs ${targetY}`);
    result.set(key, {
      x,
      z,
      naturalY: analysis.surface(x, z),
      targetY,
      owners: prior ? [...new Set([...prior.owners, owner])].sort(compareId) : [owner],
    });
  }
  for (const pad of pads)
    for (const [x, z] of columnsIn(pad.bounds)) add(pad.owner, x, z, pad.targetY);
  for (const edge of edges) {
    for (const [x, z] of columnsIn(roadBounds(edge.start, edge.end, edge.halfWidth)))
      add(edge.id, x, z, roadTargetSurface(edge.start, edge.end, x, z));
  }
  const columns = [...result.values()].sort((a, b) => a.x - b.x || a.z - b.z);
  const unsupported = columns
    .filter((c) => !analysis.supports(c.x, c.z, c.targetY))
    .map((c) => `support:${columnKey(c.x, c.z)}`);
  return { columns, unsupported };
}
