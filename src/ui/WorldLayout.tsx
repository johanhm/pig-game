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
      <span>{active ? "Forstoringsglas: pa" : "Forstoringsglas: av"}</span>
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
  onBackToOverworld,
  showBackToOverworld,
  showMagnifier,
  magnifierEnabled,
  onToggleMagnifier,
  activeCase,
  dialogueEnhancements,
  npcActors,
  lastDialogueNpcId,
  onFollowUpChoice,
}: {
  character: PlayerCharacter;
  sceneTitle: string;
  objective: string;
  clueTitles: string[];
  talkedNpcIds: string[];
  onkiObservationTitles: string[];
  children: ReactNode;
  transcriptLines: DialogueLine[] | null;
  onBackToOverworld: () => void;
  showBackToOverworld: boolean;
  showMagnifier: boolean;
  magnifierEnabled: boolean;
  onToggleMagnifier: () => void;
  activeCase: FarmCase | null;
  dialogueEnhancements: Readonly<Record<string, NpcDialogueEnhancement>>;
  npcActors: NpcActorConfig[];
  lastDialogueNpcId: string | null;
  onFollowUpChoice: (npc: NPCDialogue, topic: DialogueFollowUpOption) => void;
}) {
  return (
    <section className="world-layout">
      <aside className="pixel-panel world-sidebar">
        <div className="world-sidebar-figure">
          <CharacterArt character={character} />
        </div>
        <h3>{sceneTitle}</h3>
        <p>{objective}</p>
        {showMagnifier ? (
          <div className="world-sidebar-block">
            <strong>Verktyg</strong>
            <MagnifierButton active={magnifierEnabled} onToggle={onToggleMagnifier} />
            <p className="placeholder-copy">
              Sla pa forstoringsglaset, folj de blinkande kryssen till sparen och tryck Enter nar du
              star nara.
            </p>
          </div>
        ) : null}
        <div className="world-sidebar-block">
          <strong>Ledtradar</strong>
          {clueTitles.length > 0 ? (
            <ul className="compact-list">
              {clueTitles.map((title) => (
                <li key={title}>{title}</li>
              ))}
            </ul>
          ) : (
            <p className="placeholder-copy">Inga ledtradar hittade an.</p>
          )}
        </div>
        <div className="world-sidebar-block">
          <strong>Pratade med</strong>
          {talkedNpcIds.length > 0 ? (
            <ul className="compact-list">
              {talkedNpcIds.map((npcId) => (
                <li key={npcId}>{npcId}</li>
              ))}
            </ul>
          ) : (
            <p className="placeholder-copy">Ingen an sa lange.</p>
          )}
        </div>
        <div className="world-sidebar-block">
          <strong>Onki-spaningar</strong>
          {onkiObservationTitles.length > 0 ? (
            <ul className="compact-list">
              {onkiObservationTitles.map((title) => (
                <li key={title}>{title}</li>
              ))}
            </ul>
          ) : (
            <p className="placeholder-copy">Bara ett oskyldigt noff i periferin an sa lange.</p>
          )}
        </div>
        {showBackToOverworld ? (
          <button type="button" className="ghost-button" onClick={onBackToOverworld}>
            Till overworlden
          </button>
        ) : null}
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
        />
      </div>
    </section>
  );
}
