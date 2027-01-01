import { useEffect, useRef } from "react";
import { GameButton } from "../art";
import type { GameIconName } from "../art";
type Direction = "up" | "left" | "down" | "right";
const directions: readonly { label: string; direction: Direction; icon: GameIconName }[] = [
  { label: "Gå upp", direction: "up", icon: "touch.direction.north" },
  { label: "Gå vänster", direction: "left", icon: "touch.direction.west" },
  { label: "Gå ned", direction: "down", icon: "touch.direction.south" },
  { label: "Gå höger", direction: "right", icon: "touch.direction.east" },
];
export function TouchMovement({
  onDirection,
  onInteract,
}: {
  onDirection: (direction: Direction, held: boolean) => void;
  onInteract: () => void;
}) {
  const pad = useRef<HTMLDivElement>(null);
  const inputs = useRef(new Map<string, Direction | null>());
  const callback = useRef(onDirection);
  useEffect(() => {
    callback.current = onDirection;
  }, [onDirection]);
  function update(key: string, direction: Direction | null, remove = false) {
    const old = inputs.current.get(key) ?? null;
    if (remove) inputs.current.delete(key);
    else inputs.current.set(key, direction);
    if (old === direction) return;
    const held = [...inputs.current.values()];
    if (old && !held.includes(old)) callback.current(old, false);
    if (direction && held.filter((value) => value === direction).length === 1)
      callback.current(direction, true);
  }
  useEffect(() => {
    const heldInputs = inputs.current;
    const clear = () => {
      const held = new Set(heldInputs.values());
      heldInputs.clear();
      for (const value of held) if (value) callback.current(value, false);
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
    <div className="pig-touch-movement" aria-label="Rörelse på pekskärm">
      <div className="pig-touch-pad" ref={pad}>
        {directions.map((d) => (
          <GameButton
            className={`pig-touch-${d.direction}`}
            key={d.direction}
            icon={d.icon}
            aria-label={d.label}
            data-direction={d.direction}
            variant="icon"
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              update(`pointer-${e.pointerId}`, d.direction);
            }}
            onPointerMove={(e) => {
              const key = `pointer-${e.pointerId}`;
              if (!inputs.current.has(key)) return;
              const hit = document
                .elementFromPoint(e.clientX, e.clientY)
                ?.closest("[data-direction]");
              const next = directions.find(
                (item) => item.direction === hit?.getAttribute("data-direction"),
              );
              update(key, hit && pad.current?.contains(hit) && next ? next.direction : null);
            }}
            onPointerUp={(e) => update(`pointer-${e.pointerId}`, null, true)}
            onPointerCancel={(e) => update(`pointer-${e.pointerId}`, null, true)}
            onLostPointerCapture={(e) => update(`pointer-${e.pointerId}`, null, true)}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                update(`keyboard-${d.direction}`, d.direction);
              }
            }}
            onKeyUp={(e) => {
              if (e.key === " " || e.key === "Enter") update(`keyboard-${d.direction}`, null, true);
            }}
            onBlur={() => update(`keyboard-${d.direction}`, null, true)}
          />
        ))}
      </div>
      <div className="pig-touch-actions">
        <GameButton
          aria-label="Interagera"
          icon="hud.context.interact"
          variant="icon"
          onClick={onInteract}
        />
      </div>
    </div>
  );
}
