import {
  applyTerrainEdits,
  applyEditsForBase,
  chunkKey,
  decodeTerrainSpec,
  generateChunk,
  generateChunkForBase,
  isCellCoord,
  splitCell,
  parseChunkKey,
  sampleBaseCell,
  sampleCell,
  terrainCellId,
  terrainHeight,
  TerrainMaterial,
  validateTerrainJournal,
  type CellCoord,
  type ChunkCoord,
  type TerrainChunk,
  type TerrainEdit,
  type TerrainEditResult,
  type TerrainJournal,
  type TerrainSpec,
} from "../terrain";
import {
  isWorldId,
  type TerrainPersistenceCodec,
  type TerrainSpecIdentity,
  type WorldSaveHeader,
} from "./persistence";
import {
  createSiteTerrainBase,
  createSiteGradedTerrainCodec,
  decodeSiteGradedTerrainIdentity,
  requireExactSavedSites,
  type SiteGradedTerrainIdentity,
  type SiteTerrainBase,
} from "./siteGradedTerrain";
import { buildStarterSitePlan } from "./sitePlanning";
import type { SiteTemplate, StarterSitePlan } from "./sitePlanGeometry";

export type TerrainIdentity = TerrainSpec | SiteGradedTerrainIdentity;
export type ResourceMaterial = "soil" | "stone" | "gem" | "wood";
export interface TerrainAuthority<I extends TerrainSpecIdentity = TerrainIdentity> {
  readonly identity: I;
  readonly codec: TerrainPersistenceCodec<I, TerrainMaterial>;
  sampleBase(cell: CellCoord): TerrainMaterial;
  /** First air Y above nominal terrain surface, not top solid voxel index. */
  surfaceHeight(x: number, z: number): number;
  sample(cell: CellCoord, journal?: TerrainJournal): TerrainMaterial;
  generateChunk(coord: ChunkCoord, journal?: TerrainJournal): TerrainChunk;
  applyEdits(journal: TerrainJournal, edits: readonly TerrainEdit[]): TerrainEditResult;
  claimId(cell: CellCoord): string;
  classifyClaim(id: string): ResourceMaterial | null;
}
export function decodeTerrainIdentity(value: unknown): TerrainIdentity | null {
  return decodeTerrainSpec(value) ?? decodeSiteGradedTerrainIdentity(value);
}
export function isRawTerrainIdentity(identity: TerrainIdentity): identity is TerrainSpec {
  return identity.generatorVersion === 1 || identity.generatorVersion === 3;
}
export function isComposedTerrainIdentity(
  identity: TerrainIdentity,
): identity is SiteGradedTerrainIdentity {
  return identity.generatorVersion === 2 || identity.generatorVersion === 4;
}
export function sameTerrainIdentity(a: TerrainIdentity, b: TerrainIdentity): boolean {
  if (a.generatorVersion !== b.generatorVersion || a.seed !== b.seed) return false;
  return (
    (isRawTerrainIdentity(a) && isRawTerrainIdentity(b)) ||
    (isComposedTerrainIdentity(a) &&
      isComposedTerrainIdentity(b) &&
      a.rawGeneratorVersion === b.rawGeneratorVersion &&
      a.siteBaseVersion === b.siteBaseVersion &&
      a.sitePlanFingerprint === b.sitePlanFingerprint)
  );
}
function classifyVoxel(material: TerrainMaterial): ResourceMaterial | null {
  switch (material) {
    case TerrainMaterial.Grass:
    case TerrainMaterial.Soil:
      return "soil";
    case TerrainMaterial.Stone:
      return "stone";
    case TerrainMaterial.Gem:
      return "gem";
    default:
      return null;
  }
}
function classifier(
  identity: TerrainIdentity,
  sampleBase: (cell: CellCoord) => TerrainMaterial,
  claimId: (cell: CellCoord) => string,
) {
  return (id: string): ResourceMaterial | null => {
    if (id.startsWith("tree.") && isWorldId(id.slice(5))) return "wood";
    const prefix = isRawTerrainIdentity(identity)
      ? `voxel.v${identity.generatorVersion}.${identity.seed}.`
      : `voxel.v${identity.generatorVersion}.${identity.seed}.${identity.sitePlanFingerprint}.`;
    if (!id.startsWith(prefix)) return null;
    const coordinates = id.slice(prefix.length).split(",");
    if (coordinates.length !== 3) return null;
    const cell: CellCoord = [
      Number(coordinates[0]),
      Number(coordinates[1]),
      Number(coordinates[2]),
    ];
    return isCellCoord(cell) && claimId(cell) === id ? classifyVoxel(sampleBase(cell)) : null;
  };
}
/** Bind the codec to one exact existing world identity. Do not silently upgrade V1. */
export function createRawTerrainAuthority(spec: TerrainSpec): TerrainAuthority<TerrainSpec> {
  const identity = decodeTerrainSpec(spec);
  if (!identity) throw new RangeError("Unsupported raw terrain identity");
  const sampleBase = (cell: CellCoord) => sampleBaseCell(identity, cell),
    claimId = (cell: CellCoord) => terrainCellId(identity, cell);
  return {
    identity,
    codec: {
      decodeSpec(value) {
        const decoded = decodeTerrainSpec(value);
        return decoded && sameTerrainIdentity(decoded, identity) ? decoded : null;
      },
      validateJournal(value, journal): journal is TerrainJournal {
        return sameTerrainIdentity(value, identity) && validateTerrainJournal(value, journal);
      },
      isChunkKey: (key) => parseChunkKey(key) !== null,
    },
    sampleBase,
    surfaceHeight: (x, z) => terrainHeight(identity, x, z) + 1,
    sample: (cell, journal) => sampleCell(identity, cell, journal),
    generateChunk: (coord, journal) => generateChunk(identity, coord, journal),
    applyEdits: (journal, edits) => applyTerrainEdits(identity, journal, edits),
    claimId,
    classifyClaim: classifier(identity, sampleBase, claimId),
  };
}
/** Composed generation delegates to the canonical planned base for scalar and chunk parity. */
export function createComposedTerrainAuthority(
  base: SiteTerrainBase,
): TerrainAuthority<SiteGradedTerrainIdentity> {
  const { identity, sampleBase } = base;
  const generateBase = base.generateBase;
  const claimId = (cell: CellCoord) => {
    if (!isCellCoord(cell)) throw new RangeError("Invalid composed terrain cell");
    return `voxel.v${identity.generatorVersion}.${identity.seed}.${identity.sitePlanFingerprint}.${cell.join(",")}`;
  };
  return {
    identity,
    codec: createSiteGradedTerrainCodec(base),
    sampleBase,
    surfaceHeight: (x, z) => base.gradeAt(x, z)?.targetY ?? terrainHeight(base.plan.spec, x, z) + 1,
    sample: base.sample,
    generateChunk: (coord, journal) => generateChunkForBase(generateBase, coord, journal),
    applyEdits: (journal, edits) => applyEditsForBase(sampleBase, generateBase, journal, edits),
    claimId,
    classifyClaim: classifier(identity, sampleBase, claimId),
  };
}
export interface BoundTerrain {
  readonly authority: TerrainAuthority;
  readonly plan: StarterSitePlan | null;
}
/** Metadata-only header is syntactic evidence, not edit authorization. Rebuild
 * the exact saved site plan, then check pinned fingerprint before exposing a codec. */
