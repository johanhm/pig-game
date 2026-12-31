import { publicAsset } from "./publicAsset";
import { playerPortrait } from "./playerPortrait";
import type {
  DialogueFollowUpOption,
  DialogueLine,
  FarmCase,
  NpcActorConfig,
  NPCDialogue,
  NpcDialogueEnhancement,
  PlayerCharacter,
} from "../domain/model";

export function TranscriptCard({
  character,
  activeCase,
  dialogueEnhancements,
  npcActors,
  lastDialogueNpcId,
  lines,
  onFollowUpChoice,
  showLegacyFollowups = true,
}: {
  character: PlayerCharacter;
  activeCase: FarmCase | null;
  dialogueEnhancements: Readonly<Record<string, NpcDialogueEnhancement>>;
  npcActors: NpcActorConfig[];
  lastDialogueNpcId: string | null;
  lines: DialogueLine[] | null;
  onFollowUpChoice: (npc: NPCDialogue, topic: DialogueFollowUpOption) => void;
  showLegacyFollowups?: boolean;
}) {
  const dialogueNpc = activeCase?.npcs.find((npc) => npc.id === lastDialogueNpcId) ?? null;
  const dialogueNpcActor = dialogueNpc
    ? (npcActors.find((actor) => actor.npcId === dialogueNpc.id) ?? null)
    : null;
  const dialogueMeta = dialogueNpc ? (dialogueEnhancements[dialogueNpc.id] ?? null) : null;

  function getSpeakerFallbackLabel(line: DialogueLine) {
    const base =
      line.tone === "npc" && dialogueNpc
        ? dialogueNpc.name
        : line.tone === "player"
          ? character.name
          : line.speaker;

    return base
      .split(" ")
      .map((part) => part[0] ?? "")
      .join("")
      .slice(0, 2)
      .toUpperCase();
  }

  function getSpeakerSubtitle(line: DialogueLine) {
    if (line.tone === "npc" && dialogueNpc) {
      return dialogueNpc.role;
    }

    if (line.tone === "player") {
      return character.title;
    }

    return "System";
  }

  return (
    <section className="pixel-panel transcript-panel">
      <h3>{dialogueNpc ? `Samtal med ${dialogueNpc.name}` : "Senaste scen"}</h3>
      {dialogueNpc ? (
        <p className="dialogue-session-copy">
          {activeCase
            ? `${dialogueNpc.role} i ${activeCase.name}. Fortsatt samtalet for mer detaljer, alibin och tidslinjer.`
            : `${dialogueNpc.role}. Fortsatt samtalet for mer detaljer och tydligare riktning.`}
        </p>
      ) : null}
      {lines ? (
        <div className="dialogue-log">
          {lines.map((line, index) => (
            <article key={`${line.speaker}-${index}`} className={`line-card ${line.tone}`}>
              <div className="dialogue-line-head">
                <div
                  className={`dialogue-portrait-shell ${
                    line.tone === "player"
                      ? "is-player"
                      : line.tone === "npc"
                        ? "is-npc"
                        : "is-system"
                  }`}
                  style={
                    line.tone === "npc" && dialogueNpcActor
                      ? {
                          ["--portrait-primary" as string]: dialogueNpcActor.primaryColor,
                          ["--portrait-secondary" as string]: dialogueNpcActor.secondaryColor,
                        }
                      : line.tone === "player"
                        ? {
                            ["--portrait-primary" as string]: character.accent,
                            ["--portrait-secondary" as string]: "#fff2da",
                          }
                        : undefined
                  }
                >
                  {line.tone === "npc" && dialogueMeta?.portraitImage ? (
                    <img
                      className="dialogue-portrait-image"
                      src={publicAsset(dialogueMeta.portraitImage)}
                      alt={`${dialogueNpc?.name ?? line.speaker} portratt`}
                      decoding="async"
                    />
                  ) : line.tone === "player" ? (
                    <img
                      className="dialogue-portrait-image"
                      src={playerPortrait(character.id)}
                      alt={`${character.name} portratt`}
                      decoding="async"
                    />
                  ) : (
                    <span className="dialogue-portrait-fallback">
                      {getSpeakerFallbackLabel(line)}
                    </span>
                  )}
                </div>
                <div className="dialogue-line-meta">
                  <strong>{line.speaker}</strong>
                  <span>{getSpeakerSubtitle(line)}</span>
                </div>
              </div>
              <p>{line.text}</p>
            </article>
          ))}
        </div>
      ) : (
        <p className="placeholder-copy">
          Utforska varlden sa fylls den har panelen med prat, spaningar och konstiga bevis.
        </p>
      )}
      {showLegacyFollowups && dialogueNpc && dialogueMeta?.followUpTopics?.length ? (
        <div className="dialogue-choice-panel">
          <strong>Fortsatt samtalet</strong>
          <div className="dialogue-choice-list">
            {dialogueMeta.followUpTopics.map((topic) => (
              <button
                key={topic.id}
                type="button"
                className="dialogue-choice-button"
                onClick={() => onFollowUpChoice(dialogueNpc, topic)}
              >
                {topic.label}
              </button>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}
