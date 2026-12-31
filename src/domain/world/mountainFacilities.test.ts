import { describe, it, expect } from "vitest";
import { mountainStarterSiteTemplates } from "../../content/world/mountainSiteTemplates";
import { buildStarterSitePlan } from "./sitePlanning";
import { validatePlannedRoadGraph } from "./siteRoutes";
describe("complete generated life facility templates", () => {
  it("selects all supported sites and rebuilds exact generated identity", () => {
    for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
      const spec = { seed, generatorVersion: 3 } as const;
      const plan = buildStarterSitePlan(spec, mountainStarterSiteTemplates);
      expect(plan.sites).toHaveLength(5);
      expect(validatePlannedRoadGraph(plan.roads)).toEqual([]);
      expect(plan.legacyConflicts).toEqual([]);
      const restored = buildStarterSitePlan(spec, mountainStarterSiteTemplates, {
        savedSites: plan.savedSites,
      });
      expect(restored.fingerprint).toBe(plan.fingerprint);
      expect(restored.savedSites).toEqual(plan.savedSites);
    }
  }, 120000);
});
