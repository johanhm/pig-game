import {
  mushroomId,
  mushroomPatch,
  pickMushroom,
  prepareMushroom,
  storeMushroom,
  decodeMushrooms,
  type MushroomProgress,
  type MushroomSlot,
} from "./mushrooms";
import { sideQuestHubId, type HomeQuestId, type SideQuestHubSession } from "./sideQuestHub";
import {
  sharedTreeId,
  decodeSharedTree,
  emptySharedTree,
  advanceSharedTree,
  type SharedTreeProgress,
  type SharedTreeSession,
  type SharedTreeAction,
} from "./sharedTree";
import {
  picnicId,
  decodePicnic,
  emptyPicnic,
  reducePicnic,
  type PicnicProgress,
  type PicnicSession,
  type PicnicAction,
} from "./picnic";
import {
  proposalId,
  decodeProposal,
  emptyProposal,
  isProposalRole,
  isProposalLocation,
  reduceProposal,
  type ProposalProgress,
  type ProposalSession,
  type ProposalAction,
  type ProposalRole,
  type ProposalLocation,
} from "./proposal";
import { farmShopId, type FarmShopSource } from "./farmShop";
import {
  cellarId,
  kitchenId,
  decodePantry,
  emptyPantry,
  preparePreserve,
  moveCellar,
  sellFarmStock,
  type FarmShopItem,
  type PantrySession,
  type PantryProgress,
  type PantryItem,
  type RecipeId,
  type PantryId,
} from "./pantry";
import type { DayPhase, Season } from "../season";
import {
  careId,
  emptyAnimalCare,
  decodeAnimalCare,
  performAnimalCare,
  advanceAnimalCareDay,
  type AnimalCareProgress,
  type AnimalCareSession,
  type AnimalCareTask,
} from "./animalCare";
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
export type ActivityId =
  | PuzzleId
  | EverydayId
  | typeof gardenId
  | PantryId
  | typeof careId
  | typeof farmShopId
  | typeof mushroomId
  | typeof proposalId
  | typeof picnicId
  | typeof sharedTreeId
  | typeof sideQuestHubId;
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
  | BallSession
  | BalanceSession
  | GateSession
  | EverydaySession
  | GardenSession
  | PantrySession
  | AnimalCareSession
  | ProposalSession
  | PicnicSession
  | SharedTreeSession
  | SideQuestHubSession
  | { readonly id: typeof farmShopId }
  | { readonly id: typeof mushroomId };
