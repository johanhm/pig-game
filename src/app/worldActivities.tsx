import { canDoFarmChores } from "../domain/farmRoles";
import { orchardAppleId } from "../domain/activities/orchard";
import {
  appleHarvestReady,
  orchardPickMode,
  type OrchardPickMode,
} from "../domain/activities/orchardPicking";
import {
  isHomeSideQuest,
  sideQuestHubId,
  type HomeQuestContext,
} from "../domain/activities/sideQuestHub";
import { isProposalRole, type ProposalRole } from "../domain/activities/proposal";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useReducer,
  useRef,
  useState,
} from "react";
import { mushroomId, mushroomPatch } from "../domain/activities/mushrooms";
import type { DayPhase, Season } from "../domain/season";
import { gardenId, openGarden, type GardenSession } from "../domain/activities/garden";
import type { Vector3Like, WorldLevelConfig, WorldVehiclePose } from "../domain/model";
import type { OpenWorldRenderView } from "../domain/world/types";
import {
  createActivityState,
  reduceActivity,
  type ActivityAction,
  type ActivityProgress,
  type ActivityState,
} from "../domain/activities";
import {
  canStartWorldActivity,
  findNearbyWorldActivity,
  giantPlaygroundId,
  workshopId,
  vehicleBlocksActivity,
  type ActivityRuntimeProps,
  type PlaygroundHud,
  type WorldActivityId,
} from "../domain/activities/world";
import type { PlaygroundInput } from "../domain/playground/types";
import {
  composeActivityWorld,
  type GeneratedActivityLayout,
} from "../application/activityWorldView";
import { getActivityView } from "../application/activityView";
import {
  activityStorageKey,
  clearActivityProgress,
  loadActivityProgress,
  saveActivityProgress,
} from "../platform/activityPersistence";
import { WorldActivityOverlay } from "../ui/activities/WorldActivityOverlay";
interface ControllerState {
  readonly gameIdentity: string | null;
  readonly board: ActivityState;
  readonly garden: GardenSession | null;
  readonly playground: boolean;
  readonly orchardPicking: boolean;
  readonly orchardMode?: OrchardPickMode;
  readonly resetVersion: number;
  readonly hud: PlaygroundHud | null;
  readonly touchInput: PlaygroundInput;
}
type Command =
  | {
      type: "start";
      id: WorldActivityId;
      season: Season;
      phase: DayPhase;
      orchardMode?: OrchardPickMode;
    }
  | { type: "start-side-quest"; role: ProposalRole; context: HomeQuestContext }
  | { type: "season"; season: Season }
  | { type: "finish-orchard"; run: number }
  | { type: "close" }
  | { type: "board"; action: ActivityAction }
  | { type: "reset-playground" }
  | { type: "hud"; hud: PlaygroundHud }
  | { type: "touch"; input: PlaygroundInput }
  | { type: "restart" }
  | { type: "switch-game"; gameIdentity: string | null; progress: ActivityProgress };
