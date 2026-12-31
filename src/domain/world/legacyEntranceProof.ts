import {
  isCellCoord,
  sampleBaseCell,
  terrainHeight,
  TerrainMaterial,
  type CellCoord,
  type TerrainFeature,
} from "../terrain";
import { roadBounds } from "./spatial";
import { compareId, type GradeColumn, type StarterSitePlan } from "./sitePlanGeometry";
import { SiteTerrainAnalysis } from "./siteTerrainAnalysis";

/** This verifies the unchanged V1 feature against the existing composed grade.
 * It is NOT a generic exemption, terrain fill, cave relocation, or save repair. */
export const LEGACY_ENTRANCE_PROOF_VERSION = 1;
const LEGACY_SEED = 0;
const LEGACY_ENTRANCE_ID = "cave.v1.0.0,0.entrance";
const KNOWN_LEGACY_SITES = [
  ["hub", "village.hub.v1", [0, 0, 0]],
  ["solglantan", "farm.solglantan.v1", [0, 0, -78]],
  ["kvallsviken", "farm.kvallsviken.v1", [-78, 0, 0]],
  ["granbacka", "farm.granbacka.v1", [78, 0, 0]],
  ["tulpanfarmen", "farm.tulpanfarmen.v1", [78, 0, -78]],
] as const;
const MAX_PROOF_COLUMNS = 20000;
const MAX_FEATURE_CELLS = 32768;
const SIX_NEIGHBORS = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 1, 0],
  [0, -1, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const;
export interface LegacyEntranceProof {
  readonly feature: TerrainFeature;
  readonly apertureCells: readonly CellCoord[];
  readonly connectedAirCells: number;
  readonly ungradedShoulderColumns: number;
  readonly overlappingGradeColumns: number;
  readonly unchangedSubsurfaceAir: number;
  readonly unchangedGems: number;
}
export interface LegacyCompatibilityProof {
  readonly version: typeof LEGACY_ENTRANCE_PROOF_VERSION;
  readonly proof?: {
    readonly supportChecks: number;
    readonly clearanceChecks: number;
    readonly entrances: readonly LegacyEntranceProof[];
  };
}
type BaseRead = (cell: CellCoord) => TerrainMaterial;
type GradeRead = (x: number, z: number) => GradeColumn | undefined;
function fail(reason: string): never {
  throw new Error(`Legacy site/entrance conflict remains unresolved: ${reason}`);
}
function cellKey(cell: CellCoord): string {
  return cell.join(",");
}
function matchesTemplateLegacyGeometry(plan: StarterSitePlan): boolean {
  // Source labels are metadata, not authority to bypass the proof.
  return (
    plan.sites.length > 0 &&
    plan.sites.every(
      (site) =>
        site.record.yaw === 0 &&
        site.record.position.length === 3 &&
        site.record.position.every((n, i) => n === site.template.legacyPosition[i]),
    )
  );
}
function matchesKnownLegacyGeometry(plan: StarterSitePlan): boolean {
  return (
    plan.sites.length === KNOWN_LEGACY_SITES.length &&
    KNOWN_LEGACY_SITES.every(([roleId, templateId, position]) =>
      plan.sites.some(
        ({ record }) =>
          record.roleId === roleId &&
          record.templateId === templateId &&
          record.yaw === 0 &&
          record.position.length === 3 &&
          record.position.every((n, i) => n === position[i]),
      ),
    )
  );
}
function withinCapsule(cell: CellCoord, feature: TerrainFeature): boolean {
  const [ax, ay, az] = feature.from,
    [bx, by, bz] = feature.to;
  const dx = bx - ax,
    dy = by - ay,
    dz = bz - az;
  const v = [cell[0] - ax, cell[1] - ay, cell[2] - az];
  const length2 = dx * dx + dy * dy + dz * dz;
  const t =
    length2 === 0 ? 0 : Math.max(0, Math.min(1, (v[0] * dx + v[1] * dy + v[2] * dz) / length2));
  return (v[0] - t * dx) ** 2 + (v[1] - t * dy) ** 2 + (v[2] - t * dz) ** 2 <= feature.radius ** 2;
}
function featureBounds(feature: TerrainFeature): { min: CellCoord; max: CellCoord } {
  const { from, to, radius } = feature;
  const min: CellCoord = [
    Math.floor(Math.min(from[0], to[0]) - radius),
    Math.floor(Math.min(from[1], to[1]) - radius),
    Math.floor(Math.min(from[2], to[2]) - radius),
  ];
  const max: CellCoord = [
    Math.ceil(Math.max(from[0], to[0]) + radius),
    Math.ceil(Math.max(from[1], to[1]) + radius),
    Math.ceil(Math.max(from[2], to[2]) + radius),
  ];
  if (
    !isCellCoord(min) ||
    !isCellCoord(max) ||
    max.reduce((vol, n, i) => vol * (n - min[i] + 1), 1) > MAX_FEATURE_CELLS
  )
    fail("feature proof exceeds bounded lattice budget");
  return { min, max };
}
function proveEntrance(
  plan: StarterSitePlan,
  feature: TerrainFeature,
  readBase: BaseRead,
  readGrade: GradeRead,
): LegacyEntranceProof {
  if (feature.kind !== "entrance") fail(`unknown feature ${feature.id}`);
  const { min, max } = featureBounds(feature),
    rawAir = new Set<string>(),
    aperture: CellCoord[] = [];
  let overlap = 0,
    subsurfaceAir = 0,
    gems = 0;
  for (let x = min[0]; x <= max[0]; x++)
    for (let z = min[2]; z <= max[2]; z++) {
      const grade = readGrade(x, z),
        surface = terrainHeight(plan.spec, x, z);
      if (grade) overlap++;
      for (let y = min[1]; y <= max[1]; y++) {
        const cell: CellCoord = [x, y, z],
          inFeature = withinCapsule(cell, feature);
        if (!inFeature && (!grade || y > surface)) continue;
        const raw = sampleBaseCell(plan.spec, cell),
          composed = readBase(cell);
        // A real raw void or gem in the projected subsurface volume may not be
        // filled, moved, or cleared by the compatibility adaptation, even if it
        // belongs to a neighboring chamber/tunnel rather than this entrance.
        if (grade && y <= surface && raw === TerrainMaterial.Air) {
          subsurfaceAir++;
          if (composed !== raw)
            fail(`${feature.id}: raw subsurface void filled at ${cellKey(cell)}`);
        }
        if (grade && y <= surface && raw === TerrainMaterial.Gem) {
          gems++;
          if (composed !== raw) fail(`${feature.id}: raw gem changed at ${cellKey(cell)}`);
        }
        if (!inFeature) continue;
        if (raw === TerrainMaterial.Air) {
          if (composed !== raw)
            fail(`${feature.id}: original passage obstructed at ${cellKey(cell)}`);
          rawAir.add(cellKey(cell));
          if (y === surface) {
            // The open natural mouth must have no owned surface grade. No waiver
            // for a road/platform laid across the opening, even if currently Air.
            if (grade)
              fail(`${feature.id}: actual surface aperture overlaps grade at ${cellKey(cell)}`);
            const above: CellCoord = [x, y + 1, z];
            if (!isCellCoord(above) || readBase(above) !== TerrainMaterial.Air)
              fail(`${feature.id}: aperture has no exterior clearance`);
            aperture.push(cell);
          }
        }
      }
    }
  if (!aperture.length) fail(`${feature.id}: no original surface aperture`);
  // Preserve the actual mouth's one-cell approach shoulder. This is local
  // surface ownership, not a claim that the original steep shaft is walkable.
  const shoulder = new Set<string>();
  for (const [x, , z] of aperture)
    for (let dx = -1; dx <= 1; dx++)
      for (let dz = -1; dz <= 1; dz++) {
        const cx = x + dx,
          cz = z + dz,
          key = `${cx},${cz}`;
        if (shoulder.has(key)) continue;
        if (!isCellCoord([cx, 0, cz]) || readGrade(cx, cz))
          fail(`${feature.id}: actual aperture shoulder overlaps grade at ${key}`);
        shoulder.add(key);
      }
  // Bounded six-neighbor connectivity through verified raw+composed cells;
  // no diagonal-only passage and no reliance on sparse centerline sampling.
  const origin = feature.from,
    originKey = cellKey(origin);
  if (!rawAir.has(originKey)) fail(`${feature.id}: chamber center is not open`);
  const reached = new Set([originKey]),
    queue: CellCoord[] = [origin];
  for (let index = 0; index < queue.length; index++) {
    const [x, y, z] = queue[index];
    for (const [dx, dy, dz] of SIX_NEIGHBORS) {
      const next: CellCoord = [x + dx, y + dy, z + dz],
        key = cellKey(next);
      if (rawAir.has(key) && !reached.has(key)) {
        reached.add(key);
        queue.push(next);
      }
    }
  }
  if (!aperture.every((cell) => reached.has(cellKey(cell))))
    fail(`${feature.id}: aperture no longer connected to chamber`);
  if (!reached.has(cellKey(feature.to))) fail(`${feature.id}: entrance endpoint is not connected`);
  return {
    feature,
    apertureCells: aperture,
    connectedAirCells: reached.size,
    ungradedShoulderColumns: shoulder.size,
    overlappingGradeColumns: overlap,
    unchangedSubsurfaceAir: subsurfaceAir,
    unchangedGems: gems,
  };
}
/** Prove only reported conservative legacy hazards. Recompute the raw hazards
 * so a real conflict cannot be omitted from the plan. Nonlegacy plans may not
 * use this proof to bypass the normal layout rules. Uses actual canonical grade
 * sampler BEFORE applying player journal deltas; later edits/recovery are separate. */
export function verifyLegacyEntranceCompatibility(
  plan: StarterSitePlan,
  readBase: BaseRead,
  readGrade: GradeRead,
): LegacyCompatibilityProof {
  if (plan.spec.generatorVersion === 3) {
    if (plan.source === "legacy" || plan.legacyConflicts.length)
      fail("mountain plans cannot use legacy compatibility proof");
    return { version: LEGACY_ENTRANCE_PROOF_VERSION };
  }
  const legacyGeometry = matchesTemplateLegacyGeometry(plan),
    knownGeometry = matchesKnownLegacyGeometry(plan);
  if (
    plan.spec.seed === LEGACY_SEED &&
    (!knownGeometry || !legacyGeometry || plan.source === "generated")
  )
    fail("seed-zero layout or source is not the exact known legacy geometry");
  if (!legacyGeometry) {
    if (plan.source === "legacy" || plan.legacyConflicts.length)
      fail("nonlegacy plan cannot use compatibility proof");
    return { version: LEGACY_ENTRANCE_PROOF_VERSION };
  }
  if (plan.source === "generated") fail("generated source label contradicts exact legacy geometry");
  if (
    plan.legacyConflicts.length &&
    (plan.spec.seed !== LEGACY_SEED || plan.spec.generatorVersion !== 1 || !knownGeometry)
  )
    fail("compatibility policy only covers the exact known seed-zero entrance");
  if (plan.gradeColumns.length > MAX_PROOF_COLUMNS) fail("grade proof exceeds bounded budget");
  const analysis = new SiteTerrainAnalysis(plan.spec),
    features = new Map<string, TerrainFeature>();
  const footprints = plan.sites.flatMap((site) => site.footprints);
  const corridorBounds = plan.roads.edges.map((edge) =>
    roadBounds(edge.start, edge.end, edge.halfWidth),
  );
  for (const bounds of [...footprints, ...corridorBounds])
    for (const hazard of analysis.hazards(bounds)) features.set(hazard.id, hazard.feature);
  const expected = [...features.keys()].sort(compareId),
    reported = [...plan.legacyConflicts].sort(compareId);
  if (JSON.stringify(expected) !== JSON.stringify(reported))
    fail("missing, support-related, or unknown legacy conflict IDs");
  if (!expected.length) return { version: LEGACY_ENTRANCE_PROOF_VERSION };
  if (
    plan.spec.seed !== LEGACY_SEED ||
    plan.spec.generatorVersion !== 1 ||
    !knownGeometry ||
    expected.length !== 1 ||
    expected[0] !== LEGACY_ENTRANCE_ID
  )
    fail("compatibility policy only covers the exact known seed-zero entrance");
  // Pin the actual V1 feature descriptor as well as its semantic ID, so a
  // changed raw generator under the same ID cannot inherit this decision.
  const feature = features.get(LEGACY_ENTRANCE_ID)!;
  if (
    JSON.stringify(feature.from) !== "[43,-32,28]" ||
    JSON.stringify(feature.to) !== "[35,3,36]" ||
    feature.radius !== 2
  )
    fail("known raw V1 entrance descriptor changed; explicit review required");
  let supportChecks = 0,
    clearanceChecks = 0;
  // The actual canonical composed base must provide the entire starter road/pad
  // ground and clearance, not merely the overlapping projection's centerline.
  for (const col of plan.gradeColumns) {
    for (const dy of [-1, -2]) {
      supportChecks++;
      const p: CellCoord = [col.x, col.targetY + dy, col.z];
      if (readBase(p) === TerrainMaterial.Air) fail(`missing graded support at ${cellKey(p)}`);
    }
    for (const dy of [0, 1, 2]) {
      clearanceChecks++;
      const p: CellCoord = [col.x, col.targetY + dy, col.z];
      if (readBase(p) !== TerrainMaterial.Air) fail(`blocked graded clearance at ${cellKey(p)}`);
    }
  }
  const entrances = expected.map((id) =>
    proveEntrance(plan, features.get(id)!, readBase, readGrade),
  );
  return {
    version: LEGACY_ENTRANCE_PROOF_VERSION,
    proof: { supportChecks, clearanceChecks, entrances },
  };
}
