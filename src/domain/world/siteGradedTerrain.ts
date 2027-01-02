import {
  CHUNK_SIZE,
  chunkOrigin,
  canChangeTerrainMaterial,
  generateBaseMaterials as generateRawBase,
  validateJournalForBase,
  chunkKey,
  parseChunkKey,
  splitCell,
  isCellCoord,
  isTerrainMaterial,
  sampleBaseCell,
  TerrainMaterial,
  type CellCoord,
  type ChunkCoord,
  type TerrainJournal,
} from "../terrain";
import type { SavedSite, TerrainPersistenceCodec } from "./persistence";
import {
  REGIONAL_SITE_SIZE,
  compareId,
  sitePlanFingerprint,
  versionedSiteDigest,
  type GradeColumn,
  type StarterSitePlan,
  type SiteTemplate,
} from "./sitePlanGeometry";
import { discoverRegionalSites } from "./sitePlanning";
import { columnKey, withinTerrain } from "./siteTerrainAnalysis";
import {
  LEGACY_ENTRANCE_PROOF_VERSION,
  verifyLegacyEntranceCompatibility,
  type LegacyCompatibilityProof,
} from "./legacyEntranceProof";

/** A separate composed-base generator version. Raw V1 must refuse this
 * identity instead of dropping extra metadata and silently normalizing edits
 * against the wrong base. Raw procedural terrain remains exactly V1. */
interface SiteIdentityBase {
  readonly seed: number;
  readonly sitePlanFingerprint: string;
}
export type SiteGradedTerrainIdentity = SiteIdentityBase &
  (
    | { readonly generatorVersion: 2; readonly rawGeneratorVersion: 1; readonly siteBaseVersion: 1 }
    | { readonly generatorVersion: 4; readonly rawGeneratorVersion: 3; readonly siteBaseVersion: 2 }
  );
export function decodeSiteGradedTerrainIdentity(value: unknown): SiteGradedTerrainIdentity | null {
  if (
    typeof value !== "object" ||
    value === null ||
    !("seed" in value) ||
    !("generatorVersion" in value) ||
    !("rawGeneratorVersion" in value) ||
    !("siteBaseVersion" in value) ||
    !("sitePlanFingerprint" in value) ||
    typeof value.seed !== "number" ||
    !Number.isInteger(value.seed) ||
    value.seed < 0 ||
    value.seed > 0xffffffff ||
    typeof value.sitePlanFingerprint !== "string"
  )
    return null;
  const seed = value.seed,
    sitePlanFingerprint = value.sitePlanFingerprint;
  if (
    value.generatorVersion === 2 &&
    value.rawGeneratorVersion === 1 &&
    value.siteBaseVersion === 1 &&
    /^sitebase\.v1\.[a-f0-9]{16}$/.test(sitePlanFingerprint)
  )
    return {
      seed,
      generatorVersion: 2,
      rawGeneratorVersion: 1,
      siteBaseVersion: 1,
      sitePlanFingerprint,
    };
  if (
    value.generatorVersion === 4 &&
    value.rawGeneratorVersion === 3 &&
    value.siteBaseVersion === 2 &&
    /^sitebase\.v2\.[a-f0-9]{16}$/.test(sitePlanFingerprint)
  )
    return {
      seed,
      generatorVersion: 4,
      rawGeneratorVersion: 3,
      siteBaseVersion: 2,
      sitePlanFingerprint,
    };
  return null;
}
export function siteGradedIdentity(plan: StarterSitePlan): SiteGradedTerrainIdentity {
  if (plan.spec.generatorVersion === 3) {
    if (plan.legacyConflicts.length || plan.source === "legacy")
      throw Error("Mountain world cannot use legacy site adaptation");
    return {
      seed: plan.spec.seed,
      generatorVersion: 4,
      rawGeneratorVersion: 3,
      siteBaseVersion: 2,
      sitePlanFingerprint: versionedSiteDigest(
        "sitebase.v2",
        JSON.stringify([plan.fingerprint, "mountain-grade-band-v2", -64, 128]),
      ),
    };
  }
  return {
    seed: plan.spec.seed,
    generatorVersion: 2,
    rawGeneratorVersion: 1,
    siteBaseVersion: 1,
    // Previously refused legacy-conflict plans could not have a valid composed
    // save. Pin the proof policy there only; preserve existing generated V2 IDs.
    sitePlanFingerprint: plan.legacyConflicts.length
      ? versionedSiteDigest(
          "sitebase.v1",
          JSON.stringify([
            plan.fingerprint,
            "legacy-entrance-proof",
            LEGACY_ENTRANCE_PROOF_VERSION,
            [...plan.legacyConflicts].sort(compareId),
          ]),
        )
      : plan.fingerprint,
  };
}
/** Header codecs decode sites independently. The application must check exact
 * site records against the pinned plan before loading/editing a graded journal. */
