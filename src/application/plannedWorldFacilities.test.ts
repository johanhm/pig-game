import { createPlannedGameRules } from "./plannedProgression";
import { playerCharacters } from "../content/gameContent";
import { homeFarmBounds, homeFarmStart } from "../content/world/homeFarm";
import { gardenTarget } from "../content/activities/gardenLocation";
import { describe, it, expect } from "vitest";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { buildStarterSitePlan } from "../domain/world/sitePlanning";
import {
  materializePlannedFacilities,
  plannedSite,
  relocateAuthoredBounds,
  relocateAuthoredPosition,
} from "./plannedWorldFacilities";
import { boundsContains, boundsOverlap } from "../domain/world/spatial";
import { initialFarmVehicleSession, farmFrameFits } from "../domain/farmActivity/worldSession";
import {
  flatTerrainFootprintSupported,
  readyFarmVehicleSurface,
} from "../domain/world/facilitySurface";
import { TerrainMaterial, type CellCoord } from "../domain/terrain";
import { DRILL_SUPPORT_HEIGHT } from "../domain/mining";
import { siteExitTerminal } from "../domain/world/siteRoutes";
import { worldToPlayground } from "../domain/activities/world";
import { resolvePlannedInitialPose } from "./plannedOpenWorldView";

describe("generated facility coordinates and independently pinned grade columns", () => {
  it("supports all authored facilities at their actual transformed height, including mining safe route and tractor", () => {
    for (const seed of [0, 1, 12345, 20894, 0xffffffff]) {
      const plan = buildStarterSitePlan(
        { seed, generatorVersion: 3 },
        mountainStarterSiteTemplates,
      );
      const layout = materializePlannedFacilities(plan);
      const grades = new Map(plan.gradeColumns.map((c) => [`${c.x},${c.z}`, c.targetY]));
      // Independent grade-plan oracle. Not a substitute for composed V4 authority
      // verification, performed separately against the actual authority/codec.
      const read = (cell: CellCoord) => {
        const y = grades.get(`${cell[0]},${cell[2]}`);
        return y === undefined
          ? ("unready" as const)
          : cell[1] < y
            ? TerrainMaterial.Grass
            : TerrainMaterial.Air;
      };
      const hub = plannedSite(plan, "hub"),
        sol = plannedSite(plan, "solglantan");
      expect(layout.activities.targets).toHaveLength(9);
      expect(layout.habitats).toHaveLength(12);
      const checkPad = (b: Parameters<typeof flatTerrainFootprintSupported>[1], y: number) =>
        expect(flatTerrainFootprintSupported(read, b, y)).toBe(true);
      for (const target of layout.activities.targets)
        if (target.reserved) checkPad(target.reserved, target.position.y);
      for (const h of layout.habitats) checkPad(h.bounds, h.groundY);
      const garden = gardenTarget(layout.activities.targets, "winter")!;
      const p = garden.position;
      checkPad({ minX: p.x - 0.65, maxX: p.x + 0.65, minZ: p.z - 0.65, maxZ: p.z + 0.65 }, p.y);
      const a = garden.approach;
      checkPad({ minX: a.x - 0.2, maxX: a.x + 0.2, minZ: a.z - 0.2, maxZ: a.z + 0.2 }, a.y);
      checkPad(layout.farmVehicle.reservation, sol.record.position[1]);
      checkPad(layout.mining.drill.bounds, hub.record.position[1]);
      checkPad(layout.mining.construction.bounds, hub.record.position[1]);
      expect(layout.mining.drill.center[1]).toBe(hub.record.position[1] + DRILL_SUPPORT_HEIGHT);
      expect(layout.mining.walkway[0].anchorId).toBe(siteExitTerminal(hub).id);
      expect(boundsOverlap(layout.mining.drill.bounds, layout.mining.construction.bounds)).toBe(
        false,
      );
      expect(
        layout.activities.reservations.every(
          (b) =>
            !boundsOverlap(b, layout.mining.drill.bounds) &&
            !boundsOverlap(b, layout.mining.construction.bounds),
        ),
      ).toBe(true);
      const session = initialFarmVehicleSession(layout.farmVehicle.site);
      expect(farmFrameFits(layout.farmVehicle.site, session.tractor, session.delivery)).toBe(true);
      expect(
        readyFarmVehicleSurface(read, layout.farmVehicle.site, session.tractor, session.delivery),
      ).toBe(true);
      const initial = resolvePlannedInitialPose(plan);
      expect(initial.position).toEqual(relocateAuthoredPosition(hub, homeFarmStart));
      const rules = createPlannedGameRules(plan);
      for (const character of playerCharacters) {
        const started = rules.gameReducer(rules.defaultGameState, {
          type: "startGame",
          characterId: character.id,
        });
        expect(started.selectedCharacterId).toBe(character.id);
        expect(started.worldPosition).toEqual(initial.position);
        expect(started.worldVehicle).toEqual(initial.volvo);
      }
      expect(boundsContains(relocateAuthoredBounds(hub, homeFarmBounds), initial.position)).toBe(
        true,
      );
      checkPad(
        {
          minX: initial.position.x - 0.3,
          maxX: initial.position.x + 0.3,
          minZ: initial.position.z - 0.3,
          maxZ: initial.position.z + 0.3,
        },
        initial.position.y,
      );
      expect(initial.volvo.position.y).toBe(hub.record.position[1]);
      expect(
        worldToPlayground(layout.activities.playground, layout.activities.targets[0].approach)[1],
      ).toBeCloseTo(layout.activities.playground.definition.entry[1]);
      // Prove the authored approach is supported at every sampled point; path from
      // the mining standoff to construction goes around the 3m drill body.
      const mining = layout.mining,
        walk = new Map(mining.walkway.map((n) => [n.id, n.position]));
      walk.set(siteExitTerminal(hub).id, hub.exit);
      for (const n of mining.walkway) {
        const a = walk.get(n.anchorId)!;
        const steps = Math.ceil(Math.hypot(n.position.x - a.x, n.position.z - a.z) * 4);
        for (let i = 0; i <= steps; i++) {
          const x = a.x + ((n.position.x - a.x) * i) / steps,
            z = a.z + ((n.position.z - a.z) * i) / steps,
            y = n.position.y;
          expect(read([Math.floor(x), y - 1, Math.floor(z)])).not.toBe("unready");
          if (n.id.startsWith("hub.mining-south") || n.id.startsWith("hub.construction"))
            expect(
              Math.hypot(x - mining.drill.ground.x, z - mining.drill.ground.z),
            ).toBeGreaterThanOrEqual(3.9);
        }
      }
    }
  }, 120000);
});
