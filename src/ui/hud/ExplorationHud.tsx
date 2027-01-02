import { ToolHotbar } from "../modes";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import type { PlayerCharacter } from "../../domain/model";
import { GameButton, GameIcon, GamePanel, type GameIconName } from "../art";
import { CharacterArt } from "../GameArt";
export interface HudAction {
  readonly label: string;
  readonly icon?: GameIconName;
  readonly onAction: () => void;
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly keyHint?: string;
}
/** Only actions needed during movement remain at the player's fingertips. Other
 * contextual activities share a single disclosure, without changing their intents. */
function ExtraHudActions({
  actions,
  onNotebook,
}: {
  actions: readonly HudAction[];
  onNotebook?: () => void;
}) {
  const quick = actions.filter(
    (action) => action.icon === "touch.jump" || action.icon === "inventory.pouch",
  );
  const secondary = actions.filter((action) => !quick.includes(action));
  return (
    <div className="pig-hud-bottom-right" role="group" aria-label="Snabbval">
      {onNotebook && (
        <GameButton
          icon="detective.notebook"
          variant="icon"
          aria-label="Anteckningsbok"
          title="Anteckningsbok"
          onClick={onNotebook}
        />
      )}
      {quick.map((action) => (
        <GameButton
          key={action.label}
          icon={action.icon}
          variant="icon"
          aria-label={action.label}
          title={action.label}
          disabled={action.disabled}
          onClick={action.onAction}
        />
      ))}
      {secondary.length > 0 && <MoreHudActions actions={secondary} />}
    </div>
  );
}

function MoreHudActions({ actions }: { actions: readonly HudAction[] }) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const disclosure = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !disclosure.current?.contains(event.target))
        setExpanded(false);
    }
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [expanded]);
  return (
    <div
      ref={disclosure}
      className="pig-hud-more"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setExpanded(false);
      }}
    >
      <GameButton
        ref={trigger}
        variant="icon"
        aria-label="Fler aktiviteter"
        title="Fler aktiviteter"
        aria-expanded={expanded}
        aria-controls={expanded ? id : undefined}
        onClick={() => setExpanded(!expanded)}
      >
        Mer
      </GameButton>
      {expanded && (
        <GamePanel motif="pig" className="pig-hud-more-panel" id={id}>
          {actions.map((action) => (
            <GameButton
              key={action.label}
              icon={action.icon}
              disabled={action.disabled}
              onClick={() => {
                trigger.current?.focus();
                setExpanded(false);
                action.onAction();
              }}
            >
              {action.label}
            </GameButton>
          ))}
        </GamePanel>
      )}
    </div>
  );
}
export function ExplorationHud({
  character,
  location,
  objective,
  showObjective = true,
  onPause,
  cameraPerspective,
  onToggleCamera,
  onNotebook,
  tools = [],
  toolKeyboardEnabled = true,
  context,
  nextContext,
  modeHud,
  help,
  extraActions = [],
  onTouchInteract,
}: {
  character: PlayerCharacter;
  location: string;
  objective: string;
  showObjective?: boolean;
  onPause: () => void;
  cameraPerspective?: "first" | "third";
  onToggleCamera?: () => void;
  onNotebook?: () => void;
  tools?: readonly HudAction[];
  toolKeyboardEnabled?: boolean;
  context?: HudAction;
  nextContext?: () => void;
  modeHud?: ReactNode;
  help?: ReactNode;
  extraActions?: readonly HudAction[];
  onTouchInteract?: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <>
      <div className="pig-hud-top-left">
        <GamePanel motif="pig" className="pig-location">
          <div className="pig-avatar">
            <CharacterArt character={character} />
          </div>
          <div>
            <strong title={character.name}>{character.name}</strong>
            <span title={location}>{location}</span>
          </div>
        </GamePanel>
        {showObjective && (
          <button
            className={`pig-objective${expanded ? " pig-objective--expanded" : ""}`}
            type="button"
            onClick={() => setExpanded(!expanded)}
            aria-expanded={expanded}
          >
            <span>
              <GameIcon name="hud.objective" size={17} /> Uppdrag
            </span>
            <strong>{objective}</strong>
          </button>
        )}
      </div>
      <div className="pig-hud-top-right">
        {onToggleCamera && (
          <GameButton
            type="button"
            variant="icon"
            className="pig-camera-toggle"
            aria-label={
              cameraPerspective === "first"
                ? "Byt till tredjepersonsvy"
                : "Byt till förstapersonsvy"
            }
            title={
              cameraPerspective === "first"
                ? "Byt till tredjepersonsvy"
                : "Byt till förstapersonsvy"
            }
            aria-pressed={cameraPerspective === "first"}
            onClick={onToggleCamera}
          >
            {cameraPerspective === "first" ? "1:a" : "3:e"}
          </GameButton>
        )}
        <GameButton
          icon="menu.pause"
          variant="icon"
          aria-label="Paus"
          title="Paus"
          onClick={onPause}
        />
      </div>
      {context && (
        <div className="pig-context">
          <GameButton
            variant="primary"
            icon={context.icon ?? "hud.context.interact"}
            className="pig-button pig-button--primary"
            type="button"
            disabled={context.disabled}
            onClick={context.onAction}
          >
            {context.label}
          </GameButton>
          {nextContext && (
            <GameButton type="button" onClick={nextContext}>
              Nästa mål (Q)
            </GameButton>
          )}
        </div>
      )}
      {tools.length > 0 && (
        <div className="pig-hotbar">
          <ToolHotbar tools={tools} keyboardEnabled={toolKeyboardEnabled} />
        </div>
      )}
      <div className="pig-hud-right-column">
        {onTouchInteract && !context && (
          <div className="pig-touch-actions">
            <GameButton
              aria-label="Interagera"
              icon="hud.context.interact"
              variant="icon"
              onClick={onTouchInteract}
            />
          </div>
        )}
        {(onNotebook || extraActions.length > 0) && (
          <ExtraHudActions actions={extraActions} onNotebook={onNotebook} />
        )}
      </div>
      {help && <div className="pig-hud-help">{help}</div>}
      {modeHud && <div className="pig-mode-hud">{modeHud}</div>}
    </>
  );
}
