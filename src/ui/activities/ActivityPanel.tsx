import { MushroomPanel, MushroomKitchen, MushroomCellar } from "./MushroomPanel";
import { mushroomId, type MushroomProgress } from "../../domain/activities/mushrooms";
import { isHomeSideQuest } from "../../domain/activities/sideQuestHub";
import { HomeSideQuestPanel } from "./HomeSideQuestPanel";
import type { ProposalProgress } from "../../domain/activities/proposal";
import type { PicnicProgress } from "../../domain/activities/picnic";
import type { SharedTreeProgress } from "../../domain/activities/sharedTree";
import { AnimalCarePanel } from "./AnimalCarePanel";
import type { AnimalCareProgress } from "../../domain/activities/animalCare";
import { FarmShopPanel, type FarmShopCards } from "./FarmShopPanel";
import { PantryPanel, type PantryCards } from "./PantryPanel";
import {
  gardenComplete,
  gardenPlots,
  gardenPlotDone,
  gardenTasks,
  type GardenPlotIndex,
} from "../../domain/activities/garden";
import type { KeyboardEvent } from "react";
import {
  ballBoard,
  gatePattern,
  scaleTotals,
  weights,
  type ActivityAction,
  type ActivitySession,
  type BlockIndex,
  type Direction,
  type WeightPosition,
} from "../../domain/activities";
import "./activities.css";
import { GameButton, GameIcon, type GameIconName } from "../art";
import { ToyBoardArt, BalanceScaleArt, ToyGateArt, EverydayArt } from "./ActivityArt";

export interface ActivityPanelProps {
  readonly view: {
    readonly session: ActivitySession;
    readonly title: string;
    readonly instruction: string;
    readonly action?: string;
    readonly performed?: string;
    readonly success?: string;
    readonly pantryCards?: PantryCards;
    readonly care?: AnimalCareProgress;
    readonly mushrooms?: MushroomProgress;
    readonly proposal?: ProposalProgress;
    readonly picnic?: PicnicProgress;
    readonly sharedTree?: SharedTreeProgress;
    readonly shopCards?: FarmShopCards;
    readonly gardenCards?: readonly {
      plot: GardenPlotIndex;
      name: string;
      icon: string;
      task?: string;
      harvest: number;
    }[];
  };
  readonly onAction: (action: ActivityAction) => void;
}

const directions: readonly {
  readonly direction: Direction;
  readonly label: string;
  readonly icon: GameIconName;
  readonly key: string;
}[] = [
  { direction: "up", label: "Upp", icon: "touch.direction.north", key: "ArrowUp" },
  { direction: "left", label: "Vänster", icon: "touch.direction.west", key: "ArrowLeft" },
  { direction: "down", label: "Ned", icon: "touch.direction.south", key: "ArrowDown" },
  { direction: "right", label: "Höger", icon: "touch.direction.east", key: "ArrowRight" },
];
const pans: readonly { readonly position: WeightPosition; readonly label: string }[] = [
  { position: "left", label: "Vänster" },
  { position: "table", label: "Bord" },
  { position: "right", label: "Höger" },
];
const arrows = [
  "touch.direction.north",
  "touch.direction.east",
  "touch.direction.south",
  "touch.direction.west",
] as const;
const arrowNames = ["upp", "höger", "ned", "vänster"] as const;
const blocks: readonly BlockIndex[] = [0, 1, 2];

