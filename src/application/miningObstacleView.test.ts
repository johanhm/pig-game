import { expect, it } from "vitest";
import { createMiningObstacleView } from "./miningObstacleView";
import { createNewComposedTerrain } from "../domain/world/terrainAuthority";
import { mountainStarterSiteTemplates } from "../content/world/mountainSiteTemplates";
import { createPlannedGameRules } from "./plannedProgression";
import { selectPlannedOpenWorldView } from "./plannedOpenWorldView";
import type { AssetManifestEntry, WorldPlacement } from "../domain/world/types";
const bound = createNewComposedTerrain(12345, mountainStarterSiteTemplates);
if (!bound.plan) throw Error("Missing generated plan");
const rules = createPlannedGameRules(bound.plan);
const state = rules.defaultGameState;
const canonical = selectPlannedOpenWorldView(
  state,
  bound,
  state.worldPosition,
  state.worldRegionId,
  undefined,
  (cell) => bound.authority.sampleBase(cell),
);
if (!canonical?.view.plannedTerrain) throw Error("Missing canonical terrain view");
const base = canonical.view;
const actor = base.worldScene.npcActors[0];
const treeId = "tree.v3.12345.20:20";
const placement: WorldPlacement = {
  entityId: "fixture.rotated",
  assetId: "prop.fixture",
  pose: { position: [300, 5, 300], yaw: 0, scale: [2, 1, 1] },
};
const asset: AssetManifestEntry = {
  assetId: placement.assetId,
  version: "1",
  label: "test explicit collider",
  provenance: { kind: "original-procedural", source: "fixture", license: "test" },
  origin: { pivot: "ground-center", units: "nominal-m", up: "+Y", forward: "+X" },
  localBounds: { min: [-2, 0, -0.5], max: [2, 1, 0.5] },
  colliderOwner: "world",
  colliders: [{ kind: "box", center: [0, 0.5, 0], halfExtents: [2, 0.5, 0.5] }],
  lods: [],
  materials: [],
};
it("projects explicit rotated/scaled collider bounds at actual Y, not whole terrain columns", () => {
  const a = createMiningObstacleView({ ...base, placements: [placement] }, [asset], []);
  expect(a.blockedCell([300, 5, 303], "drill")).toBe(true);
  expect(a.blockedCell([303, 5, 300], "drill")).toBe(false);
  expect(a.blockedCell([300, 4, 303], "drill")).toBe(false);
  expect(a.blockedCell([300, 6, 303], "drill")).toBe(false);
});
it("uses legal canonical tree IDs and full ledger tombstones, preserving exact replant descriptor", () => {
  const view = {
    ...base,
    plannedTerrain: {
      ...base.plannedTerrain!,
      trees: [{ id: treeId, position: [320.5, 5, 320.5] as const, scale: 1 }],
    },
  };
  const a = createMiningObstacleView(view, [], []);
  expect(a.trees.get(treeId)?.anchor).toEqual([320, 5, 320]);
  expect(a.blockedCell([320, 5, 320], "drill")).toBe(true);
  const removed = createMiningObstacleView(view, [], [{ entityId: treeId, kind: "removed" }]);
  expect(removed.trees.get(treeId)?.removed).toBe(true);
  expect(removed.blockedCell([320, 5, 320], "drill")).toBe(false);
});
it("moving actual bounds replace static actor records; player body is never excavated nor blocks its own exit", () => {
  const a = createMiningObstacleView(base, [], []);
  const dynamic = [
    {
      entityId: "player",
      kind: "actor" as const,
      min: [400, 6, 400] as const,
      max: [401, 8, 401] as const,
    },
    ...(actor
      ? [
          {
            entityId: actor.npcId,
            kind: "actor" as const,
            min: [401, 6, 400] as const,
            max: [402, 8, 401] as const,
          },
        ]
      : []),
  ];
  expect(a.blockedCell([400, 6, 400], "hand", dynamic)).toBe(false);
  expect(a.blockedCell([400, 6, 400], "build", dynamic)).toBe(true);
  expect(a.blockedCell([400, 6, 400], "exit", dynamic)).toBe(false);
  expect(a.blockedCell([400, 6, 400], "drill", dynamic)).toBe(false);
  if (actor) {
    expect(a.blockedCell([401, 6, 400], "drill", dynamic)).toBe(true);
    expect(a.blockedCell([401, 6, 400], "exit", dynamic, actor.npcId)).toBe(false);
  }
});
