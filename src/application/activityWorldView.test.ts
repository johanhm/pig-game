import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { composeActivityWorld } from "./activityWorldView";
import { selectOpenWorldView } from "./openWorldView";
import { defaultGameState } from "./progression";
import { campaign } from "../content/story/campaign";
import { environmentAssets } from "../content/world/environmentAssets";
import { activityReservations } from "../content/activities/worldLocations";
import { worldEvidenceTargets } from "../content/world/placements";
import {
  findNearbyWorldActivity,
  canStartWorldActivity,
  giantPlaygroundId,
  playgroundToWorld,
  worldToPlayground,
  playgroundInputToLocal,
} from "../domain/activities/world";
import {
  boundsOverlap,
  boundsContains,
  placementColliderFootprints,
  segmentIntersectsBounds,
  roadBounds,
} from "../domain/world/spatial";
import { reachableNavigationIds, validateWorldNavigation } from "../domain/world/navigation";
import type { AssetManifest } from "../domain/world/types";
const start = { x: 0, y: 0, z: 9 };
const assets = [
  ...(JSON.parse(readFileSync("public/assets/models/props/manifest.json", "utf8")) as AssetManifest)
    .entries,
  ...environmentAssets,
];
const assetMap = new Map(assets.map((a) => [a.assetId, a]));
function view() {
  const world = selectOpenWorldView(defaultGameState, start);
  return composeActivityWorld(world, world.worldScene, null);
}
describe("Natural optional activity locations in canonical open world", () => {
  it("all eleven use reachable walking nodes without adding story interactions or road nodes", () => {
    const base = selectOpenWorldView(defaultGameState, start),
      result = composeActivityWorld(base, base.worldScene, null);
    expect(result.activities.targets).toHaveLength(11);
    expect(result.worldView.worldScene.interactables).toBe(base.worldScene.interactables);
    expect(result.worldView.interactionBindings).toBe(base.interactionBindings);
    expect(result.worldView.roadNavigationNodes).toBe(base.roadNavigationNodes);
    expect(result.worldView.placements).toBe(base.placements);
    const reachable = reachableNavigationIds(result.scene.navigationNodes, "ow-start");
    expect(validateWorldNavigation(result.scene.navigationNodes)).toEqual([]);
    for (const target of result.activities.targets) {
      expect(reachable.has(target.nodeId), target.id).toBe(true);
      expect(result.scene.navigationNodes.find((n) => n.id === target.nodeId)?.position).toEqual(
        target.approach,
      );
      expect(canStartWorldActivity(result.activities, target.id, target.approach)).toBe(true);
      expect(findNearbyWorldActivity(result.activities, target.approach)?.id).toBe(target.id);
    }
  });
  it("physical placement and walking approaches avoid all authored evidence and real world colliders in every story stage", () => {
    for (const stage of campaign.stages) {
      const base = selectOpenWorldView(defaultGameState, start, null, stage.id),
        { worldView, activities } = composeActivityWorld(base, base.worldScene, null);
      const roadMap = new Map(base.roadNavigationNodes.map((n) => [n.id, n]));
      const roadEdges = base.roadNavigationNodes.flatMap((a) =>
        a.links
          .filter((b) => b > a.id && roadMap.has(b))
          .map((b) => roadBounds(a.position, roadMap.get(b)!.position)),
      );
      const colliders = base.placements.flatMap((p) => {
        const a = assetMap.get(p.assetId);
        return a ? placementColliderFootprints(a, p) : [];
      });
      for (const target of activities.targets) {
        const footprint =
          target.id === giantPlaygroundId
            ? activities.playground.bounds
            : target.existingProp
              ? null
              : roadBounds(target.position, target.position, 0.72);
        if (footprint) {
          expect(
            roadEdges.some((r) => boundsOverlap(r, footprint)),
            target.id,
          ).toBe(false);
          expect(
            base.reservedBounds.some((r) => boundsOverlap(r, footprint)),
            target.id,
          ).toBe(false);
          expect(
            colliders.some((r) => boundsOverlap(r, footprint)),
            target.id,
          ).toBe(false);
        }
        for (const evidence of worldEvidenceTargets) {
          const p = { x: evidence.position[0], y: evidence.position[1], z: evidence.position[2] };
          expect(
            Math.hypot(p.x - target.approach.x, p.z - target.approach.z),
            `${target.id}/${evidence.targetId}`,
          ).toBeGreaterThan(target.radius + 2.2);
          if (footprint)
            expect(boundsContains(footprint, p), `${target.id}/${evidence.targetId}`).toBe(false);
        }
      }
      for (const path of worldView.footpaths.filter((p) => p.id.startsWith("activity")))
        expect(
          colliders.some((c) => segmentIntersectsBounds(path.start, path.end, c, 0.05)),
          path.id,
        ).toBe(false);
    }
  });
  it("published rocket dock, exit and reserve remain outside all playground bounds; upstream activity reservations are deduplicated and true collisions fail closed", () => {
    const base = selectOpenWorldView(defaultGameState, start);
    const dock = { x: -10, y: 0, z: 13 },
      exit = { x: -6.5, y: 0, z: 13 };
    const rocketReserve = roadBounds(dock, dock, 2.1);
    const withRocket = {
      ...base,
      placementReservedBounds: [
        ...base.placementReservedBounds,
        rocketReserve,
        ...activityReservations,
      ],
    };
    const result = composeActivityWorld(withRocket, withRocket.worldScene, null);
    expect(result.activities.targets).toHaveLength(11);
    expect(result.worldView.placementReservedBounds).toEqual([
      ...withRocket.placementReservedBounds,
      result.activities.targets.find((t) => t.id === "woodshop")!.reserved,
    ]);
    const giant = result.activities.targets.find((t) => t.id === giantPlaygroundId)!;
    expect(boundsOverlap(giant.reserved!, rocketReserve)).toBe(false);
    expect(boundsContains(giant.reserved!, dock)).toBe(false);
    expect(boundsContains(giant.reserved!, exit)).toBe(false);
    const conflict = roadBounds(
      result.activities.playground.origin,
      result.activities.playground.origin,
      2,
    );
    const blocked = {
      ...base,
      placementReservedBounds: [...base.placementReservedBounds, conflict],
    };
    const without = composeActivityWorld(blocked, base.worldScene, null);
    expect(without.activities.targets.some((t) => t.id === giantPlaygroundId)).toBe(false);
    expect(without.worldView.worldScene.interactables).toBe(base.worldScene.interactables);
  });
  it("rejects remote, airborne, occupied or blocked-by-parked-car starts and preserves actual rotated gate transform", () => {
    const { activities } = view(),
      target = activities.targets.find((t) => t.id === giantPlaygroundId)!;
    expect(canStartWorldActivity(activities, giantPlaygroundId, start)).toBe(false);
    expect(
      canStartWorldActivity(activities, giantPlaygroundId, { ...target.approach, y: 20 }),
    ).toBe(false);
    expect(canStartWorldActivity(activities, giantPlaygroundId, target.approach, true)).toBe(false);
    const parked = {
      ...activities,
      vehicle: { position: activities.playground.origin, rotationY: 0, occupied: false },
    };
    expect(canStartWorldActivity(parked, giantPlaygroundId, target.approach)).toBe(false);
    const local = worldToPlayground(activities.playground, target.approach);
    expect(local[0]).toBeCloseTo(0);
    expect(local[1]).toBeCloseTo(8.5);
    expect(playgroundToWorld(activities.playground, local)).toEqual(target.approach);
    const input = playgroundInputToLocal(activities.playground, { x: 1, z: 0 });
    expect(input.x).toBeCloseTo(0);
    expect(input.z).toBeCloseTo(1);
  });
});

