import {
  mushroomId,
  mushroomSlots,
  freshMushrooms,
  preparedMushrooms,
  type MushroomProgress,
} from "../../domain/activities/mushrooms";
import type { ActivityAction } from "../../domain/activities";
import { GameButton } from "../art";
import "./pantry.css";
export function MushroomPanel({
  stock,
  onAction,
}: {
  stock: MushroomProgress;
  onAction: (a: ActivityAction) => void;
}) {
  return (
    <section className="pantry-panel" aria-label="Plocka spelsvamp">
      <div className="activity-garden-plots">
        {mushroomSlots.map((slot) => (
          <GameButton
            key={slot}
            type="button"
            className="garden-plot garden-autumn"
            disabled={stock.pickedSlots.includes(slot)}
            onClick={() => onAction({ type: "pick-mushroom", id: mushroomId, slot })}
          >
            <span aria-hidden="true">🍄</span>
            <strong>Spelsvamp {slot + 1}</strong>
            {stock.pickedSlots.includes(slot) ? "✓ Plockad" : "Plocka"}
          </GameButton>
        ))}
      </div>
      <p role="status">
        {stock.pickedSlots.length === mushroomSlots.length
          ? "Alla gläntans svampar är plockade! Kom tillbaka nästa höstdag."
          : `Plockat i dag: ${stock.pickedSlots.length} av ${mushroomSlots.length}.`}
      </p>
      <p>🧺 Färsk spelsvamp i korgen: {freshMushrooms(stock)}</p>
    </section>
  );
}
export function MushroomKitchen({
  stock,
  onAction,
}: {
  stock: MushroomProgress;
  onAction: (a: ActivityAction) => void;
}) {
  return (
    <section className="pantry-shelf" aria-label="Förvällning i spelet">
      <h3>Höstens spelsvamp</h3>
      <article className="pantry-card">
        <span aria-hidden="true" className="pantry-icon">
          🍄
        </span>
        <div>
          <strong>Förvälld spelsvamp</strong>
          <small>Spelsvamp i korgen: {freshMushrooms(stock)}</small>
          <small>
            Färdiga portioner: {preparedMushrooms(stock)} · i källaren: {stock.stored}
          </small>
        </div>
        <GameButton
          disabled={freshMushrooms(stock) < 1}
          aria-label="Förväll spelsvamp"
          onClick={() => onAction({ type: "prepare-mushroom", id: "preserve-kitchen" })}
        >
          Förväll
        </GameButton>
      </article>
      <p className="pantry-note">
        En spelportion tillagas av en plockad spelsvamp. Inget verkligt svamprecept.
      </p>
    </section>
  );
}
export function MushroomCellar({
  stock,
  onAction,
}: {
  stock: MushroomProgress;
  onAction: (a: ActivityAction) => void;
}) {
  return (
    <section className="pantry-shelf" aria-label="Lager av spelsvamp">
      <h3>Förvälld spelsvamp</h3>
      <article className="pantry-card pantry-storage-card">
        <span className="pantry-icon" aria-hidden="true">
          🍄
        </span>
        <div>
          <strong>Portioner</strong>
          <small>
            Tillgängligt: {preparedMushrooms(stock)} · i källaren: {stock.stored}
          </small>
        </div>
        <div className="pantry-storage-actions">
          <GameButton
            disabled={preparedMushrooms(stock) < 1}
            aria-label="Lagra förvälld spelsvamp"
            onClick={() => onAction({ type: "store-mushroom", id: "root-cellar", deposit: true })}
          >
            Lagra
          </GameButton>
          <GameButton
            disabled={stock.stored < 1}
            aria-label="Hämta förvälld spelsvamp"
            onClick={() => onAction({ type: "store-mushroom", id: "root-cellar", deposit: false })}
          >
            Hämta
          </GameButton>
        </div>
      </article>
    </section>
  );
}
