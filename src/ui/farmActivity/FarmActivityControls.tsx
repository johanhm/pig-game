import {
  neighborRaceRivals,
  neighborRacePlacement,
  neighborRaceWon,
} from "../../domain/farmActivity/neighborRace";
import { useLayoutEffect, useRef, type PointerEvent } from "react";
import type { DeliveryState } from "../../domain/farmActivity/tow";
import type { TimeTrialState } from "../../domain/farmActivity/timeTrial";
import "./farmActivity.css";
import { GameButton, GameIcon } from "../art";
import { DirectionPad, ModeStatus, useButtonDirectionKeys, type ModeDirection } from "../modes";
export interface FarmDriveInput {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}
type Direction = keyof FarmDriveInput;
const keyDirection = (key: string): Direction | undefined =>
  (
    ({
      arrowup: "up",
      w: "up",
      arrowdown: "down",
      s: "down",
      arrowleft: "left",
      a: "left",
      arrowright: "right",
      d: "right",
      " ": "handbrake",
      shift: "handbrake",
    }) as Record<string, Direction | undefined>
  )[key.toLowerCase()];
export type FarmActivityIntent =
  "attach" | "detach" | "load" | "deliver" | "start-race" | "start-neighbor-race";
/** Standalone activity input. A world integration with an existing keyboard owner
 * can instead provide the same structurally typed VehicleControls directly. */
