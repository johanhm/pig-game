import {
  createProceduralStarterPlan,
  createRegionalDiscovery,
  materializeStarterLayout,
  plannedPlacementsForStage,
  relocateAuthoredPoint,
} from "./siteWorldPlan";
import { starterSiteTemplates } from "../content/world/siteTemplates";
import { authoredRegions } from "../content/world/regionLayout";
import {
  staticWorldPlacements,
  worldEvidenceTargets,
  authoredFootpathNodes,
  placementsForStage,
} from "../content/world/placements";
import { buildStarterSitePlan } from "../domain/world/sitePlanning";
import {
  validatePlannedRoadGraph,
  reachableRoadNodes,
  roadSlope,
} from "../domain/world/siteRoutes";
import {
  MAX_ROAD_GRADE,
  siteToLocal,
  localToSite,
  REGIONAL_SITE_SIZE,
} from "../domain/world/sitePlanGeometry";
import { boundsOverlap, roadBounds } from "../domain/world/spatial";
import { SiteTerrainAnalysis } from "../domain/world/siteTerrainAnalysis";
import { GENERATOR_VERSION, type TerrainSpec } from "../domain/terrain";

const spec = (seed: number): TerrainSpec => ({ seed, generatorVersion: GENERATOR_VERSION });
const legacy = createProceduralStarterPlan(spec(0));
const generated = createProceduralStarterPlan(spec(12345));
const alternative = createProceduralStarterPlan(spec(42));

