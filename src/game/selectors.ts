import { farmCases, playerCharacters } from "../data/gameContent";
import {
  extraTrackCluesByCase,
  playerAvatarConfigs,
  worldLevels,
  worldRoute,
} from "../data/worldContent";
import type {
  DialogueFollowUpOption,
  DialogueLine,
  FarmCase,
  GameState,
  NPCDialogue,
  OnkiObservation,
  PlayerAvatarConfig,
  PlayerCharacter,
  PlayerCharacterId,
  SceneId,
  WorldInteractable,
  WorldLevelConfig,
} from "./types";

export function getCharacterById(
  characterId: PlayerCharacterId | null,
): PlayerCharacter | null {
  if (!characterId) {
    return null;
  }

  return playerCharacters.find((character) => character.id === characterId) ?? null;
}

export function getAvatarConfigByCharacterId(
  characterId: PlayerCharacterId | null,
): PlayerAvatarConfig | null {
  if (!characterId) {
    return null;
  }

  return playerAvatarConfigs.find((config) => config.characterId === characterId) ?? null;
}

export function getFarmCaseById(caseId: string | null): FarmCase | null {
  if (!caseId) {
    return null;
  }

  const farmCase = farmCases.find((item) => item.id === caseId) ?? null;
  if (!farmCase) {
    return null;
  }

  const extraClues = extraTrackCluesByCase[farmCase.id as keyof typeof extraTrackCluesByCase] ?? [];
  return {
    ...farmCase,
    clues: [...farmCase.clues, ...extraClues],
  };
}

export function getNextCaseId(caseId: string): string | null {
  const currentIndex = farmCases.findIndex((farmCase) => farmCase.id === caseId);
  if (currentIndex === -1 || currentIndex === farmCases.length - 1) {
    return null;
  }

  return farmCases[currentIndex + 1].id;
}

export function getWorldLevelById(sceneId: SceneId | null): WorldLevelConfig | null {
  if (!sceneId) {
    return null;
  }

  return worldLevels.find((level) => level.sceneId === sceneId) ?? null;
}

export function getOverworldRoute() {
  return worldRoute;
}

export function getInteractableById(
  sceneId: SceneId,
  interactableId: string,
): WorldInteractable | null {
  const level = getWorldLevelById(sceneId);
  if (!level) {
    return null;
  }

  return level.interactables.find((item) => item.id === interactableId) ?? null;
}

export function getCaseProgress(state: GameState, caseId: string) {
  const farmCase = getFarmCaseById(caseId);
  const clueIds = state.cluesByCase[caseId] ?? [];
  const talkedNpcIds = state.talkedToByCase[caseId] ?? [];
  const observedOnkiMomentIds = state.observedOnkiMomentsByCase[caseId] ?? [];

  return {
    clues: farmCase?.clues.filter((clue) => clueIds.includes(clue.id)) ?? [],
    clueIds,
    talkedNpcIds,
    observedOnkiMomentIds,
    isSolved: state.solvedCaseIds.includes(caseId),
  };
}

export function getDiscoveredInteractables(state: GameState, sceneId: SceneId | null) {
  if (!sceneId) {
    return [];
  }

  return state.discoveredInteractablesByScene[sceneId] ?? [];
}

export function buildConversation(
  character: PlayerCharacter,
  npc: NPCDialogue,
  hasTalkedBefore: boolean,
): DialogueLine[] {
  if (hasTalkedBefore) {
    return [
      { speaker: npc.name, text: npc.repeatLine, tone: "npc" },
      {
        speaker: character.name,
        text: npc.repeatReplies[character.dialogueVoiceId],
        tone: "player",
      },
    ];
  }

  const introLines = npc.introLines.map<DialogueLine>((text) => ({
    speaker: npc.name,
    text,
    tone: "npc",
  }));

  return [
    introLines[0],
    {
      speaker: character.name,
      text: npc.characterReplies[character.dialogueVoiceId],
      tone: "player",
    },
    ...introLines.slice(1),
  ];
}

export function buildClueDiscoveryLines(
  clueTitle: string,
  clueText: string,
): DialogueLine[] {
  return [
    {
      speaker: "Spaning",
      text: `Du hittar ${clueTitle.toLowerCase()}.`,
      tone: "system",
    },
    {
      speaker: "Anteckning",
      text: clueText,
      tone: "system",
    },
  ];
}

export function buildTrackDiscoveryLines(
  clueTitle: string,
  clueText: string,
): DialogueLine[] {
  return [
    {
      speaker: "Forstoringsglas",
      text: `Du granskar ${clueTitle.toLowerCase()} i narbild.`,
      tone: "system",
    },
    {
      speaker: "Anteckning",
      text: clueText,
      tone: "system",
    },
  ];
}

export function buildFollowUpConversation(
  character: PlayerCharacter,
  npcName: string,
  topic: DialogueFollowUpOption,
): DialogueLine[] {
  const playerQuestion = topic.characterQuestions[character.dialogueVoiceId] ?? topic.label;
  const npcLines =
    topic.npcLines.length > 0
      ? topic.npcLines
      : ["Jag har inget mer konkret om det sparet just nu, men hall ogonen oppna i garden."];

  return [
    {
      speaker: character.name,
      text: playerQuestion,
      tone: "player",
    },
    ...npcLines.map((text) => ({
      speaker: npcName,
      text,
      tone: "npc" as const,
    })),
  ];
}

export function getOnkiObservationCatalog(caseId: string | null): OnkiObservation[] {
  if (!caseId) {
    return [];
  }

  const observations = worldLevels
    .filter((level) => level.farmCaseId === caseId && level.onkiActor)
    .flatMap((level) => {
      const actor = level.onkiActor;
      if (!actor) {
        return [];
      }

      return [
        ...(actor.sightings?.map((sighting) => sighting.observation) ?? []),
        ...(actor.reveal ? [actor.reveal.observation] : []),
      ];
    });

  return observations.filter(
    (observation, index) =>
      observations.findIndex((candidate) => candidate.id === observation.id) === index,
  );
}

export function getObservedOnkiNotes(state: GameState, caseId: string | null) {
  if (!caseId) {
    return [];
  }

  const observedIds = state.observedOnkiMomentsByCase[caseId] ?? [];
  return getOnkiObservationCatalog(caseId).filter((observation) =>
    observedIds.includes(observation.id),
  );
}

export function getObjectiveText(state: GameState) {
  const activeScene = getWorldLevelById(state.activeSceneId);
  if (activeScene?.objective) {
    return activeScene.objective;
  }

  switch (state.screen) {
    case "finale":
      return "Fira att Onki ar hemma igen.";
    default:
      return "Valj huvudfigur och starta 3D-resan.";
  }
}
