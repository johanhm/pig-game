import { expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { materializePlannedFacilities } from "./plannedWorldFacilities";
import { selectPlannedOpenWorldView } from "./plannedOpenWorldView";
import { defaultGameState } from "./progression";
import { environmentAssets } from "../content/world/environmentAssets";
import { animalAssets } from "../content/world/animalAssets";
import { createMiningObstacleView } from "./miningObstacleView";
import { createDrillState, stepDrill, recallProtection } from "../domain/mining";
import { emptyJournal } from "../domain/terrain";
import type { MiningWorld, MiningAccess, DrillState } from "../domain/mining";
import type { AssetManifest } from "../domain/world/types";

it("real seed 12345 needs the full drill rotation clearance beyond the protected dock", () => {
  const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates);
  const { drill } = materializePlannedFacilities(bound.plan!).mining;
  const assets = [
    ...(
      JSON.parse(readFileSync("public/assets/models/props/manifest.json", "utf8")) as AssetManifest
    ).entries,
    ...environmentAssets,
    ...animalAssets.entries,
  ];
  const view = selectPlannedOpenWorldView(defaultGameState, bound, drill.standoff).view;
  const obstacle = createMiningObstacleView(view, assets, []);
  let world: MiningWorld = {
    spec: bound.authority.identity,
    authority: bound.authority,
    journal: emptyJournal(),
    resourceClaims: [],
  };
  let state: DrillState = {
    ...createDrillState(drill.center, drill.heading),
    occupied: true,
    mode: "driving",
  };
  const protectedIds = new Set(recallProtection(world, state));
  // Mirror the App's actual generated grade protection, not an unguarded toy.
  for (const column of bound.plan!.gradeColumns)
    for (let dy = -2; dy <= 2; dy++)
      protectedIds.add(bound.authority.claimId([column.x, column.targetY + dy, column.z]));
  const access = (w: MiningWorld): MiningAccess => ({
    // This synchronous fixture regenerates authoritative chunks on demand;
    // the browser test independently verifies actual asynchronous readiness.
    readyRevisions: new Proxy({}, { get: () => w.journal.revision }),
    blockedCell: (c) => obstacle.blockedCell(c, "drill"),
    protectedCellIds: protectedIds,
    protectedCell: (c) => obstacle.blockedCell([c[0], c[1] + 1, c[2]], "drill"),
  });
  const forward = { direction: drill.heading, throttle: 1, dig: true } as const;
  const down = { direction: [0, -1, 0], throttle: 1, dig: true } as const;
  const distance = () =>
    (state.position[0] - drill.center[0]) * drill.heading[0] +
    (state.position[2] - drill.center[2]) * drill.heading[2];
  function driveTo(target: number) {
    for (let i = 0; i < 120 && distance() < target; i++) {
      const result = stepDrill(world, access(world), state, forward);
      expect(["moved", "excavating"]).toContain(result.status);
      world = result.world;
      state = result.state;
    }
    expect(distance()).toBeGreaterThanOrEqual(target);
  }
  driveTo(7.25);
  const earlyTurn = stepDrill(world, access(world), state, down);
  expect(earlyTurn.status).toBe("blocked");
  expect(earlyTurn.world).toBe(world);
  expect(earlyTurn.state).toBe(state);
  driveTo(9.25);
  const foundStone = () =>
    world.resourceClaims.some((id) => bound.authority.classifyClaim(id) === "stone");
  expect(foundStone()).toBe(false);
  for (let i = 0; i < 90 && !foundStone(); i++) {
    const result = stepDrill(world, access(world), state, down);
    expect(["moved", "excavating", "falling", "landed"]).toContain(result.status);
    world = result.world;
    state = result.state;
  }
  expect(foundStone()).toBe(true);
  expect(world.resourceClaims.every((id) => !protectedIds.has(id))).toBe(true);
});
