import {
  createProceduralStarterPlan,
  materializeStarterLayout,
} from "../../application/siteWorldPlan";
import { starterSiteTemplates } from "../../content/world/siteTemplates";
import { authoredRegions } from "../../content/world/regionLayout";
import {
  staticWorldPlacements,
  worldEvidenceTargets,
  authoredFootpathNodes,
} from "../../content/world/placements";
import {
  chunkKey,
  decodeTerrainSpec,
  sampleBaseCell,
  splitCell,
  TerrainMaterial,
  terrainHeight,
  type CellCoord,
  type TerrainJournal,
} from "../terrain";
import {
  createSiteTerrainBase,
  createSiteGradedTerrainCodec,
  requireExactSavedSites,
  siteGradedIdentity,
} from "./siteGradedTerrain";
import { verifyLegacyEntranceCompatibility } from "./legacyEntranceProof";
import { sitePlanFingerprint, type GradeColumn, type StarterSitePlan } from "./sitePlanGeometry";
import { createWorldSnapshot, encodeWorldBackup, decodeWorldBackup } from "./persistence";

const raw = { seed: 0, generatorVersion: 1 } as const;
const plan = createProceduralStarterPlan(raw);
const base = createSiteTerrainBase(plan, starterSiteTemplates);
const proof = base.legacyCompatibility.proof!;
function regrade(columns: readonly GradeColumn[]): StarterSitePlan {
  const gradeColumns = [...columns].sort((a, b) => a.x - b.x || a.z - b.z);
  return {
    ...plan,
    gradeColumns,
    fingerprint: sitePlanFingerprint(raw, plan.savedSites, gradeColumns, starterSiteTemplates),
  };
}

