import {
  createProceduralStarterPlan,
  materializeStarterLayout,
} from "../../application/siteWorldPlan";
import { starterSiteTemplates } from "../../content/world/siteTemplates";
import {
  createSiteTerrainBase,
  createSiteGradedTerrainCodec,
  decodeSiteGradedTerrainIdentity,
  requireExactSavedSites,
} from "./siteGradedTerrain";
import { assessSiteRecovery } from "./siteRecovery";
import {
  createWorldSnapshot,
  encodeWorldBackup,
  decodeWorldBackup,
  deriveWorldCommit,
  type TerrainPersistenceCodec,
} from "./persistence";
import {
  chunkKey,
  splitCell,
  sampleBaseCell,
  decodeTerrainSpec,
  validateTerrainJournal,
  TerrainMaterial,
  type TerrainSpec,
  type TerrainJournal,
  type CellCoord,
} from "../terrain";
import { buildStarterSitePlan } from "./sitePlanning";
import { columnKey } from "./siteTerrainAnalysis";

const raw = { seed: 12345, generatorVersion: 1 as const };
const plan = createProceduralStarterPlan(raw);
const base = createSiteTerrainBase(plan, starterSiteTemplates);
const codec = createSiteGradedTerrainCodec(base);

describe("pinned composed graded terrain", () => {
  it("preserves deletion of a generated fill voxel that was raw Air through versioned save/backup/reload", () => {
    const filled = plan.gradeColumns.find((c) => c.targetY > c.naturalY)!;
    expect(filled).toBeDefined();
    const cell: CellCoord = [filled.x, filled.targetY - 1, filled.z];
    expect(sampleBaseCell(raw, cell)).toBe(TerrainMaterial.Air);
    expect(base.sampleBase(cell)).toBe(TerrainMaterial.Grass);
    expect(base.normalize(cell, TerrainMaterial.Air)).toBe(TerrainMaterial.Air);
    expect(base.normalize(cell, TerrainMaterial.Grass)).toBeNull();
    const { chunk, index } = splitCell(cell),
      key = chunkKey(chunk);
    const journal: TerrainJournal = {
      revision: 1,
      chunks: { [key]: { revision: 1, cells: { [index]: TerrainMaterial.Air } } },
    };
    expect(codec.validateJournal(base.identity, journal)).toBe(true);
    expect(validateTerrainJournal(raw, journal)).toBe(false); // raw V1 would discard/reject the removal.
    expect(decodeTerrainSpec(base.identity)).toBeNull(); // distinct composed generator version.
    const empty = createWorldSnapshot(codec, "site-world", base.identity, plan.savedSites);
    if (!empty.ok) throw new Error(empty.message);
    const commit = deriveWorldCommit(empty.value, journal, []);
    expect(commit.chunks).toHaveLength(1);
    expect(commit.chunks[0].value?.cells[index]).toBe(TerrainMaterial.Air);
    const snapshot = {
      ...empty.value,
      header: { ...empty.value.header, revision: 1, terrainRevision: 1 },
      terrain: journal,
    };
    const backup = encodeWorldBackup(codec, snapshot);
    if (!backup.ok) throw new Error(backup.message);
    const restored = decodeWorldBackup(codec, backup.value);
    if (!restored.ok) throw new Error(restored.message);
    requireExactSavedSites(plan, restored.value.header.sites);
    expect(base.sample(cell, restored.value.terrain)).toBe(TerrainMaterial.Air);
    const rawCodec: TerrainPersistenceCodec<TerrainSpec, TerrainMaterial> = {
      decodeSpec: decodeTerrainSpec,
      validateJournal: validateTerrainJournal,
    };
    expect(decodeWorldBackup(rawCodec, backup.value)).toMatchObject({
      ok: false,
      kind: "unsupported-version",
    });
    expect(decodeSiteGradedTerrainIdentity({ ...base.identity, generatorVersion: 99 })).toBeNull();
    expect(
      codec.decodeSpec({ ...base.identity, sitePlanFingerprint: "sitebase.v1.0000000000000000" }),
    ).toBeNull();
    expect(() =>
      requireExactSavedSites(
        plan,
        plan.savedSites.map((s, i) =>
          i === 0 ? { ...s, position: [s.position[0] + 26, s.position[1], s.position[2]] } : s,
        ),
      ),
    ).toThrow();
  });

  it("retains immutable canonical base buffers through generation, mutation, and readback", () => {
    const filled = plan.gradeColumns.find((c) => c.targetY > c.naturalY)!;
    const cell: CellCoord = [filled.x, filled.targetY - 1, filled.z];
    const { chunk, index } = splitCell(cell);
    const first = base.generateBase(chunk);
    const pristine = first.slice();
    expect(first[index]).toBe(TerrainMaterial.Grass);
    first.fill(TerrainMaterial.Air);
    expect(base.sampleBase(cell)).toBe(TerrainMaterial.Grass);
    const second = base.generateBase(chunk);
    expect(second).toEqual(pristine);
    expect(second).not.toBe(first);
    const journal = {
      revision: 1,
      chunks: { [chunkKey(chunk)]: { revision: 1, cells: { [index]: TerrainMaterial.Air } } },
    };
    expect(codec.validateJournal(base.identity, journal)).toBe(true);
    expect(base.sample(cell, journal)).toBe(TerrainMaterial.Air);
    expect(base.generateBase(chunk)).toEqual(pristine);
    expect(base.sampleBase(cell)).toBe(TerrainMaterial.Grass);
  });

  it("reports road and quest obstruction in actual composed terrain without changing semantic sites", () => {
    const edge = plan.roads.edges.find(
      (e) => e.kind === "approach" && e.id === "approach.solglantan",
    )!;
    expect(edge).toBeDefined();
    const road = plan.gradeColumns.find((c) => c.owners.includes(edge.id))!;
    const evidence = materializeStarterLayout(plan).evidenceTargets.find(
      (t) => t.targetId === "gold-rune-cart",
    )!;
    const region = plan.sites.find((s) => s.record.roleId === "solglantan")!;
    const x = Math.floor(evidence.standoff[0]),
      z = Math.floor(evidence.standoff[2]);
    const quest = plan.gradeColumns.find((c) => c.x === x && c.z === z)!;
    const missing = new Set([
      `${road.x},${road.targetY - 1},${road.z}`,
      `${quest.x},${quest.targetY - 1},${quest.z}`,
    ]);
    const read = (cell: CellCoord) =>
      missing.has(cell.join(",")) ? TerrainMaterial.Air : base.sampleBase(cell);
    const before = JSON.stringify(plan.savedSites);
    const result = assessSiteRecovery(plan, read, {
      dirtyColumns: new Set([columnKey(road.x, road.z), columnKey(quest.x, quest.z)]),
      quests: [
        {
          evidenceId: evidence.targetId,
          standoff: { x: evidence.standoff[0], y: evidence.standoff[1], z: evidence.standoff[2] },
          regionBounds: region.footprints[0],
        },
      ],
      colliders: [
        {
          placementId: "fixture.coll",
          bounds: { minX: quest.x, maxX: quest.x + 1, minZ: quest.z, maxZ: quest.z + 1 },
          groundY: quest.targetY,
        },
      ],
    });
    expect(result.issues.some((i) => i.kind === "graded-support" && i.ownerId === edge.id)).toBe(
      true,
    );
    expect(result.disconnectedRoles).toContain("solglantan");
    expect(
      result.issues.some((i) => i.kind === "quest-access" && i.ownerId === evidence.targetId),
    ).toBe(true);
    expect(
      result.issues.some((i) => i.kind === "collider-support" && i.ownerId === "fixture.coll"),
    ).toBe(true);
    expect(result.questAccessAlternatives[evidence.targetId]).toBeDefined();
    expect(plan.savedSites).toEqual(JSON.parse(before));
  });

  it("uses a deterministic bounded fallback when normal candidate slots are unavailable", () => {
    const templates = starterSiteTemplates.map((t) =>
      t.roleId === "solglantan"
        ? {
            ...t,
            candidateGrid: [[0, 0] as const],
            fallbackGrid: [...t.candidateGrid, ...t.fallbackGrid],
          }
        : t,
    );
    const a = buildStarterSitePlan(raw, templates),
      b = buildStarterSitePlan(raw, [...templates].reverse());
    expect(a.usedFallback).toBe(true);
    expect(a.fingerprint).toBe(b.fingerprint);
    expect(a.savedSites).toEqual(b.savedSites);
  }, 30000);
});
