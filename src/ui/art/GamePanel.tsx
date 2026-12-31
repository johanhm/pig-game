import { forwardRef, type HTMLAttributes } from "react";
export type GameMotif = "pig" | "owl" | "hedgehog" | "hare" | "beaver" | "mole" | "swallow" | "ox";
export interface GamePanelProps extends HTMLAttributes<HTMLDivElement> {
  variant?: "hud" | "paper" | "modal";
  motif?: GameMotif;
}
export const GamePanel = forwardRef<HTMLDivElement, GamePanelProps>(function GamePanel(
  { variant = "hud", motif = variant === "paper" ? "owl" : "pig", className, children, ...props },
  ref,
) {
  return (
    <div
      ref={ref}
      {...props}
      data-game-motif={motif}
      className={["game-panel", `game-panel--${variant}`, className].filter(Boolean).join(" ")}
    >
      {children}
    </div>
  );
});
