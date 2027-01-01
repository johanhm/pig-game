import type { FarmDiaryStockRow, FarmDiaryView } from "../../domain/activities/farmDiary";
import { GameModal } from "../shell/GameShell";
import "./farmDiary.css";

function Stock({
  title,
  rows,
  empty,
}: {
  title: string;
  rows: readonly FarmDiaryStockRow[];
  empty: string;
}) {
  return (
    <section className="farm-diary-card">
      <h3>{title}</h3>
      {rows.length ? (
        <ul className="farm-diary-stock">
          {rows.map(({ name, icon, quantity }) => (
            <li key={name}>
              <span>
                <span aria-hidden="true">{icon} </span>
                {name}
              </span>
              <strong>{quantity}</strong>
            </li>
          ))}
        </ul>
      ) : (
        <p>{empty}</p>
      )}
    </section>
  );
}

export function FarmDiary({ view, onBack }: { view: FarmDiaryView; onBack: () => void }) {
  return (
    <GameModal title="Gårdsdagbok" motif="pig" wide onBack={onBack}>
      <article className="farm-diary">
        <header className="farm-diary-cover">
          <span aria-hidden="true">🍎</span>
          <div>
            <h3>{view.farmName}</h3>
            <p>
              Dag {view.day} · {view.season}
            </p>
          </div>
        </header>
        <p>Här ser du vad ni faktiskt har gjort och vad som finns kvar att upptäcka på gården.</p>
        <div className="farm-diary-grid">
          <section className="farm-diary-card">
            <h3>Djurens sysslor idag</h3>
            <ul className="farm-diary-tasks">
              {view.careTasks.map(({ label, done, waitForEvening }) => (
                <li key={label}>
                  <span>{label}</span>
                  <strong className={done ? "farm-diary-done" : ""}>
                    {done ? "Klar" : waitForEvening ? "Till kvällen" : "Kvar"}
                  </strong>
                </li>
              ))}
            </ul>
          </section>
          <Stock
            title="Djurens dagbok hittills"
            rows={view.careTotals}
            empty="Inga djursysslor registrerade ännu."
          />
          <section className="farm-diary-card farm-diary-garden">
            <h3>Odling i {view.season.toLocaleLowerCase("sv-SE")}</h3>
            <p>
              {view.completedCrops} av {view.crops.length} odlingar klara den här säsongen.
            </p>
            <ul className="farm-diary-crops">
              {view.crops.map(({ name, icon, done, next, remaining }) => (
                <li key={name}>
                  <strong>
                    <span aria-hidden="true">{icon} </span>
                    {name}
                  </strong>
                  {done.length > 0 && (
                    <span>Gjort: {done.join(", ").toLocaleLowerCase("sv-SE")}</span>
                  )}
                  {next ? (
                    <span>
                      Nästa: {next.toLocaleLowerCase("sv-SE")} · {remaining} kvar
                    </span>
                  ) : (
                    <span className="farm-diary-done">✓ Klar för säsongen</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
          <Stock title="Skördat hittills" rows={view.harvest} empty="Inget skördat ännu." />
          <Stock
            title="Tillagat hittills"
            rows={view.prepared}
            empty="Inga konserver, sylt eller drycker tillagade ännu."
          />
          <Stock
            title="Tillgängligt i köket"
            rows={view.pantry}
            empty="Inget i köket ännu. Skörda något i trädgården."
          />
          <Stock
            title="I jordkällaren just nu"
            rows={view.cellar}
            empty="Jordkällaren är tom just nu."
          />
          <section className="farm-diary-card">
            <h3>Gårdsbutikens kassa</h3>
            <p>
              <span aria-hidden="true">🪙 </span>
              <strong>{view.coins.toLocaleString("sv-SE")} mynt</strong>
            </p>
            <p>Intjänade spelmynt från gårdens försäljning.</p>
          </section>
          <Stock title="Sålt hittills" rows={view.sales} empty="Inget sålt ännu." />
          <Stock
            title="Recept som kan tillagas nu"
            rows={view.recipesAvailable}
            empty="Fler recept blir tillgängliga när ni har skördat."
          />
        </div>
      </article>
    </GameModal>
  );
}
