import { GameButton } from "../art";
import {
  careId,
  type AnimalCareSession,
  type AnimalCareProgress,
  type AnimalCareTask,
} from "../../domain/activities/animalCare";
import type { ActivityAction } from "../../domain/activities";
import "./pantry.css";
export function AnimalCarePanel({
  session,
  care,
  onAction,
}: {
  session: AnimalCareSession;
  care: AnimalCareProgress;
  onAction: (a: ActivityAction) => void;
}) {
  const evening = session.phase === "evening" || session.phase === "night";
  const tasks: readonly {
    id: AnimalCareTask;
    icon: string;
    label: string;
    description: string;
    done: boolean;
    allowed: boolean;
  }[] = [
    {
      id: "feed",
      icon: "🌾",
      label: "Mata djuren",
      description: "Fyll på hö, grönsaker och hönsfoder åt kon, grisarna, kaninerna och hönsen.",
      done: care.fed,
      allowed: true,
    },
    {
      id: "eggs",
      icon: "🥚",
      label: "Plocka ägg",
      description: "Hämta dagens två ägg ur hönsens reden.",
      done: care.eggsCollected,
      allowed: true,
    },
    {
      id: "shelter",
      icon: "🌙",
      label: "Natta djuren",
      description: evening
        ? "Led in djuren i deras skyddade sovplatser och gör i ordning för natten."
        : "Tillgänglig på kvällen, när djuren ska komma till ro.",
      done: care.sheltered,
      allowed: evening,
    },
  ];
  return (
    <section className="pantry-panel" aria-label="Dagens djurskötsel">
      <h3>Dag {care.day}</h3>
      <div className="pantry-list">
        {tasks.map((task) => (
          <article className="pantry-card" key={task.id}>
            <span className="pantry-icon" aria-hidden="true">
              {task.icon}
            </span>
            <div>
              <strong>{task.label}</strong>
              <small>{task.description}</small>
              <small>
                {task.done
                  ? "✓ Klart för i dag"
                  : task.allowed
                    ? "Redo att göra"
                    : "Vänta till kvällen"}
              </small>
            </div>
            <GameButton
              disabled={task.done || !task.allowed}
              aria-label={task.label}
              onClick={() => onAction({ type: "care", id: careId, task: task.id })}
            >
              {task.done ? "Klart" : "Gör"}
            </GameButton>
          </article>
        ))}
      </div>
      <p role="status">
        {tasks.every((task) => task.done)
          ? "Alla dagens sysslor är klara! Knorr, knorr."
          : `Dagens sysslor: ${tasks.filter((task) => task.done).length} av ${tasks.length}.`}
      </p>
      <p>Plockade ägg totalt: {care.totals.eggs}</p>
    </section>
  );
}
