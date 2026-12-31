import {
  getLogicalRegionSceneId,
  legacyFarmPositionToWorld,
  selectOpenWorldView,
} from "./openWorldView";
import { defaultGameState } from "./progression";
import { getWorldLevelById } from "./selectors";
import { authoredRegions } from "../content/world/regionLayout";
import {
  boundsOverlap,
  regionBounds,
  roadBounds,
  translatePosition,
  WORLD_RESERVE_MARGIN,
} from "../domain/world/spatial";
import { reachableNavigationIds, validateWorldNavigation } from "../domain/world/navigation";
import { findShortestPath } from "../domain/navigation";

const start = { x: 0, y: 0, z: 9 };
const world = () => selectOpenWorldView(defaultGameState, start);

describe("Independent seamless world read model", () => {
  it("preserves every full-size authored farm and omits old portal proxies", () => {
    const view = world();
    expect(view.regions).toHaveLength(4);
    expect(view.worldPosition).toEqual(start);
    expect(view.worldScene.sceneId).toBe("overworld");
    expect(view.currentRegionId).toBeNull();
    expect(view.worldScene.interactables.some((i) => i.interactionType === "travel")).toBe(false);
    expect(view.worldScene.vehicleActors?.map((v) => v.id)).toEqual(["ow-volvo"]);
    expect(
      view.worldScene.interactables.filter((i) => i.interactionType === "vehicle").map((i) => i.id),
    ).toEqual(["ow-vehicle-volvo"]);
    for (const [i, a] of authoredRegions.entries())
      for (const b of authoredRegions.slice(i + 1))
        expect(
          boundsOverlap(
            regionBounds(a, WORLD_RESERVE_MARGIN),
            regionBounds(b, WORLD_RESERVE_MARGIN),
          ),
        ).toBe(false);
  });
  it("translates all navigation points, interactables, NPCs and Onki sightings exactly and retains identity", () => {
    const view = world();
    for (const region of view.regions) {
      const old = getWorldLevelById(region.localScene.sceneId)!;
      expect(region.localScene).toEqual(old);
      expect(selectOpenWorldView(defaultGameState, region.origin).currentRegionId).toBe(region.id);
      for (const node of old.navigationNodes)
        expect(
          view.worldScene.navigationNodes.find((n) => n.id === node.id)?.position,
          node.id,
        ).toEqual(translatePosition(node.position, region.origin));
      for (const i of old.interactables.filter(
        (i) => i.interactionType !== "travel" && i.interactionType !== "vehicle",
      )) {
        const translated = view.worldScene.interactables.find((candidate) => candidate.id === i.id);
        expect(translated, i.id).toMatchObject({
          id: i.id,
          position: translatePosition(i.position, region.origin),
          sceneId: "overworld",
        });
        expect(translated?.caseId).toBe(i.caseId);
        expect(
          view.interactionBindings.find((binding) => binding.interactableId === i.id),
        ).toMatchObject({ legacySceneId: old.sceneId, regionId: region.id, caseId: i.caseId });
      }
      for (const npc of old.npcActors)
        expect(view.worldScene.npcActors.find((n) => n.npcId === npc.npcId)?.position).toEqual(
          translatePosition(npc.position, region.origin),
        );
      for (const [index, s] of (old.onkiActor?.sightings ?? []).entries()) {
        const converted = region.worldOnkiActor?.sightings?.[index];
        expect(converted?.triggerPosition).toEqual(
          translatePosition(s.triggerPosition, region.origin),
        );
        expect(converted?.beats.map((b) => b.position)).toEqual(
          s.beats.map((b) => translatePosition(b.position, region.origin)),
        );
      }
    }
  });
  it("keeps grid roads outside reserve footprints, with actual gates and all authored nodes reachable", () => {
    const view = world(),
      nodes = view.worldScene.navigationNodes;
    expect(validateWorldNavigation(nodes)).toEqual([]);
    expect(validateWorldNavigation(view.roadNavigationNodes)).toEqual([]);
    expect(new Set(view.worldScene.interactables.map((i) => i.id)).size).toBe(
      view.worldScene.interactables.length,
    );
    expect(reachableNavigationIds(nodes, "ow-start").size).toBe(nodes.length);
    const roadMap = new Map(view.roadNavigationNodes.map((n) => [n.id, n]));
    for (const road of view.roadNavigationNodes)
      for (const target of road.links) {
        if (target.endsWith(".gate") || road.id.endsWith(".gate")) continue;
        expect(
          view.reservedBounds.some((r) =>
            boundsOverlap(r, roadBounds(road.position, roadMap.get(target)!.position)),
          ),
          `${road.id} → ${target}`,
        ).toBe(false);
      }
    for (const r of authoredRegions) {
      const path = findShortestPath(nodes, "ow-start", r.entryNodeId);
      expect(path.nodeIds[path.nodeIds.length - 1]).toBe(r.entryNodeId);
      expect(path.nodeIds).toContain(`${r.id}.gate`);
      const gate = roadMap.get(`${r.id}.gate`)!;
      const local = view.regions
        .find((x) => x.id === r.id)!
        .localScene.interactables.find((x) => x.id === r.gateInteractableId)!;
      expect(gate.position).toEqual(translatePosition(local.position, r.origin));
    }
  });
  it("retains generated teaser identities in overlapping windows without encroaching on authored regions", () => {
    const before = world(),
      after = selectOpenWorldView(defaultGameState, { x: 26, y: 0, z: 0 });
    const teases = before.worldScene.interactables.filter(
      (i) => i.interactionType === "teaser" && i.id.startsWith("ow-"),
    );
    expect(teases.length).toBeGreaterThan(0);
    for (const t of teases)
      expect(
        before.reservedBounds.some((r) => boundsOverlap(r, roadBounds(t.position, t.position, 8))),
      ).toBe(false);
    const later = new Map(after.worldScene.interactables.map((i) => [i.id, i]));
    const overlap = teases.filter((i) => later.has(i.id));
    expect(overlap.length).toBeGreaterThan(0);
    for (const t of overlap) expect(later.get(t.id)).toEqual(t);
    const distant = selectOpenWorldView(defaultGameState, { x: 1040, y: 0, z: -1040 });
    expect(validateWorldNavigation(distant.worldScene.navigationNodes)).toEqual([]);
    expect(distant.roadNavigationNodes.some((n) => n.id === "ow-grid-40--40")).toBe(true);
    expect(distant.currentRegionId).toBeNull();
    expect(distant.worldScene.vehicleActors?.map((v) => v.id)).toEqual(["ow-volvo"]);
  });
  it("migrates only valid legacy positions and holds logical region while crossing a noisy boundary", () => {
    expect(legacyFarmPositionToWorld("solglantan-farm", { x: 1, y: 0, z: 8 })).toEqual({
      x: 1,
      y: 0,
      z: -70,
    });
    expect(legacyFarmPositionToWorld("granbacka-farm", { x: 500, y: 0, z: -500 })).toEqual({
      x: 96,
      y: 0,
      z: -17,
    });
    expect(legacyFarmPositionToWorld("solglantan-toilet", start)).toBeUndefined();
    expect(legacyFarmPositionToWorld("granbacka-reveal", start)).toBeUndefined();
    expect(legacyFarmPositionToWorld("overworld", { x: NaN, y: 0, z: 1 })).toBeUndefined();
    expect(getLogicalRegionSceneId("solglantan")).toBe("solglantan-farm");
    expect(getLogicalRegionSceneId(null)).toBe("overworld");
    const outside = { x: 0, y: 0, z: -63.9 };
    expect(selectOpenWorldView(defaultGameState, outside).currentRegionId).toBeNull();
    expect(selectOpenWorldView(defaultGameState, outside, "solglantan").currentRegionId).toBe(
      "solglantan",
    );
    expect(
      selectOpenWorldView(defaultGameState, { x: 0, y: 0, z: -62 }, "solglantan").currentRegionId,
    ).toBeNull();
  });
  it("marks locked case interactions, never locks physical roads, and does not mutate caller state", () => {
    const limited = { ...defaultGameState, unlockedCaseIds: ["solglantan"] };
    const before = structuredClone(limited);
    const view = selectOpenWorldView(limited, start);
    expect(
      view.worldScene.interactables
        .filter((i) => i.caseId === "kvallsviken")
        .every((i) => i.locked),
    ).toBe(true);
    expect(
      view.worldScene.interactables.filter((i) => i.caseId === "solglantan").some((i) => !i.locked),
    ).toBe(true);
    expect(reachableNavigationIds(view.worldScene.navigationNodes, "ow-start")).toContain(
      "kva-entry",
    );
    expect(limited).toEqual(before);
    expect(selectOpenWorldView(limited, { x: NaN, y: 0, z: 2 }).worldPosition).toEqual(start);
  });
});
