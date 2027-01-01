import { useState } from "react";
import type { ActivityAction } from "../../domain/activities";
import type { GardenCrop } from "../../domain/activities/garden";
import type { RecipeId, FarmShopItem } from "../../domain/activities/pantry";
import type { FarmShopSource } from "../../domain/activities/farmShop";
import { GameButton } from "../art";
import "./pantry.css";
type Stock<I extends FarmShopItem> = {
  readonly id: I;
  readonly name: string;
  readonly unit: string;
  readonly icon: string;
  readonly available: number;
  readonly price: number;
};
export interface FarmShopCards {
  readonly balance: number;
  readonly produce: readonly Stock<GardenCrop>[];
  readonly preserves: readonly (Stock<RecipeId> & { readonly stored: number })[];
  readonly eggs: { readonly id: "egg"; readonly available: number; readonly price: number };
}
type Sale = {
  item: FarmShopItem;
  source: FarmShopSource;
  name: string;
  unit: string;
  price: number;
};
export function FarmShopPanel({
  cards,
  onAction,
}: {
  cards: FarmShopCards;
  onAction: (a: ActivityAction) => void;
}) {
  const [pending, setPending] = useState<Sale | null>(null);
  const items = [
    { ...cards.eggs, name: "Ägg", unit: "ägg", icon: "🥚", stored: 0 },
    ...cards.produce.map((c) => ({ ...c, stored: 0 })),
    ...cards.preserves,
  ];
  const pendingStock = pending ? items.find((c) => c.id === pending.item) : undefined;
  const canSell =
    !!pending &&
    !!pendingStock &&
    (pending.source === "cellar" ? pendingStock.stored : pendingStock.available) > 0;
  return (
    <section className="pantry-panel farm-shop-panel" aria-label="Gårdsbutikens varor">
      <p className="pantry-note">
        🪙 <strong role="status">Plånbok: {cards.balance.toLocaleString("sv-SE")} mynt</strong>.
        Bara låtsaspengar i spelet.
      </p>
      {pending && (
        <section className="pantry-note" role="group" aria-label="Bekräfta försäljning">
          <p>
            Sälj 1 {pending.unit} ({pending.name.toLowerCase()}){" "}
            {pending.source === "cellar" ? "från källaren" : "från dina tillgängliga varor"} för{" "}
            {pending.price} mynt?
          </p>
          <GameButton
            variant="primary"
            disabled={!canSell}
            onClick={() => {
              if (!canSell) return;
              onAction({
                type: "sell",
                id: "farm-shop",
                item: pending.item,
                source: pending.source,
              });
              setPending(null);
            }}
          >
            Bekräfta försäljning
          </GameButton>
          <GameButton onClick={() => setPending(null)}>Avbryt</GameButton>
        </section>
      )}
      <div className="pantry-list">
        {items.map((c) => (
          <article key={c.id} className="pantry-card pantry-storage-card">
            <span className="pantry-icon" aria-hidden="true">
              {c.icon}
            </span>
            <div>
              <strong>{c.name}</strong>
              <small>
                {c.available} tillgängliga · {c.price} mynt per {c.unit}
              </small>
              {c.stored > 0 && <small>{c.stored} i källaren</small>}
            </div>
            <div className="pantry-storage-actions">
              <GameButton
                disabled={c.available < 1 || pending !== null}
                aria-label={`Sälj ${c.name.toLowerCase()}`}
                onClick={() =>
                  setPending({
                    item: c.id,
                    source: "available",
                    name: c.name,
                    unit: c.unit,
                    price: c.price,
                  })
                }
              >
                Sälj
              </GameButton>
              {c.stored > 0 && (
                <GameButton
                  disabled={pending !== null}
                  aria-label={`Sälj ${c.name.toLowerCase()} från källaren`}
                  onClick={() =>
                    setPending({
                      item: c.id,
                      source: "cellar",
                      name: c.name,
                      unit: c.unit,
                      price: c.price,
                    })
                  }
                >
                  Från källaren
                </GameButton>
              )}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
