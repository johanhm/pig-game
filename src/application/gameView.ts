import type { GameState } from "../domain/model";
import { farmCases, playerCharacters } from "../content/gameContent";
import { npcDialogueEnhancements } from "../content/dialogueEnhancements";
import { buildInfiniteOverworldScene } from "../content/infiniteOverworld";
import {
  getAvatarConfigByCharacterId,
  getCaseProgress,
  getCharacterById,
  getDiscoveredInteractables,
  getFarmCaseById,
  getObservedOnkiNotes,
  getWorldLevelById,
} from "./selectors";

export const availableCharacters = playerCharacters;
export const dialogueEnhancements = npcDialogueEnhancements;

export function selectGameView(state: GameState) {
  const character = getCharacterById(state.selectedCharacterId);
  const avatarConfig = getAvatarConfigByCharacterId(state.selectedCharacterId);
  const scene = getWorldLevelById(state.activeSceneId);
  const basePlayerPosition =
    (scene && state.activeSceneId ? state.playerPositionsByScene[state.activeSceneId] : null) ??
    scene?.spawnPosition;
  const renderScene =
    scene?.kind === "overworld"
      ? buildInfiniteOverworldScene(
          scene,
          basePlayerPosition ?? scene.spawnPosition,
          state.unlockedCaseIds,
        )
      : scene;
  const activeCase = getFarmCaseById(state.currentCaseId ?? renderScene?.farmCaseId ?? null);
  const activeProgress = activeCase
    ? getCaseProgress(state, activeCase.id)
    : { clues: [], clueIds: [], talkedNpcIds: [], observedOnkiMomentIds: [], isSolved: false };
  const observedOnkiNotes = getObservedOnkiNotes(state, activeCase?.id ?? null);
  const transcriptLines = state.lastDialogue?.lines ?? null;
  const discoveredInteractableIds = getDiscoveredInteractables(state, state.activeSceneId);
  const sceneHasTracks = !!renderScene?.interactables.some(
    (interactable) => interactable.interactionType === "track",
  );
  const playerPosition =
    (renderScene && state.activeSceneId
      ? state.playerPositionsByScene[state.activeSceneId]
      : null) ?? renderScene?.spawnPosition;
  const isLastReveal =
    state.screen === "reveal" &&
    farmCases.every((farmCase) => state.solvedCaseIds.includes(farmCase.id));
  return {
    character,
    avatarConfig,
    scene,
    renderScene,
    activeCase,
    activeProgress,
    observedOnkiNotes,
    transcriptLines,
    discoveredInteractableIds,
    sceneHasTracks,
    playerPosition,
    isLastReveal,
  };
}

export type GameView = ReturnType<typeof selectGameView>;
