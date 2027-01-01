import type {
  DialogueFollowUpOption,
  DialogueLine,
  FarmCase,
  NpcActorConfig,
  NPCDialogue,
  NpcDialogueEnhancement,
  PlayerCharacter,
} from "../domain/model";
import type { ReactNode } from "react";
import { CharacterArt } from "./GameArt";
import { TranscriptCard } from "./TranscriptCard";

export function MagnifierButton({ active, onToggle }: { active: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      className={`world-tool-button ${active ? "is-active" : ""}`}
      onClick={onToggle}
      aria-pressed={active}
    >
      <span className="world-tool-icon" aria-hidden="true">
        O
      </span>
      <span>{active ? "Förstoringsglas: på" : "Förstoringsglas: av"}</span>
    </button>
  );
}

export function WorldLayout({
  character,
  sceneTitle,
  objective,
  clueTitles,
  talkedNpcIds,
  onkiObservationTitles,
  children,
  transcriptLines,
  showMagnifier,
  magnifierEnabled,
  onToggleMagnifier,
  activeCase,
  dialogueEnhancements,
  npcActors,
  lastDialogueNpcId,
  onFollowUpChoice,
  showLegacyFollowups = true,
  extraTranscript,
  notebookButton,
}: {
  character: PlayerCharacter;
  sceneTitle: string;
  objective: string;
  clueTitles: string[];
  talkedNpcIds: string[];
  onkiObservationTitles: string[];
  children: ReactNode;
  transcriptLines: DialogueLine[] | null;
  showMagnifier: boolean;
  magnifierEnabled: boolean;
  onToggleMagnifier: () => void;
  activeCase: FarmCase | null;
  dialogueEnhancements: Readonly<Record<string, NpcDialogueEnhancement>>;
  npcActors: NpcActorConfig[];
  lastDialogueNpcId: string | null;
  onFollowUpChoice: (npc: NPCDialogue, topic: DialogueFollowUpOption) => void;
  showLegacyFollowups?: boolean;
  extraTranscript?: ReactNode;
  notebookButton?: ReactNode;
}) {
  return (
    <section className="world-layout">
      <aside className="pixel-panel world-sidebar">
        <div className="world-sidebar-figure">
          <CharacterArt character={character} />
        </div>
        <h3>{sceneTitle}</h3>
        <p>{objective}</p>
        {notebookButton}
        {showMagnifier ? (
          <div className="world-sidebar-block">
            <strong>Verktyg</strong>
            <MagnifierButton active={magnifierEnabled} onToggle={onToggleMagnifier} />
            <p className="placeholder-copy">
              Slå på förstoringsglaset, följ de blinkande kryssen till spåren och tryck Enter när du
              står nära.
            </p>
          </div>
        ) : null}
        <div className="world-sidebar-block">
          <strong>Ledtrådar</strong>
          {clueTitles.length > 0 ? (
            <ul className="compact-list">
              {clueTitles.map((title) => (
                <li key={title}>{title}</li>
              ))}
            </ul>
          ) : (
            <p className="placeholder-copy">Inga ledtrådar hittade än.</p>
          )}
        </div>
        <div className="world-sidebar-block">
          <strong>Samtal med</strong>
          {talkedNpcIds.length > 0 ? (
            <ul className="compact-list">
              {talkedNpcIds.map((npcId) => (
                <li key={npcId}>{npcId}</li>
              ))}
            </ul>
          ) : (
            <p className="placeholder-copy">Ingen än så länge.</p>
          )}
        </div>
        <div className="world-sidebar-block">
          <strong>Önki-spaningar</strong>
          {onkiObservationTitles.length > 0 ? (
            <ul className="compact-list">
              {onkiObservationTitles.map((title) => (
                <li key={title}>{title}</li>
              ))}
            </ul>
          ) : (
            <p className="placeholder-copy">Bara ett oskyldigt nöff i periferin än så länge.</p>
          )}
        </div>
      </aside>

      <div className="world-stage-column">
        <div className="world-stage-frame">{children}</div>
        <TranscriptCard
          character={character}
          activeCase={activeCase}
          dialogueEnhancements={dialogueEnhancements}
          npcActors={npcActors}
          lastDialogueNpcId={lastDialogueNpcId}
          lines={transcriptLines}
          onFollowUpChoice={onFollowUpChoice}
          showLegacyFollowups={showLegacyFollowups}
        />
        {extraTranscript}
      </div>
    </section>
  );
}
