import { selectOpenWorldView } from "../../application/openWorldView";
import { defaultGameState } from "../../application/progression";
import type { WorldInteractable } from "../../domain/model";
import {
  canonicalInteraction,
  buildWorldRoadScenery,
  distanceToRegion,
  intersectsSiteReserve,
  nextRegionLod,
  updateRegionLevels,
  worldToLocal,
} from "./worldStreaming";

const bounds = { minX: -18, maxX: 18, minZ: -95, maxZ: -64 };
const site = [{ id: "solglantan", bounds }];
const p = (x: number, z: number) => ({ x, y: 0, z });

describe("seamless region streaming", () => {
  it("keeps the entire site detailed while walking inside its bounds", () => {
    expect(distanceToRegion(p(17, -94), bounds)).toBe(0);
    expect(updateRegionLevels(site, p(17, -94)).solglantan).toBe("detail");
  });
  it("streams with hysteresis and does not oscillate near chunk edges", () => {
    expect(nextRegionLod("unloaded", 36)).toBe("detail");
    expect(nextRegionLod("detail", 40)).toBe("detail");
    expect(nextRegionLod("detail", 45)).toBe("silhouette");
    expect(nextRegionLod("silhouette", 40)).toBe("silhouette");
    expect(nextRegionLod("silhouette", 36)).toBe("detail");
    expect(nextRegionLod("silhouette", 120)).toBe("silhouette");
    expect(nextRegionLod("silhouette", 126)).toBe("unloaded");
    expect(nextRegionLod("unloaded", 120)).toBe("unloaded");
    expect(nextRegionLod("unloaded", 109)).toBe("silhouette");
  });
  it("reuses the same immutable level map until a genuine LOD change", () => {
    const levels = updateRegionLevels(site, p(0, -78));
    expect(updateRegionLevels(site, p(8, -76), levels)).toBe(levels);
    expect(updateRegionLevels(site, p(0, 100), levels)).not.toBe(levels);
  });
  it("rejects scenery whose actual radius touches a reserve boundary", () => {
    expect(intersectsSiteReserve(p(18.5, -75), 1, [bounds])).toBe(true);
    expect(intersectsSiteReserve(p(19.2, -75), 1, [bounds])).toBe(false);
    expect(intersectsSiteReserve(p(18.5, -75), 1, [])).toBe(false);
  });
  it("translates focus once and resolves local mesh clicks to canonical global records", () => {
    expect(worldToLocal(p(-4, -75), p(0, -78))).toEqual(p(-4, 3));
    const local: WorldInteractable = {
      id: "evidence",
      label: "Clue",
      prompt: "Read",
      description: "A clue",
      position: p(-4, 3),
      navigationNodeId: "node",
      radius: 1,
      interactionType: "clue",
      sceneId: "solglantan-farm",
    };
    const global = { ...local, position: p(-4, -75) };
    const byId = new Map([[global.id, global]]);
    expect(canonicalInteraction(local, byId)).toBe(global);
    expect(canonicalInteraction(local, new Map())).toBeUndefined();
  });
  it("uses the actual application world contract without internal paths or local interaction duplicates", () => {
    const view = selectOpenWorldView(defaultGameState, p(0, 9));
    const projected = buildWorldRoadScenery(
      view.worldScene,
      view.roadNavigationNodes,
      view.regions,
    );
    expect(projected.navigationNodes).toEqual(view.roadNavigationNodes);
    expect(projected.navigationNodes).not.toBe(view.roadNavigationNodes);
    const localIds = new Set(
      view.regions.flatMap((region) => region.localScene.interactables.map((item) => item.id)),
    );
    expect(projected.interactables.every((item) => !localIds.has(item.id))).toBe(true);
    expect(projected.interactables.some((item) => item.id === "ow-vehicle-volvo")).toBe(true);
    expect(projected.interactables.some((item) => item.interactionType === "travel")).toBe(false);
    for (const region of view.regions)
      expect(projected.navigationNodes.some((node) => node.id === `${region.id}.gate`)).toBe(true);
    const globalById = new Map(view.worldScene.interactables.map((item) => [item.id, item]));
    for (const region of view.regions) {
      for (const local of region.localScene.interactables) {
        const canonical = canonicalInteraction(local, globalById);
        if (local.interactionType === "vehicle" || local.interactionType === "travel")
          expect(canonical).toBeUndefined();
        else
          expect(canonical?.position).toEqual({
            x: local.position.x + region.origin.x,
            y: local.position.y + region.origin.y,
            z: local.position.z + region.origin.z,
          });
      }
    }
  });
});
