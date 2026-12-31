import type { Vector3Like, WorldBounds } from "../model";
import type { CellCoord, TerrainMaterial } from "../terrain";
import { TerrainMaterial as Material } from "../terrain";
import type { StarterSitePlan, GradeColumn } from "./sitePlanGeometry";
import { reachableRoadNodes } from "./siteRoutes";
import { columnsIn, columnKey } from "./siteTerrainAnalysis";
import { boundsContains } from "./spatial";

export interface ProtectedQuestAccess {
  readonly evidenceId: string;
  readonly standoff: Vector3Like;
  readonly regionBounds: WorldBounds;
}
export interface ProtectedColliderAccess {
  readonly placementId: string;
  readonly bounds: WorldBounds;
  readonly groundY: number;
  readonly clearanceCells?: number;
}
export interface SiteRecoveryIssue {
  readonly kind:
    | "graded-support"
    | "graded-clearance"
    | "quest-access"
    | "collider-support"
    | "collider-clearance";
  readonly ownerId: string;
  readonly cell: CellCoord;
}
export interface SiteRecoveryReport {
  readonly issues: readonly SiteRecoveryIssue[];
  readonly disconnectedRoles: readonly string[];
  /** Suggestions only: caller must validate navigation and keep the clue ID. */
  readonly questAccessAlternatives: Readonly<Record<string, Vector3Like>>;
}
type ReadCell = (cell: CellCoord) => TerrainMaterial;

function blockedAt(
  read: ReadCell,
  x: number,
  z: number,
  y: number,
  clearance = 3,
): CellCoord | undefined {
  const support: CellCoord = [x, y - 1, z];
  if (read(support) === Material.Air) return support;
  for (let dy = 0; dy < clearance; dy++) {
    const cell: CellCoord = [x, y + dy, z];
    if (read(cell) !== Material.Air) return cell;
  }
  return undefined;
}
/** Inspect actual composed terrain after an edit. No automatic repair, site
 * relocation, quest award, or regenerated seed. Dirty XZ columns can bound
 * the grade scan; quest/collider checks are bounded explicit protection lists. */
export function assessSiteRecovery(
  plan: StarterSitePlan,
  readCell: ReadCell,
  input: {
    readonly dirtyColumns?: ReadonlySet<string>;
    readonly quests?: readonly ProtectedQuestAccess[];
    readonly colliders?: readonly ProtectedColliderAccess[];
  } = {},
): SiteRecoveryReport {
  const blockedEdges = new Set<string>(),
    issues: SiteRecoveryIssue[] = [];
  const roads = new Set(plan.roads.edges.map((e) => e.id));
  const gradeMap = new Map(plan.gradeColumns.map((c) => [columnKey(c.x, c.z), c]));
  function scan(column: GradeColumn) {
    const cell = blockedAt(readCell, column.x, column.z, column.targetY);
    if (!cell) return;
    for (const ownerId of column.owners) {
      issues.push({
        kind: cell[1] < column.targetY ? "graded-support" : "graded-clearance",
        ownerId,
        cell,
      });
      if (roads.has(ownerId)) blockedEdges.add(ownerId);
    }
  }
  // Connectivity must not silently become green because previous blocked
  // columns were outside the dirty set. Scan road-owned cells even on a
  // targeted foundation edit; all known grade owners are a bounded plan.
  for (const column of plan.gradeColumns)
    if (
      !input.dirtyColumns ||
      input.dirtyColumns.has(columnKey(column.x, column.z)) ||
      column.owners.some((id) => roads.has(id))
    )
      scan(column);
  const alternatives: Record<string, Vector3Like> = {};
  const colliders = input.colliders ?? [];
  for (const collider of colliders) {
    for (const [x, z] of columnsIn(collider.bounds)) {
      if (input.dirtyColumns && !input.dirtyColumns.has(columnKey(x, z))) continue;
      const groundY = Math.round(collider.groundY);
      const cell = blockedAt(
        readCell,
        x,
        z,
        groundY,
        Math.max(1, Math.min(8, Math.ceil(collider.clearanceCells ?? 2))),
      );
      if (cell)
        issues.push({
          kind: cell[1] < groundY ? "collider-support" : "collider-clearance",
          ownerId: collider.placementId,
          cell,
        });
    }
  }
  for (const quest of input.quests ?? []) {
    const position = quest.standoff,
      x = Math.floor(position.x),
      z = Math.floor(position.z);
    const y = gradeMap.get(columnKey(x, z))?.targetY ?? Math.round(position.y);
    const cell = blockedAt(readCell, x, z, y);
    if (!cell) continue;
    issues.push({ kind: "quest-access", ownerId: quest.evidenceId, cell });
    const candidates = Array.from({ length: 7 }, (_, i) => i - 3)
      .flatMap((dx) => Array.from({ length: 7 }, (_, j) => j - 3).map((dz) => ({ dx, dz })))
      .filter((c) => c.dx !== 0 || c.dz !== 0)
      .sort(
        (a, b) =>
          a.dx * a.dx + a.dz * a.dz - b.dx * b.dx - b.dz * b.dz || a.dx - b.dx || a.dz - b.dz,
      );
    for (const { dx, dz } of candidates) {
      const cx = x + dx,
        cz = z + dz;
      const targetY = gradeMap.get(columnKey(cx, cz))?.targetY;
      if (targetY === undefined) continue;
      const candidate = { x: cx + 0.5, y: targetY, z: cz + 0.5 };
      if (
        !boundsContains(quest.regionBounds, candidate) ||
        colliders.some((c) => boundsContains(c.bounds, candidate)) ||
        blockedAt(readCell, cx, cz, targetY)
      )
        continue;
      alternatives[quest.evidenceId] = candidate;
      break;
    }
  }
  const reached = reachableRoadNodes(plan.roads, blockedEdges);
  return {
    issues,
    disconnectedRoles: Object.entries(plan.roads.siteEntries)
      .filter(([, id]) => !reached.has(id))
      .map(([role]) => role)
      .sort(),
    questAccessAlternatives: alternatives,
  };
}
