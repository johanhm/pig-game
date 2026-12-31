import { createGameRules } from "../domain/gameRules";
import { farmCases } from "../content/gameContent";
import { getCaseSceneIds } from "../content/worldContent";
import { getFarmCaseById, getNextCaseId, getWorldLevelById } from "./selectors";

export const { defaultGameState, createInitialState, gameReducer } = createGameRules({
  caseIds: farmCases.map((farmCase) => farmCase.id),
  getCaseSceneIds,
  getFarmCaseById,
  getNextCaseId,
  getWorldLevelById,
});