export function ActivityPanel({ view, onAction }: ActivityPanelProps) {
  const { session } = view;
  const won = "won" in session && session.won;
  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onAction({ type: "leave", id: session.id });
      return;
    }
    if (session.id !== "toy-ball-target") return;
    const direction = directions.find(({ key }) => key === event.key);
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    onAction({ type: "roll", id: "toy-ball-target", direction: direction.direction });
  }
  return (
    <section
      className="activity-panel game-panel game-panel--paper"
      data-game-motif={
        session.id === "toy-ball-target"
          ? "hedgehog"
          : session.id === "balance-scale"
            ? "ox"
            : session.id === "toy-gate"
              ? "beaver"
              : "hare"
      }
      aria-label={view.title}
      tabIndex={0}
      onKeyDown={onKeyDown}
    >
      <header className="activity-heading">
        <h2>
          <GameIcon name={"won" in session ? "mode.puzzle" : "mode.playground"} size={29} />
          {view.title}
        </h2>
        <GameButton icon="menu.back" onClick={() => onAction({ type: "leave", id: session.id })}>
          Tillbaka till gården
        </GameButton>
      </header>
      <p>{view.instruction}</p>
      {session.id === "toy-ball-target" && (
        <div className="activity-ball-game">
          <div
            className="activity-board"
            role="img"
            aria-label={`Boll på rad ${session.ball.y + 1}, kolumn ${session.ball.x + 1}. Målet finns på rad ${ballBoard.goal.y + 1}, kolumn ${ballBoard.goal.x + 1}. Stenar: ${ballBoard.rocks.map(({ x, y }) => `rad ${y + 1} kolumn ${x + 1}`).join(", ")}.`}
          >
            {Array.from({ length: ballBoard.size ** 2 }, (_, index) => {
              const x = index % ballBoard.size;
              const y = Math.floor(index / ballBoard.size);
              const ball = session.ball.x === x && session.ball.y === y;
              const goal = ballBoard.goal.x === x && ballBoard.goal.y === y;
              const rock = ballBoard.rocks.some((cell) => cell.x === x && cell.y === y);
              return (
                <span
                  key={index}
                  aria-hidden="true"
                  className={`activity-cell${goal ? " activity-goal" : ""}`}
                >
                  <ToyBoardArt kind={ball ? "ball" : rock ? "rock" : goal ? "goal" : "empty"} />
                </span>
              );
            })}
          </div>
          <div className="activity-arrows" aria-label="Rulla bollen">
            {directions.map(({ direction, label, icon }) => (
              <GameButton
                key={direction}
                variant="icon"
                icon={icon}
                type="button"
                disabled={won}
                aria-label={label}
                onClick={() => onAction({ type: "roll", id: "toy-ball-target", direction })}
              />
            ))}
          </div>
        </div>
      )}
      {session.id === "balance-scale" && (
        <>
          <div className="activity-scale" aria-label="Vågens vikt">
            <span>Vänster: {scaleTotals(session.positions).left}</span>
            <BalanceScaleArt
              left={scaleTotals(session.positions).left}
              right={scaleTotals(session.positions).right}
            />
            <span>Höger: {scaleTotals(session.positions).right}</span>
          </div>
          {weights.map((weight) => (
            <div
              className="activity-weight-row"
              role="group"
              aria-label={`Vikt ${weight}`}
              key={weight}
            >
              <strong>Vikt {weight}</strong>
              {pans.map(({ position, label }) => (
                <GameButton
                  type="button"
                  key={position}
                  disabled={won}
                  aria-pressed={session.positions[weight] === position}
                  onClick={() =>
                    onAction({ type: "place-weight", id: "balance-scale", weight, position })
                  }
                >
                  {label}
                </GameButton>
              ))}
            </div>
          ))}
        </>
      )}
      {session.id === "toy-gate" && (
        <>
          <div className="activity-gate" aria-label={won ? "Öppen grind" : "Stängd grind"}>
            <ToyGateArt open={won} />
          </div>
          <div className="activity-blocks" role="group" aria-label="Tre vridbara klossar">
            {blocks.map((block) => (
              <div key={block}>
                <span>
                  Skylt:{" "}
                  <span aria-label={arrowNames[gatePattern[block]]}>
                    <GameIcon name={arrows[gatePattern[block]]} />
                  </span>
                </span>
                <GameButton
                  type="button"
                  variant="icon"
                  icon={arrows[session.turns[block]]}
                  disabled={won}
                  aria-label={`Vrid kloss ${block + 1}. Pekar ${arrowNames[session.turns[block]]}, målet är ${arrowNames[gatePattern[block]]}.`}
                  onClick={() => onAction({ type: "rotate", id: "toy-gate", block })}
                />
              </div>
            ))}
          </div>
        </>
      )}
      {isHomeSideQuest(session.id) && <HomeSideQuestPanel view={view} onAction={onAction} />}
      {session.id === "seasonal-garden" && (
        <section className="activity-garden" aria-label="Fruktträd, bär och grönsaker">
          <div className="activity-garden-plots">
            {view.gardenCards?.map(({ plot, name, icon, task, harvest }) => {
              const stage = session.plots[plot]!;
              const done = gardenPlotDone(session, plot);
              return (
                <GameButton
                  key={plot}
                  type="button"
                  className={`garden-plot garden-${session.season}`}
                  disabled={done}
                  onClick={() => onAction({ type: "tend", id: session.id, plot })}
                >
                  <span aria-hidden="true">{icon}</span>
                  <strong>{name}</strong>
                  <span>
                    {done ? "✓ Klar" : task} · {stage}/{gardenTasks(session.season, plot).length}
                  </span>
                  {harvest > 0 && (
                    <small>
                      🧺 {harvest} {harvest === 1 ? "korg" : "korgar"}
                    </small>
                  )}
                </GameButton>
              );
            })}
          </div>
          <p role="status">
            {gardenComplete(session)
              ? view.success
              : `Färdiga odlingar: ${gardenPlots.filter((plot) => gardenPlotDone(session, plot)).length} av ${gardenPlots.length}`}
          </p>
          <p>🧺 Skördekorgar totalt: {session.harvest.reduce((sum, count) => sum + count, 0)}</p>
        </section>
      )}
      {session.id === "farm-shop" && view.shopCards && (
        <FarmShopPanel cards={view.shopCards} onAction={onAction} />
      )}
      {(session.id === "preserve-kitchen" || session.id === "root-cellar") && view.pantryCards && (
        <PantryPanel id={session.id} cards={view.pantryCards} onAction={onAction} />
      )}
      {session.id === mushroomId && view.mushrooms && (
        <MushroomPanel stock={view.mushrooms} onAction={onAction} />
      )}
      {session.id === "preserve-kitchen" && view.mushrooms && (
        <MushroomKitchen stock={view.mushrooms} onAction={onAction} />
      )}
      {session.id === "root-cellar" && view.mushrooms && (
        <MushroomCellar stock={view.mushrooms} onAction={onAction} />
      )}
      {session.id === "animal-care" && view.care && (
        <AnimalCarePanel session={session} care={view.care} onAction={onAction} />
      )}
      {"performed" in session && (
        <div className="activity-everyday">
          <GameButton onClick={() => onAction({ type: "perform", id: session.id })}>
            <EverydayArt id={session.id} />
            {session.performed
              ? session.id === "rest"
                ? "Res dig"
                : session.id === "squeaky-drawer"
                  ? "Stäng lådan"
                  : "Lägg tillbaka fatet"
              : view.action}
          </GameButton>
          <p role="status">{session.performed ? view.performed : ""}</p>
        </div>
      )}
      {"won" in session && (
        <>
          <p role="status" className="activity-result">
            <GameIcon name={won ? "puzzle.complete" : "puzzle.hint"} />{" "}
            {won ? view.success : "Pröva dig fram. Det gör inget om det blir fel."}
          </p>
          <GameButton
            icon="activity.retry"
            onClick={() => onAction({ type: "reset", id: session.id })}
          >
            Börja om
          </GameButton>
        </>
      )}
    </section>
  );
}
