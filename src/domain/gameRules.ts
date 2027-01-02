import {
  createDetectiveProgress,
  inspectEvidence,
  interviewEvidence,
  getAvailableInterviews,
  submitDeduction,
  migrateLegacyDetectiveProgress,
  type CampaignDefinition,
} from "./detective";
import { normalizePetCompanion } from "./petCompanion";
import { canChangeOutfit, normalizeWardrobeMode } from "./wardrobe";
import type {
  FarmCase,
  GameAction,
  GameState,
  SaveData,
  SceneId,
  WorldLevelConfig,
  Vector3Like,
  WorldRegionId,
} from "./model";

/** Read-only content lookup port. The domain never imports a concrete catalog. */
export interface GameCatalog {
  caseIds: readonly string[];
  campaign: CampaignDefinition;
  interactionTarget(
    sceneId: SceneId,
    targetId: string,
    interactableId?: string,
  ): { position: Vector3Like; radius: number; requiresMagnifier?: boolean } | undefined;
  worldLocation(
    position: Vector3Like,
    previousRegion?: WorldRegionId | null,
  ): { position: Vector3Like; regionId: WorldRegionId | null; sceneId: SceneId };
  legacyWorldPosition(sceneId: SceneId, position?: Vector3Like): Vector3Like;
  getFarmCaseById(caseId: string): FarmCase | null;
  getWorldLevelById(sceneId: SceneId): WorldLevelConfig | null;
  getCaseSceneIds(caseId: string): { farm: SceneId; toilet: SceneId; reveal: SceneId } | null;
}

