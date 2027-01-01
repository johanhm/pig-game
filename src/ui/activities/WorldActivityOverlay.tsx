import type { OrchardPickMode } from "../../domain/activities/orchardPicking";
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from "react";
import type { ActivityAction } from "../../domain/activities";
import type { PlaygroundHud } from "../../domain/activities/world";
import type { PlaygroundInput } from "../../domain/playground/types";
import { ActivityPanel, type ActivityPanelProps } from "./ActivityPanel";
import "./worldActivities.css";
import { GameButton, GameIcon } from "../art";
import { DirectionPad, ModeStatus, type ModeDirection } from "../modes";
const directions: readonly ModeDirection[] = [
  { direction: "up", label: "Rulla upp", icon: "touch.direction.north" },
  { direction: "left", label: "Rulla vänster", icon: "touch.direction.west" },
  { direction: "down", label: "Rulla ned", icon: "touch.direction.south" },
  { direction: "right", label: "Rulla höger", icon: "touch.direction.east" },
];
const movement = {
  up: { x: 0, z: -1 },
  left: { x: -1, z: 0 },
  down: { x: 0, z: 1 },
  right: { x: 1, z: 0 },
  handbrake: { x: 0, z: 0 },
} as const;
function ActivityDialog({
  view,
  onAction,
  storageError,
}: {
  view: ActivityPanelProps["view"];
  onAction: (a: ActivityAction) => void;
  storageError: boolean;
}) {
  const wrapper = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const active = typeof document === "undefined" ? null : document.activeElement;
    wrapper.current?.querySelector<HTMLElement>(".activity-panel")?.focus();
    return () => {
      if (active instanceof HTMLElement && active.isConnected) active.focus();
    };
  }, [view.session.id]);
  return (
    <div
      ref={wrapper}
      className="world-activity-modal"
      role="dialog"
      aria-modal="true"
      aria-label={view.title}
    >
      <ActivityPanel view={view} onAction={onAction} />
      {storageError ? (
        <p role="status" className="world-activity-storage">
          Resultatet kunde inte sparas. Du kan fortsätta spela.
        </p>
      ) : null}
    </div>
  );
}
function PlaygroundControls({
  hud,
  onExit,
  onReset,
  onTouchInput,
}: {
  hud: PlaygroundHud | null;
  onExit: () => void;
  onReset: () => void;
  onTouchInput: (input: PlaygroundInput) => void;
}) {
  const stop = () => onTouchInput({ x: 0, z: 0 });
  function press(event: PointerEvent<HTMLButtonElement>, input: PlaygroundInput) {
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    onTouchInput(input);
  }
  function keyDown(event: KeyboardEvent<HTMLButtonElement>, input: PlaygroundInput) {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      onTouchInput(input);
    }
  }
  function keyUp(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === " " || event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      stop();
    }
  }
  return (
    <section className="game-mode-layer world-playground-controls" aria-label="Leksaksrally">
      <ModeStatus
        title="Leksaksrally"
        icon="mode.playground"
        motif="hedgehog"
        className="world-playground-hud"
      >
        {hud ? (
          <>
            <span className="game-mode-readout" aria-live="polite">
              <GameIcon name="activity.count" /> Leksaker: {hud.collected} / {hud.total}
            </span>
            <p>
              Boll:{" "}
              {hud.diameter.toLocaleString("sv-SE", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}{" "}
              m
            </p>
            <small>
              Studsar {hud.bounces} · Höbalar {hud.hayBumps} · Hinkar {hud.bucketBumps} · Hälsningar{" "}
              {hud.greetings}
            </small>
          </>
        ) : (
          <p role="status">Förbereder leksaksrallyt…</p>
        )}
        <small className="game-mode-help">
          Rulla med WASD eller pilar. Inget i utredningen ändras.
        </small>
      </ModeStatus>
      <div className="game-mode-actions world-playground-buttons">
        <GameButton icon="activity.retry" onClick={onReset}>
          Börja om (R)
        </GameButton>
        <GameButton icon="activity.exit" onClick={onExit}>
          Lämna (Esc)
        </GameButton>
      </div>
      <DirectionPad
        directions={directions}
        label="Rulla bollen"
        className="game-mode-drive world-playground-pad"
        onPointerDown={(direction, event) => press(event, movement[direction])}
        onPointerRelease={stop}
        onKeyDown={(direction, event) => keyDown(event, movement[direction])}
        onKeyUp={(_direction, event) => keyUp(event)}
        onBlur={stop}
      />
    </section>
  );
}
export function WorldActivityOverlay({
  board,
  hud,
  playgroundActive,
  orchardActive = false,
  orchardMode = "high",
  storageError,
  onBoardAction,
  onExit,
  onReset,
  onTouchInput,
}: {
  board: ActivityPanelProps["view"] | null;
  hud: PlaygroundHud | null;
  playgroundActive: boolean;
  orchardActive?: boolean;
  orchardMode?: OrchardPickMode;
  storageError: boolean;
  onBoardAction: (a: ActivityAction) => void;
  onExit: () => void;
  onReset: () => void;
  onTouchInput: (input: PlaygroundInput) => void;
}) {
  if (board)
    return <ActivityDialog view={board} onAction={onBoardAction} storageError={storageError} />;
  if (orchardActive)
    return (
      <section className="game-mode-layer" aria-label="Plockar äpplen">
        <ModeStatus title="Plockar äpplen" icon="activity.count" motif="hedgehog">
          {orchardMode === "johan-help" ? (
            <p role="status">
              <strong>Johan:</strong> Absolut, mitt hjärtas fröjd och eviga längtan. Det fixar jag!
            </p>
          ) : (
            <p role="status">
              {orchardMode === "low"
                ? "Plockar från den låga grenen. Ingen stege behövs."
                : "Klättrar upp, plockar och lägger äpplet i korgen."}
            </p>
          )}
          <GameButton style={{ pointerEvents: "auto" }} onClick={onExit}>
            Avbryt plockning
          </GameButton>
        </ModeStatus>
      </section>
    );
  if (playgroundActive)
    return (
      <PlaygroundControls hud={hud} onExit={onExit} onReset={onReset} onTouchInput={onTouchInput} />
    );
  return null;
}
