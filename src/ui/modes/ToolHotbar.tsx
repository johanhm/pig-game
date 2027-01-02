import { useEffect, useId, useRef, useState } from "react";
import { GameButton, GameIcon, GamePanel, type GameIconName } from "../art";
import "./modeHud.css";
export interface ToolHudAction {
  readonly label: string;
  readonly icon?: GameIconName;
  readonly onAction: () => void;
  readonly active?: boolean;
  readonly disabled?: boolean;
  readonly keyHint?: string;
}
/** The App supplies supported tools and current selection. No speculative tools,
 * or second selection state. Hotkeys call the same supplied action as clicks.
 * All viewports use a bounded disclosure for less frequently used real actions, not a horizontally scrolling page. */
export function ToolHotbar({
  tools,
  className,
  keyboardEnabled = true,
}: {
  tools: readonly ToolHudAction[];
  keyboardEnabled?: boolean;
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  const more = useRef<HTMLButtonElement>(null);
  const disclosure = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!expanded) return;
    function closeOutside(event: PointerEvent) {
      if (event.target instanceof Node && !disclosure.current?.contains(event.target))
        setExpanded(false);
    }
    window.addEventListener("pointerdown", closeOutside);
    return () => window.removeEventListener("pointerdown", closeOutside);
  }, [expanded]);
  useEffect(() => {
    if (!keyboardEnabled) return;
    function handleKey(event: KeyboardEvent) {
      if (
        event.defaultPrevented ||
        event.repeat ||
        event.isComposing ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        event.shiftKey ||
        (event.target instanceof Element &&
          event.target.closest(
            "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=textbox]",
          ))
      )
        return;
      const tool = tools.find((action) => action.keyHint === event.key);
      if (!tool || tool.disabled) return;
      event.preventDefault();
      tool.onAction();
      setExpanded(false);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [tools, keyboardEnabled]);
  if (!tools.length) return null;
  const hasNumbered = tools.some((tool) => !!tool.keyHint);
  const compact = new Set(
    tools.flatMap((tool, index) =>
      (hasNumbered ? !!tool.keyHint || tool.icon === "tool.magnifier" : index < 3) ? [index] : [],
    ),
  );
  const remaining = tools.length > compact.size;
  return (
    <div
      ref={disclosure}
      className={["mode-tool-hotbar", className].filter(Boolean).join(" ")}
      role="group"
      aria-label="Verktyg"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget))
          setExpanded(false);
      }}
    >
      <div className="game-toolbelt">
        {tools.map(
          (tool, index) =>
            compact.has(index) && (
              <GameButton
                key={tool.label}
                icon={tool.icon}
                active={tool.active}
                disabled={tool.disabled}
                className="game-tool-slot game-tool-slot--compact"
                aria-label={tool.label}
                title={tool.keyHint ? `${tool.keyHint} · ${tool.label}` : tool.label}
                aria-keyshortcuts={tool.keyHint}
                onClick={() => {
                  tool.onAction();
                  setExpanded(false);
                }}
              >
                {tool.keyHint ? <span className="game-tool-slot__key">{tool.keyHint}</span> : null}
                <span className="game-tool-slot__label">{tool.label}</span>
              </GameButton>
            ),
        )}
        {remaining ? (
          <GameButton
            ref={more}
            variant="icon"
            className="game-tool-more"
            aria-label="Fler verktyg"
            active={tools.some((tool, index) => !compact.has(index) && !!tool.active)}
            title="Fler verktyg"
            aria-expanded={expanded}
            aria-controls={expanded ? id : undefined}
            onClick={() => setExpanded(!expanded)}
          >
            Mer
          </GameButton>
        ) : null}
      </div>
      {expanded && remaining ? (
        <GamePanel motif="mole" className="game-tool-expanded" id={id}>
          {tools.map((tool, index) =>
            compact.has(index) ? null : (
              <GameButton
                key={tool.label}
                icon={tool.icon}
                active={tool.active}
                disabled={tool.disabled}
                onClick={() => {
                  more.current?.focus();
                  tool.onAction();
                  setExpanded(false);
                }}
              >
                {tool.label}
              </GameButton>
            ),
          )}
        </GamePanel>
      ) : null}
    </div>
  );
}
export type ResourceKind = "soil" | "stone" | "wood" | "gem";
export interface ResourceView {
  readonly kind: ResourceKind;
  readonly count: number;
  readonly available?: number;
  readonly used?: number;
}
const resourceArt: Readonly<Record<ResourceKind, { label: string; icon: GameIconName }>> = {
  soil: { label: "Jord", icon: "resource.soil" },
  stone: { label: "Sten", icon: "resource.stone" },
  wood: { label: "Trä", icon: "resource.wood" },
  gem: { label: "Kristaller", icon: "resource.gem" },
};
/** Committed authoritative inventory only. UI never grants or reserves materials. */
export function ResourcePouch({
  resources,
  onClose,
  pending = false,
}: {
  resources: readonly ResourceView[] | null;
  onClose?: () => void;
  pending?: boolean;
}) {
  return (
    <GamePanel
      motif="mole"
      variant="paper"
      className="game-resource-pouch"
      role="region"
      aria-label="Väskan"
    >
      <header>
        <h2>
          <GameIcon name="inventory.pouch" size={28} /> Väskan
        </h2>
        {onClose && (
          <GameButton
            variant="icon"
            icon="menu.close"
            aria-label="Stäng väskan"
            onClick={onClose}
          />
        )}
      </header>
      {resources === null ? (
        <p role="status">Läser sparade material…</p>
      ) : resources.length === 0 ? (
        <p>Inga material samlade ännu.</p>
      ) : (
        <ul>
          {resources.map(({ kind, count, available, used }) => (
            <li key={kind}>
              <GameIcon name={resourceArt[kind].icon} size={34} />
              <span>
                <strong>{resourceArt[kind].label}</strong>
                {available !== undefined && used !== undefined ? (
                  <small>
                    {available} tillgängliga · {used} använda
                  </small>
                ) : null}
              </span>
              <output aria-label={`${resourceArt[kind].label}, samlat antal`}>{count}</output>
            </li>
          ))}
        </ul>
      )}
      {pending ? (
        <p role="status">
          <GameIcon name="status.saving" /> Sparar ändringen…
        </p>
      ) : null}
    </GamePanel>
  );
}
