import { farmCases } from "../data/gameContent";
import { getCaseSceneIds } from "../data/worldContent";
import type { GameAction, GameState, SaveData, SceneId } from "./types";
import { getFarmCaseById, getNextCaseId, getWorldLevelById } from "./selectors";

const overworldSceneId: SceneId = "overworld";
const allCaseIds = farmCases.map((farmCase) => farmCase.id);

export const defaultGameState: GameState = {
  screen: "landing",
  activeSceneId: null,
  selectedCharacterId: null,
  currentCaseId: null,
  unlockedCaseIds: allCaseIds,
  solvedCaseIds: [],
  cluesByCase: {},
  talkedToByCase: {},
  observedOnkiMomentsByCase: {},
  discoveredInteractablesByScene: {},
  playerPositionsByScene: {},
  seenCutsceneIds: [],
  lastDialogue: null,
  pendingToilet: null,
  recentSolvedCaseId: null,
  stats: {
    wrongGuesses: 0,
    toiletTrips: 0,
  },
  audioEnabled: true,
  magnifierEnabled: false,
};

function uniqueStrings(values: string[]): string[] {
  return [...new Set(values)];
}

function hasSolvedAllCases(solvedCaseIds: string[]) {
  return allCaseIds.every((caseId) => solvedCaseIds.includes(caseId));
}

function mergeSceneDiscovery(
  state: GameState,
  sceneId: SceneId,
  interactableId: string,
) {
  return {
    ...state.discoveredInteractablesByScene,
    [sceneId]: uniqueStrings([
      ...(state.discoveredInteractablesByScene[sceneId] ?? []),
      interactableId,
    ]),
  };
}

export function createInitialState(saveData: SaveData | null): GameState {
  if (!saveData?.selectedCharacterId) {
    return defaultGameState;
  }

  const allSolved = hasSolvedAllCases(saveData.solvedCaseIds);
  const safeSceneId =
    saveData.checkpoint.activeSceneId && getWorldLevelById(saveData.checkpoint.activeSceneId)
      ? saveData.checkpoint.activeSceneId
      : null;
  const safeLevel = safeSceneId ? getWorldLevelById(safeSceneId) : null;

  const safeScreen = allSolved
    ? "finale"
    : safeLevel?.kind === "farm"
      ? "farm"
      : safeLevel?.kind === "toilet"
        ? "toilet"
        : safeLevel?.kind === "reveal"
          ? "reveal"
          : "overworld";

  return {
    screen: safeScreen,
    activeSceneId:
      safeScreen === "finale"
        ? null
        : safeSceneId ?? overworldSceneId,
    selectedCharacterId: saveData.selectedCharacterId,
    currentCaseId:
      safeScreen === "farm" || safeScreen === "toilet" || safeScreen === "reveal"
        ? saveData.checkpoint.currentCaseId ?? safeLevel?.farmCaseId ?? null
        : null,
    unlockedCaseIds:
      allCaseIds.length > 0
        ? uniqueStrings([...allCaseIds, ...saveData.unlockedCaseIds])
        : saveData.unlockedCaseIds,
    solvedCaseIds: saveData.solvedCaseIds,
    cluesByCase: saveData.cluesByCase,
    talkedToByCase: saveData.talkedToByCase,
    observedOnkiMomentsByCase: saveData.observedOnkiMomentsByCase,
    discoveredInteractablesByScene: saveData.discoveredInteractablesByScene,
    playerPositionsByScene: saveData.playerPositionsByScene,
    seenCutsceneIds: saveData.seenCutsceneIds,
    lastDialogue: null,
    pendingToilet: null,
    recentSolvedCaseId: null,
    stats: saveData.stats,
    audioEnabled: saveData.audioEnabled,
    magnifierEnabled: saveData.magnifierEnabled,
  };
}

