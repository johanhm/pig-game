import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { campaign } from "../story/campaign";
import { worldLevels } from "../worldContent";
import { authoredRegions } from "./regionLayout";
import { legacyAnimalHomesPlacement } from "./animalHomes";
import { chickenYardPlacement } from "./chickenYard";
import { starterAnimalHabitats } from "./animalHabitats";
import { environmentAssets } from "./environmentAssets";
import {
  evidenceInteractionId,
  evidenceNavigationId,
  placementsForStage,
  staticWorldPlacements,
  worldEvidenceTargets,
} from "./placements";
import { selectOpenWorldView } from "../../application/openWorldView";
import { defaultGameState } from "../../application/progression";
import { validateAssets, validatePlacements } from "../../domain/world/assets";
import {
  placementColliderFootprints,
  segmentIntersectsBounds,
  boundsOverlap,
} from "../../domain/world/spatial";
import { reachableNavigationIds, validateWorldNavigation } from "../../domain/world/navigation";
import type { AssetManifest, WorldPlacement } from "../../domain/world/types";
import type { NavigationNode } from "../../domain/model";

// Read the actual, separately verified prop manifest, not a copied synthetic collider fixture.
const manifests = JSON.parse(
  readFileSync(resolve("public/assets/models/props/manifest.json"), "utf8"),
) as AssetManifest;
const assetEntries = [...manifests.entries, ...environmentAssets];
const assetMap = new Map(assetEntries.map((a) => [a.assetId, a]));
const hub = { x: 0, y: 0, z: 9 };
const registry = (placements: readonly WorldPlacement[]) =>
  placements.filter((p) => p.renderOwnership !== "legacy-bridge");
function edgePairs(nodes: readonly NavigationNode[]) {
  const map = new Map(nodes.map((n) => [n.id, n]));
  return nodes.flatMap((a) =>
    a.links.filter((id) => id > a.id).map((id) => [a, map.get(id)!] as const),
  );
}

