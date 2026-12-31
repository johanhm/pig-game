import { useId, useState } from "react";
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
 * keyboard listeners or second selection state. Narrow view uses a bounded
 * disclosure of the remaining real actions, not a horizontally scrolling page. */
export function ToolHotbar({
  tools,
  className,
}: {
  tools: readonly ToolHudAction[];
  className?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const id = useId();
  if (!tools.length) return null;
  const active = tools.findIndex((tool) => tool.active);
  const compact = new Set([0, 1, active >= 2 ? active : 2]);
  return (
    <div
      className={["mode-tool-hotbar", className].filter(Boolean).join(" ")}
      role="group"
      aria-label="Verktyg"
    >
      <div className="game-toolbelt">
        {tools.map((tool, index) => (
          <GameButton
            key={tool.label}
            icon={tool.icon}
            active={tool.active}
            disabled={tool.disabled}
            className={`game-tool-slot${compact.has(index) ? " game-tool-slot--compact" : ""}`}
            aria-label={tool.label}
            title={tool.label}
            onClick={() => {
              tool.onAction();
              setExpanded(false);
            }}
          >
            {tool.keyHint ? <span className="game-tool-slot__key">{tool.keyHint}</span> : null}
            <span className="game-tool-slot__label">{tool.label}</span>
          </GameButton>
        ))}
        {tools.length > 3 ? (
          <GameButton
            variant="icon"
            className="game-tool-more"
            aria-label="Fler verktyg"
            icon="inventory.pouch"
            aria-expanded={expanded}
            aria-controls={id}
            onClick={() => setExpanded(!expanded)}
          />
        ) : null}
      </div>
      {expanded && tools.length > 3 ? (
        <GamePanel motif="mole" className="game-tool-expanded" id={id}>
          {tools.map((tool, index) =>
            compact.has(index) ? null : (
              <GameButton
                key={tool.label}
                icon={tool.icon}
                active={tool.active}
                disabled={tool.disabled}
                onClick={() => {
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
