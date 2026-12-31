import { forwardRef, type ButtonHTMLAttributes } from "react";
import { GameIcon } from "./GameIcon";
import type { GameIconName } from "./icons";
export interface GameButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "icon";
  icon?: GameIconName;
  active?: boolean;
}
export const GameButton = forwardRef<HTMLButtonElement, GameButtonProps>(function GameButton(
  { variant = "secondary", icon, active, className, children, type = "button", ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      {...props}
      type={type}
      aria-pressed={props["aria-pressed"] ?? active}
      className={[
        "game-button",
        `game-button--${variant}`,
        active ? "game-button--active" : null,
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {icon ? <GameIcon name={icon} size={variant === "icon" ? 26 : 24} /> : null}
      {children !== undefined ? <span className="game-button__label">{children}</span> : null}
    </button>
  );
});
