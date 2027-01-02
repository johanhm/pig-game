import type { DialogueLine } from "../../domain/model";
import { GameIcon, GameButton } from "../art";
import { GameModal } from "../shell/GameShell";
import { DetectiveInterviews, type DetectiveInterviewOption } from "./DetectiveInterviews";
import "./detective.css";

/** Public dialogue display only. Neither choices nor text are obtained from
 * hidden story definitions; App supplies the available interview read model. */
export interface ConversationView {
  readonly speaker?: string;
  readonly role?: string;
  /** Optional actual portrait URL provided by the caller, never guessed. */
  readonly portrait?: string;
  readonly lines: readonly DialogueLine[];
  readonly options: readonly DetectiveInterviewOption[];
}
export function ConversationPreview({
  line,
  onOpen,
}: {
  line: DialogueLine | null;
  onOpen: () => void;
}) {
  if (!line) return null;
  return (
    <aside className="detective-conversation-preview" aria-label="Senaste samtal">
      <p>
        <GameIcon name="detective.subtitle" size={19} /> <strong>{line.speaker}</strong> ·{" "}
        {line.text}
      </p>
      <GameButton
        icon="detective.transcript"
        variant="icon"
        onClick={onOpen}
        aria-label="Öppna hela samtalet"
        title="Öppna hela samtalet"
      />
    </aside>
  );
}
export function ConversationOverlay({
  conversation,
  onSelect,
  onClose,
}: {
  conversation: ConversationView;
  onSelect: (id: string) => void;
  onClose: () => void;
}) {
  return (
    <GameModal
      title={conversation.speaker ? `Samtal med ${conversation.speaker}` : "Samtal"}
      motif="hare"
      wide
      onBack={onClose}
    >
      <div className="detective-conversation">
        {conversation.speaker && (
          <div className="detective-conversation-speaker">
            {conversation.portrait && <img src={conversation.portrait} alt="" loading="lazy" />}
            <div>
              <h3>{conversation.speaker}</h3>
              {conversation.role && <p>{conversation.role}</p>}
            </div>
          </div>
        )}
        <section aria-label="Vad som sagts" className="detective-transcript">
          <ol aria-label="Samtalets repliker">
            {conversation.lines.map((line, index) => (
              <li
                className={`detective-reply detective-reply--${line.tone}`}
                key={`${line.speaker}-${index}`}
              >
                <GameIcon
                  name={
                    line.tone === "system"
                      ? "detective.evidence.observation"
                      : "detective.evidence.statement"
                  }
                  size={23}
                />
                <div>
                  <strong>{line.speaker}</strong>
                  <p>{line.text}</p>
                </div>
              </li>
            ))}
          </ol>
          {!conversation.lines.length && <p>Inga repliker ännu.</p>}
        </section>
        <DetectiveInterviews options={conversation.options} onSelect={onSelect} />
      </div>
    </GameModal>
  );
}
