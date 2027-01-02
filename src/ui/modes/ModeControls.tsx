import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { GameButton, GameIcon, GamePanel, type GameIconName, type GameMotif } from "../art";
import "./modeHud.css";

export type DirectionalControl = "up" | "down" | "left" | "right" | "handbrake";
export interface ModeDirection {
  readonly direction: DirectionalControl;
  readonly icon: GameIconName;
  readonly label: string;
}
export const vehicleDirections: readonly ModeDirection[] = [
  { direction: "up", icon: "vehicle.accelerate", label: "Gasa" },
  { direction: "left", icon: "vehicle.steer.left", label: "Vänster" },
  { direction: "down", icon: "vehicle.reverse", label: "Backa" },
  { direction: "right", icon: "vehicle.steer.right", label: "Höger" },
  { direction: "handbrake", icon: "vehicle.brake", label: "Sladda" },
];

/** Art-only readout panel. The simulation owns every value and mode. */
export function ModeStatus({
  title,
  icon,
  motif,
  children,
  className,
}: {
  title: string;
  icon: GameIconName;
  motif: GameMotif;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <GamePanel motif={motif} className={["game-mode-status", className].filter(Boolean).join(" ")}>
      <h2>
        <GameIcon name={icon} size={25} />
        {title}
      </h2>
      {children}
    </GamePanel>
  );
}
/** A shared visual native directional pad. Only its actual buttons accept
 * pointers. The caller owns the held-input lifecycle and its exclusive lease. */
export function DirectionPad({
  directions,
  label,
  onPointerDown,
  onPointerRelease,
  onKeyDown,
  onKeyUp,
  onBlur,
  className,
}: {
  directions: readonly ModeDirection[];
  label: string;
  onPointerDown: (direction: DirectionalControl, event: PointerEvent<HTMLButtonElement>) => void;
  onPointerRelease: (direction: DirectionalControl, event: PointerEvent<HTMLButtonElement>) => void;
  onKeyDown?: (direction: DirectionalControl, event: KeyboardEvent<HTMLButtonElement>) => void;
  onKeyUp?: (direction: DirectionalControl, event: KeyboardEvent<HTMLButtonElement>) => void;
  onBlur?: (direction: DirectionalControl) => void;
  className?: string;
}) {
  return (
    <div
      className={["game-direction-pad", className].filter(Boolean).join(" ")}
      role="group"
      aria-label={label}
    >
      {directions.map(({ direction, icon, label }) => (
        <GameButton
          key={direction}
          variant="icon"
          icon={icon}
          className={`game-held-control game-held-control--${direction}`}
          aria-label={label}
          title={label}
          onPointerDown={(event) => onPointerDown(direction, event)}
          onPointerUp={(event) => onPointerRelease(direction, event)}
          onPointerCancel={(event) => onPointerRelease(direction, event)}
          onLostPointerCapture={(event) => onPointerRelease(direction, event)}
          onKeyDown={(event) => onKeyDown?.(direction, event)}
          onKeyUp={(event) => onKeyUp?.(direction, event)}
          onBlur={() => onBlur?.(direction)}
        />
      ))}
    </div>
  );
}

/** Local keyboard activation for a focused held native button. This does not
 * listen globally or acquire a second mode lease. Keyboard and pointer/global
 * WASD sources remain independent so releasing one cannot stick another. */
export function useButtonDirectionKeys<D extends string>() {
  const held = useRef(new Map<D, Set<string>>());
  return useMemo(() => {
    function update(direction: D, event: KeyboardEvent<HTMLButtonElement>, active: boolean) {
      if (event.key !== " " && event.key !== "Enter") return;
      event.preventDefault();
      event.stopPropagation();
      const keys = held.current.get(direction) ?? new Set<string>();
      if (active) keys.add(event.key);
      else keys.delete(event.key);
      if (keys.size) held.current.set(direction, keys);
      else held.current.delete(direction);
    }
    return {
      read: () => [...held.current.keys()],
      press: (direction: D, event: KeyboardEvent<HTMLButtonElement>) =>
        update(direction, event, true),
      release: (direction: D, event: KeyboardEvent<HTMLButtonElement>) =>
        update(direction, event, false),
      blur: (direction: D) => {
        held.current.delete(direction);
      },
      clear: () => held.current.clear(),
    };
  }, []);
}