export function requireExactSavedSites(plan: StarterSitePlan, saved: readonly SavedSite[]): void {
  const key = (sites: readonly SavedSite[]) =>
    JSON.stringify(
      [...sites]
        .sort((a, b) => compareId(a.roleId, b.roleId))
        .map((s) => [s.roleId, s.templateId, ...s.position, s.yaw]),
    );
  if (key(saved) !== key(plan.savedSites))
    throw new Error("Persisted site layout does not match the pinned graded base");
}

export interface SiteTerrainBase {
  readonly identity: SiteGradedTerrainIdentity;
  readonly plan: StarterSitePlan;
  readonly legacyCompatibility: LegacyCompatibilityProof;
  gradeAt(x: number, z: number): GradeColumn | undefined;
  sampleBase(cell: CellCoord): TerrainMaterial;
  generateBase(coord: ChunkCoord): Uint8Array;
  sample(cell: CellCoord, journal?: TerrainJournal): TerrainMaterial;
  normalize(cell: CellCoord, target: TerrainMaterial): TerrainMaterial | null;
}

/** One canonical planned-base sampler shared by meshing, collision, edit
 * normalization and journal validation. Regional grades are derived from
 * immutable seed/owner coordinates, never from the visited/load order.
 * Cache is bounded and not durable world state. */