describe("Authored placement catalog from real assets and campaign", () => {
  it("matches the real manifest and gives permanent props unique world IDs", () => {
    expect(manifests.schemaVersion).toBe(1);
    expect(validateAssets(assetEntries)).toEqual([]);
    expect(new Set(staticWorldPlacements.map((p) => p.entityId)).size).toBe(
      staticWorldPlacements.length,
    );
    expect(
      validatePlacements(
        registry(staticWorldPlacements),
        assetEntries,
        authoredRegions,
        new Set(),
        new Set(),
      ),
    ).toEqual([]);
    expect(registry(staticWorldPlacements).length).toBeGreaterThan(25);
    expect(
      staticWorldPlacements.filter((p) => p.renderOwnership === "legacy-bridge").length,
    ).toBeGreaterThan(10);
    // Legacy metadata does not create another collider even where the same asset ID is used.
    for (const p of staticWorldPlacements.filter((p) => p.renderOwnership === "legacy-bridge")) {
      const a = assetMap.get(p.assetId);
      if (a) expect(placementColliderFootprints(a, p)).toEqual([]);
    }
  });
  it("binds every authored campaign inspect target, not interviews or reveals, to a unique reachable world interaction", () => {
    const newTargets = campaign.evidence.filter((card) => {
      const source = card.discovery;
      return (
        source.kind === "inspect" &&
        !worldLevels.some(
          (level) =>
            level.sceneId === source.sceneId &&
            level.interactables.some((i) => i.clueId === source.targetId),
        )
      );
    });
    const exact = newTargets
      .map((c) => ({
        id: c.id,
        stage: c.stageId,
        scene: c.discovery.kind === "inspect" ? c.discovery.sceneId : undefined,
      }))
      .sort((a, b) => a.id.localeCompare(b.id));
    expect(
      worldEvidenceTargets
        .map((t) => ({ id: t.targetId, stage: t.stageId, scene: t.legacySceneId }))
        .sort((a, b) => a.id.localeCompare(b.id)),
    ).toEqual(exact);
    expect(new Set(worldEvidenceTargets.map((t) => t.targetId)).size).toBe(
      worldEvidenceTargets.length,
    );
    for (const stage of campaign.stages) {
      const view = selectOpenWorldView(defaultGameState, hub, null, stage.id);
      const reachable = reachableNavigationIds(view.worldScene.navigationNodes, "ow-start");
      expect(validateWorldNavigation(view.worldScene.navigationNodes)).toEqual([]);
      for (const card of campaign.evidence.filter((c) => c.stageId === stage.id)) {
        const source = card.discovery;
        if (source.kind === "inspect") {
          const interactions = view.worldScene.interactables.filter(
            (i) =>
              i.clueId === source.targetId &&
              view.interactionBindings.some(
                (b) => b.interactableId === i.id && b.legacySceneId === source.sceneId,
              ),
          );
          expect(interactions, card.id).toHaveLength(1);
          expect(reachable.has(interactions[0].navigationNodeId), card.id).toBe(true);
        } else if (source.kind === "interview") {
          expect(
            view.worldScene.npcActors.some((n) => n.npcId === source.npcId),
            card.id,
          ).toBe(true);
          expect(
            worldEvidenceTargets.some((t) => t.targetId === card.id),
            card.id,
          ).toBe(false);
        } else {
          expect(
            worldEvidenceTargets.some((t) => t.targetId === card.id),
            card.id,
          ).toBe(false);
        }
      }
      for (const target of worldEvidenceTargets)
        expect(
          view.worldScene.interactables.some(
            (i) => i.id === evidenceInteractionId(target.targetId),
          ),
          target.targetId,
        ).toBe(stage.id === target.stageId);
    }
  });
  it("changes only stage bindings/markers and never duplicates or moves persistent evidence props", () => {
    const baseline = selectOpenWorldView(defaultGameState, hub);
    const yard = [
      ...chickenYardPlacement(starterAnimalHabitats),
      ...legacyAnimalHomesPlacement(starterAnimalHabitats),
    ];
    expect(baseline.placements).toEqual([...staticWorldPlacements, ...yard]);
    expect(baseline.worldScene.interactables.some((i) => i.id.startsWith("evidence."))).toBe(false);
    for (const stage of ["pig-why", "gold", "tulip"]) {
      const view = selectOpenWorldView(defaultGameState, hub, null, stage);
      const placed = registry(view.placements),
        nodes = new Set(view.worldScene.navigationNodes.map((n) => n.id)),
        interactions = new Set(view.worldScene.interactables.map((i) => i.id));
      expect(
        validatePlacements(placed, assetEntries, authoredRegions, nodes, interactions),
      ).toEqual([]);
      expect(new Set(view.placements.map((p) => p.entityId)).size).toBe(view.placements.length);
      for (const base of [...staticWorldPlacements, ...yard]) {
        const p = view.placements.find((p) => p.entityId === base.entityId)!;
        expect(p.pose).toEqual(base.pose);
        expect(p.assetId).toBe(base.assetId);
      }
      for (const target of worldEvidenceTargets.filter((t) => t.stageId === stage)) {
        const p = view.placements.find((p) => p.entityId === target.placementId)!;
        expect(p.interactionId).toBe(evidenceInteractionId(target.targetId));
        expect(p.navNodeId).toBe(evidenceNavigationId(target.targetId));
        expect(p.pose.position).toEqual(target.position);
        const item = view.worldScene.interactables.find((i) => i.id === p.interactionId)!;
        const approach = view.worldScene.navigationNodes.find((n) => n.id === p.navNodeId)!;
        expect(
          Math.hypot(item.position.x - approach.position.x, item.position.z - approach.position.z),
          target.targetId,
        ).toBeLessThan(item.radius);
        expect(item.description).toBe("En plats att undersöka närmare.");
        if (target.visualRepresentation === "inspection-marker")
          expect(target.pendingArt).toBeTruthy();
        else expect(target.pendingArt).toBeUndefined();
      }
    }
    expect(placementsForStage("unknown")).toEqual(staticWorldPlacements);
  });
  it("provides a real orchard route and greenhouse door without crossing the old park fence", () => {
    const view = selectOpenWorldView(defaultGameState, hub, null, "tulip");
    const r = authoredRegions.find((r) => r.id === "tulpanfarmen")!;
    const nodeById = new Map(view.worldScene.navigationNodes.map((n) => [n.id, n]));
    const oldParkFence = [
      { minX: -13.42, maxX: -13.34, minZ: -11.38, maxZ: 11.2 },
      { minX: 13.34, maxX: 13.42, minZ: -11.38, maxZ: 11.2 },
      { minX: -13.38, maxX: 13.38, minZ: -11.42, maxZ: -11.34 },
      { minX: -13.38, maxX: -2.2, minZ: 11.16, maxZ: 11.24 },
      { minX: 2.2, maxX: 13.38, minZ: 11.16, maxZ: 11.24 },
    ].map((b) => ({
      minX: b.minX + r.origin.x,
      maxX: b.maxX + r.origin.x,
      minZ: b.minZ + r.origin.z,
      maxZ: b.maxZ + r.origin.z,
    }));
    const route = [
      "tulpanfarmen.gate",
      "tulip.orchard-junction",
      "tulip.orchard-south",
      "tulip.orchard-gate",
      "tulip.orchard-path",
      "tulip.greenhouse-approach",
      "tulip.greenhouse-door",
      "tulip.greenhouse-entry",
    ];
    for (let i = 1; i < route.length; i++) {
      const a = nodeById.get(route[i - 1])!,
        b = nodeById.get(route[i])!;
      expect(a.links).toContain(b.id);
      expect(
        oldParkFence.some((box) => segmentIntersectsBounds(a.position, b.position, box, 0.45)),
      ).toBe(false);
    }
    expect(view.placements.filter((p) => p.assetId === "nature.apple-tree")).toHaveLength(4);
    const greenhouse = view.placements.find((p) => p.assetId === "building.greenhouse")!;
    expect(greenhouse.pose.position).toEqual([r.origin.x + 21, 0, r.origin.z - 4]);
    expect(view.footpaths.some((p) => p.id.startsWith("tulip.orchard"))).toBe(true);
    expect(
      selectOpenWorldView(defaultGameState, {
        x: greenhouse.pose.position[0],
        y: 0,
        z: greenhouse.pose.position[2],
      }).currentRegionId,
    ).toBe("tulpanfarmen");
  });
  it("keeps new world-owned collider footprints out of road lanes, walking routes, and each other", () => {
    for (const stage of [undefined, "pig-why", "gold", "tulip"]) {
      const view = selectOpenWorldView(defaultGameState, hub, null, stage);
      const solid = registry(view.placements).flatMap((p) =>
        placementColliderFootprints(assetMap.get(p.assetId)!, p).map((box) => ({ p, box })),
      );
      for (const [index, a] of solid.entries()) {
        for (const b of solid.slice(index + 1))
          if (a.p.entityId !== b.p.entityId)
            expect(boundsOverlap(a.box, b.box), `${a.p.entityId} vs ${b.p.entityId}`).toBe(false);
        for (const [from, to] of edgePairs(view.roadNavigationNodes))
          expect(
            segmentIntersectsBounds(from.position, to.position, a.box, 2),
            `${a.p.entityId} in road ${from.id} ${JSON.stringify(from.position)} -> ${to.id} ${JSON.stringify(to.position)} box ${JSON.stringify(a.box)}`,
          ).toBe(false);
        for (const [from, to] of edgePairs(view.worldScene.navigationNodes))
          expect(
            segmentIntersectsBounds(from.position, to.position, a.box, 0.45),
            `${a.p.entityId} in path ${from.id} -> ${to.id}`,
          ).toBe(false);
      }
    }
  });
});
