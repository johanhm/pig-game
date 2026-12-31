import { worldEvidenceTargets, evidenceInteractionId } from "../content/world/placements";
import { campaign } from "../content/story/campaign";
import { createGameRules } from "../domain/gameRules";
import { farmCases } from "../content/gameContent";
import { authoredRegions } from "../content/world/regionLayout";
import { regionAtWorldPosition } from "../domain/world/spatial";
import { clampPositionToBounds } from "../domain/navigation";
import { infiniteOverworldBounds } from "../content/infiniteOverworld";
import { legacyFarmPositionToWorld, getLogicalRegionSceneId } from "./openWorldView";
import { getCaseSceneIds } from "../content/worldContent";
import { getFarmCaseById, getWorldLevelById } from "./selectors";

export const { defaultGameState, createInitialState, gameReducer } = createGameRules({
  worldLocation(position, previousRegion) {
    const safe = clampPositionToBounds({ ...position, y: 0 }, infiniteOverworldBounds);
    const regionId = regionAtWorldPosition(authoredRegions, safe, previousRegion);
    return { position: safe, regionId, sceneId: getLogicalRegionSceneId(regionId) };
  },
  legacyWorldPosition(sceneId, position) {
    const start =
      position ??
      getWorldLevelById(sceneId)?.spawnPosition ??
      getWorldLevelById("overworld")!.spawnPosition;
    return (
      legacyFarmPositionToWorld(sceneId, start) ?? getWorldLevelById("overworld")!.spawnPosition
    );
  },
  interactionTarget(sceneId, targetId, interactableId) {
    const stageTarget = worldEvidenceTargets.find(
      (target) =>
        target.legacySceneId === sceneId &&
        target.targetId === targetId &&
        (!interactableId || evidenceInteractionId(targetId) === interactableId),
    );
    if (stageTarget)
      return {
        position: {
          x: stageTarget.position[0],
          y: stageTarget.position[1],
          z: stageTarget.position[2],
        },
        radius: 2.2,
      };
    const item = getWorldLevelById(sceneId)?.interactables.find(
      (candidate) =>
        (candidate.clueId === targetId || candidate.npcId === targetId) &&
        (!interactableId || candidate.id === interactableId),
    );
    if (!item) return undefined;
    const position = legacyFarmPositionToWorld(sceneId, item.position);
    return position
      ? { position, radius: item.radius, requiresMagnifier: item.requiresMagnifier }
      : undefined;
  },
  campaign,
  caseIds: farmCases.map((farmCase) => farmCase.id),
  getCaseSceneIds,
  getFarmCaseById,
  getWorldLevelById,
});
