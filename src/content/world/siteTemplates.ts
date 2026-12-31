import { worldLevels } from "../worldContent";
import { authoredRegions } from "./regionLayout";
import type { SiteTemplate } from "../../domain/world/sitePlanGeometry";
import { regionBounds, WORLD_RESERVE_MARGIN } from "../../domain/world/spatial";
import { positionTuple, versionedSiteDigest } from "../../domain/world/sitePlanGeometry";
import { staticWorldPlacements, worldEvidenceTargets, authoredFootpathNodes } from "./placements";

function grid(
  xs: readonly number[],
  zs: readonly number[],
): readonly (readonly [number, number])[] {
  return xs.flatMap((x) => zs.map((z) => [x, z] as const));
}
const candidateZones = {
  solglantan: {
    normal: grid([-2, -1, 0, 1, 2], [-4, -5, -6]),
    fallback: grid([-3, -2, -1, 0, 1, 2, 3], [-7, -8, -9]),
  },
  kvallsviken: {
    normal: grid([-4, -5, -6], [-2, -1, 0, 1, 2]),
    fallback: grid([-7, -8, -9], [-3, -2, -1, 0, 1, 2, 3]),
  },
  granbacka: {
    normal: grid([4, 5, 6], [-1, 0, 1, 2, 3]),
    fallback: grid([7, 8, 9], [-2, -1, 0, 1, 2, 3, 4]),
  },
  tulpanfarmen: {
    normal: grid([3, 4, 5, 6], [-4, -5, -6]),
    fallback: grid([4, 5, 6, 7, 8], [-7, -8, -9]),
  },
};

/** Pin semantic coordinates separately from cosmetic artwork/text. A changed
 * template must not silently move a saved clue under the same base identity. */
const starterContentRevision = versionedSiteDigest(
  "sitecontent.v1",
  JSON.stringify([
    authoredRegions.map((r) => [
      r.id,
      r.legacySceneId,
      r.origin,
      r.localBounds,
      r.localExtensionBounds,
      r.entryNodeId,
      r.gateInteractableId,
    ]),
    worldLevels
      .filter((s) => s.kind === "farm" || s.kind === "overworld")
      .map((s) => [
        s.sceneId,
        s.bounds,
        s.spawnPosition,
        s.navigationNodes,
        s.interactables.map((i) => [
          i.id,
          i.position,
          i.navigationNodeId,
          i.interactionType,
          i.clueId,
          i.npcId,
        ]),
        s.npcActors.map((a) => [a.npcId, a.position, a.navigationNodeId]),
        s.vehicleActors?.map((a) => [a.id, a.position, a.rotationY, a.navigationNodeId]),
        s.onkiActor?.sightings?.map((a) => [
          a.id,
          a.triggerPosition,
          a.beats.map((b) => [b.position, b.facing]),
        ]),
        s.onkiActor?.reveal?.beats.map((b) => [b.position, b.facing]),
      ]),
    staticWorldPlacements.map((p) => [p.entityId, p.assetId, p.pose, p.regionId]),
    worldEvidenceTargets.map((t) => [
      t.targetId,
      t.stageId,
      t.regionId,
      t.placementId,
      t.position,
      t.standoff,
      t.anchorNodeId,
    ]),
    authoredFootpathNodes,
  ]),
);

/** Existing scene content is the reusable template source. No duplicate scene,
 * clue, NPC or prop definitions, and the original transforms remain exact. */
export const starterSiteTemplates: readonly SiteTemplate[] = [
  {
    roleId: "hub",
    templateId: "village.hub.v1",
    contentRevision: starterContentRevision,
    legacyPosition: [0, 0, 0],
    localFootprints: [
      { minX: -16, maxX: 16, minZ: -16, maxZ: 16 },
      { minX: -4, maxX: 4, minZ: 9, maxZ: 23 },
      // Existing east-field fence remains part of the hub template.
      { minX: 28, maxX: 42, minZ: 1, maxZ: 7 },
    ],
    gateLocal: [0, 0, 9],
    entryLocal: [0, 0, 9],
    exitLocal: [0, 0, 26],
    entryNodeId: "ow-start",
    candidateGrid: [[0, 0]],
    fallbackGrid: grid([-2, -1, 0, 1, 2], [-2, -1, 0, 1, 2]),
  },
  ...authoredRegions.map((region) => {
    const scene = worldLevels.find((s) => s.sceneId === region.legacySceneId);
    const gate = scene?.interactables.find((i) => i.id === region.gateInteractableId);
    const entry = scene?.navigationNodes.find((n) => n.id === region.entryNodeId);
    if (!scene || !gate || !entry) throw new Error(`Missing template geometry ${region.id}`);
    const main = regionBounds({ ...region, origin: { x: 0, y: 0, z: 0 } }, WORLD_RESERVE_MARGIN);
    return {
      roleId: region.id,
      templateId: `farm.${region.id}.v1`,
      contentRevision: starterContentRevision,
      legacyPosition: positionTuple(region.origin),
      localFootprints: [main, { minX: -7, maxX: 7, minZ: gate.position.z - 1, maxZ: 23 }],
      gateLocal: positionTuple(gate.position),
      entryLocal: positionTuple(entry.position),
      exitLocal: [0, 0, 26] as const,
      entryNodeId: region.entryNodeId,
      candidateGrid: candidateZones[region.id].normal,
      fallbackGrid: candidateZones[region.id].fallback,
    };
  }),
];
