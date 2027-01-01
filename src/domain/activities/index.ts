import {
  cellarId,
  kitchenId,
  decodePantry,
  emptyPantry,
  preparePreserve,
  moveCellar,
  type PantrySession,
  type PantryProgress,
  type PantryItem,
  type RecipeId,
  type PantryId,
} from "./pantry";
import type { Season } from "../season";
import {
  gardenId,
  decodeGarden,
  openGarden,
  tendGarden,
  type GardenPlotIndex,
  type GardenSession,
} from "./garden";
/** Optional toys and everyday activities never gate story or navigation. */
export const puzzleIds = ["toy-ball-target", "balance-scale", "toy-gate"] as const;
export type PuzzleId = (typeof puzzleIds)[number];
export type EverydayId = "fika" | "rest" | "squeaky-drawer";
export type ActivityId = PuzzleId | EverydayId | typeof gardenId | PantryId;
export type Direction = "up" | "down" | "left" | "right";
export type QuarterTurn = 0 | 1 | 2 | 3;
export type Weight = 1 | 2 | 3;
export type WeightPosition = "table" | "left" | "right";
export type BlockIndex = 0 | 1 | 2;

export interface BoardCell {
  readonly x: number;
  readonly y: number;
}
export interface BallSession {
  readonly id: "toy-ball-target";
  readonly ball: BoardCell;
  readonly won: boolean;
}
export interface BalanceSession {
  readonly id: "balance-scale";
  readonly positions: Readonly<Record<Weight, WeightPosition>>;
  readonly won: boolean;
}
export interface GateSession {
  readonly id: "toy-gate";
  readonly turns: readonly [QuarterTurn, QuarterTurn, QuarterTurn];
  readonly won: boolean;
}
export interface EverydaySession {
  readonly id: EverydayId;
  readonly performed: boolean;
}
export type ActivitySession =
  BallSession | BalanceSession | GateSession | EverydaySession | GardenSession | PantrySession;
export interface ActivityProgress {
  readonly schemaVersion: 1;
  readonly completed: readonly PuzzleId[];
  readonly garden?: GardenSession;
  readonly pantry?: PantryProgress;
}
export interface ActivityState {
  readonly progress: ActivityProgress;
  /** A board or household action is temporary. Never persist an occupied activity. */
  readonly active: ActivitySession | null;
}
export type ActivityAction =
  | { readonly type: "enter"; readonly id: ActivityId; readonly season?: Season }
  | { readonly type: "tend"; readonly id: typeof gardenId; readonly plot: GardenPlotIndex }
  | { readonly type: "prepare"; readonly id: typeof kitchenId; readonly recipe: RecipeId }
  | {
      readonly type: "cellar";
      readonly id: typeof cellarId;
      readonly item: PantryItem;
      readonly deposit: boolean;
    }
  | { readonly type: "leave"; readonly id: ActivityId }
  | { readonly type: "reset"; readonly id: ActivityId }
  | { readonly type: "perform"; readonly id: EverydayId }
  | { readonly type: "roll"; readonly id: "toy-ball-target"; readonly direction: Direction }
  | {
      readonly type: "place-weight";
      readonly id: "balance-scale";
      readonly weight: Weight;
      readonly position: WeightPosition;
    }
  | { readonly type: "rotate"; readonly id: "toy-gate"; readonly block: BlockIndex };

export const ballBoard = {
  size: 5,
  start: { x: 0, y: 2 },
  goal: { x: 4, y: 2 },
  rocks: [
    { x: 1, y: 1 },
    { x: 2, y: 2 },
    { x: 3, y: 3 },
  ],
} as const;
export const gatePattern: readonly [QuarterTurn, QuarterTurn, QuarterTurn] = [1, 3, 2];
export const weights: readonly Weight[] = [1, 2, 3];
const everydayIds: readonly EverydayId[] = ["fika", "rest", "squeaky-drawer"];

export function isActivityId(value: unknown): value is ActivityId {
  return (
    typeof value === "string" &&
    ([...puzzleIds, ...everydayIds, gardenId, kitchenId, cellarId] as readonly string[]).includes(
      value,
    )
  );
}

function isPuzzleId(value: unknown): value is PuzzleId {
  return typeof value === "string" && (puzzleIds as readonly string[]).includes(value);
}
export function decodeActivityProgress(value: unknown): ActivityProgress | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("schemaVersion" in value) ||
    value.schemaVersion !== 1 ||
    !("completed" in value) ||
    !Array.isArray(value.completed)
  )
    return null;
  if (
    !value.completed.every(isPuzzleId) ||
    new Set(value.completed).size !== value.completed.length
  )
    return null;
  const completed = value.completed;
  const garden = "garden" in value ? decodeGarden(value.garden) : null;
  const pantry = "pantry" in value ? decodePantry(value.pantry, garden ?? undefined) : null;
  if ("pantry" in value && !pantry) return null;
  return {
    schemaVersion: 1,
    completed: puzzleIds.filter((id) => completed.includes(id)),
    ...(garden ? { garden } : {}),
    ...(pantry ? { pantry } : {}),
  };
}