function initial(gameIdentity: string | null, progress: ActivityProgress): ControllerState {
  return {
    gameIdentity,
    board: createActivityState(progress),
    garden: progress.garden ?? null,
    playground: false,
    orchardPicking: false,
    resetVersion: 0,
    hud: null,
    touchInput: { x: 0, z: 0 },
  };
}
function reduce(state: ControllerState, command: Command): ControllerState {
  switch (command.type) {
    case "start-side-quest":
      if (state.playground || state.board.active) return state;
      return {
        ...state,
        board: reduceActivity(state.board, {
          type: "enter",
          id: sideQuestHubId,
          proposalRole: command.role,
          proposalHere: command.context.here,
          atKitchen: command.context.atKitchen,
          atOrchard: command.context.atOrchard,
        }),
      };
    case "start":
      if (
        state.playground ||
        state.orchardPicking ||
        state.board.active ||
        command.id === workshopId
      )
        return state;
      if (command.id === orchardAppleId) {
        const garden = openGarden(command.season, state.garden);
        return appleHarvestReady(garden)
          ? {
              ...state,
              garden,
              orchardPicking: true,
              orchardMode: command.orchardMode ?? "high",
              resetVersion: state.resetVersion + 1,
            }
          : state;
      }
      if (command.id === gardenId) {
        const garden = openGarden(command.season, state.garden);
        return { ...state, garden, board: { ...state.board, active: garden } };
      }
      return command.id === giantPlaygroundId
        ? { ...state, playground: true, hud: null, touchInput: { x: 0, z: 0 } }
        : {
            ...state,
            board: reduceActivity(state.board, {
              type: "enter",
              id: command.id,
              phase: command.phase,
              season: command.season,
            }),
          };
    case "season": {
      if (state.garden?.season === command.season) return state;
      const garden = openGarden(command.season, state.garden);
      return {
        ...state,
        garden,
        board: {
          ...state.board,
          active:
            state.board.active?.id === gardenId
              ? garden
              : state.board.active?.id === mushroomId && command.season !== "autumn"
                ? null
                : state.board.active,
          progress: state.board.progress.garden
            ? { ...state.board.progress, garden }
            : state.board.progress,
        },
      };
    }
    case "finish-orchard": {
      if (!state.orchardPicking || command.run !== state.resetVersion) return state;
      if (!appleHarvestReady(state.garden)) return { ...state, orchardPicking: false };
      const active = state.garden!;
      const tended = reduceActivity(
        { ...state.board, active },
        { type: "tend", id: gardenId, plot: 0 },
      );
      return {
        ...state,
        orchardPicking: false,
        garden: tended.progress.garden ?? active,
        board: { ...tended, active: null },
      };
    }
    case "close":
      return {
        ...initial(state.gameIdentity, state.board.progress),
        resetVersion: state.resetVersion,
        garden: state.garden,
      };
    case "board": {
      if (state.playground && command.action.type !== "next-care-day") return state;
      const board = reduceActivity(state.board, command.action);
      return {
        ...state,
        board,
        garden: board.active?.id === gardenId ? board.active : state.garden,
      };
    }
    case "reset-playground":
      return state.playground
        ? { ...state, resetVersion: state.resetVersion + 1, hud: null, touchInput: { x: 0, z: 0 } }
        : state;
    case "hud":
      return !state.playground ||
        (state.hud &&
          Object.keys(command.hud).every(
            (key) =>
              command.hud[key as keyof PlaygroundHud] === state.hud![key as keyof PlaygroundHud],
          ))
        ? state
        : { ...state, hud: command.hud };
    case "touch":
      return state.playground ? { ...state, touchInput: command.input } : state;
    case "restart":
      return initial(state.gameIdentity, { schemaVersion: 1, completed: [] });
    case "switch-game":
      return initial(command.gameIdentity, command.progress);
  }
}
export interface UseWorldActivitiesArgs {
  readonly characterId: unknown;
  readonly gameIdentity: string | null;
  readonly worldView: OpenWorldRenderView | null;
  readonly scene: WorldLevelConfig | null;
  readonly vehicle: WorldVehiclePose | null;
  readonly playable: boolean;
  readonly blocked: boolean;
  readonly layout?: GeneratedActivityLayout;
  readonly season?: Season;
  readonly day?: number;
  readonly dayPhase?: DayPhase;
  readonly animateOrchard?: boolean;
  readonly onWorkshop?: () => boolean;
  readonly sideQuestContext?: HomeQuestContext | null;
}
/** Local app controller; Completed puzzle IDs and garden chores/harvest persist; occupied boards and ball pose do not. */
export function useWorldActivities({
  characterId,
  gameIdentity,
  worldView,
  scene,
  vehicle,
  playable,
  blocked,
  layout,
  season,
  day,
  dayPhase = "morning",
  onWorkshop,
  animateOrchard = false,
  sideQuestContext,
}: UseWorldActivitiesArgs) {
  const [state, dispatch] = useReducer(reduce, undefined, () =>
    initial(gameIdentity, loadActivityProgress(gameIdentity)),
  );
  const farmRole = canDoFarmChores(characterId);
  const farmRoleRef = useRef(farmRole);
  useLayoutEffect(() => {
    farmRoleRef.current = farmRole;
  }, [farmRole]);
  const [storageError, setStorageError] = useState(false);
  // React DOM and R3F reconcile in separate roots. The synchronous lease is
  // authoritative even while the other root still displays an older mode.
  const inputOwner = useRef<WorldActivityId | null>(null);
  const orchardRun = useRef(-1);
  const ownsInput = useCallback(() => inputOwner.current !== null, []);
  const isInputOwner = useCallback((id: WorldActivityId) => inputOwner.current === id, []);
  const previousProgress = useRef({ identity: state.gameIdentity, progress: state.board.progress });
  const synchronized = state.gameIdentity === gameIdentity;
  useEffect(() => {
    if (!synchronized) {
      setStorageError(false);
      dispatch({ type: "switch-game", gameIdentity, progress: loadActivityProgress(gameIdentity) });
    }
  }, [synchronized, gameIdentity]);
  useEffect(() => {
    if (!synchronized) return;
    const previous = previousProgress.current;
    previousProgress.current = { identity: state.gameIdentity, progress: state.board.progress };
    if (previous.identity === state.gameIdentity && previous.progress !== state.board.progress)
      setStorageError(!saveActivityProgress(state.gameIdentity, state.board.progress));
  }, [synchronized, state.gameIdentity, state.board.progress]);
  useEffect(() => {
    if (farmRole && season) dispatch({ type: "season", season });
  }, [farmRole, season, state.gameIdentity]);
  useEffect(() => {
    if (farmRole && synchronized && day !== undefined)
      dispatch({ type: "board", action: { type: "next-care-day", day } });
  }, [farmRole, day, synchronized, state.gameIdentity]);
  const mushroomView = useMemo(
    () => mushroomPatch(state.board.progress.care?.day ?? 1, state.board.progress.mushrooms),
    [state.board.progress.care?.day, state.board.progress.mushrooms],
  );
  const gardenView = useMemo(
    () => (season ? openGarden(season, state.garden) : undefined),
    [season, state.garden],
  );
  const composed = useMemo(
    () =>
      worldView && scene ? composeActivityWorld(worldView, scene, vehicle, layout, season) : null,
    [worldView, scene, vehicle, layout, season],
  );
  const selected = state.orchardPicking
    ? orchardAppleId
    : state.playground
      ? giantPlaygroundId
      : (state.board.active?.id ?? null);
  const selectedTarget = selected
    ? composed?.activities.targets.find((t) => t.id === selected)
    : undefined;
  const allowed =
    farmRole &&
    synchronized &&
    !!activityStorageKey(gameIdentity) &&
    playable &&
    !blocked &&
    !vehicle?.occupied;
  const selectedAllowed = isHomeSideQuest(selected)
    ? !!sideQuestContext && isProposalRole(characterId)
    : !!selectedTarget && !!composed && !vehicleBlocksActivity(composed.activities, selectedTarget);
  const activeId = allowed && selectedAllowed ? selected : null;
  useLayoutEffect(() => {
    inputOwner.current = activeId;
    orchardRun.current = activeId === orchardAppleId ? state.resetVersion : -1;
  }, [activeId, state.resetVersion]);
  useEffect(() => {
    if (synchronized && selected && (!allowed || !selectedAllowed)) dispatch({ type: "close" });
  }, [synchronized, selected, allowed, selectedAllowed]);
  const openSideQuests = useCallback(() => {
    if (
      !farmRoleRef.current ||
      !allowed ||
      activeId ||
      inputOwner.current !== null ||
      !sideQuestContext ||
      !isProposalRole(characterId)
    )
      return false;
    inputOwner.current = sideQuestHubId;
    dispatch({ type: "start-side-quest", role: characterId, context: sideQuestContext });
    return true;
  }, [allowed, activeId, sideQuestContext, characterId]);
  const tryStart = useCallback(
    (id: WorldActivityId, position: Vector3Like, occupied: boolean, asksJohan = false) => {
      if (
        !farmRoleRef.current ||
        !allowed ||
        activeId ||
        inputOwner.current !== null ||
        !composed ||
        !canStartWorldActivity(composed.activities, id, position, occupied)
      )
        return false;
      // Workshop directly hands off to the existing authoritative build tool,
      // not a second board/session or construction implementation.
      if (id === workshopId) return onWorkshop?.() ?? false;
      // Farm residents can pick physically; non-harvest visits use the
      // same accessible garden panel without granting extra stock.
      const actual =
        id === orchardAppleId && (!animateOrchard || !appleHarvestReady(gardenView))
          ? gardenId
          : id;
      inputOwner.current = actual;
      dispatch({
        type: "start",
        id: actual,
        season: season ?? "spring",
        phase: dayPhase,
        orchardMode: orchardPickMode(farmRole ? characterId : undefined, asksJohan),
      });
      return true;
    },
    [
      allowed,
      activeId,
      composed,
      season,
      dayPhase,
      onWorkshop,
      animateOrchard,
      gardenView,
      farmRole,
      characterId,
    ],
  );
  const tryStartNearest = useCallback(
    (position: Vector3Like, occupied: boolean) => {
      const target = composed
        ? findNearbyWorldActivity(composed.activities, position, occupied)
        : null;
      return target ? tryStart(target.id, position, occupied) : false;
    },
    [composed, tryStart],
  );
  const exit = useCallback(() => {
      inputOwner.current = null;
      dispatch({ type: "close" });
    }, []),
    reset = useCallback(() => {
      if (farmRoleRef.current) dispatch({ type: "reset-playground" });
    }, []),
    onHud = useCallback((hud: PlaygroundHud) => {
      if (farmRoleRef.current) dispatch({ type: "hud", hud });
    }, []),
    onTouchInput = useCallback((input: PlaygroundInput) => {
      if (farmRoleRef.current) dispatch({ type: "touch", input });
    }, []),
    onBoardAction = useCallback((action: ActivityAction) => {
      if (
        !farmRoleRef.current ||
        !inputOwner.current ||
        action.type === "enter" ||
        action.type === "next-care-day"
      )
        return;
      if (action.type === "leave" && inputOwner.current === action.id) inputOwner.current = null;
      dispatch({ type: "board", action });
    }, []);
  const completeOrchard = useCallback((run: number) => {
    if (!farmRoleRef.current || inputOwner.current !== orchardAppleId || orchardRun.current !== run)
      return;
    inputOwner.current = null;
    dispatch({ type: "finish-orchard", run });
  }, []);
  const resetOptionalProgress = useCallback(() => {
    if (!farmRoleRef.current) return;
    inputOwner.current = null;
    const cleared = clearActivityProgress(gameIdentity);
    setStorageError(!cleared);
    dispatch({ type: "restart" });
  }, [gameIdentity]);
  const runtime: ActivityRuntimeProps | null = composed
    ? {
        world: composed.activities,
        garden: gardenView,
        pantry: state.board.progress.pantry,
        care: state.board.progress.care,
        mushrooms: mushroomView,
        sharedTreePlanted: state.board.progress.sharedTree?.stage === 3,
        activeId,
        orchardMode: state.orchardMode,
        orchardCanHelp: characterId === "jennie",
        discoveryEnabled: allowed && !activeId,
        resetVersion: state.resetVersion,
        touchInput: state.touchInput,
        isInputOwner,
        onStart: tryStart,
        onExit: exit,
        onReset: reset,
        onHud,
        onOrchardComplete: completeOrchard,
      }
    : null;
  const board = activeId && activeId !== giantPlaygroundId ? getActivityView(state.board) : null;
  const overlay = (
    <WorldActivityOverlay
      board={board}
      hud={state.hud}
      playgroundActive={activeId === giantPlaygroundId}
      orchardActive={activeId === orchardAppleId}
      orchardMode={state.orchardMode}
      storageError={storageError}
      onBoardAction={onBoardAction}
      onExit={exit}
      onReset={reset}
      onTouchInput={onTouchInput}
    />
  );
  return {
    worldView: composed?.worldView ?? worldView,
    scene: composed?.scene ?? scene,
    runtime,
    tryStartNearest,
    openSideQuests,
    ownsInput,
    controlsPaused: activeId !== null,
    board,
    progress: synchronized ? state.board.progress : createActivityState().progress,
    onBoardAction,
    exit,
    storageError,
    overlay,
    resetOptionalProgress,
  };
}
