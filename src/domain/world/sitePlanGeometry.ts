import type { Vector3Like, WorldBounds } from "../model";
import type { TerrainSpec } from "../terrain";
import type { SavedSite } from "./persistence";
import type { CoordinateTuple } from "./types";

export const SITE_LAYOUT_VERSION = 1;
export const LEGACY_SITE_SEED = 0;
export const REGIONAL_SITE_SIZE = 208; // eight existing 26m roads, thirteen voxel chunks
export const ROAD_HALF_WIDTH = 2;
export const MAX_ROAD_GRADE = 0.22;

export interface SiteTemplate {
  readonly roleId: string;
  readonly templateId: string;
  readonly contentRevision: string;
  readonly legacyPosition: CoordinateTuple;
  /** Main footprint and authored approach/apron footprints, already including reserve. */
  readonly localFootprints: readonly WorldBounds[];
  readonly gateLocal: CoordinateTuple;
  readonly entryLocal: CoordinateTuple;
  readonly exitLocal: CoordinateTuple;
  readonly entryNodeId: string;
  readonly candidateGrid: readonly (readonly [number, number])[];
  readonly fallbackGrid: readonly (readonly [number, number])[];
}
export interface PlannedSite {
  readonly record: SavedSite;
  readonly template: SiteTemplate;
  readonly footprints: readonly WorldBounds[];
  readonly gate: Vector3Like;
  readonly entry: Vector3Like;
  readonly exit: Vector3Like;
  readonly entryNodeId: string;
  readonly gateNodeId: string;
}
export interface PlannedRoadNode {
  readonly id: string;
  readonly position: Vector3Like;
}
export interface PlannedRoadEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly start: Vector3Like;
  readonly end: Vector3Like;
  readonly kind: "road" | "approach" | "entry";
  readonly halfWidth: number;
}
export interface PlannedRoadGraph {
  readonly rootId: string;
  readonly nodes: readonly PlannedRoadNode[];
  readonly edges: readonly PlannedRoadEdge[];
  readonly siteEntries: Readonly<Record<string, string>>;
}
export interface GradeColumn {
  readonly x: number;
  readonly z: number;
  /** Original natural surface world Y, top solid voxel + 1. */
  readonly naturalY: number;
  /** Desired graded top surface, also top solid voxel + 1. */
  readonly targetY: number;
  /** Every site/road owner sharing this column; no ambiguous grade at junctions. */
  readonly owners: readonly string[];
}
export interface StarterSitePlan {
  readonly spec: TerrainSpec;
  readonly layoutVersion: typeof SITE_LAYOUT_VERSION;
  readonly source: "legacy" | "generated" | "persisted";
  readonly usedFallback: boolean;
  readonly sites: readonly PlannedSite[];
  readonly savedSites: readonly SavedSite[];
  readonly roads: PlannedRoadGraph;
  readonly gradeColumns: readonly GradeColumn[];
  /** Legacy layout is exact, even when raw terrain has conflicting features.
   * These require explicit terrain-base adaptation before enabling digging. */
  readonly legacyConflicts: readonly string[];
  readonly fingerprint: string;
}
export interface RegionalSitePlan {
  readonly regionId: string;
  readonly bounds: WorldBounds;
  readonly status: "ready" | "starter-owned" | "unavailable";
  readonly ports: readonly PlannedRoadNode[];
  readonly site?: PlannedSite;
  readonly roads?: PlannedRoadGraph;
  readonly gradeColumns: readonly GradeColumn[];
  readonly usedFallback: boolean;
}
export function compareId(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
export function quarterTurn(yaw: number): number {
  const turns = yaw / (Math.PI / 2);
  if (!Number.isFinite(yaw) || !Number.isInteger(turns) || Math.abs(turns) > 4)
    throw new RangeError("Site yaw must be a supported exact quarter turn");
  return ((turns % 4) + 4) % 4;
}
function rotate(x: number, z: number, turn: number): readonly [number, number] {
  switch (turn) {
    case 0:
      return [x, z];
    case 1:
      return [z, -x];
    case 2:
      return [-x, -z];
    case 3:
      return [-z, x];
    default:
      throw new Error("Invalid quarter turn");
  }
}
export function localToSite(record: SavedSite, point: CoordinateTuple): CoordinateTuple {
  const [x, z] = rotate(point[0], point[2], quarterTurn(record.yaw));
  return [record.position[0] + x, record.position[1] + point[1], record.position[2] + z];
}
export function siteToLocal(record: SavedSite, point: CoordinateTuple): CoordinateTuple {
  const [x, z] = rotate(
    point[0] - record.position[0],
    point[2] - record.position[2],
    (4 - quarterTurn(record.yaw)) % 4,
  );
  return [x, point[1] - record.position[1], z];
}
export function tuplePosition(point: CoordinateTuple): Vector3Like {
  return { x: point[0], y: point[1], z: point[2] };
}
export function positionTuple(point: Vector3Like): CoordinateTuple {
  return [point.x, point.y, point.z];
}
export function transformSiteBounds(record: SavedSite, bounds: WorldBounds): WorldBounds {
  const corners = [bounds.minX, bounds.maxX].flatMap((x) =>
    [bounds.minZ, bounds.maxZ].map((z) => localToSite(record, [x, 0, z])),
  );
  return {
    minX: Math.min(...corners.map((p) => p[0])),
    maxX: Math.max(...corners.map((p) => p[0])),
    minZ: Math.min(...corners.map((p) => p[2])),
    maxZ: Math.max(...corners.map((p) => p[2])),
  };
}
export function materializeSite(template: SiteTemplate, record: SavedSite): PlannedSite {
  if (template.templateId !== record.templateId) throw new Error("Unknown saved site template");
  return {
    record: { ...record, position: [...record.position] },
    template,
    footprints: template.localFootprints.map((b) => transformSiteBounds(record, b)),
    gate: tuplePosition(localToSite(record, template.gateLocal)),
    entry: tuplePosition(localToSite(record, template.entryLocal)),
    exit: tuplePosition(localToSite(record, template.exitLocal)),
    entryNodeId:
      record.roleId === template.roleId ? template.entryNodeId : `${record.roleId}.entry`,
    gateNodeId: `${record.roleId}.gate`,
  };
}
export function siteHash(seed: number, key: string): number {
  let h = seed >>> 0;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
export function versionedSiteDigest(prefix: string, text: string): string {
  // Deterministic non-security revision pin. Exact persisted site records are also
  // checked independently; never use this as a cryptographic authorization token.
  let h = 0xcbf29ce484222325n;
  for (let i = 0; i < text.length; i++)
    h = BigInt.asUintN(64, (h ^ BigInt(text.charCodeAt(i))) * 0x100000001b3n);
  return `${prefix}.${h.toString(16).padStart(16, "0")}`;
}
export function sitePlanFingerprint(
  spec: TerrainSpec,
  sites: readonly SavedSite[],
  columns: readonly GradeColumn[],
  templates: readonly SiteTemplate[],
): string {
  return versionedSiteDigest(
    "sitebase.v1",
    JSON.stringify([
      SITE_LAYOUT_VERSION,
      spec.seed,
      spec.generatorVersion,
      [...templates]
        .sort((a, b) => compareId(a.templateId, b.templateId))
        .map((t) => [t.templateId, t.contentRevision]),
      sites.map((s) => [s.roleId, s.templateId, ...s.position, s.yaw]),
      columns.map((c) => [c.x, c.z, c.naturalY, c.targetY, c.owners]),
    ]),
  );
}
