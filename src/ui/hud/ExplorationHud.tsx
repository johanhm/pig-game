import { ToolHotbar } from "../modes";
import { useState, type ReactNode } from "react";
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
            <strong>{character.name}</strong>
            <span>{location}</span>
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
        {onToggleCamera && (
          <GameButton
            type="button"
            className="pig-button pig-camera-toggle"
            aria-label={
              cameraPerspective === "first"
                ? "Byt till tredjepersonsvy"
                : "Byt till förstapersonsvy"
            }
            aria-pressed={cameraPerspective === "first"}
            onClick={onToggleCamera}
          >
            {cameraPerspective === "first" ? "1:a person" : "3:e person"}
          </GameButton>
        )}
      </div>
      <div className="pig-hud-top-right">
        <GameButton icon="menu.pause" type="button" className="pig-button" onClick={onPause}>
          Paus
        </GameButton>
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
        {onTouchInteract && (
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
          <div className="pig-hud-bottom-right">
            {onNotebook && (
              <GameButton
                icon="detective.notebook"
                type="button"
                className="pig-button"
                onClick={onNotebook}
              >
                Anteckningsbok
              </GameButton>
            )}
            {extraActions.map((a) => (
              <GameButton
                icon={a.icon}
                key={a.label}
                type="button"
                className="pig-button"
                disabled={a.disabled}
                onClick={a.onAction}
              >
                {a.label}
              </GameButton>
            ))}
          </div>
        )}
      </div>
      {help && <div className="pig-hud-help">{help}</div>}
      {modeHud && <div className="pig-mode-hud">{modeHud}</div>}
    </>
  );
}