const overworldSceneId: SceneId = "overworld";
export function createGameRules(catalog: GameCatalog) {
  const allCaseIds = [...catalog.caseIds];
  const { getFarmCaseById, getWorldLevelById, getCaseSceneIds } = catalog;

  const defaultGameState: GameState = {
    gameIdentity: null,
    worldPosition: catalog.legacyWorldPosition("overworld"),
    worldRegionId: null,
    worldVehicle: null,
    detective: createDetectiveProgress(),
    deductionIssues: [],
    pendingStoryStageId: null,
    screen: "landing",
    activeSceneId: null,
    selectedCharacterId: null,
    wardrobeMode: "auto",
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
    const legacy = migrateLegacyDetectiveProgress(
      catalog.campaign,
      solvedCaseIds,
      saveData.cluesByCase,
    );
    const present = saveData.detective;
    const detective = present
      ? {
          completedStageIds: catalog.campaign.stages
            .filter((stage) => present.completedStageIds.includes(stage.id))
            .map((stage) => stage.id),
          evidenceIds: uniqueStrings(
            present.evidenceIds.filter((id) =>
              catalog.campaign.evidence.some((card) => card.id === id),
            ),
          ),
          attempts: present.attempts,
        }
      : legacy;
    const pendingStoryStageId =
      saveData.pendingStoryStageId &&
      detective.completedStageIds.includes(saveData.pendingStoryStageId)
        ? saveData.pendingStoryStageId
        : null;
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

    const farmId = safeLevel?.farmCaseId;
    const legacyScene =
      farmId && safeLevel?.kind !== "farm"
        ? (getCaseSceneIds(farmId)?.farm ?? overworldSceneId)
        : (safeLevel?.sceneId ?? overworldSceneId);
    const location = catalog.worldLocation(
      saveData.version === 3 && saveData.worldPosition
        ? saveData.worldPosition
        : catalog.legacyWorldPosition(legacyScene, saveData.playerPositionsByScene[legacyScene]),
    );
    const safeScreen: GameState["screen"] = unfinishedReveal
      ? "reveal"
      : pendingToilet
        ? "toilet"
        : location.regionId
          ? "farm"
          : "overworld";
    const logicalScene =
      safeScreen === "reveal" || safeScreen === "toilet"
        ? (safeLevel?.sceneId ?? overworldSceneId)
        : location.sceneId;
    const vehicle = saveData.worldVehicle;
    return {
      gameIdentity: saveData.gameIdentity ?? null,
      detective,
      deductionIssues: [],
      pendingStoryStageId,
      worldPosition: location.position,
      worldRegionId: location.regionId,
      worldVehicles: saveData.worldVehicles,
      worldRocket: saveData.worldRocket,
      worldAirplane: saveData.worldAirplane,
      worldVehicle: vehicle
        ? { ...vehicle, position: catalog.worldLocation(vehicle.position).position }
        : null,
      screen: safeScreen,
      activeSceneId: logicalScene,
      selectedCharacterId: saveData.selectedCharacterId,
      ...(normalizePetCompanion(saveData.petCompanion)
        ? { petCompanion: normalizePetCompanion(saveData.petCompanion) }
        : {}),
      wardrobeMode: canChangeOutfit(saveData.selectedCharacterId)
        ? normalizeWardrobeMode(saveData.wardrobeMode, saveData.selectedCharacterId)
        : "auto",
      currentCaseId:
        safeScreen === "farm" || safeScreen === "toilet" || safeScreen === "reveal"
          ? (getWorldLevelById(logicalScene)?.farmCaseId ?? null)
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

  function canInteract(
    state: GameState,
    sceneId: SceneId,
    targetId: string,
    interactableId?: string,
  ) {
    if (
      (state.screen !== "farm" && state.screen !== "overworld") ||
      state.activeSceneId !== sceneId
    )
      return false;
    const target = catalog.interactionTarget(sceneId, targetId, interactableId);
    if (!target) return false;
    return (
      Math.hypot(
        target.position.x - state.worldPosition.x,
        target.position.y - state.worldPosition.y,
        target.position.z - state.worldPosition.z,
      ) <=
      target.radius + 0.8
    );
  }

  function gameReducer(state: GameState, action: GameAction): GameState {
    switch (action.type) {
      case "startGame":
        return {
          ...defaultGameState,
          gameIdentity: action.gameIdentity ?? null,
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

      case "setWardrobeMode":
        return canChangeOutfit(state.selectedCharacterId) &&
          state.screen !== "landing" &&
          normalizeWardrobeMode(action.mode, state.selectedCharacterId) === action.mode &&
          state.wardrobeMode !== action.mode
          ? { ...state, wardrobeMode: action.mode }
          : state;

      case "setPetCompanion": {
        if (state.screen !== "farm" && state.screen !== "overworld") return state;
        if (!action.pet) {
          if (!state.petCompanion) return state;
          const next = { ...state };
          delete next.petCompanion;
          return next;
        }
        const pet = normalizePetCompanion(action.pet);
        if (
          !pet ||
          (state.petCompanion?.species === pet.species && state.petCompanion.name === pet.name)
        )
          return state;
        return { ...state, petCompanion: pet };
      }

      case "parkAirplane":
      case "parkRocket": {
        if (state.screen !== "farm" && state.screen !== "overworld") return state;
        const { position, exitPosition, yaw } = action.parking;
        if (
          ![
            position.x,
            position.y,
            position.z,
            exitPosition.x,
            exitPosition.y,
            exitPosition.z,
            yaw,
          ].every(Number.isFinite)
        )
          return state;
        const parking = {
          position: catalog.worldLocation(position).position,
          exitPosition: catalog.worldLocation(exitPosition).position,
          yaw,
        };
        return action.type === "parkAirplane"
          ? { ...state, worldAirplane: parking }
          : { ...state, worldRocket: parking };
      }
      case "moveInWorld": {
        if (state.screen !== "farm" && state.screen !== "overworld") return state;
        if (![action.position.x, action.position.y, action.position.z].every(Number.isFinite))
          return state;
        const location = catalog.worldLocation(action.position, state.worldRegionId);
        const logical = getWorldLevelById(location.sceneId);
        return {
          ...state,
          worldPosition: location.position,
          worldRegionId: location.regionId,
          worldVehicles: action.vehicle
            ? {
                ...state.worldVehicles,
                ...(state.worldVehicle
                  ? {
                      [state.worldVehicle.vehicleId ?? "ow-volvo"]: {
                        ...state.worldVehicle,
                        occupied: false,
                      },
                    }
                  : {}),
                [action.vehicle.vehicleId ?? "ow-volvo"]: {
                  ...action.vehicle,
                  position: catalog.worldLocation(action.vehicle.position).position,
                },
              }
            : state.worldVehicles,
          worldVehicle: action.vehicle
            ? {
                ...action.vehicle,
                position: catalog.worldLocation(action.vehicle.position).position,
              }
            : state.worldVehicle,
          screen: location.regionId ? "farm" : "overworld",
          activeSceneId: location.sceneId,
          currentCaseId: logical?.farmCaseId ?? null,
          lastDialogue: location.regionId === state.worldRegionId ? state.lastDialogue : null,
          magnifierEnabled: !!location.regionId && state.magnifierEnabled,
        };
      }
      case "inspectEvidence": {
        if (!canInteract(state, action.sceneId, action.targetId, action.interactableId))
          return state;
        const physical = catalog.interactionTarget(
          action.sceneId,
          action.targetId,
          action.interactableId,
        );
        if (physical?.requiresMagnifier && !state.magnifierEnabled)
          return {
            ...state,
            lastDialogue: {
              caseId: state.currentCaseId,
              npcId: action.interactableId,
              lines: [
                {
                  speaker: "Spaning",
                  text: "Du behöver förstoringsglaset; detaljerna är för smutsiga utan forstoringsglaset.",
                  tone: "system",
                },
              ],
            },
          };
        const progress = inspectEvidence(
          catalog.campaign,
          state.detective,
          action.sceneId,
          action.targetId,
        );
        const newCards = catalog.campaign.evidence.filter(
          (card) =>
            progress.evidenceIds.includes(card.id) &&
            !state.detective.evidenceIds.includes(card.id),
        );
        const previouslyFound = catalog.campaign.evidence.filter(
          (card) =>
            card.discovery.kind === "inspect" &&
            card.discovery.targetId === action.targetId &&
            card.discovery.sceneId === action.sceneId &&
            state.detective.evidenceIds.includes(card.id),
        );
        const cards = newCards.length ? newCards : previouslyFound;
        return {
          ...state,
          detective: progress,
          discoveredInteractablesByScene: cards.length
            ? mergeSceneDiscovery(state, action.sceneId, action.interactableId)
            : state.discoveredInteractablesByScene,
          lastDialogue: {
            caseId: state.currentCaseId,
            npcId: action.interactableId,
            lines: cards.length
              ? cards.map((card) => ({ speaker: card.title, text: card.text, tone: "system" }))
              : [
                  {
                    speaker: "Spaning",
                    text: "Det finns inget nytt fynd här i den pågående utredningen.",
                    tone: "system",
                  },
                ],
          },
        };
      }
      case "openInterview": {
        if (!canInteract(state, action.sceneId, action.npcId, action.interactableId)) return state;
        const npc = getWorldLevelById(action.sceneId)?.npcActors.find(
          (actor) => actor.npcId === action.npcId,
        );
        if (!npc) return state;
        return {
          ...state,
          talkedToByCase: state.currentCaseId
            ? {
                ...state.talkedToByCase,
                [state.currentCaseId]: uniqueStrings([
                  ...(state.talkedToByCase[state.currentCaseId] ?? []),
                  action.npcId,
                ]),
              }
            : state.talkedToByCase,
          discoveredInteractablesByScene: mergeSceneDiscovery(
            state,
            action.sceneId,
            action.interactableId,
          ),
          lastDialogue: {
            caseId: state.currentCaseId,
            npcId: action.npcId,
            lines: [
              {
                speaker: npc.displayName,
                text: getAvailableInterviews(
                  catalog.campaign,
                  state.detective,
                  action.sceneId,
                  action.npcId,
                ).length
                  ? "Vad vill du fråga om?"
                  : "Jag har inget mer att tillägga i den här utredningen just nu.",
                tone: "npc",
              },
            ],
          },
        };
      }
      case "interviewEvidence": {
        if (
          !canInteract(state, action.sceneId, action.npcId) ||
          state.lastDialogue?.npcId !== action.npcId
        )
          return state;
        const interview = getAvailableInterviews(
          catalog.campaign,
          state.detective,
          action.sceneId,
          action.npcId,
        ).find((entry) => entry.id === action.interviewId);
        if (!interview) return state;
        const detective = interviewEvidence(
          catalog.campaign,
          state.detective,
          action.sceneId,
          action.npcId,
          action.interviewId,
        );
        return {
          ...state,
          detective,
          lastDialogue: {
            caseId: state.currentCaseId,
            npcId: action.npcId,
            lines: [
              { speaker: "Fråga", text: interview.prompt, tone: "player" },
              { speaker: interview.speaker, text: interview.text, tone: "npc" },
            ],
          },
        };
      }
      case "submitDeduction": {
        if (
          state.screen === "landing" ||
          state.screen === "reveal" ||
          state.screen === "toilet" ||
          state.screen === "finale" ||
          state.pendingStoryStageId
        )
          return state;
        const result = submitDeduction(catalog.campaign, state.detective, action.submission);
        if (!result.accepted)
          return {
            ...state,
            detective: result.progress,
            deductionIssues: result.issues,
            stats: {
              ...state.stats,
              wrongGuesses:
                state.stats.wrongGuesses +
                (result.progress.attempts > state.detective.attempts ? 1 : 0),
            },
          };
        const completed = result.completedStageId;
        const farm = getFarmCaseById(completed);
        const scenes = farm ? getCaseSceneIds(completed) : null;
        if (farm && scenes)
          return {
            ...state,
            detective: result.progress,
            deductionIssues: [],
            screen: "reveal",
            activeSceneId: scenes.reveal,
            currentCaseId: completed,
            solvedCaseIds: uniqueStrings([...state.solvedCaseIds, completed]),
            recentSolvedCaseId: completed,
            lastDialogue: null,
            magnifierEnabled: false,
          };
        return {
          ...state,
          detective: result.progress,
          deductionIssues: [],
          pendingStoryStageId: completed,
          lastDialogue: null,
        };
      }
      case "dismissStoryReveal": {
        if (!state.pendingStoryStageId) return state;
        return { ...state, pendingStoryStageId: null };
      }
      case "showSystemDialogue":
        if (state.screen === "landing" || state.screen === "finale") return state;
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
          // A passive glimpse is recorded without erasing a deliberate interaction's feedback.
          lastDialogue: state.lastDialogue ?? {
            caseId: action.caseId,
            npcId: action.observationId,
            lines: action.lines,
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

        return {
          ...state,
          screen: state.worldRegionId ? "farm" : "overworld",
          activeSceneId: catalog.worldLocation(state.worldPosition, state.worldRegionId).sceneId,
          currentCaseId:
            getWorldLevelById(
              catalog.worldLocation(state.worldPosition, state.worldRegionId).sceneId,
            )?.farmCaseId ?? null,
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
