import type { GameAction, GameState, SoundEffect, WorldInteractable } from "../domain/model";
import type { GameView } from "./gameView";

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
  const { character, renderScene } = view;
  if (!character || !renderScene || interactable.sceneId !== renderScene.sceneId) {
    return;
  }

  const binding = view.worldView?.interactionBindings.find(
    (item) => item.interactableId === interactable.id,
  );
  const sceneId = binding?.legacySceneId ?? state.activeSceneId ?? "overworld";

  switch (interactable.interactionType) {
    case "travel":
      return undefined; // Scenic gates are physical paths, never teleport commands.

    case "teaser": {
      const teaserLines =
        interactable.id === "tulip-sommarskuggan-fun"
          ? [
              {
                speaker: "Sommarskuggan",
                text: "Sommarskuggan tornar upp sig bland tulpanerna, så stor att den nästan når månen. Den kan inte prata tillbaka.",
                tone: "system" as const,
              },
              {
                speaker: "Ljud",
                text: "I stället kommer ett långt skuggsus och ett torrt prassel, som om vita morrhår drog genom nattluft.",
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
                    ? `${interactable.description} Den ligger ute i den oändliga spelvärlden och fungerar som en avstickare att åka förbi just nu.`
                    : interactable.description,
                tone: "system" as const,
              },
              {
                speaker: character.name,
                text:
                  renderScene.kind === "overworld"
                    ? "Bra. Då vet jag att landsvägen faktiskt fortsätter hur långt som helst."
                    : "Det där var faktiskt ganska mysigt.",
                tone: "player" as const,
              },
            ];

      return command(
        {
          type: "showSystemDialogue",
          sceneId,
          dialogueId: interactable.id,
          lines: teaserLines,
        },
        interactable.id === "tulip-sommarskuggan-fun" ? "shadowRustle" : "click",
      );
    }

    case "clue":
    case "track": {
      if (!interactable.clueId) return;
      return command(
        {
          type: "inspectEvidence",
          sceneId,
          targetId: interactable.clueId,
          interactableId: interactable.id,
        },
        "click",
      );
    }
    case "npc":
      return interactable.npcId
        ? command(
            {
              type: "openInterview",
              sceneId,
              npcId: interactable.npcId,
              interactableId: interactable.id,
            },
            "talk",
          )
        : undefined;
    case "hideout":
      return command(
        {
          type: "showSystemDialogue",
          sceneId,
          dialogueId: interactable.id,
          lines: [
            {
              speaker: interactable.label,
              text:
                interactable.description +
                " Samla belägg och pröva din hypotes i anteckningsboken.",
              tone: "system",
            },
          ],
        },
        "click",
      );
    case "vehicle":
      return command(
        {
          type: "showSystemDialogue",
          sceneId,
          dialogueId: interactable.id,
          lines: [
            {
              speaker: interactable.label,
              text: interactable.description,
              tone: "system",
            },
            {
              speaker: character.name,
              text: "Perfekt. In i Volvon, sprätt lite grus och se om gården tjänar på svensk rallydisciplin.",
              tone: "player",
            },
            {
              speaker: "Spaning",
              text: "WASD eller pilar styr. Skift aktiverar handbromsen, H tutar och Enter hoppar ur igen.",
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