export function gameReducer(state: GameState, action: GameAction): GameState {
  switch (action.type) {
    case "startGame":
      return {
        ...defaultGameState,
        screen: "overworld",
        activeSceneId: overworldSceneId,
        selectedCharacterId: action.characterId,
        audioEnabled: state.audioEnabled,
      };

    case "restartGame":
      return {
        ...defaultGameState,
        audioEnabled: state.audioEnabled,
      };

    case "enterScene":
      return {
        ...state,
        screen: action.screen,
        activeSceneId: action.sceneId,
        currentCaseId: action.caseId ?? null,
        lastDialogue: null,
        recentSolvedCaseId: null,
        pendingToilet:
          action.screen === "toilet" ? state.pendingToilet : null,
      };

    case "returnToOverworld":
      return {
        ...state,
        screen: "overworld",
        activeSceneId: overworldSceneId,
        currentCaseId: null,
        lastDialogue: null,
        pendingToilet: null,
        recentSolvedCaseId: null,
        magnifierEnabled: false,
      };

    case "setPlayerPosition":
      return {
        ...state,
        playerPositionsByScene: {
          ...state.playerPositionsByScene,
          [action.sceneId]: action.position,
        },
      };

    case "inspectClue": {
      const existingClues = state.cluesByCase[action.caseId] ?? [];

      return {
        ...state,
        cluesByCase: {
          ...state.cluesByCase,
          [action.caseId]: uniqueStrings([...existingClues, action.clueId]),
        },
        discoveredInteractablesByScene: mergeSceneDiscovery(
          state,
          action.sceneId,
          action.interactableId,
        ),
        lastDialogue: {
          caseId: action.caseId,
          npcId: action.interactableId,
          lines: action.lines,
        },
      };
    }

    case "talkToNpc": {
      const existingClues = state.cluesByCase[action.caseId] ?? [];
      const existingNpcs = state.talkedToByCase[action.caseId] ?? [];

      return {
        ...state,
        cluesByCase: {
          ...state.cluesByCase,
          [action.caseId]: uniqueStrings([
            ...existingClues,
            ...action.revealClueIds,
          ]),
        },
        talkedToByCase: {
          ...state.talkedToByCase,
          [action.caseId]: uniqueStrings([...existingNpcs, action.npcId]),
        },
        discoveredInteractablesByScene: mergeSceneDiscovery(
          state,
          action.sceneId,
          action.interactableId,
        ),
        lastDialogue: {
          caseId: action.caseId,
          npcId: action.npcId,
          lines: action.lines,
        },
      };
    }

    case "showSystemDialogue":
      return {
        ...state,
        lastDialogue: {
          caseId: null,
          npcId: action.dialogueId,
          lines: action.lines,
        },
      };

    case "recordOnkiObservation": {
      const existingObservationIds = state.observedOnkiMomentsByCase[action.caseId] ?? [];

      return {
        ...state,
        observedOnkiMomentsByCase: {
          ...state.observedOnkiMomentsByCase,
          [action.caseId]: uniqueStrings([...existingObservationIds, action.observationId]),
        },
        lastDialogue: {
          caseId: action.caseId,
          npcId: action.observationId,
          lines: action.lines,
        },
      };
    }

    case "inspectHideout": {
      if (state.currentCaseId !== action.caseId) {
        return state;
      }

      const farmCase = getFarmCaseById(action.caseId);
      const caseScenes = getCaseSceneIds(action.caseId);
      if (!farmCase) {
        return state;
      }
      if (!caseScenes) {
        return state;
      }

      if (farmCase.correctHideoutId === action.hideoutId) {
        const nextCaseId = getNextCaseId(action.caseId);

        return {
          ...state,
          screen: "reveal",
          activeSceneId: caseScenes.reveal,
          currentCaseId: action.caseId,
          solvedCaseIds: uniqueStrings([...state.solvedCaseIds, action.caseId]),
          unlockedCaseIds: nextCaseId
            ? uniqueStrings([...state.unlockedCaseIds, nextCaseId])
            : state.unlockedCaseIds,
          pendingToilet: null,
          recentSolvedCaseId: action.caseId,
          lastDialogue: null,
          magnifierEnabled: false,
        };
      }

      return {
        ...state,
        screen: "toilet",
        activeSceneId: caseScenes.toilet,
        currentCaseId: action.caseId,
        pendingToilet: {
          caseId: action.caseId,
          hideoutId: action.hideoutId,
        },
        recentSolvedCaseId: null,
        lastDialogue: null,
        magnifierEnabled: false,
        stats: {
          wrongGuesses: state.stats.wrongGuesses + 1,
          toiletTrips: state.stats.toiletTrips + 1,
        },
      };
    }

    case "finishToiletSequence":
      if (!state.pendingToilet) {
        return state;
      }

      {
        const caseScenes = getCaseSceneIds(state.pendingToilet.caseId);
        if (!caseScenes) {
          return state;
        }

        return {
          ...state,
          screen: "farm",
          activeSceneId: caseScenes.farm,
          currentCaseId: state.pendingToilet.caseId,
          pendingToilet: null,
          magnifierEnabled: false,
        };
      }

    case "completeRevealCutscene": {
      const nextSeenCutsceneIds = uniqueStrings([
        ...state.seenCutsceneIds,
        action.cutsceneId,
      ]);
      const allSolved = hasSolvedAllCases(state.solvedCaseIds);

      return {
        ...state,
        screen: allSolved ? "finale" : "overworld",
        activeSceneId: allSolved ? null : overworldSceneId,
        currentCaseId: null,
        lastDialogue: null,
        pendingToilet: null,
        recentSolvedCaseId: null,
        seenCutsceneIds: nextSeenCutsceneIds,
        magnifierEnabled: false,
      };
    }

    case "toggleAudio":
      return {
        ...state,
        audioEnabled: !state.audioEnabled,
      };

    case "toggleMagnifier":
      return {
        ...state,
        magnifierEnabled: !state.magnifierEnabled,
      };

    default:
      return state;
  }
}
