import type { FarmCase, GameAction, GameState, SaveData, SceneId, WorldLevelConfig } from "./model";

/** Read-only content lookup port. The domain never imports a concrete catalog. */
export interface GameCatalog {
  caseIds: readonly string[];
  getFarmCaseById(caseId: string): FarmCase | null;
  getNextCaseId(caseId: string): string | null;
  getWorldLevelById(sceneId: SceneId): WorldLevelConfig | null;
  getCaseSceneIds(caseId: string): { farm: SceneId; toilet: SceneId; reveal: SceneId } | null;
}

const overworldSceneId: SceneId = "overworld";
export function createGameRules(catalog: GameCatalog) {
  const allCaseIds = [...catalog.caseIds];
  const { getFarmCaseById, getNextCaseId, getWorldLevelById, getCaseSceneIds } = catalog;

  const defaultGameState: GameState = {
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

  function mergeSceneDiscovery(state: GameState, sceneId: SceneId, interactableId: string) {
    return {
      ...state.discoveredInteractablesByScene,
      [sceneId]: uniqueStrings([
        ...(state.discoveredInteractablesByScene[sceneId] ?? []),
        interactableId,
      ]),
    };
  }

  function createInitialState(saveData: SaveData | null): GameState {
    if (!saveData?.selectedCharacterId) {
      return {
        ...defaultGameState,
        audioEnabled: saveData?.audioEnabled ?? defaultGameState.audioEnabled,
      };
    }

    const solvedCaseIds = uniqueStrings(
      saveData.solvedCaseIds.filter((id) => allCaseIds.includes(id)),
    );
    const allSolved = hasSolvedAllCases(solvedCaseIds);
    const checkpointScene = saveData.checkpoint.activeSceneId;
    let safeLevel = checkpointScene ? getWorldLevelById(checkpointScene) : null;
    let pendingToilet: GameState["pendingToilet"] = null;

    // Old v2 saves did not persist pending toilet state. Resume the farm rather
    // than strand the player in a toilet scene whose exit cannot be completed.
    if (safeLevel?.kind === "toilet") {
      const caseId = safeLevel.farmCaseId;
      const pending = saveData.pendingToilet;
      const farmCase = caseId ? getFarmCaseById(caseId) : null;
      if (
        pending &&
        pending.caseId === caseId &&
        farmCase?.hideouts.some(
          (hideout) => hideout.id === pending.hideoutId && hideout.id !== farmCase.correctHideoutId,
        )
      ) {
        pendingToilet = pending;
      } else {
        const farmScene = caseId ? getCaseSceneIds(caseId)?.farm : null;
        safeLevel = farmScene ? getWorldLevelById(farmScene) : null;
      }
    }
    // The solve flag is recorded before the reveal starts. Resume an unfinished
    // reveal even after the last case, but never invent an unearned reveal.
    const unfinishedReveal =
      safeLevel?.kind === "reveal" &&
      !!safeLevel.farmCaseId &&
      solvedCaseIds.includes(safeLevel.farmCaseId) &&
      !!safeLevel.cutscene &&
      !saveData.seenCutsceneIds.includes(safeLevel.cutscene.id);
    if (safeLevel?.kind === "reveal" && !unfinishedReveal) safeLevel = null;
    const safeScreen: GameState["screen"] =
      allSolved && !unfinishedReveal ? "finale" : (safeLevel?.kind ?? "overworld");

    return {
      screen: safeScreen,
      activeSceneId: safeScreen === "finale" ? null : (safeLevel?.sceneId ?? overworldSceneId),
      selectedCharacterId: saveData.selectedCharacterId,
      currentCaseId:
        safeScreen === "farm" || safeScreen === "toilet" || safeScreen === "reveal"
          ? (safeLevel?.farmCaseId ?? null)
          : null,
      unlockedCaseIds: [...allCaseIds],
      solvedCaseIds,
      cluesByCase: saveData.cluesByCase,
      talkedToByCase: saveData.talkedToByCase,
      observedOnkiMomentsByCase: saveData.observedOnkiMomentsByCase,
      discoveredInteractablesByScene: saveData.discoveredInteractablesByScene,
      playerPositionsByScene: saveData.playerPositionsByScene,
      seenCutsceneIds: saveData.seenCutsceneIds,
      lastDialogue: null,
      pendingToilet: safeScreen === "toilet" ? pendingToilet : null,
      recentSolvedCaseId: unfinishedReveal ? (safeLevel?.farmCaseId ?? null) : null,
      stats: saveData.stats,
      audioEnabled: saveData.audioEnabled,
      magnifierEnabled: safeScreen === "farm" && saveData.magnifierEnabled,
    };
  }

  function gameReducer(state: GameState, action: GameAction): GameState {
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

      case "enterScene": {
        const level = getWorldLevelById(action.sceneId);
        if (
          !level ||
          level.kind !== action.screen ||
          (level.farmCaseId ?? null) !== (action.caseId ?? null)
        ) {
          return state;
        }
        return {
          ...state,
          screen: action.screen,
          activeSceneId: action.sceneId,
          currentCaseId: action.caseId ?? null,
          lastDialogue: null,
          recentSolvedCaseId: null,
          pendingToilet: action.screen === "toilet" ? state.pendingToilet : null,
        };
      }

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
        if (
          state.activeSceneId !== action.sceneId ||
          ![action.position.x, action.position.y, action.position.z].every(Number.isFinite)
        ) {
          return state;
        }
        return {
          ...state,
          playerPositionsByScene: {
            ...state.playerPositionsByScene,
            [action.sceneId]: action.position,
          },
        };

      case "inspectClue": {
        if (
          state.screen !== "farm" ||
          state.activeSceneId !== action.sceneId ||
          state.currentCaseId !== action.caseId ||
          !getFarmCaseById(action.caseId)?.clues.some((clue) => clue.id === action.clueId)
        )
          return state;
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
        if (
          state.screen !== "farm" ||
          state.activeSceneId !== action.sceneId ||
          state.currentCaseId !== action.caseId ||
          !getFarmCaseById(action.caseId)?.npcs.some((npc) => npc.id === action.npcId)
        )
          return state;
        const existingClues = state.cluesByCase[action.caseId] ?? [];
        const existingNpcs = state.talkedToByCase[action.caseId] ?? [];

        return {
          ...state,
          cluesByCase: {
            ...state.cluesByCase,
            [action.caseId]: uniqueStrings([...existingClues, ...action.revealClueIds]),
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
        if (state.activeSceneId !== action.sceneId) return state;
        return {
          ...state,
          lastDialogue: {
            caseId: null,
            npcId: action.dialogueId,
            lines: action.lines,
          },
        };

      case "recordOnkiObservation": {
        if (
          state.currentCaseId !== action.caseId ||
          (state.screen !== "farm" && state.screen !== "reveal")
        )
          return state;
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
        if (
          state.screen !== "farm" ||
          state.activeSceneId !== action.sceneId ||
          state.currentCaseId !== action.caseId
        ) {
          return state;
        }

        const farmCase = getFarmCaseById(action.caseId);
        const caseScenes = getCaseSceneIds(action.caseId);
        if (!farmCase || !farmCase.hideouts.some((hideout) => hideout.id === action.hideoutId)) {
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
        if (
          state.screen !== "toilet" ||
          !state.pendingToilet ||
          state.currentCaseId !== state.pendingToilet.caseId
        ) {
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
        const level = state.activeSceneId ? getWorldLevelById(state.activeSceneId) : null;
        if (
          state.screen !== "reveal" ||
          level?.cutscene?.id !== action.cutsceneId ||
          !state.currentCaseId ||
          !state.solvedCaseIds.includes(state.currentCaseId)
        )
          return state;
        const nextSeenCutsceneIds = uniqueStrings([...state.seenCutsceneIds, action.cutsceneId]);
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
        if (state.screen !== "farm") return state;
        return {
          ...state,
          magnifierEnabled: !state.magnifierEnabled,
        };

      default:
        return state;
    }
  }

  return { defaultGameState, createInitialState, gameReducer };
}
