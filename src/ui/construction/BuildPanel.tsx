import { useRef } from "react";
import type { BuildCost, BuildPreview, PieceId } from "../../domain/construction";
import "./construction.css";

export type BuildIntent =
  | { readonly type: "select"; readonly piece: PieceId }
  | { readonly type: "rotate" }
  | { readonly type: "place" }
  | { readonly type: "cancel" }
  | { readonly type: "remove"; readonly entityId: string }
  | { readonly type: "replant"; readonly entityId: string };
export interface BuildPanelProps {
  readonly view: {
    readonly preview: BuildPreview;
    readonly statusText: string;
    readonly options: readonly {
      readonly piece: PieceId;
      readonly name: string;
      readonly description: string;
      readonly cost: BuildCost;
    }[];
  };
  readonly onIntent: (intent: BuildIntent) => void;
  readonly removeTargetId?: string;
  readonly replantTargetId?: string;
  /** True while an authoritative commit is pending; never spend optimistically. */
  readonly pending?: boolean;
}
function Cost({ cost }: { cost: BuildCost }) {
  return (
    <span>
      Trä {cost.wood} · Sten {cost.stone}
    </span>
  );
}
export function BuildPanel({
  view,
  onIntent,
  removeTargetId,
  replantTargetId,
  pending = false,
}: BuildPanelProps) {
  const { preview, options, statusText } = view;
  const panel = useRef<HTMLElement>(null);
  function mutate(intent: BuildIntent) {
    panel.current?.focus();
    onIntent(intent);
  }
  return (
    <section
      className="build-panel"
      ref={panel}
      tabIndex={0}
      aria-label="Byggverktyg"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation();
          event.preventDefault();
          onIntent({ type: "cancel" });
        }
      }}
    >
      <header>
        <h2>Bygg något roligt</h2>
        <button type="button" onClick={() => onIntent({ type: "cancel" })}>
          Lägg undan verktyget
        </button>
      </header>
      <p>
        {preview.available ? (
          <>
            <strong>Material kvar: </strong>
            <Cost cost={preview.available} />
          </>
        ) : (
          "Material kan inte läsas just nu."
        )}
      </p>
      <div className="build-options" role="group" aria-label="Välj byggdel">
        {options.map((option) => (
          <button
            type="button"
            key={option.piece}
            aria-pressed={option.piece === preview.piece}
            disabled={pending}
            onClick={() => onIntent({ type: "select", piece: option.piece })}
          >
            <strong>{option.name}</strong>
            <span>{option.description}</span>
            <Cost cost={option.cost} />
          </button>
        ))}
      </div>
      <div
        className="build-footprint"
        style={{ gridTemplateColumns: `repeat(${preview.size[0]}, 1.15rem)` }}
        aria-label={`Byggyta ${preview.size[0]} gånger ${preview.size[2]} rutor, höjd ${preview.size[1]}`}
      >
        {Array.from({ length: preview.size[0] * preview.size[2] }, (_, index) => (
          <span key={index} aria-hidden="true">
            ■
          </span>
        ))}
      </div>
      <p>Riktning: {preview.rotation * 90}°</p>
      <p role="status">{pending ? "Bygget sparas…" : statusText}</p>
      <div className="build-actions">
        <button type="button" disabled={pending} onClick={() => onIntent({ type: "rotate" })}>
          Vrid 90°
        </button>
        <button
          type="button"
          disabled={pending || preview.status !== "ready"}
          onClick={() => mutate({ type: "place" })}
        >
          Bygg här
        </button>
        {removeTargetId && (
          <button
            type="button"
            disabled={pending}
            onClick={() => mutate({ type: "remove", entityId: removeTargetId })}
          >
            Ta bort bygget
          </button>
        )}
        {replantTargetId && (
          <button
            type="button"
            disabled={pending}
            onClick={() => mutate({ type: "replant", entityId: replantTargetId })}
          >
            Plantera tillbaka trädet
          </button>
        )}
      </div>
    </section>
  );
}
