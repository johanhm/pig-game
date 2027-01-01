import { campaign } from "../content/story/campaign";
import { farmCases } from "../content/gameContent";
import { getCaseSceneIds } from "../content/worldContent";
import { createGameRules } from "../domain/gameRules";
import type { StarterSitePlan } from "../domain/world/sitePlanGeometry";
import {
  resolvePlannedInitialPose,
  resolvePlannedInteractionTarget,
  resolvePlannedTemplatePosition,
  resolvePlannedWorldLocation,
} from "./plannedOpenWorldView";
import { getFarmCaseById, getWorldLevelById } from "./selectors";

export function createPlannedGameRules(plan: StarterSitePlan) {
  const rules = createGameRules({
    worldLocation: (position, previousRegion) =>
      resolvePlannedWorldLocation(plan, position, previousRegion),
    legacyWorldPosition: (sceneId, position) =>
      resolvePlannedTemplatePosition(plan, sceneId, position),
    interactionTarget: (sceneId, targetId, interactableId) =>
      resolvePlannedInteractionTarget(plan, sceneId, targetId, interactableId),
    campaign,
    caseIds: farmCases.map(({ id }) => id),
    getCaseSceneIds,
    getFarmCaseById,
    getWorldLevelById,
  });
  const initial = resolvePlannedInitialPose(plan);
  return {
    ...rules,
    defaultGameState: { ...rules.defaultGameState, worldPosition: initial.position },
    gameReducer(
      state: Parameters<typeof rules.gameReducer>[0],
      action: Parameters<typeof rules.gameReducer>[1],
    ) {
      const next = rules.gameReducer(state, action);
      return action.type === "startGame"
        ? { ...next, worldPosition: initial.position, worldVehicle: initial.volvo }
        : next;
    },
  };
}