describe("versioned terrain-compatible starter site plans", () => {
  it("preserves the exact authored legacy footprint, semantic transforms and stage placements", () => {
    expect(legacy.source).toBe("legacy");
    expect(legacy.savedSites).toHaveLength(5);
    expect(legacy.savedSites.find((s) => s.roleId === "hub")?.position).toEqual([0, 0, 0]);
    const layout = materializeStarterLayout(legacy);
    for (const r of authoredRegions) {
      const site = legacy.savedSites.find((s) => s.roleId === r.id)!;
      expect(site.position).toEqual([r.origin.x, r.origin.y, r.origin.z]);
      expect(site.yaw).toBe(0);
      expect(layout.regions.find((x) => x.id === r.id)?.origin).toEqual(r.origin);
    }
    expect(layout.placements).toEqual(staticWorldPlacements);
    expect(layout.evidenceTargets).toEqual(worldEvidenceTargets);
    expect(layout.footpathNodes).toEqual(authoredFootpathNodes);
    expect(plannedPlacementsForStage(legacy, "gold")).toEqual(placementsForStage("gold"));
    expect(validatePlannedRoadGraph(legacy.roads)).toEqual([]);
  }, 30000);

  it("changes seeded locations/rotations, and reconstructs the exact pinned grade from saved records", () => {
    expect(generated.source).toBe("generated");
    expect(generated.savedSites).not.toEqual(legacy.savedSites);
    expect(alternative.savedSites).not.toEqual(generated.savedSites);
    expect(generated.savedSites.some((s) => s.yaw !== 0)).toBe(true);
    const persisted = createProceduralStarterPlan(spec(12345), {
      savedSites: [...generated.savedSites].reverse(),
    });
    expect(persisted.source).toBe("persisted");
    expect(persisted.savedSites).toEqual(generated.savedSites);
    expect(persisted.roads).toEqual(generated.roads);
    expect(persisted.gradeColumns).toEqual(generated.gradeColumns);
    expect(persisted.fingerprint).toBe(generated.fingerprint);
    const reversed = buildStarterSitePlan(spec(12345), [...starterSiteTemplates].reverse());
    expect(reversed.fingerprint).toBe(generated.fingerprint);
    expect(() =>
      createProceduralStarterPlan(spec(12345), { savedSites: generated.savedSites.slice(1) }),
    ).toThrow();
    expect(() =>
      createProceduralStarterPlan(spec(12345), {
        savedSites: generated.savedSites.map((r, i) =>
          i === 0 ? { ...r, templateId: "future.template.v9" } : r,
        ),
      }),
    ).toThrow();
  }, 30000);

  it("pins semantic template coordinates even when saved transforms/grade stay unchanged", () => {
    const changed = starterSiteTemplates.map((t) =>
      t.roleId === "solglantan" ? { ...t, contentRevision: "sitecontent.v1.0000000000000000" } : t,
    );
    const restored = buildStarterSitePlan(spec(12345), changed, {
      savedSites: generated.savedSites,
    });
    expect(restored.savedSites).toEqual(generated.savedSites);
    expect(restored.gradeColumns).toEqual(generated.gradeColumns);
    expect(restored.fingerprint).not.toBe(generated.fingerprint);
  }, 30000);

  it("has connected road/entry graph, non-overlapping footprint, verified grade and no entrance hazards in new seeds", () => {
    for (const plan of [generated, alternative]) {
      expect(validatePlannedRoadGraph(plan.roads)).toEqual([]);
      const reached = reachableRoadNodes(plan.roads);
      expect(Object.values(plan.roads.siteEntries).every((id) => reached.has(id))).toBe(true);
      expect(plan.legacyConflicts).toEqual([]);
      const analysis = new SiteTerrainAnalysis(plan.spec);
      const pads = plan.sites.flatMap((s) =>
        s.footprints.map((b) => ({ role: s.record.roleId, b })),
      );
      for (const a of pads)
        for (const b of pads) if (a.role !== b.role) expect(boundsOverlap(a.b, b.b)).toBe(false);
      for (const edge of plan.roads.edges) {
        expect(roadSlope(edge)).toBeLessThanOrEqual(MAX_ROAD_GRADE);
        if (edge.kind === "road") {
          const b = roadBounds(edge.start, edge.end, edge.halfWidth);
          expect(pads.some((p) => boundsOverlap(p.b, b))).toBe(false);
          expect(analysis.hazards(b)).toEqual([]);
        }
      }
      expect(new Set(plan.gradeColumns.map((c) => `${c.x},${c.z}`)).size).toBe(
        plan.gradeColumns.length,
      );
      expect(
        plan.gradeColumns.every(
          (c) => Number.isInteger(c.targetY) && Math.abs(c.targetY - c.naturalY) <= 7,
        ),
      ).toBe(true);
    }
  }, 30000);

  it("finds compatible connected starter worlds for representative unsigned seed extremes", () => {
    for (const seed of [1, 2, 7, 99, 123456, 0xffffffff]) {
      const plan = createProceduralStarterPlan(spec(seed));
      expect(plan.savedSites).toHaveLength(5);
      expect(plan.legacyConflicts).toEqual([]);
      expect(validatePlannedRoadGraph(plan.roads)).toEqual([]);
    }
  }, 30000);

  it("relocates every semantic evidence target, standoff, approach, and local navigation record without changing identities", () => {
    const layout = materializeStarterLayout(generated);
    expect(layout.placements.map((p) => p.entityId)).toEqual(
      staticWorldPlacements.map((p) => p.entityId),
    );
    expect(layout.evidenceTargets.map((t) => t.targetId)).toEqual(
      worldEvidenceTargets.map((t) => t.targetId),
    );
    expect(layout.footpathNodes.map((n) => n.id)).toEqual(authoredFootpathNodes.map((n) => n.id));
    for (let i = 0; i < worldEvidenceTargets.length; i++) {
      const before = worldEvidenceTargets[i],
        after = layout.evidenceTargets[i];
      const site = generated.sites.find((s) => s.record.roleId === (before.regionId ?? "hub"))!;
      expect(after.position).toEqual(relocateAuthoredPoint(site, before.position));
      expect(after.standoff).toEqual(relocateAuthoredPoint(site, before.standoff));
      expect(after.anchorNodeId).toBe(before.anchorNodeId);
      expect(after.stageId).toBe(before.stageId);
      if (after.marker) expect(after.marker.pose.position).toEqual(after.position);
    }
    for (const region of layout.regions) {
      const site = generated.sites.find((s) => s.record.roleId === region.id)!;
      expect(region.globalScene.navigationNodes.map((n) => n.id)).toEqual(
        region.localScene.navigationNodes.map((n) => n.id),
      );
      for (const node of region.globalScene.navigationNodes) {
        const native = region.localScene.navigationNodes.find((n) => n.id === node.id)!;
        const recovered = siteToLocal(site.record, [
          node.position.x,
          node.position.y,
          node.position.z,
        ]);
        expect(recovered[0]).toBeCloseTo(native.position.x);
        expect(recovered[1]).toBeCloseTo(native.position.y);
        expect(recovered[2]).toBeCloseTo(native.position.z);
        expect(localToSite(site.record, recovered)).toEqual([
          node.position.x,
          node.position.y,
          node.position.z,
        ]);
      }
    }
  });
  it("generates far signed regional cells with shared stable boundary ports and no duplicate story roles", () => {
    const first = createRegionalDiscovery(spec(12345), generated, 2300, -1900);
    const repeat = createRegionalDiscovery(spec(12345), generated, 2300, -1900);
    const neighbor = createRegionalDiscovery(spec(12345), generated, 2301, -1900);
    expect(first).toEqual(repeat);
    expect(first.status).toBe("ready");
    expect(neighbor.status).toBe("ready");
    expect(first.ports.filter((p) => p.position.x === 2301 * REGIONAL_SITE_SIZE)).toEqual(
      neighbor.ports.filter((p) => p.position.x === 2301 * REGIONAL_SITE_SIZE),
    );
    expect(validatePlannedRoadGraph(first.roads!)).toEqual([]);
    expect(validatePlannedRoadGraph(neighbor.roads!)).toEqual([]);
    expect(first.site ?? neighbor.site).toBeDefined();
    for (const region of [first, neighbor])
      if (region.site) expect(region.site.record.roleId.startsWith("region.v1.")).toBe(true);
    const shared = new Map(first.gradeColumns.map((c) => [`${c.x},${c.z}`, c.targetY]));
    for (const c of neighbor.gradeColumns)
      if (shared.has(`${c.x},${c.z}`)) expect(c.targetY).toBe(shared.get(`${c.x},${c.z}`));
  }, 30000);
});
