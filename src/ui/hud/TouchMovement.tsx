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
  return (
    <div className="pig-touch-movement" aria-label="Rörelse på pekskärm">
      <div className="pig-touch-pad">
        {directions.map((d) => (
          <GameButton
            className={`pig-touch-${d.direction}`}
            key={d.direction}
            icon={d.icon}
            aria-label={d.label}
            variant="icon"
            onPointerDown={(e) => {
              e.preventDefault();
              e.currentTarget.setPointerCapture?.(e.pointerId);
              onDirection(d.direction, true);
            }}
            onPointerUp={() => onDirection(d.direction, false)}
            onPointerCancel={() => onDirection(d.direction, false)}
            onLostPointerCapture={() => onDirection(d.direction, false)}
            onKeyDown={(e) => {
              if (e.key === " " || e.key === "Enter") {
                e.preventDefault();
                onDirection(d.direction, true);
              }
            }}
            onKeyUp={() => onDirection(d.direction, false)}
            onBlur={() => onDirection(d.direction, false)}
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
