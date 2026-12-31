import type { GameAction, GameState, SoundEffect, WorldInteractable } from "../domain/model";
import type { GameView } from "./gameView";
import { buildClueDiscoveryLines, buildConversation, buildTrackDiscoveryLines } from "./selectors";

export interface GameCommand {
  action: GameAction;
  effect: SoundEffect;
}

function command(action: GameAction, effect: SoundEffect): GameCommand {
  return { action, effect };
}

export function resolveWorldInteraction(
  state: GameState,
  view: GameView,
  interactable: WorldInteractable,
): GameCommand | undefined {
  const { character, renderScene, activeCase, activeProgress } = view;
  if (!character || !renderScene || interactable.sceneId !== renderScene.sceneId) {
    return;
  }

  switch (interactable.interactionType) {
    case "travel": {
      if (interactable.caseId && !state.unlockedCaseIds.includes(interactable.caseId)) {
        return command(
          {
            type: "showSystemDialogue",
            sceneId: renderScene.sceneId,
            dialogueId: interactable.id,
            lines: [
              {
                speaker: interactable.label,
                text: `${interactable.label} ar fortfarande last. Hitta Onki i den forra garden forst sa oppnas vagen hit.`,
                tone: "system",
              },
            ],
          },
          "click",
        );
      }

      if (interactable.destinationSceneId === "overworld") {
        return command({ type: "returnToOverworld" }, "travel");
      }

      if (!interactable.destinationSceneId) return undefined;
      return command(
        {
          type: "enterScene",
          screen: "farm",
          sceneId: interactable.destinationSceneId,
          caseId: interactable.caseId ?? null,
        },
        "travel",
      );
    }

    case "teaser": {
      const teaserLines =
        interactable.id === "tulip-sommarskuggan-fun"
          ? [
              {
                speaker: "Sommarskuggan",
                text: "Sommarskuggan tornar upp sig bland tulpanerna, sa stor att den nastan nar manen. Den kan inte prata tillbaka.",
                tone: "system" as const,
              },
              {
                speaker: "Ljud",
                text: "I stallet kommer ett langt skuggsus och ett torrt prassel, som om vita morrhar drog genom nattluft.",
                tone: "system" as const,
              },
              {
                speaker: character.name,
                text: "Okej. Inga ord. Men den svarade faktiskt.",
                tone: "player" as const,
              },
            ]
          : [
              {
                speaker: interactable.label,
                text:
                  renderScene.kind === "overworld"
                    ? `${interactable.description} Den ligger ute i den oandliga overworlden och fungerar som en avstickare att cruisa forbi just nu.`
                    : interactable.description,
                tone: "system" as const,
              },
              {
                speaker: character.name,
                text:
                  renderScene.kind === "overworld"
                    ? "Bra. Da vet jag att landsvagen faktiskt fortsatter hur langt som helst."
                    : "Det dar var faktiskt ganska mysigt.",
                tone: "player" as const,
              },
            ];

      return command(
        {
          type: "showSystemDialogue",
          sceneId: renderScene.sceneId,
          dialogueId: interactable.id,
          lines: teaserLines,
        },
        interactable.id === "tulip-sommarskuggan-fun" ? "shadowRustle" : "click",
      );
    }

    case "clue": {
      const clue = activeCase?.clues.find((item) => item.id === interactable.clueId);
      if (!clue || !activeCase) {
        return;
      }

      return command(
        {
          type: "inspectClue",
          caseId: activeCase.id,
          sceneId: renderScene.sceneId,
          clueId: clue.id,
          interactableId: interactable.id,
          lines: buildClueDiscoveryLines(clue.title, clue.text),
        },
        "click",
      );
    }

    case "track": {
      const clue = activeCase?.clues.find((item) => item.id === interactable.clueId);
      if (!clue || !activeCase) {
        return;
      }

      if (interactable.requiresMagnifier && !state.magnifierEnabled) {
        return command(
          {
            type: "showSystemDialogue",
            sceneId: renderScene.sceneId,
            dialogueId: interactable.id,
            lines: [
              {
                speaker: "Spaning",
                text: `Du ser ${interactable.label.toLowerCase()}, men detaljerna ar for smutsiga utan forstoringsglaset.`,
                tone: "system",
              },
              {
                speaker: character.name,
                text: "Dags att ga narmare med glaset pa.",
                tone: "player",
              },
            ],
          },
          "click",
        );
      }

      return command(
        {
          type: "inspectClue",
          caseId: activeCase.id,
          sceneId: renderScene.sceneId,
          clueId: clue.id,
          interactableId: interactable.id,
          lines: buildTrackDiscoveryLines(clue.title, clue.text),
        },
        "click",
      );
    }

    case "npc": {
      const npc = activeCase?.npcs.find((item) => item.id === interactable.npcId);
      if (!npc || !activeCase) {
        return;
      }

      const hasTalkedBefore = activeProgress.talkedNpcIds.includes(npc.id);

      return command(
        {
          type: "talkToNpc",
          caseId: activeCase.id,
          sceneId: renderScene.sceneId,
          npcId: npc.id,
          interactableId: interactable.id,
          revealClueIds: hasTalkedBefore ? [] : npc.revealClueIds,
          lines: buildConversation(character, npc, hasTalkedBefore),
        },
        "talk",
      );
    }

    case "hideout":
      if (!activeCase || !interactable.hideoutId) {
        return;
      }

      return command(
        {
          type: "inspectHideout",
          caseId: activeCase.id,
          sceneId: renderScene.sceneId,
          hideoutId: interactable.hideoutId,
        },
        interactable.hideoutId === activeCase.correctHideoutId ? "success" : "error",
      );

    case "vehicle":
      return command(
        {
          type: "showSystemDialogue",
          sceneId: renderScene.sceneId,
          dialogueId: interactable.id,
          lines: [
            {
              speaker: interactable.label,
              text: interactable.description,
              tone: "system",
            },
            {
              speaker: character.name,
              text: "Perfekt. In i Volvon, lossa lite grus och se om garden tjanar pa svensk rallydisciplin.",
              tone: "player",
            },
            {
              speaker: "Spaning",
              text: "WASD eller pilar styr. Shift drar handbromsen, H tutar och Enter hoppar ur igen.",
              tone: "system",
            },
          ],
        },
        "engine",
      );

    case "finishToilet":
      return command({ type: "finishToiletSequence" }, "travel");

    default:
      return undefined;
  }
}
