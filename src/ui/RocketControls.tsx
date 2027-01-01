import { useLayoutEffect, useRef, type PointerEvent } from "react";
import type { FlightInput, RocketPhase, RocketFlight } from "../domain/rocket/flight";
import { GameButton, GameIcon, GamePanel } from "./art";
import { DirectionPad, useButtonDirectionKeys, type ModeDirection } from "./modes";

type Direction = "left" | "right" | "up" | "down";
const keyDirection = (key: string): Direction | undefined =>
  (
    ({
      arrowleft: "left",
      a: "left",
      arrowright: "right",
      d: "right",
      arrowup: "up",
      w: "up",
      arrowdown: "down",
      s: "down",
    }) as Record<string, Direction | undefined>
  )[key.toLowerCase()];
export const phaseLabel: Record<RocketPhase, string> = {
  aboard: "Redo för flygäventyr!",
  launch: "Rakt upp bland molnen!",
  orbit: "Ovanför gården",
  return: "Tillbaka till gården",
  landed: "Tryggt tillbaka",
};

export function useRocketInput(phase: RocketPhase | null) {
  const keys = useRef(new Set<string>());
  const touches = useRef(new Map<number, Direction>());
  const buttonKeys = useButtonDirectionKeys<Direction>();
  // Own or release capture-phase keyboard input before the visible mode commits.
  useLayoutEffect(() => {
    if (!phase) return;
    const down = (e: KeyboardEvent) => {
      if (keyDirection(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        keys.current.add(e.key.toLowerCase());
      }
    };
    const up = (e: KeyboardEvent) => {
      if (keyDirection(e.key)) {
        e.preventDefault();
        e.stopPropagation();
        keys.current.delete(e.key.toLowerCase());
      }
    };
    const clear = () => {
      keys.current.clear();
      touches.current.clear();
      buttonKeys.clear();
    };
    clear();
    window.addEventListener("keydown", down, true);
    window.addEventListener("keyup", up, true);
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("keydown", down, true);
      window.removeEventListener("keyup", up, true);
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      clear();
    };
  }, [phase, buttonKeys]);
  const read = (): FlightInput => {
    const active = new Set([...keys.current].map(keyDirection));
    touches.current.forEach((direction) => active.add(direction));
    buttonKeys.read().forEach((d) => active.add(d));
    return {
      horizontal: Number(active.has("right")) - Number(active.has("left")),
      vertical: Number(active.has("up")) - Number(active.has("down")),
    };
  };
  const press = (direction: Direction, event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    touches.current.set(event.pointerId, direction);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const release = (event: PointerEvent<HTMLButtonElement>) => {
    touches.current.delete(event.pointerId);
  };
  return { read, press, release, buttonKeys };
}

export function RocketControls({
  phase,
  input,
  onLaunch,
  onReturn,
  onExit,
  exitReady = true,
}: {
  phase: RocketPhase;
  input: ReturnType<typeof useRocketInput>;
  onLaunch: () => void;
  onReturn: () => void;
  onExit: () => void;
  exitReady?: boolean;
}) {
  const grounded = phase === "aboard" || phase === "landed";
  const directions: readonly ModeDirection[] = [
    { direction: "up", icon: "touch.direction.north", label: "Högre" },
    { direction: "left", icon: "touch.direction.west", label: "Vänster" },
    { direction: "down", icon: "touch.direction.south", label: "Lägre" },
    { direction: "right", icon: "touch.direction.east", label: "Höger" },
  ];
  return (
    <section className="rocket-controls" aria-label="Rymdraketens reglage" data-phase={phase}>
      <GamePanel motif="swallow" className="rocket-status-card">
        <h2 aria-live="polite">
          <GameIcon name="mode.rocket" size={28} />
          {phaseLabel[phase]}
        </h2>
        <p>
          {phase === "orbit"
            ? "Flyg runt gården! Vänster/höger svänger, upp/ned ändrar höjden. Vänd vid områdets kant. Åk hem landar vid starten."
            : "Utforska samma gård från luften. Raketen hittar alltid hem."}
        </p>
        {(phase === "launch" || phase === "return") && (
          <p role="status">
            <GameIcon name="status.loading" />
            {phase === "launch" ? "Håll i hatten!" : "Landar på samma plats…"}
          </p>
        )}
      </GamePanel>
      {grounded && (
        <div className="rocket-action-strip">
          <GameButton variant="primary" icon="rocket.launch" onClick={onLaunch}>
            Starta!
          </GameButton>
          <GameButton icon="hud.context.exit" onClick={onExit} disabled={!exitReady}>
            Stig ur
          </GameButton>
          {!exitReady && <p role="status">Väntar på säker mark vid landningen…</p>}
        </div>
      )}
      {phase === "orbit" && (
        <>
          <DirectionPad
            directions={directions}
            label="Rymdraketens riktning"
            className="rocket-directions"
            onPointerDown={(direction, event) => {
              if (direction !== "handbrake") input.press(direction, event);
            }}
            onPointerRelease={(_direction, event) => input.release(event)}
            onKeyDown={(direction, event) => {
              if (direction !== "handbrake") input.buttonKeys.press(direction, event);
            }}
            onKeyUp={(direction, event) => {
              if (direction !== "handbrake") input.buttonKeys.release(direction, event);
            }}
            onBlur={(direction) => {
              if (direction !== "handbrake") input.buttonKeys.blur(direction);
            }}
          />
          <div className="rocket-action-strip">
            <GameButton icon="rocket.return" onClick={onReturn}>
              Åk hem
            </GameButton>
          </div>
        </>
      )}
    </section>
  );
}

export function RocketInstruments({ flight }: { flight: RocketFlight }) {
  const progressLabel = flight.phase === "return" ? "Återfärd" : "Startförlopp";
  return (
    <GamePanel
      className="rocket-instruments game-instrument-panel"
      motif="swallow"
      aria-label="Flygvärden"
    >
      <span className="rocket-metric">
        <GameIcon name="rocket.launch" size={18} />
        {progressLabel}: {Math.round(flight.progress * 100)}%
      </span>
      <span className="rocket-metric">
        <GameIcon name="rocket.steer" size={18} />
        Riktning: {Math.round(flight.turn * 100)}
      </span>
      <span className="rocket-metric">
        <GameIcon name="rocket.phase" size={18} />
        Kurs: {Math.round((flight.orbitAngle * 180) / Math.PI)}°
      </span>
      <span className="rocket-metric">
        <GameIcon name="miner.depth" size={18} />
        Höjd: {Math.round(flight.orbitHeight * 100)}
      </span>
      <small>Spelvärden</small>
    </GamePanel>
  );
}