export function createSiteTerrainBase(
  plan: StarterSitePlan,
  templates: readonly SiteTemplate[],
): SiteTerrainBase {
  // Do not compose regional terrain with a different template catalog from
  // the one that built the pinned starter plan. Exact geometry checks here do
  // not change existing nonconflicting V2 identities.
  const templateKey = (records: readonly SiteTemplate[]) =>
    JSON.stringify(
      [...records]
        .sort((a, b) => compareId(a.templateId, b.templateId))
        .map((t) => [
          t.roleId,
          t.templateId,
          t.contentRevision,
          t.legacyPosition,
          t.localFootprints.map((b) => [b.minX, b.maxX, b.minZ, b.maxZ]),
          t.gateLocal,
          t.entryLocal,
          t.exitLocal,
          t.entryNodeId,
          t.candidateGrid,
          t.fallbackGrid,
        ]),
    );
  if (
    templateKey(templates) !== templateKey(plan.sites.map((s) => s.template)) ||
    sitePlanFingerprint(plan.spec, plan.savedSites, plan.gradeColumns, templates) !==
      plan.fingerprint
  )
    throw new Error("Site terrain templates or plan fingerprint do not match the pinned plan");
  requireExactSavedSites(
    plan,
    plan.sites.map((s) => s.record),
  );
  const starter = new Map(plan.gradeColumns.map((c) => [columnKey(c.x, c.z), c]));
  const regional = new Map<string, ReadonlyMap<string, GradeColumn>>();
  function regionColumns(rx: number, rz: number): ReadonlyMap<string, GradeColumn> {
    const key = `${rx},${rz}`,
      old = regional.get(key);
    if (old) {
      regional.delete(key);
      regional.set(key, old);
      return old;
    }
    const b = {
      minX: rx * REGIONAL_SITE_SIZE,
      maxX: (rx + 1) * REGIONAL_SITE_SIZE,
      minZ: rz * REGIONAL_SITE_SIZE,
      maxZ: (rz + 1) * REGIONAL_SITE_SIZE,
    };
    const discovery = withinTerrain(b)
      ? discoverRegionalSites(plan.spec, templates, plan, rx, rz)
      : undefined;
    const columns = new Map((discovery?.gradeColumns ?? []).map((c) => [columnKey(c.x, c.z), c]));
    regional.set(key, columns);
    if (regional.size > 8) regional.delete(regional.keys().next().value!);
    return columns;
  }
  function gradeAt(x: number, z: number): GradeColumn | undefined {
    const key = columnKey(x, z);
    const canonical = starter.get(key);
    if (canonical) return canonical;
    const rx = Math.floor(x / REGIONAL_SITE_SIZE),
      rz = Math.floor(z / REGIONAL_SITE_SIZE);
    const localX = x - rx * REGIONAL_SITE_SIZE,
      localZ = z - rz * REGIONAL_SITE_SIZE;
    const ownersX = [rx],
      ownersZ = [rz];
    if (localX < 2) ownersX.push(rx - 1);
    if (localX >= REGIONAL_SITE_SIZE - 2) ownersX.push(rx + 1);
    if (localZ < 2) ownersZ.push(rz - 1);
    if (localZ >= REGIONAL_SITE_SIZE - 2) ownersZ.push(rz + 1);
    const matches = ownersX.flatMap((a) =>
      ownersZ.flatMap((b) => {
        const c = regionColumns(a, b).get(key);
        return c ? [c] : [];
      }),
    );
    if (matches.some((c) => c.targetY !== matches[0]?.targetY))
      throw new Error(`Incompatible regional road grades at ${key}`);
    const match = matches[0];
    return match
      ? { ...match, owners: [...new Set(matches.flatMap((c) => c.owners))].sort(compareId) }
      : undefined;
  }
  // One grade override shared by scalar reads, chunk generation and codec.
  const minGradeY = plan.spec.generatorVersion === 3 ? -64 : -33;
  const maxGradeY = plan.spec.generatorVersion === 3 ? 128 : 32;
  function gradeMaterial(y: number, grade: GradeColumn | undefined): TerrainMaterial | undefined {
    if (!grade || y < minGradeY || y > maxGradeY) return undefined;
    if (y >= grade.targetY && y < grade.naturalY) return TerrainMaterial.Air;
    if (y === grade.targetY - 1) return TerrainMaterial.Grass;
    if (y >= grade.naturalY && y < grade.targetY - 1) return TerrainMaterial.Soil;
    return undefined;
  }
  // The composed base is immutable for this pinned world identity. A bounded
  // pristine material cache amortizes overlapping mesh halos, collision and
  // journal validation. Keep scalar sampling independent of chunk generation
  // so canonical material parity remains directly testable. Never expose arrays.
  const pristine = new Map<string, Uint8Array>();
  const baseCacheCapacity = 160;
  function sampleBase(cell: CellCoord): TerrainMaterial {
    if (!isCellCoord(cell)) throw new RangeError("Cell outside planned terrain lattice");
    const [x, y, z] = cell;
    // Deep cave reads avoid compiling unrelated regional surface plans.
    const override = y < minGradeY || y > maxGradeY ? undefined : gradeMaterial(y, gradeAt(x, z));
    return override ?? sampleBaseCell(plan.spec, cell);
  }
  /** Raw base computed once in its optimized chunk generator; grade lookup once
   * per XZ column, with the exact same override used by scalar sampling. */
  function uncachedBase(coord: ChunkCoord): Uint8Array {
    const materials = generateRawBase(plan.spec, coord);
    const [ox, oy, oz] = chunkOrigin(coord);
    if (oy + CHUNK_SIZE - 1 < minGradeY || oy > maxGradeY) return materials;
    for (let z = 0; z < CHUNK_SIZE; z++)
      for (let x = 0; x < CHUNK_SIZE; x++) {
        const grade = gradeAt(ox + x, oz + z);
        if (!grade) continue;
        for (let y = 0; y < CHUNK_SIZE; y++) {
          const override = gradeMaterial(oy + y, grade);
          if (override !== undefined) materials[x + CHUNK_SIZE * (y + CHUNK_SIZE * z)] = override;
        }
      }
    return materials;
  }
  function generateBase(coord: ChunkCoord): Uint8Array {
    const key = chunkKey(coord);
    const previous = pristine.get(key);
    const materials = previous ?? uncachedBase(coord);
    if (previous) pristine.delete(key);
    pristine.set(key, materials);
    if (pristine.size > baseCacheCapacity) pristine.delete(pristine.keys().next().value!);
    // generateChunkForBase applies sparse deltas to its own buffer.
    return materials.slice();
  }
  function sample(cell: CellCoord, journal?: TerrainJournal): TerrainMaterial {
    const { chunk, index } = splitCell(cell);
    return journal?.chunks[chunkKey(chunk)]?.cells[index] ?? sampleBase(cell);
  }
  function normalize(cell: CellCoord, target: TerrainMaterial): TerrainMaterial | null {
    if (!isTerrainMaterial(target)) throw new RangeError("Invalid planned material");
    const base = sampleBase(cell);
    if (!canChangeTerrainMaterial(base, target))
      throw new RangeError("Forbidden planned terrain material edit");
    return base === target ? null : target;
  }
  const legacyCompatibility = verifyLegacyEntranceCompatibility(plan, sampleBase, gradeAt);
  return {
    identity: siteGradedIdentity(plan),
    plan,
    legacyCompatibility,
    gradeAt,
    sampleBase,
    generateBase,
    sample,
    normalize,
  };
}
function exactIdentity(a: SiteGradedTerrainIdentity, b: SiteGradedTerrainIdentity): boolean {
  return (
    a.seed === b.seed &&
    a.generatorVersion === b.generatorVersion &&
    a.rawGeneratorVersion === b.rawGeneratorVersion &&
    a.siteBaseVersion === b.siteBaseVersion &&
    a.sitePlanFingerprint === b.sitePlanFingerprint
  );
}
/** Candidate codec for the existing generic storage interface. Does not replace
 * the raw V1 codec or activate until terrain collision/render/edit wiring uses
 * this exact sampler. A raw-Air removal from generated fill remains a delta. */
export function createSiteGradedTerrainCodec(
  base: SiteTerrainBase,
): TerrainPersistenceCodec<SiteGradedTerrainIdentity, TerrainMaterial> {
  return {
    decodeSpec(value) {
      const identity = decodeSiteGradedTerrainIdentity(value);
      return identity && exactIdentity(identity, base.identity) ? identity : null;
    },
    validateJournal(spec, value): value is TerrainJournal {
      try {
        return (
          exactIdentity(spec, base.identity) && validateJournalForBase(base.generateBase, value)
        );
      } catch {
        return false;
      }
    },
    isChunkKey: (key) => parseChunkKey(key) !== null,
  };
}
