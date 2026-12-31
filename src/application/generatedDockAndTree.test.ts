import { describe, it, expect } from "vitest";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { resolvePlannedInitialPose, selectPlannedOpenWorldView } from "./plannedOpenWorldView";
import { defaultGameState } from "./progression";
import {
  DRILL_SUPPORT_HEIGHT,
  createDrillState,
  boardDrill,
  isDrillBodyClear,
} from "../domain/mining";
import { emptyJournal, chunkKey, splitCell } from "../domain/terrain";
import { isWorldId } from "../domain/world/persistence";
import { siteHash } from "../domain/world/sitePlanGeometry";
describe("final generated grounded drill and canonical tree persistence identities", () => {
  it("boards actual grounded generated drill with the exact ready world and keeps persistent tree hash positions", () => {
    const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates);
    const plan = bound.plan!,
      spawn = resolvePlannedInitialPose(plan);
    const generated = selectPlannedOpenWorldView(defaultGameState, bound, spawn.position);
    const dock = generated.mining.drill,
      state = createDrillState(dock.center, dock.heading);
    expect(dock.center[1]).toBe(dock.ground.y + DRILL_SUPPORT_HEIGHT);
    const ready: Record<string, number> = {};
    for (let x = Math.floor(dock.center[0] - 5); x <= Math.ceil(dock.center[0] + 5); x++)
      for (let y = Math.floor(dock.center[1] - 5); y <= Math.ceil(dock.center[1] + 5); y++)
        for (let z = Math.floor(dock.center[2] - 5); z <= Math.ceil(dock.center[2] + 5); z++)
          ready[chunkKey(splitCell([x, y, z]).chunk)] = 0;
    const world = {
      spec: bound.authority.identity,
      authority: bound.authority,
      journal: emptyJournal(),
      resourceClaims: [],
    };
    expect(isDrillBodyClear(world, { readyRevisions: ready }, state)).toBe(true);
    expect(
      boardDrill(world, { readyRevisions: ready }, state, [
        dock.standoff.x,
        dock.standoff.y,
        dock.standoff.z,
      ]).status,
    ).toBe("boarded");
    const remote = { x: 390, y: bound.authority.surfaceHeight(390, 330), z: 330 };
    const trees = selectPlannedOpenWorldView(defaultGameState, bound, remote).view.plannedTerrain!
      .trees;
    expect(trees.length).toBeGreaterThan(0);
    for (const tree of trees) {
      expect(isWorldId(tree.id)).toBe(true);
      const coords = tree.id.split(".")[3].split(":").map(Number),
        [x, z] = coords;
      const h = siteHash(plan.spec.seed, `tree.v3.${plan.spec.seed}.${x},${z}`);
      expect(tree.position[0]).toBe(x * 26 + 6 + (h % 14) + 0.5);
      expect(tree.position[2]).toBe(z * 26 + 6 + (Math.floor(h / 256) % 14) + 0.5);
      expect(tree.scale).toBe(0.85 + (h % 40) / 100);
    }
    expect(bound.authority.identity.generatorVersion).toBe(4);
  }, 60000);
});