describe("legacy seed-zero terrain entrance compatibility", () => {
  it("proves exact historic site geometry, actual cave opening, support and connected raw void", () => {
    expect(plan.legacyConflicts).toEqual(["cave.v1.0.0,0.entrance"]);
    expect(plan.savedSites.find((s) => s.roleId === "hub")?.position).toEqual([0, 0, 0]);
    const layout = materializeStarterLayout(plan);
    for (const region of authoredRegions)
      expect(plan.savedSites.find((s) => s.roleId === region.id)?.position).toEqual([
        region.origin.x,
        region.origin.y,
        region.origin.z,
      ]);
    expect(layout.placements).toEqual(staticWorldPlacements);
    expect(layout.evidenceTargets).toEqual(worldEvidenceTargets);
    expect(layout.footpathNodes).toEqual(authoredFootpathNodes);
    expect(base.legacyCompatibility.version).toBe(1);
    expect(proof.supportChecks).toBe(18516);
    expect(proof.clearanceChecks).toBe(27774);
    expect(proof.entrances).toHaveLength(1);
    const entry = proof.entrances[0];
    expect(entry.feature).toEqual({
      id: "cave.v1.0.0,0.entrance",
      kind: "entrance",
      from: [43, -32, 28],
      to: [35, 3, 36],
      radius: 2,
    });
    expect(entry.apertureCells).toHaveLength(14);
    expect(entry.overlappingGradeColumns).toBe(26);
    expect(entry.unchangedSubsurfaceAir).toBe(220);
    expect(entry.unchangedGems).toBe(5);
    expect(entry.connectedAirCells).toBe(480);
    expect(entry.ungradedShoulderColumns).toBeGreaterThan(entry.apertureCells.length);
    for (const cell of entry.apertureCells) {
      expect(base.gradeAt(cell[0], cell[2])).toBeUndefined();
      expect(sampleBaseCell(raw, cell)).toBe(TerrainMaterial.Air);
      expect(base.sampleBase(cell)).toBe(TerrainMaterial.Air);
      expect(cell[1]).toBe(terrainHeight(raw, cell[0], cell[2]));
    }
    expect(base.identity.sitePlanFingerprint).toBe("sitebase.v1.87e748b9a82ecc85");
    expect(base.identity.sitePlanFingerprint).not.toBe(plan.fingerprint);
    expect(base.identity).toEqual(siteGradedIdentity(plan));
    expect(decodeTerrainSpec(base.identity)).toBeNull();
  }, 30000);
  it("pins the conflict-specific V2 identity across exact saved-site reconstruction and backup", () => {
    const persisted = createProceduralStarterPlan(raw, {
      savedSites: [...plan.savedSites].reverse(),
    });
    const restoredBase = createSiteTerrainBase(persisted, starterSiteTemplates);
    expect(restoredBase.identity).toEqual(base.identity);
    expect(restoredBase.legacyCompatibility).toEqual(base.legacyCompatibility);
    const codec = createSiteGradedTerrainCodec(restoredBase);
    expect(
      codec.decodeSpec({ ...base.identity, sitePlanFingerprint: plan.fingerprint }),
    ).toBeNull();
    const snapshot = createWorldSnapshot(codec, "legacy-site", base.identity, plan.savedSites);
    if (!snapshot.ok) throw new Error(snapshot.message);
    const opening = proof.entrances[0].apertureCells[0],
      { chunk, index } = splitCell(opening),
      key = chunkKey(chunk);
    // Initial safety does not erase deliberate player changes: a normal edited
    // voxel is stored against the proven composed base and remains on reload.
    const journal: TerrainJournal = {
      revision: 1,
      chunks: { [key]: { revision: 1, cells: { [index]: TerrainMaterial.Stone } } },
    };
    expect(codec.validateJournal(base.identity, journal)).toBe(true);
    const backup = encodeWorldBackup(codec, {
      ...snapshot.value,
      header: { ...snapshot.value.header, revision: 1, terrainRevision: 1 },
      terrain: journal,
    });
    if (!backup.ok) throw new Error(backup.message);
    const decoded = decodeWorldBackup(codec, backup.value);
    if (!decoded.ok) throw new Error(decoded.message);
    requireExactSavedSites(persisted, decoded.value.header.sites);
    expect(restoredBase.normalize(opening, TerrainMaterial.Air)).toBeNull();
    expect(restoredBase.normalize(opening, TerrainMaterial.Stone)).toBe(TerrainMaterial.Stone);
    expect(restoredBase.sample(opening, decoded.value.terrain)).toBe(TerrainMaterial.Stone);
    expect(sampleBaseCell(raw, opening)).toBe(TerrainMaterial.Air);
    expect(restoredBase.sampleBase(opening)).toBe(TerrainMaterial.Air);
  }, 30000);
  it("never waives unknown, omitted, duplicate, or support-related conflicts", () => {
    for (const legacyConflicts of [
      [],
      ["cave.v1.0.0,0.entrance", "support:35,36"],
      ["cave.v1.0.0,0.entrance", "cave.v1.0.0,0.entrance"],
      ["cave.v1.0.99,99.entrance"],
    ])
      expect(() =>
        createSiteTerrainBase({ ...plan, legacyConflicts }, starterSiteTemplates),
      ).toThrow(/unresolved/);
  }, 30000);
  it("rejects forged source labels, another seed with conflicts and changed exact legacy roles", () => {
    for (const legacyConflicts of [[], plan.legacyConflicts])
      expect(() =>
        createSiteTerrainBase(
          { ...plan, source: "generated", legacyConflicts },
          starterSiteTemplates,
        ),
      ).toThrow(/unresolved/);
    const otherSeed = { seed: 1, generatorVersion: 1 } as const;
    expect(() =>
      createSiteTerrainBase(
        {
          ...plan,
          spec: otherSeed,
          fingerprint: sitePlanFingerprint(
            otherSeed,
            plan.savedSites,
            plan.gradeColumns,
            starterSiteTemplates,
          ),
        },
        starterSiteTemplates,
      ),
    ).toThrow(/exact known seed-zero entrance/);
    const templates = starterSiteTemplates.map((t) =>
      t.roleId === "hub" ? { ...t, legacyPosition: [26, 0, 0] as const } : t,
    );
    const sites = plan.sites.map((s) =>
      s.record.roleId === "hub"
        ? {
            ...s,
            record: { ...s.record, position: [26, 0, 0] as const },
            template: templates.find((t) => t.roleId === "hub")!,
          }
        : s,
    );
    const savedSites = sites.map((s) => s.record).sort((a, b) => (a.roleId < b.roleId ? -1 : 1));
    expect(() =>
      createSiteTerrainBase(
        {
          ...plan,
          sites,
          savedSites,
          fingerprint: sitePlanFingerprint(raw, savedSites, plan.gradeColumns, templates),
        },
        templates,
      ),
    ).toThrow(/exact known legacy geometry/);
  }, 30000);
  it("fails genuine surface aperture overlap even when added grade support is valid", () => {
    const cell = proof.entrances[0].apertureCells[0],
      naturalY = terrainHeight(raw, cell[0], cell[2]) + 1;
    const modified = regrade([
      ...plan.gradeColumns,
      {
        x: cell[0],
        z: cell[2],
        naturalY,
        targetY: naturalY + 2,
        owners: ["fixture.actual-aperture-overlap"],
      },
    ]);
    expect(() => createSiteTerrainBase(modified, starterSiteTemplates)).toThrow(
      /actual surface aperture overlaps grade|original passage obstructed|raw subsurface void filled/,
    );
  }, 30000);
  it("refuses an owned grade in the actual one-cell ungraded mouth shoulder", () => {
    const apertures = proof.entrances[0].apertureCells;
    const mouth = new Set(apertures.map(([x, , z]) => `${x},${z}`));
    const [x, , z] = apertures[0];
    const shoulder = [x - 1, z] as const;
    expect(mouth.has(shoulder.join(","))).toBe(false);
    const targetY = terrainHeight(raw, ...shoulder) + 1;
    expect(() =>
      verifyLegacyEntranceCompatibility(plan, base.sampleBase, (cx, cz) =>
        cx === shoulder[0] && cz === shoulder[1]
          ? { x: cx, z: cz, naturalY: targetY, targetY, owners: ["fixture.shoulder"] }
          : base.gradeAt(cx, cz),
      ),
    ).toThrow(/aperture shoulder overlaps grade/);
  }, 30000);
  it("fails a filled real underground void, changed gem, or lost grade support", () => {
    const point: CellCoord = [42, -32, 27];
    expect(base.gradeAt(point[0], point[2])).toBeDefined();
    expect(sampleBaseCell(raw, point)).toBe(TerrainMaterial.Air);
    const key = (cell: CellCoord) => cell.join(",");
    expect(() =>
      verifyLegacyEntranceCompatibility(
        plan,
        (cell) => (key(cell) === key(point) ? TerrainMaterial.Stone : base.sampleBase(cell)),
        base.gradeAt,
      ),
    ).toThrow(/subsurface void filled|passage obstructed/);
    let gem: CellCoord | undefined;
    for (let x = 33; x <= 45 && !gem; x++)
      for (let z = 26; z <= 27 && !gem; z++)
        for (let y = -34; y <= 1; y++)
          if (base.gradeAt(x, z) && sampleBaseCell(raw, [x, y, z]) === TerrainMaterial.Gem) {
            gem = [x, y, z];
            break;
          }
    expect(gem).toBeDefined();
    if (!gem) throw new Error("Missing real gem fixture");
    const gemKey = key(gem);
    expect(() =>
      verifyLegacyEntranceCompatibility(
        plan,
        (cell) => (key(cell) === gemKey ? TerrainMaterial.Air : base.sampleBase(cell)),
        base.gradeAt,
      ),
    ).toThrow(/raw gem changed/);
    const col = plan.gradeColumns[0],
      support: CellCoord = [col.x, col.targetY - 1, col.z];
    expect(() =>
      verifyLegacyEntranceCompatibility(
        plan,
        (cell) => (key(cell) === key(support) ? TerrainMaterial.Air : base.sampleBase(cell)),
        base.gradeAt,
      ),
    ).toThrow(/missing graded support/);
  }, 30000);
  it("rejects mismatched templates or fingerprint and preserves nonconflicting V2 identities", () => {
    const changed = starterSiteTemplates.map((t) =>
      t.roleId === "hub" ? { ...t, gateLocal: [1, 0, 9] as const } : t,
    );
    expect(() => createSiteTerrainBase(plan, changed)).toThrow(/templates or plan fingerprint/);
    expect(() =>
      createSiteTerrainBase(
        { ...plan, fingerprint: "sitebase.v1.0000000000000000" },
        starterSiteTemplates,
      ),
    ).toThrow(/templates or plan fingerprint/);
    const generated = createProceduralStarterPlan({ seed: 12345, generatorVersion: 1 });
    const ordinary = createSiteTerrainBase(generated, starterSiteTemplates);
    expect(ordinary.identity.sitePlanFingerprint).toBe("sitebase.v1.2e41e5dfe8c1c5bc");
    expect(ordinary.identity.sitePlanFingerprint).toBe(generated.fingerprint);
    expect(ordinary.legacyCompatibility.proof).toBeUndefined();
    expect(() =>
      createSiteTerrainBase(
        { ...generated, legacyConflicts: plan.legacyConflicts },
        starterSiteTemplates,
      ),
    ).toThrow(/nonlegacy plan/);
  }, 30000);
});
