import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import type { AirplaneFlight, AirplaneInput } from "../domain/airplane/flight";
import { airplaneLabel } from "../domain/airplane/flight";
import { GameButton } from "./art";
import { DirectionPad, useButtonDirectionKeys, type ModeDirection } from "./modes";
import "./airplane.css";

type Direction = "up" | "down" | "left" | "right";
const directionsByKey: Record<string, Direction | undefined> = {
  a: "left",
  arrowleft: "left",
  d: "right",
  arrowright: "right",
  w: "up",
  arrowup: "up",
  s: "down",
  arrowdown: "down",
};
const keyDirection = (key: string) => directionsByKey[key.toLowerCase()];
export function useAirplaneInput(active: boolean) {
  const keys = useRef(new Set<string>());
  const touches = useRef(new Map<number, Direction>());
  const buttonKeys = useButtonDirectionKeys<Direction>();
  useLayoutEffect(() => {
    if (!active) return;
    function key(event: KeyboardEvent, held: boolean) {
      if (!keyDirection(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      if (held) keys.current.add(event.key.toLowerCase());
      else keys.current.delete(event.key.toLowerCase());
    }
    const down = (e: KeyboardEvent) => key(e, true),
      up = (e: KeyboardEvent) => key(e, false);
    function clear() {
      keys.current.clear();
      touches.current.clear();
      buttonKeys.clear();
    }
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
  }, [active, buttonKeys]);
  return {
    read(): AirplaneInput {
      const held = new Set([...keys.current].map(keyDirection));
      touches.current.forEach((d) => held.add(d));
      buttonKeys.read().forEach((d) => held.add(d));
      return {
        turn: Number(held.has("right")) - Number(held.has("left")),
        climb: Number(held.has("up")) - Number(held.has("down")),
      };
    },
    press(direction: Direction, event: PointerEvent<HTMLButtonElement>) {
      event.preventDefault();
      touches.current.set(event.pointerId, direction);
      event.currentTarget.setPointerCapture?.(event.pointerId);
    },
    release(event: PointerEvent<HTMLButtonElement>) {
      touches.current.delete(event.pointerId);
    },
    buttonKeys,
  };
}
const phaseLabel: Record<AirplaneFlight["phase"], string> = {
  taxi: "På marken",
  takeoff: "Lyfter",
  airborne: "I luften",
  landing: "Landningsförsök",
};
export function AirplaneControls({
  flight,
  input,
  height,
  exitReady,
  onLand,
  onExit,
}: {
  flight: AirplaneFlight;
  input: ReturnType<typeof useAirplaneInput>;
  height: number;
  exitReady: boolean;
  onLand: () => void;
  onExit: () => boolean;
}) {
  const [exitRefused, setExitRefused] = useState(false);
  const directions: readonly ModeDirection[] = [
    {
      direction: "up",
      icon: "touch.direction.north",
      label: flight.phase === "taxi" ? "Gasa / lyft" : "Stig",
    },
    { direction: "left", icon: "touch.direction.west", label: "Sväng vänster" },
    {
      direction: "down",
      icon: "touch.direction.south",
      label: flight.phase === "taxi" ? "Bromsa / backa" : "Sänk",
    },
    { direction: "right", icon: "touch.direction.east", label: "Sväng höger" },
  ];
  return (
    <section
      className="game-mode-layer airplane-mode"
      aria-label="Flygplansreglage"
      data-airplane-phase={flight.phase}
      data-airplane-position={JSON.stringify(flight.position)}
    >
      <div className="airplane-readout" aria-label="Flygvärden">
        <strong>
          {airplaneLabel} · {phaseLabel[flight.phase]}
        </strong>
        <span>
          {Math.max(0, Math.round(height))} m höjd · {Math.round(Math.abs(flight.speed) * 3.6)} km/h
        </span>
        {flight.phase === "taxi" && (
          <small role={exitRefused ? "status" : undefined}>
            {!exitReady || exitRefused
              ? "Stanna och välj en fri plats att kliva ur."
              : "Håll upp / W för att lyfta"}
          </small>
        )}
        {flight.phase === "landing" && <small>Plan mark behövs · W avbryter</small>}
      </div>
      <DirectionPad
        directions={directions}
        label="Flygplanets riktning"
        className="airplane-directions"
        onPointerDown={(d, e) => {
          if (d !== "handbrake") input.press(d, e);
        }}
        onPointerRelease={(_, e) => input.release(e)}
        onKeyDown={(d, e) => {
          if (d !== "handbrake") input.buttonKeys.press(d, e);
        }}
        onKeyUp={(d, e) => {
          if (d !== "handbrake") input.buttonKeys.release(d, e);
        }}
        onBlur={(d) => {
          if (d !== "handbrake") input.buttonKeys.blur(d);
        }}
      />
      <div className="airplane-actions">
        {flight.phase === "taxi" ? (
          <GameButton
            variant="primary"
            disabled={!exitReady}
            onClick={() => {
              if (!onExit()) setExitRefused(true);
            }}
          >
            Stig ur flygplanet
          </GameButton>
        ) : (
          <GameButton variant="primary" disabled={flight.phase === "landing"} onClick={onLand}>
            {flight.phase === "landing" ? "Söker säker mark" : "Landa"}
          </GameButton>
        )}
      </div>
    </section>
  );
}
