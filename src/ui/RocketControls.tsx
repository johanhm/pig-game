import { useEffect, useRef, type PointerEvent } from "react";
import type { FlightInput, RocketPhase, RocketFlight } from "../domain/rocket/flight";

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
  aboard: "Redo för rymdäventyr!",
  launch: "Rakt upp bland molnen!",
  orbit: "Runt vår lilla planet",
  return: "Tillbaka till gården",
  landed: "Tryggt tillbaka",
};

export function useRocketInput(phase: RocketPhase | null) {
  const keys = useRef(new Set<string>());
  const touches = useRef(new Map<number, Direction>());
  useEffect(() => {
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
  }, [phase]);
  const read = (): FlightInput => {
    const active = new Set([...keys.current].map(keyDirection));
    touches.current.forEach((direction) => active.add(direction));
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
  return { read, press, release };
}

export function RocketControls({
  phase,
  input,
  onLaunch,
  onReturn,
  onExit,
}: {
  phase: RocketPhase;
  input: ReturnType<typeof useRocketInput>;
  onLaunch: () => void;
  onReturn: () => void;
  onExit: () => void;
}) {
  const grounded = phase === "aboard" || phase === "landed";
  const directions: readonly [Direction, string, string][] = [
    ["up", "↑", "Högre"],
    ["left", "←", "Vänster"],
    ["down", "↓", "Lägre"],
    ["right", "→", "Höger"],
  ];
  return (
    <section className="rocket-controls" aria-label="Rymdraketens reglage">
      <h2 aria-live="polite">{phaseLabel[phase]}</h2>
      <p>
        {phase === "orbit"
          ? "Styr med piltangenterna, WASD eller knapparna. Du kan alltid åka hem."
          : "Stjärngodis och fantasi! Ingen fara, raketen hittar hem."}
      </p>
      {grounded && (
        <>
          <button type="button" onClick={onLaunch}>
            Starta!
          </button>
          <button type="button" onClick={onExit}>
            Stig ur
          </button>
        </>
      )}
      {phase === "orbit" && (
        <>
          <div className="rocket-directions">
            {directions.map(([direction, symbol, label]) => (
              <button
                type="button"
                key={direction}
                aria-label={label}
                onPointerDown={(event) => input.press(direction, event)}
                onPointerUp={input.release}
                onPointerCancel={input.release}
                onLostPointerCapture={input.release}
              >
                {symbol}
              </button>
            ))}
          </div>
          <button type="button" onClick={onReturn}>
            Åk hem
          </button>
        </>
      )}
      {(phase === "launch" || phase === "return") && (
        <p role="status">{phase === "launch" ? "Håll i hatten!" : "Landar på samma plats…"}</p>
      )}
    </section>
  );
}

export function RocketInstruments({ flight }: { flight: RocketFlight }) {
  return (
    <div className="rocket-instruments" aria-label="Flygvärden">
      <span>Höjd: {Math.round(flight.progress * 100)}%</span>
      <span>Riktning: {Math.round(flight.turn * 100)}</span>
      <span>Omlopp: {Math.round((flight.orbitAngle * 180) / Math.PI)}°</span>
      <span>Rymdhöjd: {Math.round(flight.orbitHeight * 100)}</span>
    </div>
  );
}
