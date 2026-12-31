import { gameIcons, type GameIconName } from "./icons";
import type { IconTone } from "./icons";
import { Fragment, useId } from "react";
const tone: Readonly<Record<IconTone, string>> = {
  brass: "var(--game-brass-light, #E4C57E)",
  spruce: "var(--game-spruce, #5D8265)",
  falu: "var(--game-falu, #9E483C)",
  paper: "var(--game-paper, #F7EAD0)",
  rose: "#CD9981",
  blue: "#86ADB6",
  stone: "#A4A59B",
  wood: "#B98A65",
};
export interface GameIconProps {
  name: GameIconName;
  size?: number | string;
  className?: string;
  title?: string;
}
/** Render one original 24-unit semantic pictogram. Icons inside buttons are
 * decorative; a standalone icon can opt into a live accessible name. */
export function GameIcon({ name, size = 24, className, title }: GameIconProps) {
  const id = useId();
  const layers = gameIcons[name];
  const hasEnamel = layers.some((layer) => layer.fill !== undefined && layer.fill !== "current");
  const light = (fill: IconTone | "current" | undefined) =>
    fill !== undefined && ["paper", "brass", "stone", "wood", "blue", "rose"].includes(fill);
  return (
    <svg
      className={["game-icon", className].filter(Boolean).join(" ")}
      data-game-icon={name}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden={title ? undefined : true}
      role={title ? "img" : undefined}
      aria-labelledby={title ? id : undefined}
      focusable="false"
    >
      {title ? <title id={id}>{title}</title> : null}
      {layers.map((layer, index) => (
        <Fragment key={`${name}-${index}`}>
          {/* Tiny dark engraving keyline keeps semantic detail legible on
              lighter enamel as well as over dark cloth; no bitmap effect. */}
          {hasEnamel && !layer.fill && layer.outline !== false ? (
            <path
              d={layer.d}
              stroke="var(--game-paper-ink, #2D2924)"
              strokeWidth={(layer.strokeWidth ?? 1.75) + 0.8}
              fill="none"
            />
          ) : null}
          <path
            d={layer.d}
            stroke={
              layer.outline === false
                ? "none"
                : light(layer.fill)
                  ? "var(--game-paper-ink, #2D2924)"
                  : "currentColor"
            }
            strokeWidth={layer.strokeWidth ?? 1.75}
            fill={
              layer.fill === "current" ? "currentColor" : layer.fill ? tone[layer.fill] : "none"
            }
          />
        </Fragment>
      ))}
    </svg>
  );
}