export function createActivityState(
  progress: ActivityProgress = { schemaVersion: 1, completed: [] },
): ActivityState {
  return { progress, active: null };
}

function begin(id: ActivityId, season: Season = "spring", garden?: GardenSession): ActivitySession {
  switch (id) {
    case gardenId:
      return openGarden(season, garden);
    case kitchenId:
    case cellarId:
      return { id };
    case "toy-ball-target":
      return { id, ball: ballBoard.start, won: false };
    case "balance-scale":
      return { id, positions: { 1: "table", 2: "table", 3: "table" }, won: false };
    case "toy-gate":
      return { id, turns: [0, 0, 0], won: false };
    default:
      return { id, performed: false };
  }
}

function sameCell(a: BoardCell, b: BoardCell): boolean {
  return a.x === b.x && a.y === b.y;
}

function adjacent(cell: BoardCell, direction: Direction): BoardCell {
  switch (direction) {
    case "up":
      return { ...cell, y: cell.y - 1 };
    case "down":
      return { ...cell, y: cell.y + 1 };
    case "left":
      return { ...cell, x: cell.x - 1 };
    case "right":
      return { ...cell, x: cell.x + 1 };
    default:
      return cell;
  }
}

export function scaleTotals(positions: BalanceSession["positions"]): {
  readonly left: number;
  readonly right: number;
} {
  return {
    left: weights.reduce((sum, weight) => sum + (positions[weight] === "left" ? weight : 0), 0),
    right: weights.reduce((sum, weight) => sum + (positions[weight] === "right" ? weight : 0), 0),
  };
}

function nextTurn(turn: QuarterTurn): QuarterTurn {
  switch (turn) {
    case 0:
      return 1;
    case 1:
      return 2;
    case 2:
      return 3;
    case 3:
      return 0;
  }
}

function updateSession(state: ActivityState, active: ActivitySession): ActivityState {
  const solved = "won" in active && active.won && !state.progress.completed.includes(active.id);
  return {
    active,
    progress:
      solved && "won" in active
        ? {
            ...state.progress,
            completed: puzzleIds.filter(
              (id) => id === active.id || state.progress.completed.includes(id),
            ),
          }
        : state.progress,
  };
}

export function reduceActivity(state: ActivityState, action: ActivityAction): ActivityState {
  if (action.type === "enter") {
    return state.active === null && isActivityId(action.id)
      ? { ...state, active: begin(action.id, action.season, state.progress.garden) }
      : state;
  }
  const active = state.active;
  // Stale inputs from another toy cannot affect the current board.
  if (!active || active.id !== action.id) return state;
  if (action.type === "leave") return { ...state, active: null };
  if (
    action.type === "reset" &&
    (active.id === gardenId || active.id === kitchenId || active.id === cellarId)
  )
    return state;
  if (action.type === "reset")
    return {
      ...state,
      active: begin(active.id),
    };
  switch (action.type) {
    case "prepare":
    case "cellar": {
      const pantry = state.progress.pantry ?? emptyPantry();
      const next =
        action.type === "prepare"
          ? preparePreserve(pantry, state.progress.garden, action.recipe)
          : moveCellar(pantry, state.progress.garden, action.item, action.deposit);
      return next === pantry ? state : { ...state, progress: { ...state.progress, pantry: next } };
    }
    case "tend": {
      if (active.id !== gardenId) return state;
      const garden = tendGarden(active, action.plot);
      return garden === active
        ? state
        : { active: garden, progress: { ...state.progress, garden } };
    }
    case "perform":
      return "performed" in active
        ? { ...state, active: { ...active, performed: !active.performed } }
        : state;
    case "roll": {
      if (active.id !== "toy-ball-target" || active.won) return state;
      const ball = adjacent(active.ball, action.direction);
      if (
        sameCell(ball, active.ball) ||
        ball.x < 0 ||
        ball.y < 0 ||
        ball.x >= ballBoard.size ||
        ball.y >= ballBoard.size ||
        ballBoard.rocks.some((rock) => sameCell(rock, ball))
      )
        return state;
      return updateSession(state, { ...active, ball, won: sameCell(ball, ballBoard.goal) });
    }
    case "place-weight": {
      if (
        active.id !== "balance-scale" ||
        active.won ||
        !weights.includes(action.weight) ||
        !["table", "left", "right"].includes(action.position) ||
        active.positions[action.weight] === action.position
      )
        return state;
      const positions = { ...active.positions, [action.weight]: action.position };
      const { left, right } = scaleTotals(positions);
      return updateSession(state, { ...active, positions, won: left === 3 && right === 3 });
    }
    case "rotate": {
      if (active.id !== "toy-gate" || active.won || ![0, 1, 2].includes(action.block)) return state;
      const turns: [QuarterTurn, QuarterTurn, QuarterTurn] = [...active.turns];
      turns[action.block] = nextTurn(turns[action.block]);
      return updateSession(state, {
        ...active,
        turns,
        won: turns.every((turn, index) => turn === gatePattern[index]),
      });
    }
  }
}