it("adds vegetable garden and reachable adult orchard without modifying story bindings or frozen site inputs", () => {
  const base = selectOpenWorldView(defaultGameState, start);
  const usual = composeActivityWorld(base, base.worldScene, null);
  const result = composeActivityWorld(base, base.worldScene, null, undefined, "spring");
  const garden = result.activities.targets.find((t) => t.id === "seasonal-garden")!;
  expect(garden.label).toBe("Vårsådd");
  const orchard = result.activities.targets.find((t) => t.id === "orchard-apple")!;
  expect(result.activities.targets.length).toBe(usual.activities.targets.length + 2);
  expect(result.worldView.placementReservedBounds).toEqual([
    ...usual.worldView.placementReservedBounds,
    orchard.reserved,
  ]);
  expect(canStartWorldActivity(result.activities, orchard.id, orchard.approach)).toBe(true);
  expect(reachableNavigationIds(result.scene.navigationNodes, "ow-start").has(orchard.nodeId)).toBe(
    true,
  );
  expect(result.scene.interactables).toBe(usual.scene.interactables);
  expect(reachableNavigationIds(result.scene.navigationNodes, "ow-start").has(garden.nodeId)).toBe(
    true,
  );
  expect(canStartWorldActivity(result.activities, garden.id, garden.approach)).toBe(true);
});

it("exposes the kitchen and cellar as individually reachable activities without new placement reservations", () => {
  const result = view();
  const kitchen = result.activities.targets.find((t) => t.id === "preserve-kitchen")!;
  const cellar = result.activities.targets.find((t) => t.id === "root-cellar")!;
  expect(kitchen.existingProp).toBe(true);
  expect(cellar.existingProp).toBe(false);
  expect(kitchen.reserved).toBeNull();
  expect(cellar.reserved).toBeNull();
  expect(findNearbyWorldActivity(result.activities, kitchen.approach)?.id).toBe(kitchen.id);
  expect(findNearbyWorldActivity(result.activities, cellar.approach)?.id).toBe(cellar.id);
  expect(result.worldView.footpaths.some((p) => p.id.startsWith(kitchen.nodeId))).toBe(false);
});