export interface ActivityProgress {
  readonly schemaVersion: 1;
  readonly completed: readonly PuzzleId[];
  readonly garden?: GardenSession;
  readonly pantry?: PantryProgress;
  readonly care?: AnimalCareProgress;
  readonly mushrooms?: MushroomProgress;
  readonly proposal?: ProposalProgress;
  readonly picnic?: PicnicProgress;
  readonly sharedTree?: SharedTreeProgress;
}
export interface ActivityState {
  readonly progress: ActivityProgress;
  /** A board or household action is temporary. Never persist an occupied activity. */
  readonly active: ActivitySession | null;
}
export type ActivityAction =
  | {
      readonly type: "enter";
      readonly id: ActivityId;
      readonly season?: Season;
      readonly phase?: DayPhase;
      readonly proposalRole?: ProposalRole;
      readonly proposalHere?: ProposalLocation;
      readonly atKitchen?: boolean;
      readonly atOrchard?: boolean;
    }
  | { readonly type: "pick-mushroom"; readonly id: typeof mushroomId; readonly slot: MushroomSlot }
  | { readonly type: "prepare-mushroom"; readonly id: typeof kitchenId }
  | { readonly type: "store-mushroom"; readonly id: typeof cellarId; readonly deposit: boolean }
  | {
      readonly type: "choose-side-quest";
      readonly id: typeof sideQuestHubId;
      readonly quest: HomeQuestId;
    }
  | {
      readonly type: "shared-tree";
      readonly id: typeof sharedTreeId;
      readonly action: SharedTreeAction;
    }
  | { readonly type: "picnic"; readonly id: typeof picnicId; readonly action: PicnicAction }
  | { readonly type: "proposal"; readonly id: typeof proposalId; readonly action: ProposalAction }
  | { readonly type: "care"; readonly id: typeof careId; readonly task: AnimalCareTask }
  | { readonly type: "next-care-day"; readonly day: number }
  | { readonly type: "tend"; readonly id: typeof gardenId; readonly plot: GardenPlotIndex }
  | { readonly type: "prepare"; readonly id: typeof kitchenId; readonly recipe: RecipeId }
  | {
      readonly type: "cellar";
      readonly id: typeof cellarId;
      readonly item: PantryItem;
      readonly deposit: boolean;
    }
  | {
      readonly type: "sell";
      readonly id: typeof farmShopId;
      readonly item: FarmShopItem;
      readonly source: FarmShopSource;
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
    (
      [
        ...puzzleIds,
        ...everydayIds,
        gardenId,
        kitchenId,
        cellarId,
        careId,
        farmShopId,
        mushroomId,
        proposalId,
        picnicId,
        sharedTreeId,
        sideQuestHubId,
      ] as readonly string[]
    ).includes(value)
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
  const care = "care" in value ? decodeAnimalCare(value.care) : null;
  const pantry =
    "pantry" in value
      ? decodePantry(value.pantry, garden ?? undefined, care?.totals.eggs ?? 0)
      : null;
  if ("pantry" in value && !pantry) return null;
  const mushrooms = "mushrooms" in value ? decodeMushrooms(value.mushrooms) : null;
  const proposal = "proposal" in value ? decodeProposal(value.proposal) : null;
  const picnic = "picnic" in value ? decodePicnic(value.picnic) : null;
  const sharedTree = "sharedTree" in value ? decodeSharedTree(value.sharedTree) : null;
  return {
    schemaVersion: 1,
    completed: puzzleIds.filter((id) => completed.includes(id)),
    ...(garden ? { garden } : {}),
    ...(pantry ? { pantry } : {}),
    ...(care ? { care } : {}),
    ...(mushrooms ? { mushrooms } : {}),
    ...(proposal ? { proposal } : {}),
    ...(picnic ? { picnic } : {}),
    ...(sharedTree ? { sharedTree } : {}),
  };
}

export function createActivityState(
  progress: ActivityProgress = { schemaVersion: 1, completed: [] },
): ActivityState {
  return { progress, active: null };
}

