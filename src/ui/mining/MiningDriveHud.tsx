import { useEffect, useLayoutEffect, useRef } from "react";
import { GameButton, GameIcon, GamePanel, type GameIconName } from "../art";
import { DirectionPad, ModeStatus, type DirectionalControl, type ModeDirection } from "../modes";
import "./miningDriveHud.css";

export type MiningDriveAim = "horizontal" | "up" | "down";
export type MiningDriveDirection = Exclude<DirectionalControl, "handbrake">;
export interface MiningDriveHudProps {
  readonly mode: "drill";
  readonly aim: MiningDriveAim;
  readonly dig: boolean;
  readonly paused?: boolean;
  readonly notice?: string;
  readonly onAim: (aim: MiningDriveAim) => void;
  readonly onToggleDig: () => void;
  readonly onScanner: () => void;
  readonly onRecall: () => void;
  readonly onExit: () => void;
  readonly onDirection: (direction: MiningDriveDirection, held: boolean) => void;
}
const aims: readonly { value: MiningDriveAim; label: string; icon: GameIconName }[] = [
  { value: "horizontal", label: "Horisontellt", icon: "miner.drilltoggle" },
  { value: "down", label: "Nedåt", icon: "touch.direction.south" },
  { value: "up", label: "Uppåt", icon: "touch.direction.north" },
];
const directions: readonly ModeDirection[] = [
  { direction: "up", label: "Kör framåt", icon: "vehicle.accelerate" },
  { direction: "left", label: "Sväng vänster", icon: "vehicle.steer.left" },
  { direction: "down", label: "Backa", icon: "vehicle.reverse" },
  { direction: "right", label: "Sväng höger", icon: "vehicle.steer.right" },
];

/** Original, fictional mole-machine controls. The parent owns the exclusive world
 * lease and every simulation value; this component emits only native user actions. */
export function MiningDriveHud({
  mode,
  aim,
  dig,
  paused = false,
  notice,
  onAim,
  onToggleDig,
  onScanner,
  onRecall,
  onExit,
  onDirection,
}: MiningDriveHudProps) {
  const held = useRef(new Map<MiningDriveDirection, Set<number | string>>());
  const apply = useRef(onDirection);
  useLayoutEffect(() => {
    apply.current = onDirection;
  }, [onDirection]);
  function clear() {
    for (const direction of held.current.keys()) apply.current(direction, false);
    held.current.clear();
  }
  useLayoutEffect(() => {
    if (paused) {
      for (const direction of held.current.keys()) apply.current(direction, false);
      held.current.clear();
    }
  }, [paused]);
  useEffect(() => {
    const release = () => {
      for (const direction of held.current.keys()) apply.current(direction, false);
      held.current.clear();
    };
    window.addEventListener("blur", release);
    document.addEventListener("visibilitychange", release);
    return () => {
      window.removeEventListener("blur", release);
      document.removeEventListener("visibilitychange", release);
      release();
    };
  }, []);
  useEffect(() => {
    if (paused) return;
    function shortcut(event: KeyboardEvent) {
      if (
        event.repeat ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        (event.target instanceof HTMLElement &&
          (event.target.isContentEditable ||
            /^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)))
      )
        return;
      const key = event.key.toLowerCase();
      if (key === "b") {
        event.preventDefault();
        onToggleDig();
      } else if (key === "1" || key === "2" || key === "3") {
        event.preventDefault();
        onAim(key === "1" ? "horizontal" : key === "2" ? "down" : "up");
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [paused, onAim, onToggleDig]);
  function update(direction: DirectionalControl, source: number | string, active: boolean) {
    if (direction === "handbrake" || (paused && active)) return;
    const sources = held.current.get(direction) ?? new Set<number | string>();
    const before = sources.size > 0;
    if (active) sources.add(source);
    else sources.delete(source);
    if (sources.size) held.current.set(direction, sources);
    else held.current.delete(direction);
    if (before !== sources.size > 0) apply.current(direction, sources.size > 0);
  }
  const selected = aims.find((a) => a.value === aim)!;
  const open = (action: () => void) => {
    clear();
    action();
  };
  return (
    <section
      className="game-mode-layer mining-drive-hud"
      aria-label="Grottmullvadens reglage"
      data-mining-mode={mode}
    >
      <ModeStatus
        title="Grottmullvaden"
        motif="mole"
        icon="miner.mode"
        className="mining-drive-status"
      >
        <div className="mining-drive-readouts">
          <span className="game-mode-readout" aria-live="polite">
            <GameIcon name="miner.drilltoggle" />
            {dig ? "Borr aktiv" : "Borr av"}
          </span>
          <span className="game-mode-readout">
            <GameIcon name={selected.icon} />
            {selected.label}
          </span>
        </div>
        <small>
          Håll framåt för att köra och borra. Sväng på stället. WASD / pilar · B: borr av/på
        </small>
        {notice && (
          <small className="mining-drive-notice" role="status">
            {notice}
          </small>
        )}
      </ModeStatus>
      {!paused && (
        <>
          <GamePanel motif="mole" className="mining-drive-console">
            <h3>
              <GameIcon name="miner.depth" /> Borrens riktning · 1 / 2 / 3
            </h3>
            <div className="mining-drive-aims" role="group" aria-label="Borrens riktning">
              {aims.map((option) => (
                <GameButton
                  key={option.value}
                  icon={option.icon}
                  active={aim === option.value}
                  aria-label={option.label}
                  onClick={() => onAim(option.value)}
                >
                  {option.value === "horizontal" ? "Rakt" : option.label}
                </GameButton>
              ))}
            </div>
            <div className="mining-drive-actions" role="group" aria-label="Borrens verktyg">
              <GameButton
                variant={dig ? "primary" : "secondary"}
                icon="miner.drilltoggle"
                active={dig}
                onClick={onToggleDig}
              >
                {dig ? "Gräv av" : "Gräv på"}
              </GameButton>
              <GameButton icon="miner.scanner" onClick={() => open(onScanner)}>
                Skanner
              </GameButton>
              <GameButton
                icon="miner.recall"
                aria-label="Hämta tillbaka borren"
                onClick={() => open(onRecall)}
              >
                Hämta tillbaka
              </GameButton>
            </div>
          </GamePanel>
          <DirectionPad
            directions={directions}
            label="Borrens körreglage"
            className="mining-drive-pad"
            onPointerDown={(direction, event) => {
              event.preventDefault();
              event.currentTarget.setPointerCapture?.(event.pointerId);
              update(direction, event.pointerId, true);
            }}
            onPointerRelease={(direction, event) => update(direction, event.pointerId, false)}
            onKeyDown={(direction, event) => {
              if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                event.stopPropagation();
                update(direction, `key:${event.key}`, true);
              }
            }}
            onKeyUp={(direction, event) => {
              if (event.key === " " || event.key === "Enter") {
                event.preventDefault();
                event.stopPropagation();
                update(direction, `key:${event.key}`, false);
              }
            }}
            onBlur={(direction) => {
              if (direction !== "handbrake") {
                const sources = held.current.get(direction);
                for (const source of [...(sources ?? [])])
                  if (typeof source === "string") update(direction, source, false);
              }
            }}
          />
          <div className="mining-drive-exit">
            <GameButton icon="hud.context.exit" onClick={() => open(onExit)}>
              Kliva ur borren
            </GameButton>
          </div>
        </>
      )}
    </section>
  );
}
