import { describe, expect, it } from "vitest";
import { starterSiteTemplates } from "../../content/world/siteTemplates";
import { buildStarterSitePlan, discoverRegionalSites } from "./sitePlanning";
import { MAX_ROAD_GRADE } from "./sitePlanGeometry";
import { SiteTerrainAnalysis } from "./siteTerrainAnalysis";
import { validatePlannedRoadGraph } from "./siteRoutes";

describe("mountain terrain starter villages", () => {
  it("builds deterministic supported sites and connected grade-limited roads for representative new seeds", () => {
    for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
      const spec = { seed, generatorVersion: 3 } as const;
      const plan = buildStarterSitePlan(spec, starterSiteTemplates);
      expect(plan.source).toBe("generated");
      expect(plan.sites).toHaveLength(starterSiteTemplates.length);
      expect(plan.legacyConflicts).toEqual([]);
      expect(plan.gradeColumns.length).toBeGreaterThan(100);
      expect(plan.roads.edges.length).toBeGreaterThan(4);
      expect(validatePlannedRoadGraph(plan.roads)).toEqual([]);
      for (const edge of plan.roads.edges) {
        const distance = Math.hypot(edge.end.x - edge.start.x, edge.end.z - edge.start.z);
        expect(Math.abs(edge.end.y - edge.start.y)).toBeLessThanOrEqual(
          distance * MAX_ROAD_GRADE + 1e-8,
        );
      }
      const analysis = new SiteTerrainAnalysis(spec);
      expect(plan.gradeColumns.every((c) => analysis.supports(c.x, c.z, c.targetY))).toBe(true);
      const restored = buildStarterSitePlan(spec, starterSiteTemplates, {
        savedSites: plan.savedSites,
      });
      expect(restored.fingerprint).toBe(plan.fingerprint);
      expect(restored.savedSites).toEqual(plan.savedSites);
      expect(restored.roads).toEqual(plan.roads);
    }
  }, 120000);
  it("keeps neighboring regional valley roads deterministic and agrees on shared boundary anchors", () => {
    const spec = { seed: 20894, generatorVersion: 3 } as const;
    const starter = buildStarterSitePlan(spec, starterSiteTemplates);
    const regions = new Map<string, ReturnType<typeof discoverRegionalSites>>();
    for (let x = -2; x <= 2; x++)
      for (let z = -2; z <= 2; z++) {
        const plan = discoverRegionalSites(spec, starterSiteTemplates, starter, x, z);
        regions.set(`${x},${z}`, plan);
        if (plan.roads) expect(validatePlannedRoadGraph(plan.roads)).toEqual([]);
      }
    const ready = [...regions.values()].filter((r) => r.status === "ready");
    expect(ready.length).toBeGreaterThanOrEqual(2);
    let joined = 0;
    for (let x = -2; x < 2; x++)
      for (let z = -2; z <= 2; z++) {
        const left = regions.get(`${x},${z}`)!;
        const right = regions.get(`${x + 1},${z}`)!;
        if (left.status !== "ready" || right.status !== "ready") continue;
        const border = (x + 1) * 208;
        const a = left.ports.find((p) => p.position.x === border);
        const b = right.ports.find((p) => p.position.x === border);
        expect(a).toBeDefined();
        expect(a).toEqual(b);
        joined++;
      }
    expect(joined).toBeGreaterThan(0);
  }, 120000);
});