export function useFarmDrivingInput(active = true) {
  const keys = useRef(new Set<string>()),
    pointers = useRef(new Map<number, Direction>());
  const buttonKeys = useButtonDirectionKeys<Direction>();
  // Own or release capture-phase keyboard input before the visible mode commits.
  useLayoutEffect(() => {
    if (!active) return;
    const down = (e: KeyboardEvent) => {
      if (e.key === " " && e.target instanceof HTMLButtonElement) return;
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
      pointers.current.clear();
      buttonKeys.clear();
    };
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
  const read = (): FarmDriveInput => {
    const active = new Set([...keys.current].map(keyDirection));
    pointers.current.forEach((d) => active.add(d));
    buttonKeys.read().forEach((d) => active.add(d));
    return {
      up: active.has("up"),
      down: active.has("down"),
      left: active.has("left"),
      right: active.has("right"),
      handbrake: active.has("handbrake"),
    };
  };
  const press = (direction: Direction, event: PointerEvent<HTMLButtonElement>) => {
    event.preventDefault();
    pointers.current.set(event.pointerId, direction);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };
  const release = (event: PointerEvent<HTMLButtonElement>) =>
    pointers.current.delete(event.pointerId);
  return { read, press, release, buttonKeys };
}
export function FarmActivityControls({
  delivery,
  race,
  checkpointCount,
  winningRaceMs,
  input,
  onIntent,
  onExit,
  message,
  speed,
}: {
  delivery: DeliveryState;
  race: TimeTrialState | null;
  checkpointCount: number;
  winningRaceMs?: number;
  input: ReturnType<typeof useFarmDrivingInput>;
  onIntent: (intent: FarmActivityIntent) => void;
  onExit?: () => void;
  message?: string;
  speed?: number;
}) {
  const directions: readonly ModeDirection[] = [
    { direction: "up", icon: "vehicle.accelerate", label: "Framåt" },
    { direction: "left", icon: "vehicle.steer.left", label: "Vänster" },
    { direction: "down", icon: "vehicle.reverse", label: "Backa" },
    { direction: "right", icon: "vehicle.steer.right", label: "Höger" },
    { direction: "handbrake", icon: "vehicle.brake", label: "Bromsa" },
  ];
  return (
    <section
      className="game-mode-layer farm-activity"
      aria-label="Traktorns reglage och gårdsuppdrag"
    >
      <ModeStatus title="På gården" icon="mode.tractor" motif="ox" className="farm-activity-status">
        {typeof speed === "number" && Number.isFinite(speed) ? (
          <output className="game-mode-readout" aria-label="Traktorns fart" data-speed={speed}>
            <GameIcon name="vehicle.speed" /> {Math.round(Math.abs(speed) * 3.6)} km/h
          </output>
        ) : null}
        <p role="status" className="farm-delivery-status">
          <GameIcon
            name={
              delivery.completed
                ? "status.success"
                : delivery.trailer.cargo === "hay"
                  ? "tractor.hay"
                  : delivery.trailer.attachedTo
                    ? "tractor.couple"
                    : "tractor.trailer"
            }
          />
          <span>
            {delivery.completed
              ? "Höet är levererat! Bra jobbat."
              : delivery.trailer.cargo === "hay"
                ? "Hö på släpet! Kör till avlastningen."
                : delivery.trailer.attachedTo
                  ? "Släpet är kopplat. Hämta höet."
                  : "Koppla släpet för en liten leverans."}
          </span>
        </p>
        <p className="farm-race-status">
          <GameIcon name="race.timer" />
          <span>
            {race
              ? `Tid: ${(race.elapsedMs / 1000).toLocaleString("sv-SE", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} s · ${race.cleared}/${checkpointCount}`
              : "Frivillig tidtagning på gårdens bana."}
          </span>
        </p>
        {race?.competition && race.phase !== "cancelled" && (
          <section className="farm-race-rivals" aria-label="Grannarnas spökvarv">
            <strong>Grannracet</strong>
            <small>Kör mot grannarnas spökvarv. Ingen fysisk kollision.</small>
            <ul>
              {neighborRaceRivals.map(({ id, finishMs }) => (
                <li key={id}>
                  <span>
                    {id === "kvallsviken"
                      ? "Kvällsviken"
                      : id === "granbacka"
                        ? "Granbacka"
                        : "Tulpanfarmen"}
                  </span>
                  <span>
                    {Math.min(100, Math.floor((race.elapsedMs / finishMs) * 100))}% ·{" "}
                    {finishMs / 1000} s
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}
        {race?.phase === "finished" && (
          <p role="status">
            <GameIcon name="race.finish" /> Målgång! Alla portar passerade.
            {race.competition &&
              (neighborRaceWon(race)
                ? " Du vann grannracet! En gyllene traktor står hemma på gården."
                : ` Du kom på plats ${neighborRacePlacement(race)} av 4. Prova gärna igen!`)}
          </p>
        )}
        {winningRaceMs !== undefined && (
          <p className="farm-race-trophy">
            🏆 Gyllene traktorn · Bästa seger:{" "}
            {(winningRaceMs / 1000).toLocaleString("sv-SE", { maximumFractionDigits: 1 })} s
          </p>
        )}
        {race?.phase === "cancelled" && <p role="status">Tidtagningen avbröts. Du kan börja om.</p>}
        {message && (
          <p role="status">
            <GameIcon name="status.info" /> {message}
          </p>
        )}
        <small className="game-mode-help">
          Stanna för att koppla, lasta eller leverera. Styr med piltangenter, WASD eller knapparna.
        </small>
      </ModeStatus>
      <DirectionPad
        directions={directions}
        label="Traktorns körriktning"
        className="game-mode-drive farm-driving-buttons"
        onPointerDown={(direction, event) => input.press(direction, event)}
        onPointerRelease={(_direction, event) => input.release(event)}
        onKeyDown={input.buttonKeys.press}
        onKeyUp={input.buttonKeys.release}
        onBlur={input.buttonKeys.blur}
      />
      <div className="game-mode-actions farm-task-buttons">
        <GameButton
          icon={delivery.trailer.attachedTo ? "tractor.uncouple" : "tractor.couple"}
          onClick={() => onIntent(delivery.trailer.attachedTo ? "detach" : "attach")}
        >
          {delivery.trailer.attachedTo ? "Koppla loss" : "Koppla släp"}
        </GameButton>
        <GameButton
          icon="tractor.hay"
          disabled={
            delivery.completed || delivery.trailer.cargo !== "empty" || !delivery.trailer.attachedTo
          }
          onClick={() => onIntent("load")}
        >
          Lasta hö
        </GameButton>
        <GameButton
          icon="tractor.delivery"
          disabled={
            delivery.completed || delivery.trailer.cargo !== "hay" || !delivery.trailer.attachedTo
          }
          onClick={() => onIntent("deliver")}
        >
          Lämna hö
        </GameButton>
        <GameButton
          icon="race.timer"
          disabled={race?.phase === "running"}
          onClick={() => onIntent("start-race")}
        >
          Starta tidtagning
        </GameButton>
        <GameButton
          icon="race.finish"
          disabled={race?.phase === "running" || !!delivery.trailer.attachedTo}
          onClick={() => onIntent("start-neighbor-race")}
        >
          Grannracet
        </GameButton>
        {onExit && (
          <GameButton icon="hud.context.exit" onClick={onExit}>
            Stig ur traktorn
          </GameButton>
        )}
      </div>
    </section>
  );
}