/** No additional keyboard listener or simulation. The renderer supplies the
 * already leased actual control setter. Pointer capture and keyboard button
 * activation both clear on release/cancel/blur/unmount/mode change. */
export function VehicleModeHud({
  label,
  setControl,
  onHorn,
  onExit,
  speed,
  gear,
  rpm,
  automatic,
  onShift,
}: {
  label: string;
  setControl: (direction: DirectionalControl, active: boolean) => void;
  onHorn?: () => void;
  onExit: () => void;
  speed?: number;
  gear?: number;
  rpm?: number;
  automatic?: boolean;
  onShift?: (command: -1 | 1 | "automatic") => void;
}) {
  const held = useRef(new Map<DirectionalControl, Set<number | string>>());
  const applyRef = useRef(setControl);
  useLayoutEffect(() => {
    applyRef.current = setControl;
  }, [setControl]);
  const change = (direction: DirectionalControl, source: number | string, active: boolean) => {
    const sources = held.current.get(direction) ?? new Set<number | string>();
    const was = sources.size > 0;
    if (active) sources.add(source);
    else sources.delete(source);
    if (sources.size) held.current.set(direction, sources);
    else held.current.delete(direction);
    if (was !== sources.size > 0) applyRef.current(direction, sources.size > 0);
  };
  const releaseAll = () => {
    for (const direction of held.current.keys()) applyRef.current(direction, false);
    held.current.clear();
  };
  useEffect(() => {
    const clear = () => {
      for (const direction of held.current.keys()) applyRef.current(direction, false);
      held.current.clear();
    };
    window.addEventListener("blur", clear);
    document.addEventListener("visibilitychange", clear);
    return () => {
      window.removeEventListener("blur", clear);
      document.removeEventListener("visibilitychange", clear);
      clear();
    };
  }, []);
  return (
    <section className="game-mode-layer vehicle-mode" aria-label={`${label} reglage`}>
      <ModeStatus title={label} icon="mode.volvo" motif="ox">
        {typeof speed === "number" && Number.isFinite(speed) ? (
          <output className="game-mode-readout" aria-label="Bilens fart">
            <GameIcon name="vehicle.speed" />
            {Math.round(Math.abs(speed) * 3.6)} km/h
          </output>
        ) : null}
        {gear !== undefined && rpm !== undefined && (
          <output className="game-mode-readout" aria-label="Växel och varvtal">
            {automatic ? "Auto" : "Manuell"} · Växel {gear} · {rpm} rpm
          </output>
        )}
        <small className="game-mode-help">
          WASD / pilar · Shift broms · H tuta · X/Z växla · G auto · Enter kliv ur
        </small>
      </ModeStatus>
      <DirectionPad
        directions={vehicleDirections}
        label="Bilens körriktning"
        className="game-mode-drive"
        onPointerDown={(direction, event) => {
          event.preventDefault();
          event.currentTarget.setPointerCapture?.(event.pointerId);
          change(direction, event.pointerId, true);
        }}
        onPointerRelease={(direction, event) => change(direction, event.pointerId, false)}
        onKeyDown={(direction, event) => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            change(direction, `key:${event.key}`, true);
          }
        }}
        onKeyUp={(direction, event) => {
          if (event.key === " " || event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            change(direction, `key:${event.key}`, false);
          }
        }}
        onBlur={(direction) => {
          if (held.current.has(direction)) {
            held.current.delete(direction);
            applyRef.current(direction, false);
          }
        }}
      />
      <div className="game-mode-actions">
        {onShift && (
          <>
            <GameButton aria-label="Växla ned" onClick={() => onShift(-1)}>
              V−
            </GameButton>
            <GameButton aria-label="Växla upp" onClick={() => onShift(1)}>
              V+
            </GameButton>
            <GameButton active={automatic} onClick={() => onShift("automatic")}>
              Auto
            </GameButton>
          </>
        )}
        {onHorn ? (
          <GameButton
            icon="vehicle.horn"
            variant="icon"
            aria-label="Tuta"
            title="Tuta"
            onClick={onHorn}
          />
        ) : null}
        <GameButton
          icon="hud.context.exit"
          aria-label={`Hoppa ur ${label}`}
          onClick={() => {
            releaseAll();
            onExit();
          }}
        >
          Kliv ur
        </GameButton>
      </div>
    </section>
  );
}