function begin(
  id: Exclude<
    ActivityId,
    typeof proposalId | typeof picnicId | typeof sharedTreeId | typeof sideQuestHubId
  >,
  season: Season = "spring",
  garden?: GardenSession,
  phase: DayPhase = "morning",
): ActivitySession {
  switch (id) {
    case careId:
      return { id: careId, phase };
    case gardenId:
      return openGarden(season, garden);
    case kitchenId:
    case cellarId:
    case farmShopId:
    case mushroomId:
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
  if (action.type === "next-care-day") {
    const previous = state.progress.care ?? emptyAnimalCare();
    const care = advanceAnimalCareDay(previous, action.day);
    if (care === previous) return state;
    return {
      ...state,
      progress: { ...state.progress, care },
      active: state.active?.id === careId ? { ...state.active, phase: "morning" } : state.active,
    };
  }
  if (action.type === "enter") {
    if (action.id === mushroomId && action.season !== "autumn") return state;
    if (action.id === sideQuestHubId) {
      if (
        state.active ||
        !isProposalRole(action.proposalRole) ||
        !isProposalLocation(action.proposalHere)
      )
        return state;
      return {
        ...state,
        active: {
          id: sideQuestHubId,
          role: action.proposalRole,
          here: action.proposalHere,
          atKitchen: action.atKitchen === true,
          atOrchard: action.atOrchard === true,
        },
      };
    }
    if (action.id === sharedTreeId) {
      if (state.active || !isProposalRole(action.proposalRole) || action.proposalHere !== "home")
        return state;
      return {
        ...state,
        active: { id: sharedTreeId, here: "home", atOrchard: action.atOrchard === true },
      };
    }
    if (action.id === picnicId) {
      if (
        state.active ||
        action.proposalRole !== "jennie" ||
        !isProposalLocation(action.proposalHere)
      )
        return state;
      return {
        ...state,
        active: {
          id: picnicId,
          here: action.proposalHere,
          atKitchen: action.atKitchen === true,
          atOrchard: action.atOrchard === true,
        },
      };
    }
    if (action.id === proposalId) {
      if (
        state.active ||
        !isProposalRole(action.proposalRole) ||
        !isProposalLocation(action.proposalHere) ||
        (state.progress.proposal && state.progress.proposal.role !== action.proposalRole)
      )
        return state;
      return {
        ...state,
        active: {
          id: proposalId,
          role: action.proposalRole,
          here: action.proposalHere,
          atOrchard: action.atOrchard === true,
        },
      };
    }
    return state.active === null && isActivityId(action.id)
      ? { ...state, active: begin(action.id, action.season, state.progress.garden, action.phase) }
      : state;
  }
  const active = state.active;
  // Stale inputs from another toy cannot affect the current board.
  if (!active || active.id !== action.id) return state;
  if (action.type === "leave") return { ...state, active: null };
  if (
    action.type === "reset" &&
    (active.id === gardenId ||
      active.id === kitchenId ||
      active.id === cellarId ||
      active.id === careId ||
      active.id === farmShopId ||
      active.id === mushroomId ||
      active.id === proposalId ||
      active.id === picnicId ||
      active.id === sharedTreeId ||
      active.id === sideQuestHubId)
  )
    return state;
  if (action.type === "reset")
    return {
      ...state,
      active:
        active.id === proposalId ||
        active.id === picnicId ||
        active.id === sharedTreeId ||
        active.id === sideQuestHubId
          ? active
          : begin(active.id),
    };
  switch (action.type) {
    case "pick-mushroom":
    case "prepare-mushroom":
    case "store-mushroom": {
      const stock = mushroomPatch(state.progress.care?.day ?? 1, state.progress.mushrooms);
      const mushrooms =
        action.type === "pick-mushroom"
          ? pickMushroom(stock, action.slot)
          : action.type === "prepare-mushroom"
            ? prepareMushroom(stock)
            : storeMushroom(stock, action.deposit);
      return mushrooms === stock ? state : { ...state, progress: { ...state.progress, mushrooms } };
    }
    case "choose-side-quest":
      if (
        active.id !== sideQuestHubId ||
        (action.quest !== proposalId && action.quest !== picnicId && action.quest !== sharedTreeId)
      )
        return state;
      {
        const chosen = reduceActivity(
          { ...state, active: null },
          {
            type: "enter",
            id: action.quest,
            proposalRole: active.role,
            proposalHere: active.here,
            atKitchen: active.atKitchen,
            atOrchard: active.atOrchard,
          },
        );
        return chosen.active === null ? state : chosen;
      }
    case "shared-tree": {
      if (active.id !== sharedTreeId) return state;
      const progress = state.progress.sharedTree ?? emptySharedTree();
      const next = advanceSharedTree(progress, active, action.action);
      return next === progress
        ? state
        : { ...state, progress: { ...state.progress, sharedTree: next } };
    }
    case "picnic": {
      if (active.id !== picnicId) return state;
      const progress = state.progress.picnic ?? emptyPicnic();
      const next = reducePicnic(progress, active, action.action);
      return next === progress
        ? state
        : { ...state, progress: { ...state.progress, picnic: next } };
    }
    case "proposal": {
      if (active.id !== proposalId) return state;
      const progress = state.progress.proposal ?? emptyProposal(active.role);
      const next = reduceProposal(progress, active, action.action);
      return next === progress
        ? state
        : { ...state, progress: { ...state.progress, proposal: next } };
    }
    case "care": {
      if (active.id !== careId) return state;
      const care = state.progress.care ?? emptyAnimalCare();
      const next = performAnimalCare(care, action.task, active.phase);
      return next === care ? state : { ...state, progress: { ...state.progress, care: next } };
    }
    case "sell": {
      const pantry = state.progress.pantry ?? emptyPantry();
      const next = sellFarmStock(
        pantry,
        state.progress.garden,
        action.item,
        action.source,
        state.progress.care?.totals.eggs ?? 0,
      );
      return next === pantry ? state : { ...state, progress: { ...state.progress, pantry: next } };
    }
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
