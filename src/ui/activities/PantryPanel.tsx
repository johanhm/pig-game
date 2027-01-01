import type { GardenCrop } from "../../domain/activities/garden";
import type { PantryId, PantryItem, RecipeId } from "../../domain/activities/pantry";
import type { ActivityAction } from "../../domain/activities";
import { GameButton } from "../art";
import "./pantry.css";
interface StockCard<I extends PantryItem> {
  readonly id: I;
  readonly name: string;
  readonly icon: string;
  readonly unit: string;
  readonly available: number;
  readonly stored: number;
}
export interface PantryCards {
  readonly produce: readonly StockCard<GardenCrop>[];
  readonly preserves: readonly (StockCard<RecipeId> & {
    readonly ingredient: string;
    readonly ingredients: number;
  })[];
}
export function PantryPanel({
  id,
  cards,
  onAction,
}: {
  id: PantryId;
  cards: PantryCards;
  onAction: (a: ActivityAction) => void;
}) {
  if (id === "preserve-kitchen")
    return (
      <section className="pantry-panel" aria-label="Recept från egen skörd">
        <h3>Receptbok</h3>
        <div className="pantry-list">
          {cards.preserves.map((r) => (
            <article key={r.id} className="pantry-card">
              <span className="pantry-icon" aria-hidden="true">
                {r.icon}
              </span>
              <div>
                <strong>{r.name}</strong>
                <small>
                  1 korg {r.ingredient.toLowerCase()} · {r.ingredients}{" "}
                  {r.ingredients === 1 ? "korg tillgänglig" : "korgar tillgängliga"}
                </small>
                <small>
                  Färdiga: {r.available} · i källaren: {r.stored}
                </small>
              </div>
              <GameButton
                disabled={r.ingredients < 1}
                aria-label={`Gör ${r.name.toLowerCase()}`}
                onClick={() => onAction({ type: "prepare", id, recipe: r.id })}
              >
                Gör en {r.unit}
              </GameButton>
            </article>
          ))}
        </div>
        <p role="status">
          Färdiga burkar och flaskor: {cards.preserves.reduce((a, r) => a + r.available, 0)}.
        </p>
      </section>
    );
  const produce = cards.produce.filter((c) => c.available + c.stored > 0),
    preserves = cards.preserves.filter((c) => c.available + c.stored > 0);
  function shelf(title: string, items: readonly StockCard<PantryItem>[]) {
    return (
      <section className="pantry-shelf">
        <h3>{title}</h3>
        {items.length === 0 ? (
          <p>Inget att lagra ännu.</p>
        ) : (
          items.map((r) => (
            <article className="pantry-card pantry-storage-card" key={r.id}>
              <span className="pantry-icon" aria-hidden="true">
                {r.icon}
              </span>
              <div>
                <strong>{r.name}</strong>
                <small>
                  Tillgängligt: {r.available} · i källaren: {r.stored}
                </small>
              </div>
              <div className="pantry-storage-actions">
                <GameButton
                  disabled={!r.available}
                  aria-label={`Lagra ${r.name.toLowerCase()}`}
                  onClick={() =>
                    onAction({ type: "cellar", id: "root-cellar", item: r.id, deposit: true })
                  }
                >
                  Lagra
                </GameButton>
                <GameButton
                  disabled={!r.stored}
                  aria-label={`Hämta ${r.name.toLowerCase()}`}
                  onClick={() =>
                    onAction({ type: "cellar", id: "root-cellar", item: r.id, deposit: false })
                  }
                >
                  Hämta
                </GameButton>
              </div>
            </article>
          ))
        )}
      </section>
    );
  }
  return (
    <section className="pantry-panel" aria-label="Jordkällarens lager">
      <p className="pantry-note">
        Svalt och tryggt hela året. Skörden du hämtar kan användas i köket igen.
      </p>
      {shelf("Skördekorgar", produce)}
      {shelf("Burkar och flaskor", preserves)}
      <p role="status">
        I jordkällaren: korgar {produce.reduce((s, r) => s + r.stored, 0)} · burkar och flaskor{" "}
        {preserves.reduce((s, r) => s + r.stored, 0)}.
      </p>
    </section>
  );
}