export function bindTerrainHeader(
  header: WorldSaveHeader<TerrainIdentity>,
  templates: readonly SiteTemplate[],
): BoundTerrain {
  if (isRawTerrainIdentity(header.spec))
    return { authority: createRawTerrainAuthority(header.spec), plan: null };
  const plan = buildStarterSitePlan(
    { seed: header.spec.seed, generatorVersion: header.spec.rawGeneratorVersion },
    templates,
    {
      savedSites: header.sites,
    },
  );
  requireExactSavedSites(plan, header.sites);
  const authority = createComposedTerrainAuthority(createSiteTerrainBase(plan, templates));
  if (!sameTerrainIdentity(header.spec, authority.identity))
    throw new Error("Persisted terrain identity does not match reconstructed site base");
  return { authority, plan };
}
export function createNewComposedTerrain(
  seed: number,
  templates: readonly SiteTemplate[],
  legacyMigration = false,
  rawGeneratorVersion: TerrainSpec["generatorVersion"] = legacyMigration ? 1 : 3,
): BoundTerrain {
  const plan = buildStarterSitePlan({ seed, generatorVersion: rawGeneratorVersion }, templates, {
    legacyMigration,
  });
  return {
    authority: createComposedTerrainAuthority(createSiteTerrainBase(plan, templates)),
    plan,
  };
}
/** A loaded subset explicitly identifies queried keys (including absent rows). */
export function isKnownTerrainCell(cell: CellCoord, knownKeys: ReadonlySet<string>): boolean {
  return isCellCoord(cell) && knownKeys.has(chunkKey(splitCell(cell).chunk));
}
